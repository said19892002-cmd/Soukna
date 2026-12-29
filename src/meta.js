// Connecteur Meta (Facebook Page + Instagram Pro) pour publier les brouillons d'Amira.
// Rien ne part sans validation de l'admin.
//
// Deux manières de se connecter :
//   1. Bouton « Connecter Facebook » (OAuth) dans /admin?t=bureau. Le PDG clique une seule fois,
//      le serveur récupère la Page et son jeton longue durée puis les garde en base (table settings,
//      clé meta_connection) et les affiche masqués.
//      Env requis : META_APP_ID, META_APP_SECRET, PUBLIC_URL (ou CANONICAL_HOST).
//   2. Mode secours : variables Render META_FB_PAGE_ID + META_FB_PAGE_TOKEN + META_IG_USER_ID.
//      Utile pour un test manuel sans avoir à cliquer dans l'admin.
//
// Doc Meta : https://developers.facebook.com/docs/graph-api/reference/page/feed/
//            https://developers.facebook.com/docs/instagram-platform/content-publishing/
//            https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived
import { q, many, one } from './db.js';

const GRAPH = () => process.env.META_GRAPH_URL || 'https://graph.facebook.com/v22.0';
const TIMEOUT = () => Number(process.env.META_TIMEOUT_MS) || 20000;

// Connexion gardée en base (clé settings.meta_connection). Mise en cache pour éviter une requête par appel.
let CONN_CACHE = { loadedAt: 0, value: null };
export function clearMetaCache() { CONN_CACHE = { loadedAt: 0, value: null }; }

async function loadConnection() {
  const now = Date.now();
  if (CONN_CACHE.value && (now - CONN_CACHE.loadedAt) < 30_000) return CONN_CACHE.value;
  const row = await one(`SELECT value FROM settings WHERE key='meta_connection'`).catch(() => null);
  let value = null;
  if (row?.value) { try { value = JSON.parse(row.value); } catch { value = null; } }
  CONN_CACHE = { loadedAt: now, value };
  return value;
}

