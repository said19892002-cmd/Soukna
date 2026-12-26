// Connecteur Meta (Facebook Page + Instagram Pro) pour publier les brouillons d'Amira.
// Rien ne part sans validation de l'admin. Config = 3 variables Render :
//   META_FB_PAGE_ID      - id numérique de la page Facebook
//   META_FB_PAGE_TOKEN   - jeton d'accès "Page" longue durée (ne pas mettre dans le code)
//   META_IG_USER_ID      - id du compte Instagram pro lié à la page
// Doc : https://developers.facebook.com/docs/graph-api/reference/page/feed/
//       https://developers.facebook.com/docs/instagram-platform/content-publishing/
import { q, many, one } from './db.js';

const GRAPH = () => process.env.META_GRAPH_URL || 'https://graph.facebook.com/v22.0';
const TIMEOUT = () => Number(process.env.META_TIMEOUT_MS) || 20000;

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
  const configured = metaConfigured();
  const base = {
    configured, instaReady: metaInstaReady(),
    pageId: process.env.META_FB_PAGE_ID || null,
    igUserId: process.env.META_IG_USER_ID || null,
  };
  if (!configured) return { ...base, ok: false, reason: 'not_configured' };
  const token = process.env.META_FB_PAGE_TOKEN;
  const page = await metaFetch(`/${process.env.META_FB_PAGE_ID}`, {
    query: { access_token: token, fields: 'id,name,link,category,fan_count,instagram_business_account' },
  });
  if (!page.ok) return { ...base, ok: false, reason: 'token_error', error: page.error, status: page.status };
  const dbg = await metaFetch(`/debug_token`, { query: { input_token: token, access_token: token } });
  const expires = dbg.ok ? (dbg.data?.data?.expires_at || 0) : 0;
  const dataAccessExpires = dbg.ok ? (dbg.data?.data?.data_access_expires_at || 0) : 0;
  const lastRow = await one(`SELECT id::int, platform, external_url, status, created_at FROM meta_posts ORDER BY id DESC LIMIT 1`).catch(() => null);
  return {
    ...base, ok: true,
    pageName: page.data?.name || null,
    pageLink: page.data?.link || null,
    fanCount: page.data?.fan_count ?? null,
    linkedIgId: page.data?.instagram_business_account?.id || null,
    tokenExpiresAt: expires ? expires * 1000 : null,
    dataExpiresAt: dataAccessExpires ? dataAccessExpires * 1000 : null,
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
  if (!metaConfigured()) return { ok: false, error: 'not_configured' };
  const message = String(text || '').trim().slice(0, 5000);
  if (!message) return { ok: false, error: 'empty_text' };
  const token = process.env.META_FB_PAGE_TOKEN;
  const pageId = process.env.META_FB_PAGE_ID;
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

// Publie sur Instagram pro : 1) crée un conteneur avec image_url + caption, 2) publie le conteneur.
// Instagram exige une image publique accessible en HTTPS. Pas de post texte seul possible.
export async function publishToInstagram({ draftId = null, caption, imageUrl } = {}) {
  if (!metaInstaReady()) return { ok: false, error: 'not_configured' };
  const msg = String(caption || '').trim().slice(0, 2200);
  if (!msg) return { ok: false, error: 'empty_text' };
  if (!imageUrl || !/^https:\/\//i.test(imageUrl)) return { ok: false, error: 'image_required_https' };
  const token = process.env.META_FB_PAGE_TOKEN;
  const igId = process.env.META_IG_USER_ID;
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

// Historique récent pour l'admin.
export async function metaHistory(limit = 20) {
  const n = Math.min(100, Math.max(1, Number(limit) || 20));
  return many(
    `SELECT id::int, draft_id, platform, external_id, external_url, status, error, meta, created_at
     FROM meta_posts ORDER BY id DESC LIMIT $1`, [n],
  );
}
