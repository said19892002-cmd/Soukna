// Content script injecté sur *.facebook.com.
//
// Il fait deux choses :
//
// 1. Pose un petit bouton rouge « S » en haut à droite de chaque post Facebook
//    (<article role="article">). Au clic : lit le texte, les photos, applique
//    les règles photos (doublon, noire, titre), encode en JPEG 900 px, et
//    POST vers /extension/repost de Swikna. Ouvre ensuite l'onglet brouillon.
//
// 2. Écoute les messages du background.js pour deux besoins :
//    - "scan_sellers": lit tous les posts visibles et renvoie la liste.
//    - "fetch_post" : relit un post précis par son URL pour la surveillance.

const SWIK_BTN_ID = 'swikna-btn';
const SWIK_BTN_CLASS = 'swikna-repost-btn';

// Chrome MV3 content script ne supporte pas les import statiques. On inline
// les modules photo-rules et fb-extract via chrome.runtime.getURL + import().
let modules = null;
async function loadModules() {
  if (modules) return modules;
  const [photoRules, fbExtract] = await Promise.all([
    import(chrome.runtime.getURL('photo-rules.js')),
    import(chrome.runtime.getURL('fb-extract.js')),
  ]);
  modules = { photoRules, fbExtract };
  return modules;
}

function postScope(el) {
  let cur = el;
  while (cur && cur !== document.body) {
    if (cur.tagName === 'ARTICLE') return cur;
    const role = cur.getAttribute && cur.getAttribute('role');
    if (role === 'article') return cur;
    cur = cur.parentElement;
  }
  return null;
}

function addButton(article) {
  if (!article || article.querySelector('.' + SWIK_BTN_CLASS)) return;
  if (getComputedStyle(article).position === 'static') article.style.position = 'relative';
  const btn = document.createElement('button');
  btn.className = SWIK_BTN_CLASS;
  btn.type = 'button';
  btn.title = 'Reprendre ce post sur Swikna';
  btn.innerHTML = '<span aria-hidden="true">S</span><span class="swik-lbl">Swikna</span>';
  btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onButtonClick(article, btn); }, true);
  article.appendChild(btn);
}

function scanDom() {
  const articles = document.querySelectorAll('article[role="article"], div[role="article"]');
  for (const a of articles) addButton(a);
}

const observer = new MutationObserver((mutations) => {
  let hit = false;
  for (const m of mutations) if (m.addedNodes && m.addedNodes.length) { hit = true; break; }
  if (hit) scanDom();
});
observer.observe(document.body, { childList: true, subtree: true });
scanDom();

async function onButtonClick(article, btn) {
  const { photoRules, fbExtract } = await loadModules();
  btn.classList.add('is-loading'); btn.disabled = true;
  btn.querySelector('.swik-lbl').textContent = 'Lecture...';
  try {
    const url = fbExtract.postUrl(article);
    const text = fbExtract.postText(article);
    if (!text) throw new Error('Texte introuvable dans ce post.');
    btn.querySelector('.swik-lbl').textContent = 'Photos...';
    const urls = fbExtract.postImageUrls(article);
    const rawBlobs = await fbExtract.fetchImages(urls);
    const candidates = [];
    for (const { url: u, blob } of rawBlobs) {
      let bitmap;
      try { bitmap = await createImageBitmap(blob); } catch { continue; }
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      const imageData = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      candidates.push({ url: u, bitmap, imageData });
    }
    const { kept, dropped } = photoRules.filterPhotos(candidates);
    btn.querySelector('.swik-lbl').textContent = 'Encode ' + kept.length + '...';
    const images = [];
    for (const k of kept) images.push(await photoRules.resizeToDataURL(k.bitmap));

    btn.querySelector('.swik-lbl').textContent = 'Envoi...';
    const resp = await chrome.runtime.sendMessage({
      type: 'post_repost',
      payload: { url, text, images, source: 'button', droppedCount: dropped.length },
    });
    if (!resp || !resp.ok) throw new Error((resp && resp.error) || 'Erreur serveur');
    btn.querySelector('.swik-lbl').textContent = '✓ Reprise #' + resp.draft_id;
    btn.classList.remove('is-loading'); btn.classList.add('is-ok');
    setTimeout(() => window.open(resp.redirect, '_blank'), 200);
  } catch (err) {
    btn.querySelector('.swik-lbl').textContent = 'Erreur';
    btn.classList.remove('is-loading'); btn.classList.add('is-err');
    console.warn('[Swikna]', err);
    alert('Swikna : ' + err.message);
  } finally {
    setTimeout(() => {
      btn.disabled = false;
      btn.classList.remove('is-ok', 'is-err');
      btn.querySelector('.swik-lbl').textContent = 'Swikna';
    }, 3500);
  }
}

// Échange avec le background.js pour Mode 2 (scan de page) et Mode 3
// (vérification d'un post précis pendant la surveillance).
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      const { fbExtract } = await loadModules();
      if (msg?.type === 'scan_sellers') {
        sendResponse({ ok: true, posts: fbExtract.scanSellerPage() });
      } else if (msg?.type === 'read_current_post') {
        const root = document.body;
        const art = root.querySelector('article[role="article"], div[role="article"]') || root;
        sendResponse({ ok: true, url: fbExtract.postUrl(art), text: fbExtract.postText(art), images: fbExtract.postImageUrls(art) });
      } else if (msg?.type === 'encode_current_post') {
        const { photoRules } = await loadModules();
        const root = document.body;
        const art = root.querySelector('article[role="article"], div[role="article"]') || root;
        const url = fbExtract.postUrl(art);
        const text = fbExtract.postText(art);
        const urls = fbExtract.postImageUrls(art);
        const rawBlobs = await fbExtract.fetchImages(urls);
        const candidates = [];
        for (const { url: u, blob } of rawBlobs) {
          let bitmap;
          try { bitmap = await createImageBitmap(blob); } catch { continue; }
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(bitmap, 0, 0);
          candidates.push({ url: u, bitmap, imageData: ctx.getImageData(0, 0, bitmap.width, bitmap.height) });
        }
        const { kept, dropped } = photoRules.filterPhotos(candidates);
        const images = [];
        for (const k of kept) images.push(await photoRules.resizeToDataURL(k.bitmap));
        sendResponse({ ok: true, payload: { url, text, images, droppedCount: dropped.length } });
      } else {
        sendResponse({ ok: false, error: 'unknown_type' });
      }
    } catch (e) {
      sendResponse({ ok: false, error: e.message });
    }
  })();
  return true; // réponse async
});