async function saveConnection(obj) {
  await q(`INSERT INTO settings(key,value) VALUES ('meta_connection',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [JSON.stringify(obj)]);
  clearMetaCache();
}

export async function clearConnection() {
  await q(`DELETE FROM settings WHERE key='meta_connection'`).catch(() => {});
  clearMetaCache();
}

// Résout la connexion active : base d'abord, variables Render ensuite.
async function activeConnection() {
  const saved = await loadConnection().catch(() => null);
  if (saved?.pageToken && saved?.pageId) return saved;
  if (process.env.META_FB_PAGE_ID && process.env.META_FB_PAGE_TOKEN) {
    return {
      source: 'env',
      pageId: process.env.META_FB_PAGE_ID,
      pageToken: process.env.META_FB_PAGE_TOKEN,
      igUserId: process.env.META_IG_USER_ID || null,
      pageName: null,
    };
  }
  return null;
}

export const metaAppConfigured = () => !!(process.env.META_APP_ID && process.env.META_APP_SECRET);
export async function metaConfiguredAsync() { return !!(await activeConnection()); }
export async function metaInstaReadyAsync() { const c = await activeConnection(); return !!(c?.igUserId); }
// Versions synchrones (compat avec les tests et vérifications rapides) : env-only.
export const metaConfigured = () => !!(process.env.META_FB_PAGE_ID && process.env.META_FB_PAGE_TOKEN);
export const metaInstaReady = () => metaConfigured() && !!process.env.META_IG_USER_ID;

async function metaFetch(path, { method = 'GET', body, query } = {}) {
  const url = new URL(`${GRAPH()}${path}`);
  if (query) for (const [k, v] of Object.entries(query)) if (v != null) url.searchParams.set(k, String(v));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT());
  try {
    const res = await fetch(url.toString(), {
      method, signal: ctrl.signal,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = String(data?.error?.message || data?.error?.error_user_msg || `http_${res.status}`).slice(0, 300);
      return { ok: false, status: res.status, error: msg, raw: data };
    }
    return { ok: true, data };
  } catch (e) {
    return { ok: false, status: 0, error: String(e.message || e).slice(0, 200) };
  } finally { clearTimeout(timer); }
}

// Vérifie que le jeton répond et récupère quelques infos : nom de page, compte Insta lié, expiration.
export async function metaStatus() {
  const conn = await activeConnection();
  const base = {
    appConfigured: metaAppConfigured(),
    configured: !!conn,
    instaReady: !!(conn?.igUserId),
    source: conn?.source || null,
    pageId: conn?.pageId || null,
    igUserId: conn?.igUserId || null,
  };
  if (!conn) return { ...base, ok: false, reason: 'not_configured' };
  const page = await metaFetch(`/${conn.pageId}`, {
    query: { access_token: conn.pageToken, fields: 'id,name,link,category,fan_count,instagram_business_account' },
  });
  if (!page.ok) return { ...base, ok: false, reason: 'token_error', error: page.error, status: page.status };
  const dbg = await metaFetch(`/debug_token`, { query: { input_token: conn.pageToken, access_token: conn.pageToken } });
  const expires = dbg.ok ? (dbg.data?.data?.expires_at || 0) : 0;
  const dataAccessExpires = dbg.ok ? (dbg.data?.data?.data_access_expires_at || 0) : 0;
  const lastRow = await one(`SELECT id::int, platform, external_url, status, created_at FROM meta_posts ORDER BY id DESC LIMIT 1`).catch(() => null);
  return {
    ...base, ok: true,
    pageName: page.data?.name || conn.pageName || null,
    pageLink: page.data?.link || null,
    fanCount: page.data?.fan_count ?? null,
    linkedIgId: page.data?.instagram_business_account?.id || null,
    tokenExpiresAt: expires ? expires * 1000 : null,
    dataExpiresAt: dataAccessExpires ? dataAccessExpires * 1000 : null,
    connectedAt: conn.connectedAt || null,
    lastPost: lastRow || null,
  };
}

async function recordAttempt(draftId, platform, result, meta = {}) {
  await q(
    `INSERT INTO meta_posts(draft_id, platform, external_id, external_url, status, error, meta)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [
      draftId || null, platform,
      result.externalId || null, result.externalUrl || null,
      result.ok ? 'published' : 'failed',
      result.ok ? null : String(result.error || '').slice(0, 400),
      meta,
    ],
  );
}

// Publie un post texte (+ photo optionnelle) sur la Page Facebook. Renvoie {ok, externalId, externalUrl}.
export async function publishToFacebook({ draftId = null, text, imageUrl = null } = {}) {
  const conn = await activeConnection();
  if (!conn) return { ok: false, error: 'not_configured' };
  const message = String(text || '').trim().slice(0, 5000);
  if (!message) return { ok: false, error: 'empty_text' };
  const token = conn.pageToken;
  const pageId = conn.pageId;
  let result;
  if (imageUrl) {
    // Photo + légende : /{page-id}/photos avec url + caption, publié immédiatement.
    const r = await metaFetch(`/${pageId}/photos`, {
      method: 'POST', query: { access_token: token }, body: { url: imageUrl, caption: message, published: true },
    });
    if (!r.ok) { result = { ok: false, error: r.error }; }
    else {
      const postId = r.data?.post_id || r.data?.id || null;
      result = { ok: true, externalId: postId, externalUrl: postId ? `https://facebook.com/${postId}` : null };
    }
  } else {
    // Texte seul : /{page-id}/feed avec message.
    const r = await metaFetch(`/${pageId}/feed`, {
      method: 'POST', query: { access_token: token }, body: { message },
    });
    if (!r.ok) { result = { ok: false, error: r.error }; }
    else {
      const postId = r.data?.id || null;
      result = { ok: true, externalId: postId, externalUrl: postId ? `https://facebook.com/${postId}` : null };
    }
  }
  await recordAttempt(draftId, 'facebook', result, { textLength: message.length, hasImage: !!imageUrl });
  return result;
}

