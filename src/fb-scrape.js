// Récupère le texte et les photos d'un post Facebook PUBLIC à partir de son lien,
// quand le PDG le partage vers Swikna. Rien n'est lancé en automatique : le serveur
// n'appelle ce module que si l'admin a cliqué « Partager vers Swikna » depuis le post.
//
// Stratégie : on ne touche jamais à l'API Graph (droits Meta nécessaires). On lit
// seulement ce qu'un visiteur non connecté verrait, dans l'ordre :
//   1) la version mbasic.facebook.com, qui renvoie du HTML plat pour un visiteur
//      déconnecté quand le post est public ;
//   2) les balises OpenGraph (og:title, og:description, og:image) de la page normale,
//      quand mbasic refuse ou est vide ;
//   3) sinon, échec propre avec raison : l'admin colle le texte à la main.
//
// Rate limit côté route : max 1 scrape toutes les quelques secondes par admin.
// Mention « Photos reprises depuis Facebook avec l'accord du vendeur » gardée sur l'annonce.

const UA = 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const MAX_HTML = 2 * 1024 * 1024;     // 2 Mo : un post fait beaucoup moins
const MAX_IMG = 8 * 1024 * 1024;      // 8 Mo par photo
const MAX_IMAGES = 10;                // comme le reste de Swikna
const TIMEOUT_MS = 12_000;

// Reconnaît un lien FB raisonnable (y compris mbasic/m/fb.watch/wrappers de partage) et le normalise.
// Les wrappers l.facebook.com/l.php?u=... et lm.facebook.com sont déballés vers l'URL cible.
export function normalizeUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  let host = u.hostname.toLowerCase().replace(/^www\./, '');
  // Déballage des wrappers de partage FB : l.facebook.com/l.php?u=<URL cible>.
  if ((host === 'l.facebook.com' || host === 'lm.facebook.com') && u.pathname === '/l.php') {
    const target = u.searchParams.get('u');
    if (target) return normalizeUrl(target);
    return null;
  }
  const fbHosts = ['facebook.com', 'm.facebook.com', 'mbasic.facebook.com', 'web.facebook.com', 'fb.watch', 'fb.me'];
  if (!fbHosts.includes(host)) return null;
  u.protocol = 'https:';
  u.hostname = host;
  u.hash = '';
  return u.toString();
}

// Reconnaît les URL de PARTAGE Facebook qui ne sont pas des posts canoniques :
// facebook.com/share/p/<id>, share/v/<id>, share/r/<id>, share/<id>, et story.php?story_fbid.
// Facebook refuse ces URL dans le plugin d'embed (400), donc on les résout vers la vraie URL
// du post avant de scraper.
export function isShareUrl(url) {
  try {
    const u = new URL(url);
    return /\/share\/(p|v|r)\/[^/]+/.test(u.pathname) || u.pathname === '/share';
  } catch { return false; }
}

// Suit l'URL de partage jusqu'à la vraie URL du post. On tente d'abord la version
// bureau avec un UA de navigateur : Facebook y sert une page HTML avec og:url qui
// pointe vers l'URL canonique du post, même pour un visiteur déconnecté. Si ça ne
// donne rien, on retombe sur mbasic, qui parfois suit la redirection.
export async function resolveShareUrl(url, { fetchImpl = globalThis.fetch } = {}) {
  // Tente 1 : desktop www.facebook.com + UA navigateur + lecture og:url.
  const desktop = await tryResolveFrom(toDesktop(url), { fetchImpl, ua: UA_DESKTOP });
  if (desktop) return desktop;
  // Tente 2 : mbasic suit mieux les redirections HTTP classiques.
  const mb = await tryResolveFrom(toMbasic(url), { fetchImpl, ua: UA });
  if (mb) return mb;
  return url;
}

