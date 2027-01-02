// Service worker de l'extension.
//
// Trois responsabilités :
//
// 1. Router les messages du content script vers le serveur Swikna.
//    Le content script ne connaît pas l'origine Swikna ni le jeton admin :
//    c'est ici qu'on recolle les deux avant d'envoyer.
//
// 2. Gérer le Mode 2 (scan de page vendeur). On ouvre un onglet caché sur
//    la page FB, on demande au content script d'énumérer les posts, puis on
//    renvoie la liste au popup.
//
// 3. Gérer le Mode 3 (surveillance automatique). Une alarme toutes les 12h
//    réveille le service worker, il relit chaque page surveillée, repère
//    les nouveautés et publie selon les règles. Un récap est envoyé au
//    serveur pour apparaître dans /admin/reprises/extension.

const ORIGIN_DEFAULT = 'https://swikna.com';
const WATCH_ALARM = 'swikna-watch-12h';

function getSettings() {
  return new Promise((r) => chrome.storage.local.get({
    origin: ORIGIN_DEFAULT,
    token: '',
    watched: [],           // [{url, name, enabled, lastCheckedAt, lastSeenUrls}]
    autoPublish: true,
    lastRecapAt: 0,
  }, r));
}
function saveSettings(patch) {
  return new Promise((r) => chrome.storage.local.set(patch, r));
}

async function postJson(path, body) {
  const s = await getSettings();
  if (!s.token) throw new Error('Jeton admin absent. Ouvre les réglages.');
  const url = s.origin.replace(/\/+$/, '') + path;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: s.token, ...body }),
  });
  if (!res.ok) {
    let j = null; try { j = await res.json(); } catch {}
    throw new Error((j && j.error) || ('HTTP ' + res.status));
  }
  const out = await res.json();
  // Toutes les redirections retour sont sur l'origine /admin...
  if (out.redirect && !out.redirect.startsWith('http')) out.redirect = s.origin.replace(/\/+$/, '') + out.redirect;
  return out;
}

// ─── Messages du content script et du popup ─────────────────────────────────

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg?.type === 'post_repost') {
        const out = await postJson('/extension/repost', msg.payload);
        sendResponse({ ok: true, ...out });
      } else if (msg?.type === 'scan_page') {
        const posts = await scanPage(msg.pageUrl);
        sendResponse({ ok: true, posts });
      } else if (msg?.type === 'publish_selected') {
        const out = await publishSelected(msg.pageUrl, msg.selected);
        sendResponse({ ok: true, ...out });
      } else if (msg?.type === 'run_watch_now') {
        const out = await runWatchCycle({ reason: 'manual' });
        sendResponse({ ok: true, ...out });
      } else if (msg?.type === 'set_token') {
        await saveSettings({ token: String(msg.token || ''), origin: String(msg.origin || ORIGIN_DEFAULT) });
        sendResponse({ ok: true });
      } else if (msg?.type === 'get_settings') {
        sendResponse({ ok: true, settings: await getSettings() });
      } else if (msg?.type === 'set_watched') {
        await saveSettings({ watched: Array.isArray(msg.watched) ? msg.watched : [] });
        await ensureAlarm();
        sendResponse({ ok: true });
      } else if (msg?.type === 'set_auto_publish') {
        await saveSettings({ autoPublish: !!msg.value });
        sendResponse({ ok: true });
      } else {
        sendResponse({ ok: false, error: 'unknown_type' });
      }
    } catch (e) {
      sendResponse({ ok: false, error: e.message });
    }
  })();
  return true;
});

// ─── Mode 2 : scan d'une page vendeur ──────────────────────────────────────

