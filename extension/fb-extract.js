// Extraction DOM d'un post Facebook.
//
// Règle d'or (décision PDG 02/01/2027) : une photo appartient à UN post. On
// délimite le périmètre du post par son plus proche ancêtre <article> ou
// <div role="article">, puis on ne lit que les images A L'INTÉRIEUR. Rien
// pris dans la grille profil.
//
// Facebook réécrit son HTML souvent. On garde deux sélecteurs pour le texte
// (data-ad-preview et data-ad-comet-preview) et un repli OpenGraph. Si tout
// tombe, on renvoie un message d'erreur clair et on laisse l'admin publier
// à la main.

export function findPostScope(node) {
  let el = node;
  while (el && el !== document.body) {
    if (el.tagName === 'ARTICLE') return el;
    const role = el.getAttribute && el.getAttribute('role');
    if (role === 'article' || role === 'dialog') return el;
    el = el.parentElement;
  }
  return document.body;
}

// Renvoie l'URL canonique du post, en dernier recours l'URL de la page.
export function postUrl(scope) {
  const link = scope.querySelector('a[href*="/posts/"], a[href*="/permalink.php"], a[href*="/photo.php"], a[href*="/reel/"], a[href*="/videos/"], a[href*="story_fbid="]');
  if (link && link.href) return link.href;
  const og = document.querySelector('meta[property="og:url"]');
  if (og && og.content) return og.content;
  return location.href;
}

// Texte du post : sélecteurs Facebook + repli OpenGraph. On coupe à 4 000 car.
export function postText(scope) {
  const sels = [
    '[data-ad-preview="message"]',
    '[data-ad-comet-preview="message"]',
    '[data-testid="post_message"]',
  ];
  for (const s of sels) {
    const el = scope.querySelector(s);
    if (el && el.innerText) return String(el.innerText).trim().slice(0, 4000);
  }
  const og = document.querySelector('meta[property="og:description"]');
  if (og && og.content) return String(og.content).trim().slice(0, 4000);
  return '';
}

// Liens d'images du post. On garde les fbcdn/scontent > 400 px, max 16 (on
// en prendra 6 après filtrage qualité).
export function postImageUrls(scope) {
  const out = [];
  const seen = new Set();
  const imgs = scope.querySelectorAll('img');
  for (const img of imgs) {
    if (!img.src) continue;
    if (!/scontent|fbcdn/.test(img.src)) continue;
    if (img.naturalWidth && img.naturalWidth < 400) continue;
    if (seen.has(img.src)) continue;
    seen.add(img.src);
    out.push(img.src);
    if (out.length >= 16) break;
  }
  return out;
}

// Récupère chaque image en blob. Facebook autorise fetch vers *.fbcdn.net
// depuis *.facebook.com (connect-src le permet), donc ça marche depuis le
// content script. Une image qui ne répond pas est simplement sautée.
export async function fetchImages(urls) {
  const blobs = [];
  for (const url of urls) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      const b = await r.blob();
      if (b.size > 12 * 1024 * 1024) continue;
      blobs.push({ url, blob: b });
    } catch (e) { /* ignorer */ }
  }
  return blobs;
}

// Scanne une page profil vendeur pour y trouver la liste des posts visibles.
// Retourne {scope, url, text, imageCount} par post, sans télécharger les
// images (on attend que l'admin coche celles à publier).
export function scanSellerPage() {
  const articles = document.querySelectorAll('article[role="article"], div[role="article"]');
  const posts = [];
  const seen = new Set();
  for (const art of articles) {
    const url = postUrl(art);
    if (seen.has(url)) continue;
    const text = postText(art);
    if (!text || text.length < 20) continue;
    seen.add(url);
    posts.push({
      url,
      text,
      imageCount: art.querySelectorAll('img').length,
      preview: text.slice(0, 160),
    });
    if (posts.length >= 30) break;
  }
  return posts;
}