async function tryResolveFrom(targetUrl, { fetchImpl, ua }) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetchImpl(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'User-Agent': ua, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'fr,ar,en;q=0.8' },
    });
    const finalUrl = r.url || targetUrl;
    // Cas idéal : la redirection HTTP nous a emmenés vers l'URL canonique.
    if (!isShareUrl(finalUrl) && !/\/login|\/checkpoint/.test(finalUrl) && /facebook\.com/.test(finalUrl)) {
      return finalUrl;
    }
    // Sinon : chercher og:url / al:web:url / canonical dans le HTML (Facebook y met
    // l'URL vraie du post pour le partage social, même sur une page de partage).
    try {
      const buf = await readLimited(r.body, 512_000);
      const html = new TextDecoder('utf-8', { fatal: false }).decode(buf);
      const candidates = [
        /<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:url["']/i,
        /<meta[^>]+property=["']al:web:url["'][^>]+content=["']([^"']+)["']/i,
        /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i,
      ];
      for (const re of candidates) {
        const m = re.exec(html);
        const cand = m && decodeEntities(m[1]);
        if (cand && !isShareUrl(cand) && /facebook\.com/.test(cand) && !/\/login|\/checkpoint/.test(cand)) return cand;
      }
    } catch { /* on tombe sur le retour null */ }
    return null;
  } catch { return null; }
  finally { clearTimeout(t); }
}

// UA navigateur de bureau. Facebook sert le HTML riche (avec og:url) aux visiteurs
// desktop, et un placeholder quasi vide aux visiteurs mobiles anonymes.
const UA_DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// URL du plugin d'embed de post Facebook. Rend du HTML pour les posts publics,
// sans exiger de connexion, parce que c'est fait pour être intégré dans une page tierce.
// C'est le chemin le plus fiable aujourd'hui ; mbasic et OG sont des secours.
export function toEmbed(url) {
  try {
    const u = new URL(url);
    // Les URLs fb.watch/fb.me redirigent : on les passe telles quelles à l'embed.
    const href = u.hostname === 'fb.watch' || u.hostname === 'fb.me'
      ? url
      : `https://www.facebook.com${u.pathname}${u.search}`;
    return `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(href)}&show_text=true&width=500`;
  } catch { return null; }
}

export function toMbasic(url) {
  try {
    const u = new URL(url);
    if (u.hostname === 'fb.watch' || u.hostname === 'fb.me') return url;  // laisse le redirect faire son travail
    u.hostname = 'mbasic.facebook.com';
    return u.toString();
  } catch { return url; }
}

export function toDesktop(url) {
  try {
    const u = new URL(url);
    if (u.hostname === 'fb.watch' || u.hostname === 'fb.me') return url;
    u.hostname = 'www.facebook.com';
    return u.toString();
  } catch { return url; }
}

// fetch limité en taille et en temps. Retourne { status, html, finalUrl } ou lève.
async function fetchLimited(url, { fetchImpl = globalThis.fetch } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      signal: ctrl.signal,
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'fr,ar,en;q=0.8',
        'Accept': 'text/html,application/xhtml+xml',
      },
    });
    const buf = await readLimited(r.body, MAX_HTML);
    const html = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    return { status: r.status, html, finalUrl: r.url || url };
  } finally { clearTimeout(t); }
}

async function readLimited(stream, max) {
  if (!stream) return new Uint8Array();
  const reader = stream.getReader();
  const chunks = []; let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) { try { await reader.cancel(); } catch {} throw new Error('too_large'); }
    chunks.push(value);
  }
  const out = new Uint8Array(total); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

// Détecte un mur de login (redirection /login/, formulaire d'inscription dans la page),
// ou l'une des pages d'erreur génériques de Facebook pour un visiteur déconnecté :
// « Désolé, une erreur s'est produite », « This content isn't available right now », etc.
// Dans tous ces cas, le post existe mais nous ne pouvons pas le lire sans compte.
export function isLoginWall(html, finalUrl) {
  if (/\/login\/?/.test(String(finalUrl || ''))) return true;
  if (/\/checkpoint\/?/.test(String(finalUrl || ''))) return true;
  const s = String(html || '').slice(0, 40_000);
  if (/name="email"[^>]*type="email"[^>]*placeholder/i.test(s)) return true;
  if (/<form[^>]+id="login_form"/i.test(s)) return true;
  if (/Vous devez vous connecter|You must log in|يجب تسجيل الدخول/i.test(s)) return true;
  // « Sorry, something went wrong » (anglais), équivalent FR et AR, et « content isn't available ».
  if (/Sorry, something went wrong|Désolé.{0,40}erreur|Ce contenu n'est pas disponible|This content isn't available|هذا المحتوى غير متاح|عذراً[،،].{0,40}خطأ/i.test(s)) return true;
  return false;
}