// Ouvre l'URL demandée dans un onglet inactif, attend que le DOM se pose,
// interroge le content script pour obtenir la liste des posts, puis ferme
// l'onglet. Renvoie la liste, marque les URLs déjà reprises.
async function scanPage(pageUrl) {
  if (!/^https:\/\/([a-z0-9.-]+\.)?facebook\.com\//i.test(pageUrl)) throw new Error('URL non Facebook');
  const tab = await chrome.tabs.create({ url: pageUrl, active: false });
  try {
    await waitForLoad(tab.id);
    // Petite pause pour que le JS de FB peuple les articles.
    await sleep(2500);
    const resp = await chrome.tabs.sendMessage(tab.id, { type: 'scan_sellers' });
    if (!resp?.ok) throw new Error(resp?.error || 'Scan échoué');
    const urls = resp.posts.map((p) => p.url);
    const already = await postJson('/extension/known-urls', { urls });
    const knownSet = new Set(already.known || []);
    return resp.posts.map((p) => ({ ...p, alreadyReposted: knownSet.has(p.url) }));
  } finally {
    chrome.tabs.remove(tab.id).catch(() => {});
  }
}

// Mode 2 suite : pour chaque post sélectionné, on rouvre un onglet caché sur
// l'URL du post, on lit le texte+photos comme le bouton Mode 1, et on envoie
// /extension/repost. On boucle en série (1 à la fois) pour ne pas noyer FB.
async function publishSelected(pageUrl, selectedUrls) {
  const results = [];
  for (const url of selectedUrls.slice(0, 20)) {
    try {
      const out = await scrapeOne(url, 'scan');
      results.push({ url, ok: true, draft_id: out.draft_id });
    } catch (e) {
      results.push({ url, ok: false, error: e.message });
    }
  }
  return { results };
}

async function scrapeOne(postUrl, source) {
  const tab = await chrome.tabs.create({ url: postUrl, active: false });
  try {
    await waitForLoad(tab.id);
    await sleep(3500);
    // On demande au content script de lire le post courant et d'encoder les
    // photos dans la page (il a accès à createImageBitmap). Ici on ne fait
    // que le POST au serveur avec ce qu'il nous renvoie.
    const resp = await chrome.tabs.sendMessage(tab.id, { type: 'encode_current_post' }).catch(() => null);
    if (resp && resp.ok && resp.payload) {
      return await postJson('/extension/repost', { ...resp.payload, source });
    }
    // Repli : on envoie juste texte+urls, le serveur fera de son mieux.
    const r2 = await chrome.tabs.sendMessage(tab.id, { type: 'read_current_post' }).catch(() => null);
    if (r2 && r2.ok) {
      return await postJson('/extension/repost-urls', {
        url: r2.url, text: r2.text, image_urls: r2.images, source,
      });
    }
    throw new Error('Content script muet');
  } finally {
    chrome.tabs.remove(tab.id).catch(() => {});
  }
}

// ─── Mode 3 : surveillance automatique toutes les 12h ───────────────────────

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === WATCH_ALARM) runWatchCycle({ reason: 'alarm' }).catch((e) => console.warn('[Swikna] watch', e));
});
chrome.runtime.onInstalled.addListener(() => { ensureAlarm().catch(() => {}); });
chrome.runtime.onStartup.addListener(() => { ensureAlarm().catch(() => {}); });

async function ensureAlarm() {
  const s = await getSettings();
  if (s.watched.some((w) => w.enabled)) {
    await chrome.alarms.create(WATCH_ALARM, { periodInMinutes: 12 * 60, delayInMinutes: 5 });
  } else {
    await chrome.alarms.clear(WATCH_ALARM);
  }
}

async function runWatchCycle({ reason }) {
  const s = await getSettings();
  const report = { reason, at: Date.now(), pages: [] };
  for (const page of s.watched) {
    if (!page.enabled) continue;
    try {
      const posts = await scanPage(page.url);
      const seen = new Set(page.lastSeenUrls || []);
      const fresh = posts.filter((p) => !p.alreadyReposted && !seen.has(p.url));
      const published = [];
      if (s.autoPublish) {
        for (const p of fresh.slice(0, 5)) {
          try {
            const r = await scrapeOne(p.url, 'watch');
            if (r && r.draft_id) published.push({ url: p.url, draft_id: r.draft_id });
          } catch (e) { /* silencieux, on réessaiera dans 12h */ }
        }
      }
      page.lastSeenUrls = posts.map((p) => p.url).slice(0, 80);
      page.lastCheckedAt = Date.now();
      report.pages.push({ name: page.name || page.url, fresh: fresh.length, published });
    } catch (e) {
      report.pages.push({ name: page.name || page.url, error: e.message });
    }
  }
  await saveSettings({ watched: s.watched, lastRecapAt: Date.now() });
  try { await postJson('/extension/watch-report', { report }); } catch (e) { /* silencieux */ }
  return report;
}

// ─── Utilitaires ──────────────────────────────────────────────────────────

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function waitForLoad(tabId) {
  return new Promise((resolve) => {
    const listener = (id, info) => {
      if (id === tabId && info.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
    setTimeout(() => { chrome.tabs.onUpdated.removeListener(listener); resolve(); }, 15000);
  });
}