// Commentaires récents des visiteurs sur les derniers posts de la Page (jamais ceux de la Page elle-même).
// Un commentaire auquel la Page a déjà répondu à la main est ignoré.
export async function fetchPageComments() {
  const conn = await activeConnection();
  if (!conn) return { ok: false, error: 'not_configured' };
  const r = await metaFetch(`/${conn.pageId}/feed`, {
    query: {
      access_token: conn.pageToken, limit: 10,
      fields: 'id,message,comments.limit(25).order(reverse_chronological){id,message,from,created_time,comments.limit(25){from}}',
    },
  });
  if (!r.ok) return { ok: false, error: r.error };
  const own = (x) => String(x?.from?.id || '') === String(conn.pageId);
  const comments = [];
  for (const post of r.data?.data || []) {
    for (const c of post.comments?.data || []) {
      if (!String(c.message || '').trim() || own(c) || (c.comments?.data || []).some(own)) continue;
      comments.push({ id: String(c.id), text: String(c.message).slice(0, 1000), author: c.from?.name || null, postId: post.id, postText: String(post.message || '').slice(0, 500) });
    }
  }
  return { ok: true, comments };
}

// Répond à un commentaire au nom de la Page. Une seule réponse réussie par brouillon.
const replying = new Set();
export async function replyToComment({ draftId, commentId, text } = {}) {
  const conn = await activeConnection();
  if (!conn) return { ok: false, error: 'not_configured' };
  const message = String(text || '').trim().slice(0, 2000);
  if (!message) return { ok: false, error: 'empty_text' };
  if (!/^\d+(_\d+)*$/.test(String(commentId || ''))) return { ok: false, error: 'bad_comment' };
  if (replying.has(commentId)) return { ok: false, error: 'already_sent' };
  replying.add(commentId);
  try {
    if (await one(`SELECT 1 FROM meta_posts WHERE draft_id=$1 AND status='published'`, [draftId])) return { ok: false, error: 'already_sent' };
    const r = await metaFetch(`/${commentId}/comments`, { method: 'POST', query: { access_token: conn.pageToken }, body: { message } });
    const id = r.ok ? r.data?.id || null : null;
    const result = r.ok ? { ok: true, externalId: id, externalUrl: id ? `https://facebook.com/${id}` : null } : { ok: false, error: r.error };
    await recordAttempt(draftId, 'facebook', result, { commentId });
    return result;
  } finally { replying.delete(commentId); }
}

// Publie sur Instagram pro : 1) crée un conteneur avec image_url + caption, 2) publie le conteneur.
// Instagram exige une image publique accessible en HTTPS. Pas de post texte seul possible.
export async function publishToInstagram({ draftId = null, caption, imageUrl } = {}) {
  const conn = await activeConnection();
  if (!conn?.igUserId) return { ok: false, error: 'not_configured' };
  const msg = String(caption || '').trim().slice(0, 2200);
  if (!msg) return { ok: false, error: 'empty_text' };
  if (!imageUrl || !/^https:\/\//i.test(imageUrl)) return { ok: false, error: 'image_required_https' };
  const token = conn.pageToken;
  const igId = conn.igUserId;
  const container = await metaFetch(`/${igId}/media`, {
    method: 'POST', query: { access_token: token }, body: { image_url: imageUrl, caption: msg },
  });
  if (!container.ok) {
    const result = { ok: false, error: container.error };
    await recordAttempt(draftId, 'instagram', result, { stage: 'container' });
    return result;
  }
  const creationId = container.data?.id;
  const publish = await metaFetch(`/${igId}/media_publish`, {
    method: 'POST', query: { access_token: token }, body: { creation_id: creationId },
  });
  let result;
  if (!publish.ok) result = { ok: false, error: publish.error };
  else {
    const mediaId = publish.data?.id;
    // On récupère le permalink pour le journal.
    const info = await metaFetch(`/${mediaId}`, { query: { access_token: token, fields: 'permalink' } });
    result = { ok: true, externalId: mediaId, externalUrl: info.ok ? (info.data?.permalink || null) : null };
  }
  await recordAttempt(draftId, 'instagram', result, { stage: 'publish', creationId });
  return result;
}

// ---- OAuth : bouton « Connecter Facebook » dans /admin?t=bureau ------------------------------
// On garde state + code_verifier en base le temps d'un aller-retour (clé settings.meta_oauth_state).
// Portée demandée : lire la liste des pages + publier sur la page + publier sur l'Insta pro liée.
// pages_read_user_content + pages_manage_engagement : lire les commentaires de la Page et y répondre.
export const META_SCOPES = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'pages_read_user_content', 'pages_manage_engagement', 'instagram_basic', 'instagram_content_publish'];