// Récupère le contenu d'une balise meta OpenGraph par son `property`.
function metaProp(html, prop) {
  const re = new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
  const m = re.exec(html); if (m) return decodeEntities(m[1]);
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`, 'i');
  const m2 = re2.exec(html); return m2 ? decodeEntities(m2[1]) : '';
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => { try { return String.fromCodePoint(Number(n)); } catch { return ''; } });
}

// mbasic : trouve des URL d'images de post (scontent*.fbcdn.net). On évite les avatars
// et les icônes en gardant seulement les images un peu grosses : on prend tout ce qui
// pointe vers scontent/fbcdn (mbasic ne charge pas les emojis depuis ce domaine).
export function extractMbasicImages(html) {
  const found = new Set();
  const re = /<img[^>]+src=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html)) && found.size < MAX_IMAGES * 2) {
    const src = decodeEntities(m[1]);
    if (!/^https?:\/\//.test(src)) continue;
    if (!/(scontent|fbcdn)\.[a-z0-9.-]+\//i.test(src)) continue;
    if (/\.(gif|svg)(\?|$)/i.test(src)) continue;
    found.add(src);
  }
  // On préfère les versions avec dimensions explicites (urlgen) qui pointent vers la vraie photo.
  return [...found].slice(0, MAX_IMAGES);
}

// mbasic : extrait le texte principal du post. On prend le plus long bloc <p>/<div>
// dont le contenu n'est pas la navigation, les commentaires ou les liens de pied de page.
export function extractMbasicText(html) {
  const blocks = [];
  // Les blocs intéressants sont souvent en <p> ou <div>. On collecte les deux.
  const re = /<(?:p|div)[^>]*>([\s\S]*?)<\/(?:p|div)>/gi;
  let m;
  while ((m = re.exec(html))) {
    const raw = m[1];
    if (!raw) continue;
    if (/<form\b|<input\b|<nav\b/i.test(raw)) continue;
    const txt = stripTags(raw).trim();
    if (!txt) continue;
    if (/Aimer|J'aime|Commenter|Partager|Like|Comment|Share|Voir plus de contenu|See more of/i.test(txt)) continue;
    if (txt.length < 20) continue;
    blocks.push(txt);
  }
  // Le plus long gagne, sans dépasser 4000 car.
  blocks.sort((a, b) => b.length - a.length);
  return (blocks[0] || '').slice(0, 4000);
}

function stripTags(s) {
  return decodeEntities(String(s)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n');
}

// Étape finale : télécharge une image, limité en taille et en temps. Retourne un Buffer ou null.
export async function downloadImage(url, { fetchImpl = globalThis.fetch } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'User-Agent': UA, 'Accept': 'image/*' },
    });
    if (!r.ok) return null;
    const buf = await readLimited(r.body, MAX_IMG);
    return Buffer.from(buf);
  } catch { return null; }
  finally { clearTimeout(t); }
}

// Scrape principal : renvoie { ok: true, text, images: string[] } ou { ok: false, reason }.
// Pas de téléchargement d'images ici : on rend les URL, la route les téléchargera, pour
// que les tests restent simples. Chaque échec est loggué avec la raison et une empreinte
// de l'URL (host + id du post, jamais l'URL complète) pour pouvoir déboguer sans tracer le PDG.
//
// Ordre des stratégies :
//   1) plugin d'embed de post (facebook.com/plugins/post.php) : prévu pour les sites tiers,
//      rend le texte et les images des posts publics SANS cookie de connexion. C'est le
//      chemin le plus fiable en 2026, parce que mbasic est de plus en plus fermé.
//   2) mbasic.facebook.com : utile quand l'embed renvoie une page vide (certains posts).
//   3) balises OpenGraph de la version bureau : quand les deux précédents échouent.
export async function scrapeFacebook(inputUrl, { fetchImpl = globalThis.fetch, log = console } = {}) {
  let url = normalizeUrl(inputUrl);
  if (!url) { log.warn?.('fb-scrape bad_url'); return { ok: false, reason: 'bad_url' }; }

  // 0) Les URL facebook.com/share/p/<id> ne passent pas dans l'embed (400) ni dans mbasic
  //    (login wall) : on les résout d'abord vers l'URL canonique du post.
  if (isShareUrl(url)) {
    const before = url;
    url = await resolveShareUrl(url, { fetchImpl });
    log.info?.(`fb-scrape share_resolve ${urlTag(before)} -> ${urlTag(url)}`);
  }
  const tag = urlTag(url);

  // 1) Embed plugin (public, sans connexion).
  const embed = toEmbed(url);
  if (embed) {
    try {
      const e = await fetchLimited(embed, { fetchImpl });
      if (e.status === 200 && !isLoginWall(e.html, e.finalUrl)) {
        const text = extractEmbedText(e.html);
        const images = extractEmbedImages(e.html);
        if (text || images.length) {
          log.info?.(`fb-scrape ok embed ${tag} (${images.length} img, ${text.length} chars)`);
          return { ok: true, text, images, source: 'embed' };
        }
      }
      log.info?.(`fb-scrape embed_empty ${tag} ${e.status}`);
    } catch (err) { log.info?.(`fb-scrape embed_failed ${tag} (${err.message})`); }
  }

  // 2) mbasic.
  const mb = toMbasic(url);
  let r;
  try { r = await fetchLimited(mb, { fetchImpl }); }
  catch (err) {
    const reason = err.message === 'too_large' ? 'too_large' : 'fetch_failed';
    log.warn?.(`fb-scrape ${reason} mbasic ${tag} (${err.message})`);
    return { ok: false, reason };
  }
  if (r.status === 404 || r.status === 410) { log.warn?.(`fb-scrape not_found mbasic ${tag} ${r.status}`); return { ok: false, reason: 'not_found' }; }
  if (r.status >= 500) { log.warn?.(`fb-scrape facebook_error mbasic ${tag} ${r.status}`); return { ok: false, reason: 'facebook_error' }; }
  if (r.status === 429) { log.warn?.(`fb-scrape rate_limited mbasic ${tag}`); return { ok: false, reason: 'rate_limited' }; }
  if (isLoginWall(r.html, r.finalUrl)) {
    // 3) repli OpenGraph sur la version bureau.
    try {
      const d = await fetchLimited(toDesktop(url), { fetchImpl });
      if (d.status === 200 && !isLoginWall(d.html, d.finalUrl)) {
        const text = metaProp(d.html, 'og:description') || metaProp(d.html, 'og:title');
        const img = metaProp(d.html, 'og:image');
        if (text || img) {
          log.info?.(`fb-scrape ok og ${tag} (text:${!!text} img:${!!img})`);
          return { ok: true, text: String(text || '').slice(0, 4000), images: img ? [img] : [], source: 'og' };
        }
        log.warn?.(`fb-scrape login_wall mbasic + og_empty ${tag}`);
      } else {
        log.warn?.(`fb-scrape login_wall mbasic + desktop_wall ${tag} (desktop ${d.status})`);
      }
    } catch (err) { log.warn?.(`fb-scrape login_wall mbasic + desktop_fetch_failed ${tag} (${err.message})`); }
    return { ok: false, reason: 'login_wall' };
  }

  const text = extractMbasicText(r.html);
  const images = extractMbasicImages(r.html);
  if (!text && images.length === 0) {
    // Dernier recours : OG tags sur ce même HTML mbasic.
    const ogText = metaProp(r.html, 'og:description') || metaProp(r.html, 'og:title');
    const ogImg = metaProp(r.html, 'og:image');
    if (ogText || ogImg) {
      log.info?.(`fb-scrape ok og-mbasic ${tag} (text:${!!ogText} img:${!!ogImg})`);
      return { ok: true, text: String(ogText).slice(0, 4000), images: ogImg ? [ogImg] : [], source: 'og' };
    }
    log.warn?.(`fb-scrape empty mbasic ${tag}`);
    return { ok: false, reason: 'empty' };
  }
  log.info?.(`fb-scrape ok mbasic ${tag} (${images.length} img, ${text.length} chars)`);
  return { ok: true, text, images, source: 'mbasic' };
}

// Le plugin d'embed renvoie le texte du post dans un bloc <div data-testid="post_message"> ou
// <div class="userContent">. On prend les blocs <p> qui restent après avoir enlevé le chrome FB.
export function extractEmbedText(html) {
  // On vire d'abord tout ce qui n'est pas intéressant (scripts, styles, navigation).
  const cleaned = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '');
  // Les blocs intéressants ont souvent data-testid="post_message" ou class="userContent".
  const marked = /<div[^>]+(?:data-testid=["']post_message["']|class=["'][^"']*userContent[^"']*["'])[^>]*>([\s\S]*?)<\/div>/i.exec(cleaned);
  if (marked) return stripTags(marked[1]).slice(0, 4000);
  // Sinon on prend le plus long <p> ou <div> raisonnable.
  return extractMbasicText(cleaned);
}

// Le plugin d'embed inclut les photos du post dans des <img src="scontent..."> ou dans des
// background-image: url(...). On récupère tout ce qui ressemble à une photo d'embed.
export function extractEmbedImages(html) {
  const found = new Set();
  const re = /<img[^>]+src=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html)) && found.size < MAX_IMAGES * 2) {
    const src = decodeEntities(m[1]);
    if (!/(scontent|fbcdn)\.[a-z0-9.-]+\//i.test(src)) continue;
    if (/\.(gif|svg)(\?|$)/i.test(src)) continue;
    // L'embed inclut souvent une miniature d'avatar très petite : on ne peut pas la distinguer
    // sur l'URL seule, donc on garde tout et on laisse l'admin supprimer à la main.
    found.add(src);
  }
  // On regarde aussi les background-image inline pour les posts qui utilisent ça.
  const re2 = /background-image:\s*url\(["']?(https:[^"')\s]+)/gi;
  while ((m = re2.exec(html)) && found.size < MAX_IMAGES * 2) {
    const src = decodeEntities(m[1]);
    if (/(scontent|fbcdn)\.[a-z0-9.-]+\//i.test(src) && !/\.(gif|svg)(\?|$)/i.test(src)) found.add(src);
  }
  return [...found].slice(0, MAX_IMAGES);
}

// Empreinte lisible d'une URL FB pour les logs : host + 1er segment, sans paramètres.
function urlTag(url) {
  try { const u = new URL(url); return `${u.hostname}${u.pathname.split('/').slice(0, 3).join('/')}`; }
  catch { return 'bad-url'; }
}