function siteOrigin() {
  const pub = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
  if (pub) return pub;
  const host = process.env.CANONICAL_HOST;
  return host ? `https://${host}` : 'https://swikna.com';
}
export const metaRedirectUri = () => `${siteOrigin()}/api/admin/bureau/meta/oauth/callback`;

function randomState() {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url');
}

export async function metaOauthStartUrl() {
  if (!metaAppConfigured()) return { ok: false, error: 'app_not_configured' };
  const state = randomState();
  await q(
    `INSERT INTO settings(key,value) VALUES ('meta_oauth_state',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`,
    [JSON.stringify({ state, at: Date.now() })],
  );
  const u = new URL('https://www.facebook.com/v22.0/dialog/oauth');
  u.searchParams.set('client_id', process.env.META_APP_ID);
  u.searchParams.set('redirect_uri', metaRedirectUri());
  u.searchParams.set('state', state);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', META_SCOPES.join(','));
  return { ok: true, url: u.toString() };
}

// Finit l'OAuth : code -> token utilisateur -> token longue durée -> pages -> page + Insta liés.
export async function metaOauthFinish({ code, state }) {
  if (!metaAppConfigured()) return { ok: false, error: 'app_not_configured' };
  if (!code || !state) return { ok: false, error: 'missing_code' };
  const saved = await one(`SELECT value FROM settings WHERE key='meta_oauth_state'`).catch(() => null);
  let parsed = null; try { parsed = saved ? JSON.parse(saved.value) : null; } catch { parsed = null; }
  if (!parsed || parsed.state !== state) return { ok: false, error: 'bad_state' };
  if (Date.now() - (parsed.at || 0) > 10 * 60 * 1000) return { ok: false, error: 'state_expired' };
  await q(`DELETE FROM settings WHERE key='meta_oauth_state'`).catch(() => {});

  // 1. code -> jeton utilisateur court
  const short = await metaFetch('/oauth/access_token', {
    query: {
      client_id: process.env.META_APP_ID,
      client_secret: process.env.META_APP_SECRET,
      redirect_uri: metaRedirectUri(),
      code,
    },
  });
  if (!short.ok) return { ok: false, error: 'code_exchange_failed', detail: short.error };
  // 2. court -> long (60 jours)
  const long = await metaFetch('/oauth/access_token', {
    query: {
      grant_type: 'fb_exchange_token',
      client_id: process.env.META_APP_ID,
      client_secret: process.env.META_APP_SECRET,
      fb_exchange_token: short.data?.access_token,
    },
  });
  if (!long.ok) return { ok: false, error: 'long_exchange_failed', detail: long.error };
  const userToken = long.data?.access_token;
  // 3. /me/accounts -> pages du PDG, on prend la 1re (en général il n'en a qu'une).
  const pages = await metaFetch('/me/accounts', { query: { access_token: userToken, fields: 'id,name,access_token,instagram_business_account' } });
  if (!pages.ok) return { ok: false, error: 'pages_fetch_failed', detail: pages.error };
  const list = pages.data?.data || [];
  if (!list.length) return { ok: false, error: 'no_page' };
  const p = list[0];
  const conn = {
    source: 'oauth',
    pageId: p.id,
    pageName: p.name || null,
    pageToken: p.access_token,            // jeton Page longue durée (ne pas montrer à l'utilisateur)
    igUserId: p.instagram_business_account?.id || null,
    connectedAt: Date.now(),
  };
  await saveConnection(conn);
  return { ok: true, pageName: conn.pageName, igLinked: !!conn.igUserId, extraPages: list.length - 1 };
}

// Historique récent pour l'admin.
export async function metaHistory(limit = 20) {
  const n = Math.min(100, Math.max(1, Number(limit) || 20));
  return many(
    `SELECT id::int, draft_id, platform, external_id, external_url, status, error, meta, created_at
     FROM meta_posts ORDER BY id DESC LIMIT $1`, [n],
  );
}
