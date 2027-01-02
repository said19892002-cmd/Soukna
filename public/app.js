import { STRINGS } from './i18n.js';
import { normalizeMobile } from './phone.js';

// ---------- Outils ----------
const $ = (s, r = document) => r.querySelector(s);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
class Raw { constructor(s) { this.s = s; } }
const raw = (s) => new Raw(s);
// Gabarit HTML qui échappe automatiquement tout contenu (protection contre l'injection de code).
const html = (strs, ...vals) => raw(strs.reduce((out, s, i) => {
  if (i === 0) return s;
  const v = vals[i - 1];
  const part = Array.isArray(v) ? v.map((x) => (x instanceof Raw ? x.s : esc(x))).join('') : v instanceof Raw ? v.s : esc(v);
  return out + part + s;
}, ''));
const mount = (el, tpl) => { el.innerHTML = tpl.s; };

// Visage de Rjab : un portrait tiré au hasard à chaque visite (jamais deux fois de suite le même).
const RJAB_FACES = 12;
const RJAB_IMG = (() => {
  let last = 0;
  try { last = Number(localStorage.rjabFace) || 0; } catch {}
  let n = 1 + Math.floor(Math.random() * RJAB_FACES);
  if (n === last) n = (n % RJAB_FACES) + 1;
  try { localStorage.rjabFace = n; } catch {}
  return `/icons/rjab-${n}.webp`;
})();

const state = { user: null, meta: null, lang: localStorage.lang || (/^ar/.test(navigator.language) ? 'ar' : /^en/.test(navigator.language) ? 'en' : 'fr'), unread: 0 };
const t = (k) => STRINGS[state.lang][k] ?? STRINGS.fr[k] ?? k;
const catName = (id) => state.meta.categories.find((c) => c.id === id)?.[state.lang] || '';
const govName = (id) => state.meta.governorates.find((g) => g.id === id)?.[state.lang] || '';
// Sous-catégories et caractéristiques (définies côté serveur dans src/taxonomy.js)
const subsOf = (cat) => state.meta.subcategories?.[cat] || [];
const subName = (cat, sub) => String(sub || '').split(',').map((x) => subsOf(cat).find((s) => s.id === x)?.[state.lang]).filter(Boolean).join(' / ');
const fieldsOf = (cat, sub) => { const m = new Map(); for (const x of String(sub || '').split(',')) for (const f of subsOf(cat).find((s) => s.id === x)?.fields || []) if (!m.has(f.id)) m.set(f.id, f); return [...m.values()]; };
// Modèles proposés pour un champ « Modèle » selon la marque choisie (voitures, téléphones, PC ; pièces auto → modèles de voitures).
const modelList = (sub, x, vals) => {
  if (!x.models) return null;
  const brand = vals[typeof x.models === 'string' ? x.models : 'brand'];
  return state.meta.models?.[x.id === 'formodel' ? 'cars' : sub]?.[brand] || null;
};
// État de l'objet (neuf, comme neuf…) : filtre commun, sauf là où ça n'a pas de sens.
const CONDITIONS = ['new', 'likenew', 'good', 'repair'];
const hasCondition = (cat) => !['realestate', 'jobs'].includes(cat);
const optName = (f, v) => f.options?.find((o) => o.id === String(v))?.[state.lang] || v;
const numFmt = (n) => Number(n).toLocaleString('fr-FR').replace(/\s/g, ' ');
function attrValue(f, v) {
  if (v == null || v === '') return '';
  if (f.type === 'select') return optName(f, v);
  if (f.type === 'multi') return (Array.isArray(v) ? v : String(v).split(',')).map((x) => optName(f, x)).join(', ');
  if (f.type === 'number') return f.id === 'year' ? String(v) : numFmt(v) + (f.unit ? (f.unit === '"' ? '"' : ' ' + f.unit) : '');
  return String(v);
}
const attrSummary = (l) => fieldsOf(l.category, l.subcategory).filter((f) => f.card && l.attrs?.[f.id] != null).slice(0, 3).map((f) => attrValue(f, l.attrs[f.id])).join(' · ');
// Libellés des filtres actifs (« Diesel · 2015 et + · ≤ 150 000 km »)
function attrFilterLabels(cat, sub, p) {
  const out = [];
  for (const f of fieldsOf(cat, sub)) {
    if (f.type === 'number') {
      const lo = p[f.id + '_min'], hi = p[f.id + '_max'];
      if (lo && hi && lo === hi) out.push(attrValue(f, lo));
      else { if (lo) out.push((f.id === 'year' ? lo + ' ' + t('andMore') : '≥ ' + attrValue(f, lo))); if (hi) out.push((f.id === 'year' ? t('until') + ' ' + hi : '≤ ' + attrValue(f, hi))); }
    } else if (p[f.id]) out.push(attrValue(f, p[f.id]));
  }
  return out;
}
// Les isolants \u2066…\u2069 gardent « 32 500 » dans le bon ordre, même en arabe.
const fmtPrice = (p) => (p == null ? t('priceFree') : '\u2066' + Number(p).toLocaleString('fr-FR').replace(/\s/g, ' ') + '\u2069 ' + t('dt'));
const photo = (id, size = 'full') => `/api/photos/${Number(id)}/${size}`;
const LOCALE = () => ({ ar: 'ar-TN', en: 'en-GB' })[state.lang] || 'fr-FR';
const fmtDate = (d) => new Date(d).toLocaleDateString(LOCALE(), { month: 'long', year: 'numeric' });
const fmtTime = (d) => new Date(d).toLocaleTimeString(LOCALE(), { hour: '2-digit', minute: '2-digit' });

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600);
}

async function api(path, opts = {}) {
  const init = { method: opts.method || 'GET', headers: {}, credentials: 'same-origin' };
  if (opts.body instanceof FormData) init.body = opts.body;
  else if (opts.body !== undefined) { init.body = JSON.stringify(opts.body); init.headers['Content-Type'] = 'application/json'; }
  let res;
  try { res = await fetch('/api' + path, init); } catch { toast(t('offline')); throw new Error('offline'); }
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : {};
  if (!res.ok) { const e = new Error(data.error || 'http_' + res.status); e.status = res.status; e.code = data.error; e.data = data; throw e; }
  return data;
}

const ICON = {
  home: '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  heart: '<path d="M12 21s-7.5-4.6-9.5-9.3C1.1 8.3 3.3 4.5 7 4.5c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.7 0 5.9 3.8 4.5 7.2C19.5 16.4 12 21 12 21z"/>',
  share: '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
};
const icon = (n, cls = '') => raw(`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`);

function applyLang() {
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
}

// ---------- Navigation ----------
const routes = [];
const route = (re, fn) => routes.push([re, fn]);
let cleanup = null;
// Lien d'invitation de la bêta (…/?ref=12) : on retient qui a invité, jusqu'à l'inscription.
if (/^\d+$/.test(new URLSearchParams(location.search).get('ref') || '')) localStorage.ref = new URLSearchParams(location.search).get('ref');
const shareUrl = (path) => location.origin + path + (state.user?.id ? '?ref=' + state.user.id : '');
// Pages « /annonces/voitures/sfax » (lues par Google) = la recherche correspondante.
const slug = (x) => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function seoParams(what, where) {
  const p = new URLSearchParams();
  const c = state.meta.categories.find((x) => slug(x.fr) === what);
  if (c) p.set('category', c.id);
  else for (const [cat, subs] of Object.entries(state.meta.subcategories)) { const x = subs.find((y) => slug(y.fr) === what); if (x) { p.set('category', cat); p.set('sub', x.id); } }
  const g = where && state.meta.governorates.find((x) => slug(x.fr) === where);
  if (g) p.set('governorate', g.id);
  return p;
}
// Comptage anonyme des passages. Pas de pistage : un numéro au hasard dans un cookie
// 30 j, le chemin de la page, la langue et mobile/PC. Pages /admin exclues.
// Le serveur refuse tout ce qui ressemble à /admin, /api, /bookmarklet.
function rjabVisitId() {
  try {
    const key = 'swv'; let v = localStorage.getItem(key);
    if (!v || !/^[a-f0-9]{16}$/.test(v)) {
      const b = new Uint8Array(8); crypto.getRandomValues(b);
      v = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(key, v);
    }
    return v;
  } catch { return ''; }
}
let lastTracked = '';
function trackVisit(path) {
  if (path.startsWith('/admin')) return;
  if (path === lastTracked) return;
  lastTracked = path;
  const vid = rjabVisitId(); if (!vid) return;
  const lang = document.documentElement.lang || 'fr';
  const mobile = window.innerWidth < 900;
  const body = JSON.stringify({ vid, path, lang, mobile });
  // sendBeacon survit à la fermeture d'onglet ; fallback fetch keepalive.
  try {
    if (navigator.sendBeacon) navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' }));
    else fetch('/api/track', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {});
  } catch { /* silencieux : le compteur ne doit jamais casser le site */ }
}
async function render() {
  if (cleanup) { cleanup(); cleanup = null; }
  const path = location.pathname;
  const params = new URLSearchParams(location.search);
  const app = $('#app');
  trackVisit(path);
  renderTabs(path);
  renderRjabFab(path);
  for (const [re, fn] of routes) {
    const m = path.match(re);
    if (m) {
      try { cleanup = (await fn(app, m, params)) || null; }
      catch (e) { if (e.status === 404) mount(app, html`<div class="page center"><h1>404</h1></div>`); else if (e.message !== 'offline') { console.error(e); toast(t('errorGeneric')); } }
      return;
    }
  }
  history.replaceState(null, '', '/'); render();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-back]'); if (!b) return;
  if (b.dataset.back) go(b.dataset.back); else if (history.length > 1) history.back(); else go('/');
});
window.addEventListener('popstate', () => render());
const go = (h) => { history.pushState(null, '', h); window.scrollTo(0, 0); render(); };
// Liens internes : navigation sans recharger la page.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="/"]');
  if (!a || a.hasAttribute('download') || a.target || e.metaKey || e.ctrlKey || a.getAttribute('href').startsWith('/api/')) return;
  e.preventDefault(); go(a.getAttribute('href'));
});
// Anciens liens en #/… (déjà partagés) : on les convertit.
if (location.hash.startsWith('/')) history.replaceState(null, '', location.hash.slice(1).replace(/^\/l\//, '/annonce/'));

function renderTabs(path) {
  const tabs = [['/', 'home', t('home')], ['/search', 'search', t('search')], ['/sell', 'plus', t('sell')], ['/messages', 'chat', t('messages')], ['/me', 'user', t('me')]];
  const cats = state.meta?.categories || [];
  mount($('#foot'), /^\/(decouvrir|c\/)/.test(path) ? html`` : html`<div class="f-in">
    <div><a href="/" class="tb-brand f-brand">Swik<span>na</span></a><p>${t('footTag')}</p></div>
    <div><b>${t('footCats')}</b>${cats.map((c) => html`<a href="/search?category=${c.id}">${c[state.lang]}</a>`)}</div>
    <div><b>${t('footHelp')}</b><a href="/aide">${t('helpTitle')}</a><a href="/sell">${t('sell')}</a><a href="/me">${t('me')}</a><a href="/legal/cgu">${t('terms')}</a><a href="/legal/privacy">${t('privacy')}</a><a href="mailto:contact@swikna.com" class="f-mail">✉️ contact@swikna.com</a></div>
    <div><b>${t('footLang')}</b>${[['fr', 'Français'], ['ar', 'العربية'], ['en', 'English']].map(([v, n]) => html`<button type="button" class="linkbtn f-lang ${state.lang === v ? 'on' : ''}" data-flang="${v}">${n}</button>`)}<p class="mut">© ${new Date().getFullYear()} Swikna</p></div></div>`);
  $('#foot').querySelectorAll('[data-flang]').forEach((b) => b.onclick = () => { state.lang = localStorage.lang = b.dataset.flang; applyLang(); if (state.user) api('/me', { method: 'PATCH', body: { lang: state.lang } }).catch(() => {}); render(); });
  mount($('#tabbar'), html`<div class="tb-row"><a href="/" class="tb-brand" aria-label="Swikna">Swik<b>na</b></a>
    <form class="tb-search" role="search" id="tbs">${icon('search')}<input name="q" type="search" placeholder="${t('searchPh')}" aria-label="${t('search')}" value="${path === '/search' ? new URLSearchParams(location.search).get('q') || '' : ''}"><button>${t('search')}</button></form>${tabs.map(([p, ic, label]) => html`<a href="${p}" class="${p === '/sell' ? 'sell ' : ''}${(p === '/' ? path === '/' : path.startsWith(p)) ? 'on' : ''}">
    ${p === '/sell' ? html`<span class="plus">${icon(ic)}</span>` : icon(ic)}<span>${label}</span>
    ${p === '/messages' && state.unread ? html`<span class="badge">${state.unread}</span>` : ''}</a>`)}</div>
    <div class="tb-cats">${cats.map((c) => html`<a href="/search?category=${c.id}" class="${new URLSearchParams(location.search).get('category') === c.id ? 'on' : ''}">${c[state.lang]}</a>`)}</div>`);
  $('#tbs').onsubmit = (e) => { e.preventDefault(); const q = e.target.q.value.trim(); go('/search' + (q ? '?q=' + encodeURIComponent(q) : '')); };
}

function needLogin(app, back) {
  mount(app, html`<div class="page center"><h1>${t('loginToContinue')}</h1><a class="btn" href="/login?next=${encodeURIComponent(back)}">${t('loginBtn')}</a></div>`);
}


// ---------- Accueil (façon grands sites d'annonces) ----------
const CAT_ICON = {
  phones: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  vehicles: '<path d="M5 16l1.5-5A2 2 0 0 1 8.4 9.5h7.2a2 2 0 0 1 1.9 1.5L19 16"/><rect x="3" y="16" width="18" height="4" rx="1"/><circle cx="7" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/>',
  realestate: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  home: '<path d="M4 12V9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3"/><path d="M2 12h20v5H2z"/><path d="M4 17v2M20 17v2"/>',
  fashion: '<path d="M8 3l4 2 4-2 4 4-3 3v11H7V10L4 7z"/>',
  jobs: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  leisure: '<circle cx="12" cy="12" r="9"/><path d="M12 3a15 15 0 0 1 0 18M3 12h18"/>',
  other: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
};
const catIcon = (id) => raw(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CAT_ICON[id]}</svg>`);

const recentSearches = () => { try { return JSON.parse(localStorage.recent || '[]'); } catch { return []; } };
function saveRecent(qs) {
  if (!qs) return;
  localStorage.recent = JSON.stringify([qs, ...recentSearches().filter((x) => x !== qs)].slice(0, 6));
}
function recentLabel(qs) {
  const p = new URLSearchParams(qs);
  return [p.get('q'), p.get('sub') ? subName(p.get('category'), p.get('sub')) : p.get('category') && catName(p.get('category')), p.get('governorate') && govName(p.get('governorate'))].filter(Boolean).join(' · ') || t('search');
}

const rowTpl = (title, more, listings) => listings.length ? html`<section class="hsec"><div class="hsec-h"><h2>${title}</h2>${more ? html`<a href="${more}">${t('seeAll')}</a>` : ''}</div>
  <div class="hrow">${listings.map((l) => cardTpl(l))}</div></section>` : html``;

route(/^\/$/, async (app) => {
  const gov = state.user?.governorate;
  const recents = recentSearches();
  mount(app, html`<div class="page home">
    <div class="home-head"><a class="brand" href="/">Swik<b>na</b></a><div class="hero-txt"><h1>${t('heroTitle')}</h1><p>${t('heroSub')}</p></div>
      <div class="hh-right"><select class="langsel" id="langsel" aria-label="${t('language')}">${[['fr', 'FR'], ['ar', 'ع'], ['en', 'EN']].map(([v, l]) => html`<option value="${v}" ${raw(state.lang === v ? 'selected' : '')}>${l}</option>`)}</select>
      <a class="disc" href="/decouvrir">${raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>')} ${t('discoverMode')}</a></div></div>
    <div class="hsearch-wrap"><form id="hs" class="hsearch" role="search">${icon('search')}<input name="q" type="search" autocomplete="off" placeholder="${t('searchPh')}" enterkeyhint="search" aria-label="${t('search')}">
      <button type="button" class="hfilter" id="hfilter" aria-label="${t('filters')}">${icon('sliders')}</button></form></div>
    <div class="cats" id="cats">${state.meta.categories.map((c) => html`<a href="/search?category=${c.id}"><span>${catIcon(c.id)}</span>${c[state.lang]}</a>`)}</div>
    ${recents.length ? html`<section class="hsec"><div class="hsec-h"><h2>${t('recentSearches')}</h2></div>
      <div class="chips">${recents.map((r) => html`<a class="chip" href="/search?${r}">${icon('search')} ${recentLabel(r)}</a>`)}</div></section>` : ''}
    <div id="h-perso"></div><div id="h-near"></div>
    <a class="sellcta" href="/sell"><b>${t('sellCtaTitle')}</b><span>${t('sellCtaText')}</span></a>
    <section class="hsec"><div class="hsec-h"><h2>${t('latest')}</h2></div><div class="grid" id="h-latest">${skelCards(6)}</div><div id="h-more"></div></section>
    <nav class="popular" aria-label="${t('popular')}"><b>${t('popular')}</b><br>${(() => {
      const subs = Object.entries(state.meta.subcategories).flatMap(([c, l]) => l.map((x) => ({ c, ...x }))).filter((x) => ['cars', 'apartments', 'smartphones', 'motos', 'houses', 'computers'].includes(x.id));
      const govs = state.meta.governorates.filter((g) => ['tunis', 'sfax', 'sousse'].includes(g.id));
      return subs.flatMap((x) => govs.map((g) => html`<a href="/annonces/${slug(x.fr)}/${slug(g.fr)}">${x[state.lang]} · ${g[state.lang]}</a>`));
    })()}</nav>
  </div>`);
  // Les icônes s'affichent tout de suite, puis sont remplacées par de vraies photos tendance.
  api('/categories').then(({ categories }) => {
    const el = $('#cats'); if (!el) return;
    mount(el, html`${categories.map((c) => html`<a href="/search?category=${c.id}" class="${c.photo ? 'ph' : ''}">
      <span>${c.photo ? html`<img src="${photo(c.photo, 'thumb')}" alt="" width="480" height="640" loading="lazy" decoding="async">` : catIcon(c.id)}</span>${catName(c.id)}</a>`)}`);
  }).catch(() => {});
  $('#hs').onsubmit = (e) => { e.preventDefault(); const v = e.target.q.value.trim(); go('/search' + (v ? '?q=' + encodeURIComponent(v) : '')); };
  attachSuggest($('#hs').q);
  $('#langsel').onchange = async (e) => { state.lang = localStorage.lang = e.target.value; applyLang(); if (state.user) api('/me', { method: 'PATCH', body: { lang: state.lang } }).catch(() => {}); render(); };
  $('#hfilter').onclick = () => openFilters({ q: $('#hs').q.value.trim() });
  const fill = async (sel, title, more, url) => {
    try { const { listings } = await api(url); const el = $(sel); if (el) mount(el, rowTpl(title, more, listings)); } catch {}
  };
  // « Pour toi » : d'après ce que tu regardes et cherches (si la personnalisation est activée), sinon tes recherches récentes.
  if (state.user?.personalize) fill('#h-perso', t('forYou'), '/decouvrir', '/feed?mode=personal');
  else if (recents[0]) fill('#h-perso', `${t('forYourSearch')} « ${recentLabel(recents[0])} »`, '/search?' + recents[0], '/listings?' + recents[0]);
  if (gov) fill('#h-near', `${t('nearYou')} · ${govName(gov)}`, '/search?governorate=' + gov, '/listings?governorate=' + gov);
  let offset = 0, loading = false, done = false;
  const latest = $('#h-latest');
  const more = async () => {
    if (loading || done || !latest.isConnected) return; loading = true;
    const { listings } = await api('/listings?offset=' + offset);
    latest.querySelectorAll('.skel').forEach((x) => x.remove());
    latest.insertAdjacentHTML('beforeend', listings.map((l) => cardTpl(l).s).join(''));
    offset += listings.length; done = listings.length < 24; loading = false;
  };
  await more();
  const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) more(); }, { rootMargin: '600px' });
  io.observe($('#h-more'));
  return () => io.disconnect();
});

// ---------- Mode découverte (plein écran) ----------
function reelTpl(l) {
  const photos = l.photos.length ? l.photos : [];
  const mine = state.user && state.user.id === l.seller_id;
  return html`<article class="reel" data-id="${l.id}">
    <div class="shots">${photos.map((p, i) => html`<img src="${photo(p)}" alt="${l.title}" width="1080" height="1440" decoding="async" draggable="false" ${i ? raw('loading="lazy"') : ''}>`)}</div>
    ${photos.length > 1 ? html`<div class="bars">${photos.map((_, i) => html`<i class="${i === 0 ? 'on' : ''}"></i>`)}</div>` : ''}
    <div class="shade"></div>
    <div class="info">
      <div class="who"><span class="avatar sm">${(l.seller_name || '?')[0].toUpperCase()}</span><b>${l.seller_name || ''}</b><span class="vtick" title="${t('verified')}">✓</span>
        ${mine ? '' : html`<button class="follow ${l.is_following ? 'on' : ''}" data-act="follow">${l.is_following ? t('following') : t('follow')}</button>`}</div>
      <a href="/annonce/${l.id}">
      <span class="pill">${l.is_gift ? '🎁 ' + t('giftFree') : fmtPrice(l.price)}</span>
      <h3>${l.title}</h3>
      <div class="where">${[l.city, govName(l.governorate)].filter(Boolean).join(', ')} · ${catName(l.category)} · ${ago(l.created_at)}</div></a>
    </div>
    <div class="side">
      <div><button class="ibtn ${l.is_fav ? 'on' : ''}" data-act="fav" aria-label="${t('fav')}">${icon('heart')}</button><small>${t('fav')}</small></div>
      <div><button class="ibtn" data-act="chat" aria-label="${t('contact')}">${icon('chat')}</button><small>${t('messages')}</small></div>
      <div><button class="ibtn" data-act="share" aria-label="${t('share')}">${icon('share')}</button><small>${t('share')}</small></div>
    </div>
  </article>`;
}

// « il y a 2 h » / « منذ 2 س »
function ago(d) {
  const m = Math.max(1, Math.round((Date.now() - new Date(d)) / 60000));
  const [v, u] = m < 60 ? [m, 'min'] : m < 1440 ? [Math.round(m / 60), 'h'] : [Math.round(m / 1440), 'j'];
  return state.lang === 'ar' ? `منذ ${v} ${{ min: 'دق', h: 'س', j: 'يوم' }[u]}` : state.lang === 'en' ? `${v} ${{ min: 'min', h: 'h', j: 'd' }[u]} ago` : `il y a ${v} ${u}`;
}

// Animation de cœur au double-tap, comme sur les réseaux sociaux.
function heartBurst(reel, x, y) {
  const h = document.createElement('div');
  h.className = 'burst'; h.innerHTML = ICON_SVG_HEART;
  const r = reel.getBoundingClientRect();
  h.style.left = (x - r.left - 50) + 'px'; h.style.top = (y - r.top - 50) + 'px';
  reel.appendChild(h); setTimeout(() => h.remove(), 900);
  navigator.vibrate?.(15);
}
const ICON_SVG_HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#E70013" d="M12 21s-7.5-4.6-9.5-9.3C1.1 8.3 3.3 4.5 7 4.5c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.7 0 5.9 3.8 4.5 7.2C19.5 16.4 12 21 12 21z"/></svg>';

route(/^\/decouvrir$/, async (app, _m, params) => {
  let mode = params.get('mode') || (state.user?.personalize ? 'personal' : 'recent');
  if (!state.user && mode !== 'recent') mode = 'recent';
  const tabs = [state.user?.personalize && ['personal', t('forYou')], state.user && ['following', t('followingTab')], ['recent', t('recent')]].filter(Boolean);
  mount(app, html`<div class="feed-top">
      <a class="logo" href="/" aria-label="${t('back')}">${icon('back', 'flip')}</a>
      ${tabs.map(([k, label]) => html`<button data-mode="${k}" class="${mode === k ? 'on' : ''}">${label}</button>`)}
    </div><div id="newpill" class="newpill" hidden></div><div class="feed" id="feed"><div class="loader"></div></div>`);
  app.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => go('/decouvrir?mode=' + b.dataset.mode));
  const feed = $('#feed');
  let offset = 0, done = false, loading = false;
  const items = new Map();

  // Nouveautés depuis la dernière visite (date gardée seulement sur le téléphone).
  const last = Number(localStorage.lastVisit || 0);
  if (last && Date.now() - last > 10 * 60e3) {
    api('/feed/new-count?since=' + last).then(({ count }) => {
      if (!count) return;
      const pill = $('#newpill'); if (!pill) return;
      pill.textContent = `🔥 ${count} ${count > 1 ? t('newListings') : t('newListing')}`;
      pill.hidden = false; setTimeout(() => pill.classList.add('out'), 4000);
    }).catch(() => {});
  }
  localStorage.lastVisit = Date.now();

  // La photo du reel visible s'anime doucement et défile toute seule.
  let timer = null, active = null;
  const showShot = (reel, i) => {
    const shots = reel.querySelector('.shots'); const n = shots.children.length;
    if (n < 2) return;
    const idx = ((i % n) + n) % n;
    shots.scrollTo({ left: idx * shots.clientWidth * (document.dir === 'rtl' ? 1 : 1), behavior: 'smooth' });
    reel.dataset.shot = idx;
    reel.querySelectorAll('.bars i').forEach((b, k) => b.classList.toggle('on', k <= idx));
  };
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      e.target.classList.toggle('active', e.isIntersecting);
      if (e.isIntersecting) {
        active = e.target; clearInterval(timer);
        timer = setInterval(() => { if (!document.hidden && active) showShot(active, Number(active.dataset.shot || 0) + 1); }, 4500);
      }
    }
  }, { root: feed, threshold: 0.6 });

  async function more() {
    if (loading || done) return; loading = true;
    const { listings } = await api(`/feed?offset=${offset}&mode=${mode}`);
    if (offset === 0) feed.innerHTML = '';
    if (!listings.length) {
      done = true;
      if (offset === 0) mount(feed, html`<div class="feed-empty"><div><p>${mode === 'following' ? t('followEmpty') : t('feedEmpty')}</p>
        <a class="btn" href="${mode === 'following' ? '/decouvrir?mode=recent' : '/sell'}">${mode === 'following' ? t('discover') : t('sell')}</a></div></div>`);
    }
    for (const l of listings) {
      items.set(String(l.id), l);
      feed.insertAdjacentHTML('beforeend', reelTpl(l).s);
      io.observe(feed.lastElementChild);
    }
    offset += listings.length; loading = false;
  }
  feed.addEventListener('scroll', () => { if (feed.scrollTop + feed.clientHeight * 3 > feed.scrollHeight) more(); }, { passive: true });

  // Tap : boutons ; double-tap : j'aime ; tap à gauche / droite : photo précédente / suivante.
  let lastTap = 0, tapTimer = null;
  feed.addEventListener('click', (e) => {
    const reel = e.target.closest('.reel'); if (!reel) return;
    const l = items.get(reel.dataset.id);
    const b = e.target.closest('[data-act]');
    if (b) return actions[b.dataset.act](l, b);
    if (e.target.closest('a, .info')) return;
    const now = Date.now();
    if (now - lastTap < 300) {
      clearTimeout(tapTimer); lastTap = 0;
      heartBurst(reel, e.clientX, e.clientY);
      if (!l.is_fav) actions.fav(l, reel.querySelector('[data-act=fav]'));
      return;
    }
    lastTap = now;
    tapTimer = setTimeout(() => {
      const r = reel.getBoundingClientRect();
      const left = e.clientX < r.left + r.width / 3, right = e.clientX > r.right - r.width / 3;
      const fwd = document.dir === 'rtl' ? left : right, back = document.dir === 'rtl' ? right : left;
      if (fwd) showShot(reel, Number(reel.dataset.shot || 0) + 1);
      else if (back) showShot(reel, Number(reel.dataset.shot || 0) - 1);
    }, 300);
  });
  await more();
  return () => { clearInterval(timer); io.disconnect(); };
});

const actions = {
  // « Afficher le numéro » : réservé aux membres connectés, le numéro remplace le bouton (appeler / WhatsApp).
  async phone(l, btn) {
    if (!state.user) return go('/login?next=' + encodeURIComponent('/annonce/' + l.id));
    try {
      const r = await api(`/listings/${l.id}/phone`);
      btn.outerHTML = html`<div class="phonebox"><b dir="ltr">📞 ${r.display}${r.verified ? html` <small class="wav" title="${t('waVerified')}">✅</small>` : ''}</b><a class="btn small" href="${r.tel}">${t('call')}</a></div>`.s;
    } catch (err) { toast(err.code === 'blocked' ? t('blockedShort') : t('errorGeneric')); }
  },
  async whatsapp(l) {
    if (!state.user) return go('/login?next=' + encodeURIComponent('/annonce/' + l.id));
    const { url } = await api(`/listings/${l.id}/whatsapp`);
    window.open(url, '_blank', 'noopener');
  },
  async follow(l, btn) {
    if (!state.user) return go('/login?next=/decouvrir');
    l.is_following = !l.is_following;
    document.querySelectorAll(`.reel`).forEach((r) => {
      const x = r.querySelector('[data-act=follow]');
      if (x && x !== btn && r.querySelector('.who b')?.textContent === l.seller_name) { x.classList.toggle('on', l.is_following); x.textContent = l.is_following ? t('following') : t('follow'); }
    });
    btn.classList.toggle('on', l.is_following); btn.textContent = l.is_following ? t('following') : t('follow');
    await api('/follow/' + l.seller_id, { method: l.is_following ? 'PUT' : 'DELETE' });
    if (l.is_following) { toast(t('followDone')); askPush('follow'); }
  },
  async fav(l, btn) {
    if (!state.user) return go('/login?next=' + encodeURIComponent('/annonce/' + l.id));
    l.is_fav = !l.is_fav; btn.classList.toggle('on', l.is_fav);
    await api('/favorites/' + l.id, { method: l.is_fav ? 'PUT' : 'DELETE' });
  },
  async chat(l) {
    if (!state.user) return go('/login?next=' + encodeURIComponent('/annonce/' + l.id));
    if (!state.user.profileComplete) return go('/me?next=' + encodeURIComponent('/annonce/' + l.id));
    try { const { id } = await api('/conversations', { method: 'POST', body: { listingId: l.id } }); go('/c/' + id); }
    catch (err) { toast(err.code === 'blocked' ? t('blockedShort') : t('errorGeneric')); }
  },
  async shareWa(l) { window.open('https://wa.me/?text=' + encodeURIComponent(`${l.title} - ${l.is_gift ? '🎁 ' + t('giftFree') : fmtPrice(l.price)} sur Swikna ${shareUrl('/annonce/' + l.id)}`), '_blank', 'noopener'); },
  async shareFb(l) { window.open('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(shareUrl('/annonce/' + l.id)), '_blank', 'noopener'); },
  async copyLink(l) { try { await navigator.clipboard.writeText(shareUrl('/annonce/' + l.id)); toast(t('linkCopied')); } catch { prompt('', shareUrl('/annonce/' + l.id)); } },
  async share(l) {
    const url = shareUrl('/annonce/' + l.id);
    const text = `${l.title} - ${l.is_gift ? '🎁 ' + t('giftFree') : fmtPrice(l.price)} sur Swikna`;
    if (navigator.share) { try { await navigator.share({ title: l.title, text, url }); } catch {} return; }
    window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url), '_blank', 'noopener');
  },
  async report(l) {
    if (!state.user) return go('/login?next=' + encodeURIComponent('/annonce/' + l.id));
    const reason = prompt(t('reportReason'));
    if (!reason) return;
    await api(`/listings/${l.id}/report`, { method: 'POST', body: { reason } });
    toast(t('reported'));
  },
};

// ---------- Recherche ----------
function cardTpl(l, extra = '') {
  const fresh = l.created_at && Date.now() - new Date(l.created_at) < 48 * 3600e3;
  return html`<a class="card" href="/annonce/${l.id}">
    <div class="cimg"><img src="${l.photos[0] ? photo(l.photos[0], 'thumb') : ''}" alt="" width="640" height="480" loading="lazy" decoding="async">
    ${l.status === 'sold' ? html`<span class="tag">${t('sold')}</span>` : l.status === 'expired' ? html`<span class="tag">${t('expired')}</span>` : l.status === 'hidden' ? html`<span class="tag">${t('hidden')}</span>` : l.status === 'fix' ? html`<span class="tag warn">${t('toFix')}</span>` : ''}
    <span class="cbadges">${fresh && l.status === 'active' ? html`<i class="b-new">${t('badgeNew')}</i>` : ''}${l.seller_verified ? html`<i class="b-ver">✓ ${t('badgeVerified')}</i>` : ''}</span>
    <span class="cfav ${l.is_fav ? 'on' : ''}" role="button" tabindex="0" data-fav="${l.id}" aria-pressed="${l.is_fav ? 'true' : 'false'}" aria-label="${t('fav')}">${icon('heart')}</span></div>
    <div class="ct"><b class="cprice">${l.is_gift ? html`<span class="gift">🎁 ${t('giftFree')}</span>` : html`${fmtPrice(l.price)}${l.negotiable ? html` <small class="neg">${t('negShort')}</small>` : ''}`}</b><span class="ctitle">${l.title}</span>${attrSummary(l) ? html`<span class="attrs">${attrSummary(l)}</span>` : ''}<span class="cwhere">${[l.city, govName(l.governorate)].filter(Boolean).join(', ')}</span>
    ${l.delivery || l.exchange || l.is_gift ? html`<span class="badges">${l.is_gift ? html`<i>🎁 ${t('giftShort')}</i>` : ''}${l.delivery ? html`<i>${t('deliveryShort')}</i>` : ''}${l.exchange ? html`<i>${t('exchangeShort')}</i>` : ''}</span>` : ''}</div>${raw(extra)}</a>`;
}
// Squelettes gris animés pendant le chargement (au lieu d'une roue qui tourne).
const skelCards = (n = 6) => html`${Array.from({ length: n }, () => html`<div class="card skel" aria-hidden="true"><div class="cimg"></div><div class="ct"><i></i><i></i><i></i></div></div>`)}`;
const skelTpl = (n = 6) => html`<div class="grid">${skelCards(n)}</div>`;

// Cœur sur les cartes : favori en un geste, avec une petite explosion de cœurs.
async function toggleCardFav(el) {
  const id = el.dataset.fav;
  if (!state.user) return go('/login?next=' + encodeURIComponent(location.pathname + location.search));
  const on = !el.classList.contains('on');
  el.classList.toggle('on', on); el.setAttribute('aria-pressed', on);
  if (on) {
    const b = document.createElement('span'); b.className = 'fav-burst';
    b.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i>';
    el.appendChild(b); setTimeout(() => b.remove(), 700); navigator.vibrate?.(12);
  }
  try { await api('/favorites/' + id, { method: on ? 'PUT' : 'DELETE' }); } catch { el.classList.toggle('on', !on); }
}
document.addEventListener('click', (e) => {
  const f = e.target.closest?.('[data-fav]'); if (!f) return;
  e.preventDefault(); e.stopPropagation(); toggleCardFav(f);
}, true);
document.addEventListener('keydown', (e) => {
  const f = e.target.closest?.('[data-fav]'); if (!f || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault(); toggleCardFav(f);
});

// Filtres de la sous-catégorie : les essentiels visibles, les autres repliés dans « Plus de critères ».
const subDef = (cat, sub) => subsOf(cat).find((x) => x.id === String(sub || '').split(',')[0]);
function filterFieldTpl(x, f) {
  if (x.type === 'select') return html`<div><label>${x[state.lang]}</label><select name="${x.id}" data-attr><option value="">${t('any')}</option>
    ${x.options.map((o) => html`<option value="${o.id}" ${raw(f[x.id] === o.id ? 'selected' : '')}>${o[state.lang]}</option>`)}</select></div>`;
  if (x.type === 'number' && x.presets) { // listes de choix (année, km, surface…) : pas besoin de taper
    const opts = (k, desc) => [...x.presets].sort((a, b) => (desc ? b - a : a - b)).map((v) => html`<option value="${v}" ${raw(String(f[k]) === String(v) ? 'selected' : '')}>${attrValue(x, v)}</option>`);
    return html`<div class="span2"><label>${x[state.lang]}</label><div class="row">
      <select name="${x.id}_min" data-attr><option value="">${x.id === 'year' ? t('yearFrom') : t('min')}</option>${opts(x.id + '_min', x.id === 'year')}</select>
      <select name="${x.id}_max" data-attr><option value="">${x.id === 'year' ? t('yearTo') : t('max')}</option>${opts(x.id + '_max', x.id === 'year')}</select></div></div>`;
  }
  if (x.type === 'number') return html`<div class="span2"><label>${x[state.lang]}${x.unit ? ` (${x.unit})` : ''}</label><div class="row">
    <input name="${x.id}_min" type="number" inputmode="numeric" placeholder="${t('min')}" value="${f[x.id + '_min'] || ''}" data-attr>
    <input name="${x.id}_max" type="number" inputmode="numeric" placeholder="${t('max')}" value="${f[x.id + '_max'] || ''}" data-attr></div></div>`;
  if (x.type === 'multi') return html`<div class="span2"><label>${x[state.lang]}</label><input type="hidden" name="${x.id}" value="${f[x.id] || ''}">
    <div class="chips wrap">${x.options.map((o) => html`<button type="button" data-multi="${x.id}" data-v="${o.id}" class="${String(f[x.id] || '').split(',').includes(o.id) ? 'on' : ''}">${o[state.lang]}</button>`)}</div></div>`;
  if (x.type === 'text') {
    const models = modelList(String(f.sub || '').split(',')[0], x, f);
    return html`<div><label>${x[state.lang]}</label><input name="${x.id}" maxlength="60" autocomplete="off" placeholder="${models?.length ? t('modelPick') : x.placeholder || ''}" value="${f[x.id] || ''}" data-attr
      ${raw(models?.length ? `list="fdl-${x.id}"` : '')}>${models?.length ? html`<datalist id="fdl-${x.id}">${models.map((m) => html`<option value="${m}">`)}</datalist>` : ''}</div>`;
  }
  return '';
}
// État (neuf, comme neuf, bon état, à réparer) : plusieurs choix possibles.
function conditionTpl(f) {
  if (!hasCondition(f.category)) return '';
  const on = String(f.condition || '').split(',');
  return html`<div class="cond"><label>${t('condition')}</label><input type="hidden" name="condition" value="${f.condition || ''}">
    <div class="chips wrap">${CONDITIONS.map((c) => html`<button type="button" data-multi="condition" data-v="${c}" class="${on.includes(c) ? 'on' : ''}">${t('cond_' + c)}</button>`)}</div></div>`;
}
function attrFiltersTpl(f) {
  if (!f.category || !f.sub) return '';
  const def = subDef(f.category, f.sub);
  const fields = fieldsOf(f.category, f.sub).filter((x) => x.filter);
  if (!fields.length) return '';
  const main = fields.filter((x) => (def?.main || []).includes(x.id)), more = fields.filter((x) => !main.includes(x));
  const isOn = (x) => f[x.id] || f[x.id + '_min'] || f[x.id + '_max'];
  const moreOn = more.filter(isOn).length;
  return html`<div class="filterbox"><div class="fgrid">${main.map((x) => filterFieldTpl(x, f))}</div>
    ${more.length ? html`<details class="morefilters" ${raw(moreOn ? 'open' : '')}><summary>${icon('filter')} ${t('moreCriteria')}${moreOn ? html` <b class="nb">${moreOn}</b>` : ''}</summary>
      <div class="fgrid">${more.map((x) => filterFieldTpl(x, f))}</div></details>` : ''}</div>`;
}
// Pastilles des filtres actifs, chacune effaçable d'un geste.
function activePillsTpl(f) {
  const pills = [];
  const fields = fieldsOf(f.category, f.sub);
  if (f.q) pills.push(['q', `« ${f.q} »`]);
  if (f.sub) pills.push(['sub', subName(f.category, f.sub)]); else if (f.category) pills.push(['category', catName(f.category)]);
  if (f.governorate) pills.push(['governorate', govName(f.governorate)]);
  if (f.min) pills.push(['min', '≥ ' + fmtPrice(f.min)]); if (f.max) pills.push(['max', '≤ ' + fmtPrice(f.max)]);
  for (const x of fields) {
    if (x.type === 'number') {
      if (f[x.id + '_min']) pills.push([x.id + '_min', x.id === 'year' ? `${f[x.id + '_min']} ${t('andMore')}` : `${x[state.lang]} ≥ ${attrValue(x, f[x.id + '_min'])}`]);
      if (f[x.id + '_max']) pills.push([x.id + '_max', x.id === 'year' ? `${t('until')} ${f[x.id + '_max']}` : `${x[state.lang]} ≤ ${attrValue(x, f[x.id + '_max'])}`]);
    } else if (f[x.id] && x.filter) pills.push([x.id, attrValue(x, f[x.id])]);
  }
  if (f.condition) pills.push(['condition', String(f.condition).split(',').map((c) => t('cond_' + c)).join(', ')]);
  if (f.delivery) pills.push(['delivery', t('deliveryShort')]); if (f.exchange) pills.push(['exchange', t('exchangeShort')]);
  if (f.gift) pills.push(['gift', '🎁 ' + t('giftShort')]);
  if (!pills.length) return '';
  return html`<div class="pills">${pills.map(([k, l]) => html`<button type="button" class="pill-x" data-rm="${k}">${l} <span aria-hidden="true">×</span></button>`)}
    ${pills.length > 1 ? html`<button type="button" class="pill-clear" data-rm="*">${t('clearAll')}</button>` : ''}</div>`;
}
// On remplit plusieurs filtres tranquillement, puis on valide avec le bouton (qui annonce le nombre de résultats).
function bindAttrFilters(form) {
  const btn = form.querySelector('#seeres'); if (!btn) return;
  let timer;
  const count = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const p = new URLSearchParams([...new FormData(form)].filter(([, v]) => v));
      try {
        const { count: n } = await api('/listings/count?' + p);
        btn.querySelector('span').textContent = n ? `${t('see')} ${numFmt(n)} ${n > 1 ? t('listingsWord') : t('listingWord')}` : t('noResultsShort');
      } catch {}
    }, 250);
  };
  form.querySelectorAll('select[data-attr]').forEach((s) => s.onchange = count);
  // Changer de marque met à jour la liste des modèles proposés.
  form.querySelectorAll('select[name=brand], select[name=forbrand]').forEach((s) => { if (form.querySelector('input[name=model], input[name=formodel]')) s.onchange = () => (form.dataset.live ? form.dispatchEvent(new Event('refresh')) : form.requestSubmit()); });
  form.querySelectorAll('input[data-attr], input[name=min], input[name=max]').forEach((i) => { i.oninput = count; i.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); form.requestSubmit(); } }; });
  form.querySelectorAll('[data-multi]').forEach((b) => b.onclick = () => {
    const inp = form.elements[b.dataset.multi]; const set = new Set(inp.value.split(',').filter(Boolean));
    set.has(b.dataset.v) ? set.delete(b.dataset.v) : set.add(b.dataset.v); inp.value = [...set].join(','); b.classList.toggle('on'); count();
  });
}

route(/^\/annonces\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/, (app, m) => searchPage(app, m, seoParams(m[1], m[2])));
route(/^\/search$/, (app, m, params) => searchPage(app, m, params));
async function searchPage(app, _m, params) {
  const f = Object.fromEntries(params);
  // Suggestion : si on tape « golf 7 diesel » ou « dar s+2 fi sousse », Rjab propose la rubrique,
  // mais la recherche reste dans « Toutes catégories » tant que l'utilisateur ne clique pas.
  let suggest = null;
  if (f.q && !f.category && f.gift !== '1') {
    try {
      const g = await api('/guess?mode=search&title=' + encodeURIComponent(f.q));
      if (g.category || g.governorate || g.gift) suggest = g;
    } catch { /* on garde la recherche telle quelle */ }
  }
  const cats = state.meta.categories, govs = state.meta.governorates;
  mount(app, html`<div class="page">
    <form id="sf">
      <input name="q" type="search" placeholder="${t('searchPh')}" value="${f.q || ''}" enterkeyhint="search" aria-label="${t('search')}">
      ${suggest && (suggest.category || suggest.gift) ? html`<div class="guessbox" id="sug"><img src="${RJAB_IMG}" alt=""><span>${t('rjabSuggestSearch')} <b>${[suggest.category && catName(suggest.category), suggest.sub && subName(suggest.category, suggest.sub), suggest.gift && t('giftShort')].filter(Boolean).join(' · ')}</b></span><button type="button" class="btn small" id="sugapply">${t('apply')}</button></div>` : ''}
      <div class="chips" style="margin-top:10px">
        <button type="button" data-cat="" class="${!f.category ? 'on' : ''}">${t('allCats')}</button>
        ${cats.map((c) => html`<button type="button" data-cat="${c.id}" class="${f.category === c.id ? 'on' : ''}">${c[state.lang]}</button>`)}
      </div>
      ${subsOf(f.category).length ? html`<div class="chips subchips">
        <button type="button" data-sub="" class="${!f.sub ? 'on' : ''}">${t('allSubs')}</button>
        ${subsOf(f.category).map((x) => html`<button type="button" data-sub="${x.id}" class="${f.sub === x.id ? 'on' : ''}">${x[state.lang]}<small class="cnt" data-cnt="${x.id}"></small></button>`)}</div>` : ''}
      ${attrFiltersTpl(f)}
      ${conditionTpl(f)}
      <div class="row">
        <select name="governorate" aria-label="${t('governorate')}"><option value="">${t('allGovs')}</option>
          ${govs.map((g) => html`<option value="${g.id}" ${raw(f.governorate === g.id ? 'selected' : '')}>${g[state.lang]}</option>`)}</select>
        <select name="sort" aria-label="Tri">
          ${[['', t('sortRecent')], ['price_asc', t('sortAsc')], ['price_desc', t('sortDesc')], ...(subDef(f.category, f.sub)?.sorts || []).map((k) => [k, t('sort_' + k)])].map(([v, l]) => html`<option value="${v}" ${raw(f.sort === v ? 'selected' : '')}>${l}</option>`)}</select>
      </div>
      <div class="row" style="margin-top:10px">
        <input name="min" type="number" inputmode="numeric" placeholder="${t('priceMin')}" value="${f.min || ''}">
        <input name="max" type="number" inputmode="numeric" placeholder="${t('priceMax')}" value="${f.max || ''}">
      </div>
      <div class="chips" style="margin-top:10px">
        <button type="button" data-flag="delivery" class="${f.delivery ? 'on' : ''}">🚚 ${t('delivery')}</button>
        <button type="button" data-flag="exchange" class="${f.exchange ? 'on' : ''}">🔄 ${t('exchange')}</button>
        <button type="button" data-flag="gift" class="${f.gift ? 'on' : ''}">🎁 ${t('giftFilter')}</button>
        <button type="button" id="alertbtn">🔔 ${t('createAlert')}</button>
      </div>
      <button type="submit" class="btn" id="seeres">${icon('search')} <span>${t('seeResults')}</span></button>
      <input type="hidden" name="category" value="${f.category || ''}"><input type="hidden" name="sub" value="${f.sub || ''}">
      <input type="hidden" name="delivery" value="${f.delivery || ''}"><input type="hidden" name="exchange" value="${f.exchange || ''}">
      <input type="hidden" name="gift" value="${f.gift || ''}">
    </form>
    ${activePillsTpl(f)}
    <div id="res" style="margin-top:12px">${skelTpl(6)}</div></div>`);
  const form = $('#sf');
  app.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => {
    if (b.dataset.rm === '*') return go('/search' + (f.category ? '?category=' + f.category : ''));
    if (b.dataset.rm === 'category' && f.q) f.all = '1';
    const p = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && k !== b.dataset.rm));
    if (b.dataset.rm === 'sub' || b.dataset.rm === 'category') for (const x of fieldsOf(f.category, f.sub)) { p.delete(x.id); p.delete(x.id + '_min'); p.delete(x.id + '_max'); }
    if (b.dataset.rm === 'category') p.delete('sub');
    if (['sub', 'category'].includes(b.dataset.rm)) p.delete('sort');
    go('/search' + (p.toString() ? '?' + p : ''));
  });
  if (f.category) api('/subcounts?category=' + f.category).then(({ counts }) => app.querySelectorAll('[data-cnt]').forEach((el) => { el.textContent = counts[el.dataset.cnt] ? ' ' + counts[el.dataset.cnt] : ''; })).catch(() => {});
  const sugAp = $('#sugapply'); if (sugAp && suggest) sugAp.onclick = () => {
    const p = new URLSearchParams(Object.entries({ ...f, q: suggest.q || f.q, category: suggest.category || '', sub: suggest.sub || '', ...(suggest.attrs || {}),
      governorate: f.governorate || suggest.governorate || '', min: f.min || suggest.min || '', max: f.max || suggest.max || '',
      delivery: f.delivery || (suggest.delivery ? '1' : ''), exchange: f.exchange || (suggest.exchange ? '1' : ''), gift: f.gift || (suggest.gift ? '1' : '') }).filter(([, v]) => v !== '' && v != null));
    go('/search?' + p);
  };
  const submit = () => {
    const p = new URLSearchParams([...new FormData(form)].filter(([, v]) => v));
    // Nouveau texte tapé : on laisse Swikna retrouver la bonne catégorie et ses filtres.
    if (form.q.value.trim() && form.q.value.trim() !== (f.q || '')) { p.delete('category'); p.delete('sub'); p.delete('sort'); for (const x of fieldsOf(f.category, f.sub)) { p.delete(x.id); p.delete(x.id + '_min'); p.delete(x.id + '_max'); } }
    go('/search' + (p.toString() ? '?' + p : ''));
  };
  form.onsubmit = (e) => { e.preventDefault(); submit(); };
  attachSuggest(form.q);
  form.querySelectorAll('select').forEach((s) => s.onchange = submit);
  // Changer de catégorie ou de sous-catégorie remet les filtres de caractéristiques à zéro.
  const keep = (extra) => { const p = new URLSearchParams(Object.entries({ q: form.q.value, governorate: form.governorate.value, min: form.min.value, max: form.max.value, sort: form.sort.value, ...extra }).filter(([, v]) => v)); go('/search' + (p.toString() ? '?' + p : '')); };
  form.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => keep({ category: b.dataset.cat, all: b.dataset.cat ? '' : '1' }));
  form.querySelectorAll('[data-sub]').forEach((b) => b.onclick = () => keep({ category: f.category, sub: b.dataset.sub }));
  bindAttrFilters(form);
  form.querySelectorAll('[data-flag]').forEach((b) => b.onclick = () => { form[b.dataset.flag].value = form[b.dataset.flag].value ? '' : '1'; submit(); });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
  if (f.q || f.category || f.governorate) saveRecent(new URLSearchParams(Object.entries({ q: f.q, category: f.category, sub: f.sub, governorate: f.governorate }).filter(([, v]) => v)).toString());
  $('#alertbtn').onclick = async () => {
    if (!state.user) return go('/login?next=' + encodeURIComponent(location.pathname + location.search));
    await api('/alerts', { method: 'POST', body: f }); toast(t('alertSaved')); askPush('alert');
  };
  const { listings } = await api('/listings?' + qs);
  mount($('#res'), listings.length ? html`<div class="grid">${listings.map((l) => cardTpl(l))}</div>` : html`<p class="mut center">${t('noResults')}</p>`);
}

// ---------- Détail d'une annonce ----------
function specsTpl(l) {
  const rows = fieldsOf(l.category, l.subcategory).filter((f) => l.attrs?.[f.id] != null && l.attrs[f.id] !== '');
  if (!rows.length) return '';
  return html`<h2>${t('specs')}</h2><dl class="specs">${rows.map((f) => html`<div><dt>${f[state.lang]}</dt><dd>${attrValue(f, l.attrs[f.id])}</dd></div>`)}</dl>`;
}
route(/^\/annonce\/(\d+)/, async (app, m) => {
  const { listing: l } = await api('/listings/' + m[1]);
  const crumbs = [[t('home'), '/'], [catName(l.category), '/search?category=' + l.category],
    ...(l.subcategory ? [[subName(l.category, l.subcategory), `/search?category=${l.category}&sub=${l.subcategory}`]] : []),
    ...(l.governorate ? [[govName(l.governorate), `/search?category=${l.category}${l.subcategory ? '&sub=' + l.subcategory : ''}&governorate=${l.governorate}`]] : [])];
  mount(app, html`<div class="page detail">
    <div class="topbar"><button data-back aria-label="${t('back')}">${icon('back', 'flip')}</button></div>
    ${l.is_mine && l.status === 'fix' ? html`<div class="fixnote"><b>${t('fixBanner')}</b> ${l.mod_note || ''}<a class="btn small" href="/sell?edit=${l.id}">✏️ ${t('fixNow')}</a></div>` : ''}
    <nav class="crumbs" aria-label="breadcrumb">${crumbs.map(([n, h], i) => html`${i ? html`<span aria-hidden="true">›</span>` : ''}<a href="${h}">${n}</a>`)}</nav>
    <div class="d-main">
      <div class="gal-wrap">
        <div class="gallery" id="gal" tabindex="0">${l.photos.map((p, i) => html`<img src="${photo(p)}" alt="${l.title}" width="1080" height="1440" decoding="async" ${i ? raw('loading="lazy"') : raw('fetchpriority="high"')}>`)}</div>
        ${l.photos.length > 1 ? html`<button type="button" class="galnav galnav-prev" id="galprev" aria-label="${t('prevPhoto')}">${raw('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>')}</button>
          <button type="button" class="galnav galnav-next" id="galnext" aria-label="${t('nextPhoto')}">${raw('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>')}</button>
          <div class="galcount" id="galcount" aria-live="polite">1 / ${l.photos.length}</div>` : ''}
      </div>
      ${l.photos.length > 1 ? html`<div class="gthumbs">${l.photos.map((p, i) => html`<button type="button" data-g="${i}" class="${i ? '' : 'on'}"><img src="${photo(p, 'thumb')}" alt="" width="480" height="640" loading="lazy" decoding="async"></button>`)}</div>` : ''}
      <div class="d-body">
        ${specsTpl(l)}
        <h2 class="d-desc-h">${t('description')}</h2>
        <p class="desc">${l.description}</p>
      </div>
    </div>
    <aside class="d-side"><div class="buybox">
      <div class="bb-head">
        <div class="price">${l.is_gift ? html`<span class="gift">🎁 ${t('giftFree')}</span>` : fmtPrice(l.price)} ${l.status === 'sold' ? html`<span class="pill sold">${t('sold')}</span>` : ''}</div>
        <h1>${l.title}</h1>
        <p class="mut">📍 ${[l.city, govName(l.governorate)].filter(Boolean).join(', ')} · ${new Date(l.created_at).toLocaleDateString(LOCALE())}</p>
        <div class="tags">${l.condition ? html`<span>${t('cond_' + l.condition)}</span>` : ''}${l.is_gift ? html`<span class="gift">🎁 ${t('giftBadge')}</span>` : ''}${l.negotiable && !l.is_gift ? html`<span>💬 ${t('negotiable')}</span>` : ''}
          ${l.exchange ? html`<span>🔄 ${t('exchange')}</span>` : ''}${l.delivery ? html`<span>🚚 ${t('delivery')}</span>` : ''}</div>
      </div>
      <div class="bb-actions">
    <div class="seller"><div class="avatar">${(l.seller_name || '?')[0].toUpperCase()}</div>
      <div><b>${l.seller_name || t('seller')}</b> <span class="verified">✓ ${t('verified')}</span>${l.seller_verified ? html` <span class="trusted blue">☑️ ${t('soukVerified')}</span>` : ''}${l.seller_reviews >= 3 && l.seller_rating >= 4.5 ? html` <span class="trusted">🏅 ${t('trusted')}</span>` : ''}${l.seller_reviews ? html`<div class="rating"><button type="button" class="linkbtn" id="seerev">★ ${String(l.seller_rating).replace('.', ',')} · ${l.seller_reviews} ${t('reviewsWord')}</button></div>` : ''}<div class="mut">${t('memberSince')} ${fmtDate(l.seller_since)}${l.seller_count > 1 ? ` · ${l.seller_count} ${t('listingsWord')}` : ''}</div></div></div>
    ${l.is_mine ? html`
      <div class="safety">${l.views || 0} ${t('views')}${l.show_phone_wanted ? ` · 📞 ${l.phone_clicks || 0} ${t('phoneClicks')}` : ''} · ${t('shareTip')}</div>
<div class="sharebar"><span>${t('shareOn')}</span><button type="button" class="sb wa" data-act="shareWa">WhatsApp</button><button type="button" class="sb fb" data-act="shareFb">Facebook</button><button type="button" class="sb" data-act="copyLink">🔗 ${t('copyLink')}</button></div>
      <div class="row"><a class="btn ghost" href="/sell?edit=${l.id}">${t('edit')}</a>
      <button class="btn ghost" id="bump" ${raw(l.can_bump && l.status === 'active' ? '' : 'disabled')}>${t('bump')}</button></div>
      ${!l.can_bump ? html`<p class="mut">${t('bumpLater')}</p>` : ''}` : html`
      <button class="btn" data-act="chat">${icon('chat')} ${t('contact')}</button>
      ${l.show_phone && l.status === 'active' ? html`<button class="btn ghost" data-act="phone">📞 ${t('showPhone')}</button>` : ''}
      ${l.seller_whatsapp && l.status === 'active' ? html`<button class="btn wa" data-act="whatsapp">${raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9 0-1.4.7-2 1-2.3.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.3 0 .5l-.4.6c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.4z"/></svg>')} WhatsApp</button>` : ''}
      <div class="row"><button class="btn ghost ${l.is_fav ? 'on' : ''}" data-act="fav">${icon('heart')} ${t('fav')}</button>
      <button class="btn ghost" data-act="share">${icon('share')} ${t('share')}</button></div>
      <div class="sharebar"><span>${t('shareOn')}</span><button type="button" class="sb wa" data-act="shareWa">WhatsApp</button><button type="button" class="sb fb" data-act="shareFb">Facebook</button><button type="button" class="sb" data-act="copyLink">🔗 ${t('copyLink')}</button></div>
      <div class="safety">${t('safety')}</div>
      <button class="btn ghost small" style="margin-top:16px" data-act="report">${icon('flag')} ${t('report')}</button>`}
      </div>
    </div></aside>
    <section class="d-more" id="dmore"></section>
  </div>`);
  const gal = $('#gal');
  const nPhotos = l.photos.length;
  const rtl = document.dir === 'rtl';
  const goTo = (i) => gal.scrollTo({ left: gal.clientWidth * i * (rtl ? -1 : 1), behavior: 'smooth' });
  app.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => { goTo(Number(b.dataset.g)); app.querySelectorAll('[data-g]').forEach((x) => x.classList.toggle('on', x === b)); });
  if (nPhotos > 1) {
    const prevBtn = $('#galprev'), nextBtn = $('#galnext'), count = $('#galcount');
    const curIdx = () => {
      const w = gal.clientWidth || 1;
      return Math.max(0, Math.min(nPhotos - 1, Math.round(Math.abs(gal.scrollLeft) / w)));
    };
    const refresh = () => {
      const i = curIdx();
      count.textContent = (i + 1) + ' / ' + nPhotos;
      prevBtn.disabled = i === 0;
      nextBtn.disabled = i === nPhotos - 1;
      app.querySelectorAll('[data-g]').forEach((x) => x.classList.toggle('on', Number(x.dataset.g) === i));
    };
    prevBtn.onclick = () => goTo(Math.max(0, curIdx() - 1));
    nextBtn.onclick = () => goTo(Math.min(nPhotos - 1, curIdx() + 1));
    let raf = 0;
    gal.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(refresh); }, { passive: true });
    gal.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); (rtl ? prevBtn : nextBtn).click(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); (rtl ? nextBtn : prevBtn).click(); }
    });
    refresh();
  }
  app.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => actions[b.dataset.act](l, b).then(() => {
    if (b.dataset.act === 'fav') toast(l.is_fav ? '♥' : '♡');
  }));
  const sr = $('#seerev');
  if (sr) sr.onclick = async () => {
    const { reviews } = await api(`/users/${l.seller_id}/reviews`);
    mount(sr.parentElement, html`${reviews.map((r) => html`<div class="rev"><span class="st">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span> <b>${r.name}</b> <span class="mut">${fmtDate(r.created_at)}</span>${r.comment ? html`<p>${r.comment}</p>` : ''}</div>`)}`);
  };
  const bump = $('#bump');
  if (bump) bump.onclick = async () => { try { await api(`/listings/${l.id}/bump`, { method: 'POST' }); toast(t('bumped')); bump.disabled = true; } catch { toast(t('bumpLater')); } };
  const { listings: sim, more } = await api(`/listings/${l.id}/similar`);
  const few = sim.length < 5;
  const first = few ? [...sim, ...(more || [])].slice(0, 10) : sim;
  mount($('#dmore'), html`${first.length ? html`<h2>${few && !sim.length ? t('mayLike') : t('similar')}</h2><div class="grid">${first.map((x) => cardTpl(x))}</div>` : ''}
    ${!few && more?.length ? html`<h2>${t('mayLike')}</h2><div class="grid">${more.map((x) => cardTpl(x))}</div>` : ''}`);
});

// ---------- Connexion ----------
route(/^\/login$/, async (app, _m, params) => {
  const next = params.get('next') || '/';
  let mode = state.meta.smsLogin ? (localStorage.loginMode || 'email') : 'email', phone = '', email = '', country = localStorage.cc || '216';
  const body = () => (mode === 'email' ? { email } : { phone, country });
  const step1 = () => {
    mount(app, html`<div class="page"><h1>${t('loginTitle')}</h1><p class="mut">${t('loginIntroEmail')}</p>
      ${state.meta.smsLogin ? html`<div class="seg" role="tablist"><button type="button" data-mode="email" class="${mode === 'email' ? 'on' : ''}">✉️ ${t('email')}</button><button type="button" data-mode="phone" class="${mode === 'phone' ? 'on' : ''}">📱 SMS</button></div>` : ''}
      <form id="f1">${mode === 'email' ? html`<label for="em">${t('email')}</label>
        <input id="em" type="email" inputmode="email" autocomplete="email" maxlength="254" placeholder="nom@exemple.com" dir="ltr" required value="${email}">`
      : html`<label for="ph">${t('phone')}</label>
      <div class="row" style="align-items:center"><select id="cc" aria-label="Pays" dir="ltr" style="flex:0 0 auto;width:auto">
        ${[['216', 'Tunisie'], ['33', 'France'], ['32', 'Belgique'], ['41', 'Suisse'], ['49', 'Allemagne'], ['39', 'Italie'], ['1', 'Canada'], ['44', 'Royaume-Uni']].map(([c, n]) => html`<option value="${c}">${n} +${c}</option>`)}</select>
      <input id="ph" name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="16" placeholder="XX XXX XXX" dir="ltr" required></div>`}
      <div class="err" id="e1"></div><button class="btn">${t('sendCode')}</button></form></div>`);
    app.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { mode = localStorage.loginMode = b.dataset.mode; step1(); });
    if (mode === 'phone') {
      $('#cc').value = country;
      $('#ph').placeholder = country === '216' ? 'XX XXX XXX' : '6 12 34 56 78';
      $('#cc').onchange = () => { $('#ph').placeholder = $('#cc').value === '216' ? 'XX XXX XXX' : '6 12 34 56 78'; };
    }
    $('#f1').onsubmit = async (e) => {
      e.preventDefault();
      if (mode === 'email') email = $('#em').value.trim(); else { phone = $('#ph').value; country = localStorage.cc = $('#cc').value; }
      try { const r = await api('/auth/request-code', { method: 'POST', body: body() }); step2(r.demoCode, r.exists); }
      catch (err) { $('#e1').textContent = err.code === 'bad_phone' ? t('badPhone') : err.code === 'bad_email' ? t('badEmail') : err.status === 429 ? t('tooMany') : t('errorGeneric'); }
    };
  };
  const step2 = (demo, exists) => {
    mount(app, html`<div class="page"><h1>${exists ? t('welcomeBack') : t('newAccount')}</h1>
      <p class="${exists ? 'mut' : 'safety'}">${exists ? t('welcomeBackHint') : t('newAccountHint')}</p>
      <p class="mut">${mode === 'email' ? t('codeSentEmail') + ' ' : ''}<b dir="ltr">${mode === 'email' ? email : ''}</b></p>
      ${demo ? html`<div class="safety">${t('demoCode')} <b dir="ltr">${demo}</b></div>` : ''}
      <form id="f2"><input id="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}" dir="ltr" style="font-size:28px;letter-spacing:8px;text-align:center;margin-top:16px" required>
      <div class="err" id="e2"></div><button class="btn">${exists ? t('verify') : t('createAccount')}</button>
      <button type="button" class="btn ghost" id="chg">${mode === 'email' ? t('changeEmail') : t('changeNumber')}</button></form></div>`);
    $('#code').focus();
    $('#chg').onclick = step1;
    $('#f2').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const r = await api('/auth/verify', { method: 'POST', body: { ...body(), code: $('#code').value, ref: localStorage.ref || undefined } });
        state.user = r.user; startUnreadPolling();
        go(r.user.profileComplete ? next : '/me?next=' + encodeURIComponent(next));
      } catch (err) { $('#e2').textContent = err.status === 429 ? t('tooMany') : t('badCode'); }
    };
  };
  step1();
});

// ---------- Profil et réglages ----------
route(/^\/me$/, async (app, _m, params) => {
  if (!state.user) return needLogin(app, '/me');
  const u = state.user;
  const firstTime = !u.profileComplete;
  const view = !firstTime ? 'profile' : u.isNew ? 'welcome' : 'complete'; // titre et texte : profileTitle, welcomeTitle/Hint, completeTitle/Hint
  const nat = (u.phone || '').startsWith('+216') ? u.phone.slice(4).replace(/^(\d{2})(\d{3})(\d{3})$/, '$1 $2 $3') : (u.phone || '');
  mount(app, html`<div class="page">
    <h1>${t(view + 'Title')}</h1>
    ${firstTime ? html`<p class="mut">${t(view + 'Hint')}</p>` : ''}
    <form id="pf" novalidate>
      <div class="row2"><div><label for="fn">${t('firstName')} *</label><input id="fn" autocomplete="given-name" maxlength="40" value="${u.firstName || (firstTime ? (u.displayName || '').split(' ')[0] : '')}" required></div>
        <div><label for="ln">${t('lastName')} *</label><input id="ln" autocomplete="family-name" maxlength="40" value="${u.lastName || ''}" required></div></div>
      <label>${t('gender')} *</label><div class="chips gender" role="radiogroup" aria-label="${t('gender')}">
        <button type="button" role="radio" data-g="M" class="${u.gender === 'M' ? 'on' : ''}" aria-checked="${u.gender === 'M'}">${t('genderM')}</button>
        <button type="button" role="radio" data-g="F" class="${u.gender === 'F' ? 'on' : ''}" aria-checked="${u.gender === 'F'}">${t('genderF')}</button></div>
      <p class="mut hint">${t('genderHint')}</p>
      <label for="gv">${t('yourGov')} *</label><select id="gv" name="governorate" required><option value=""></option>
      ${state.meta.governorates.map((g) => html`<option value="${g.id}" ${raw(u.governorate === g.id ? 'selected' : '')}>${g[state.lang]}</option>`)}</select>
      <label for="tel">${t('phone')} <span class="mut">(${t('optional')})</span></label>
      <input id="tel" type="tel" dir="ltr" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="${t('phonePh')}" value="${nat}" ${raw(u.phoneLocked ? 'readonly' : '')}>
      <p class="mut hint" id="telh">${u.phoneLocked ? t('phoneLocked') : t('phoneHint')}</p>
      ${state.meta.waVerify && !u.phoneLocked ? (u.phoneVerified ? html`<p class="hint ok">✅ ${t('waVerified')}</p>`
        : html`<div class="wabox"><p class="mut">${t('waWhy')}</p><button type="button" class="btn small wa" id="wav">${t('waVerify')}</button><p class="mut hint" id="wah"></p></div>`) : ''}
      <div class="err" id="pe"></div><button class="btn">${view === 'welcome' ? t('createAccount') : t('save')}</button></form>
    ${firstTime ? '' : html`
    <div class="invite"><b>🎁 ${t('inviteTitle')}</b><p class="mut">${t('inviteHint')}</p><p id="invn" class="mut"></p>
      <div class="row"><button class="btn small wa" id="invwa">WhatsApp</button><button class="btn ghost small" id="invcp">🔗 ${t('copyLink')}</button></div></div>
    <h2>${t('myListings')}</h2><div id="mine"><div class="loader"></div></div>
    <h2><a href="/favorites" style="text-decoration:none">${t('favorites')} ›</a></h2>
    <h2>🔔 ${t('myAlerts')}</h2><div id="alerts"></div>
    <h2>${t('settings')}</h2>
    <div class="toggle"><span>${t('language')}</span><div class="chips">
      <button data-lang="fr" class="${state.lang === 'fr' ? 'on' : ''}">Français</button><button data-lang="ar" class="${state.lang === 'ar' ? 'on' : ''}">العربية</button><button data-lang="en" class="${state.lang === 'en' ? 'on' : ''}">English</button></div></div>
    <div class="toggle"><div><b>${t('personalize')}</b><p class="mut" style="margin:6px 0 0">${t('personalizeHint')}</p></div>
      <input type="checkbox" id="pers" ${raw(u.personalize ? 'checked' : '')} aria-label="${t('personalize')}"></div>
${u.hasPhone ? html`<div class="toggle"><div><b>${t('whatsappSetting')}</b><p class="mut" style="margin:6px 0 0">${t('whatsappHint')}</p></div>
      <input type="checkbox" id="wa" ${raw(u.whatsapp ? 'checked' : '')} aria-label="WhatsApp"></div>` : ''}
    ${pushSupported() ? html`<div class="toggle"><div><b>${t('notifications')}</b><p class="mut" style="margin:6px 0 0">${t('notifHint')}</p></div>
      <input type="checkbox" id="notif" ${raw(u.notify && Notification.permission === 'granted' ? 'checked' : '')} aria-label="${t('notifications')}"></div>` : ''}
    ${u.role === 'admin' ? html`<a class="btn blue" href="/admin">${t('moderation')}</a>` : ''}
    <a class="btn ghost" href="/api/me/export" download>${t('exportData')}</a>
    <button class="btn ghost" id="lo">${t('logout')}</button>
    <button class="btn ghost" id="del" style="color:#FF6B6B">${t('deleteAccount')}</button>
    <div class="footer-links"><a href="/legal/cgu">${t('terms')}</a><a href="/legal/privacy">${t('privacy')}</a></div>`}
  </div>`);
  // Numéro facultatif, vérifié pendant la saisie avec les mêmes règles que le serveur (phone.js).
  const telCheck = () => {
    const v = $('#tel').value.trim(), h = $('#telh');
    if (u.phoneLocked || !v) { h.className = 'mut hint'; h.textContent = u.phoneLocked ? t('phoneLocked') : t('phoneHint'); return; }
    const r = normalizeMobile(v);
    h.className = 'hint ' + (r.error ? 'ko' : 'ok'); h.textContent = r.error ? t('err_' + r.error) : '✓ ' + t(r.phone.startsWith('+216') ? 'phoneOk' : 'phoneOkIntl');
  };
  $('#tel').oninput = telCheck; telCheck();
  // Vérification par WhatsApp : on ouvre WhatsApp avec le code, puis on attend que Meta nous transmette le message.
  if ($('#wav')) $('#wav').onclick = async () => {
    try {
      const { link } = await api('/me/phone/whatsapp', { method: 'POST' });
      // Avant de basculer sur WhatsApp, on explique ce qui va se passer (sinon l'utilisateur panique).
      const go = await new Promise((done) => {
        const el = sheet(html`<div class="washeet"><div class="wa-ico">💬</div><h2>${t('waSheetTitle')}</h2><p class="mut">${t('waSheetIntro')}</p>
          <ol class="wasteps"><li>${t('waStep1')}</li><li>${t('waStep2')}</li><li>${t('waStep3')}</li></ol>
          <p class="hint">🔒 ${t('waSheetSafe')}</p>
          <a class="btn wa" id="wago" href="${link}" target="_blank" rel="noopener">${t('waSheetGo')}</a>
          <button type="button" class="btn ghost" data-close>${t('waSheetLater')}</button></div>`);
        el.querySelector('#wago').onclick = () => { el.remove(); done(true); };
        new MutationObserver((_, o) => { if (!el.isConnected) { o.disconnect(); done(false); } }).observe(document.body, { childList: true });
      });
      if (!go) return;
      $('#wah').textContent = t('waWaiting');
      const t0 = Date.now();
      const poll = setInterval(async () => {
        if (!$('#wah') || Date.now() - t0 > 10 * 60e3) return clearInterval(poll);
        const r = await api('/me').catch(() => null);
        if (r?.user?.phoneVerified) { clearInterval(poll); state.user = r.user; toast('✅ ' + t('waVerified')); render(); }
      }, 3000);
    } catch { $('#wah').textContent = t('errorGeneric'); }
  };
  // Homme / femme : Rjab adapte sa façon de parler (ya sahbi / ya o5ti…).
  let gender = u.gender || '';
  app.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => {
    gender = b.dataset.g;
    app.querySelectorAll('[data-g]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
  });
  $('#pf').onsubmit = async (e) => {
    e.preventDefault();
    if (!$('#fn').value.trim() || !$('#ln').value.trim() || !$('#gv').value || !gender) { $('#pe').textContent = t('fillRequired'); return; }
    try {
      const body = { firstName: $('#fn').value.trim(), lastName: $('#ln').value.trim(), governorate: $('#gv').value, gender };
      if (!u.phoneLocked) body.phone = $('#tel').value;
      const r = await api('/me', { method: 'PATCH', body });
      state.user = r.user; toast(t('saved'));
      if (params.get('next')) go(params.get('next')); else if (firstTime) render();
    } catch (err) {
      $('#pe').textContent = err.code === 'bad_words' ? t('badWords').replace('%s', err.data?.word || '') : t('err_' + err.code) !== 'err_' + err.code ? t('err_' + err.code) : t('errorGeneric');
    }
  };
  if (firstTime) return;
  const inv = location.origin + '/?ref=' + u.id;
  $('#invwa').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent(t('inviteMsg') + ' ' + inv), '_blank', 'noopener');
  $('#invcp').onclick = async () => { try { await navigator.clipboard.writeText(inv); toast(t('linkCopied')); } catch { prompt('', inv); } };
  api('/me/invites').then(({ count }) => { if (count) $('#invn').textContent = `${t('invitedCount')} ${count}`; }).catch(() => {});
  app.querySelectorAll('[data-lang]').forEach((b) => b.onclick = async () => {
    state.lang = localStorage.lang = b.dataset.lang; applyLang();
    state.user = (await api('/me', { method: 'PATCH', body: { lang: state.lang } })).user; render();
  });
  if ($('#wa')) $('#wa').onchange = async (e) => { state.user = (await api('/me', { method: 'PATCH', body: { whatsapp: e.target.checked } })).user; toast(t('saved')); };
  api('/alerts').then(({ alerts }) => {
    const box = $('#alerts'); if (!box) return;
    mount(box, alerts.length ? html`${alerts.map((a) => html`<div class="conv"><div class="cb"><b>${recentLabel(new URLSearchParams(Object.entries({ q: a.q, category: a.category, governorate: a.governorate }).filter(([, v]) => v)).toString())}</b>
      <span>${[a.min_price && '≥ ' + a.min_price + ' DT', a.max_price && '≤ ' + a.max_price + ' DT'].filter(Boolean).join(' · ')}</span></div>
      <button class="btn ghost small" data-alert="${a.id}">${t('delete')}</button></div>`)}` : html`<p class="mut">${t('noAlerts')}</p>`);
    box.querySelectorAll('[data-alert]').forEach((b) => b.onclick = async () => { await api('/alerts/' + b.dataset.alert, { method: 'DELETE' }); b.closest('.conv').remove(); });
  });
  const notif = $('#notif');
  if (notif) notif.onchange = async (e) => {
    if (e.target.checked && !(await enablePush())) { e.target.checked = false; return toast(t('pushBlocked')); }
    state.user = (await api('/me', { method: 'PATCH', body: { notify: e.target.checked } })).user; toast(t('saved'));
  };
  $('#pers').onchange = async (e) => { state.user = (await api('/me', { method: 'PATCH', body: { personalize: e.target.checked } })).user; toast(t('saved')); };
  $('#lo').onclick = async () => { await api('/auth/logout', { method: 'POST' }); state.user = null; state.unread = 0; go('/'); };
  $('#del').onclick = async () => { if (!(await confirmSheet(t('confirmDeleteAccount'), t('delete')))) return; await api('/me', { method: 'DELETE' }); state.user = null; go('/'); };
  const { listings } = await api('/listings?mine=1');
  const mine = $('#mine');
  mount(mine, listings.length ? html`<div class="grid">${listings.map((l) => html`<div>${cardTpl(l)}
      ${l.status === 'fix' ? html`<div class="fixnote"><b>${t('fixBanner')}</b> ${l.mod_note || ''}<a class="btn small" href="/sell?edit=${l.id}">✏️ ${t('fixNow')}</a></div>` : ''}
      ${l.status === 'expired' ? html`<div class="fixnote"><b>⏳ ${t('expiredBanner')}</b><button class="btn small" data-ext="${l.id}">${t('extend')}</button></div>`
        : l.status === 'active' && l.expires_at && new Date(l.expires_at) - Date.now() < 7 * 864e5 ? html`<div class="fixnote soft">⏳ ${t('expiresSoon').replace('%s', new Date(l.expires_at).toLocaleDateString(LOCALE()))}<button class="btn small" data-ext="${l.id}">${t('extend')}</button></div>` : ''}
      <div class="row myacts" style="margin-top:6px">${!['hidden', 'fix', 'expired'].includes(l.status) ? html`<button class="btn ghost small" data-st="${l.id}" data-to="${l.status === 'sold' ? 'active' : 'sold'}">${l.status === 'sold' ? t('markActive') : t('markSold')}</button>` : ''}
      <button class="btn ghost small" data-del="${l.id}">${t('delete')}</button></div></div>`)}</div>` : html`<p class="mut">${t('noListings')}</p>`);
  mine.querySelectorAll('[data-st]').forEach((b) => b.onclick = async () => { await api('/listings/' + b.dataset.st, { method: 'PATCH', body: { status: b.dataset.to } }); render(); });
  mine.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { if (!(await confirmSheet(t('confirmDelete'), t('delete')))) return; await api('/listings/' + b.dataset.del, { method: 'DELETE' }); render(); });
  mine.querySelectorAll('[data-ext]').forEach((b) => b.onclick = async () => { await api('/listings/' + b.dataset.ext, { method: 'PATCH', body: { extend: true } }); toast(t('extended')); render(); });
});

route(/^\/favorites$/, async (app) => {
  if (!state.user) return needLogin(app, '/favorites');
  const { listings } = await api('/favorites');
  mount(app, html`<div class="page"><h1>${t('favorites')}</h1>
    ${listings.length ? html`<div class="grid">${listings.map((l) => cardTpl(l))}</div>` : html`<p class="mut center">${t('noFavs')}</p>`}</div>`);
});

// Réduit la photo sur le téléphone avant l'envoi : ~300 Ko au lieu de 4 Mo, idéal en 3G.
async function shrinkPhoto(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch { return file; }
}

// ---------- Publier une annonce (3 étapes) ----------
// Champs de la sous-catégorie dans le formulaire « Vendre »
function attrFormTpl(d) {
  const fields = fieldsOf(d.category, d.subcategory);
  if (!fields.length) return '';
  return html`<div class="fgrid sellattrs">${fields.map((x) => {
    const v = d.attrs[x.id] ?? '';
    const lab = html`<label>${x[state.lang]}${x.unit ? ` (${x.unit})` : ''}${x.required ? ' *' : ''}</label>`;
    if (x.type === 'select') return html`<div>${lab}<select data-af="${x.id}"><option value="">—</option>${x.options.map((o) => html`<option value="${o.id}" ${raw(String(v) === o.id ? 'selected' : '')}>${o[state.lang]}</option>`)}</select></div>`;
    if (x.type === 'number') return html`<div>${lab}<input data-af="${x.id}" type="number" inputmode="numeric" min="${x.min ?? 0}" max="${x.max ?? ''}" value="${v}"></div>`;
    if (x.type === 'text') {
      const models = modelList(d.subcategory, x, d.attrs);
      // La fiche technique du modèle s'affiche juste sous le champ « Modèle ».
      const specs = x.id === 'model' && ['cars', 'motos', 'smartphones', 'computers', 'tv'].includes(d.subcategory) ? html`<div class="span2" id="specs">${specTpl(d)}</div>` : '';
      if (models?.length) return html`<div>${lab}<input data-af="${x.id}" maxlength="60" list="dl-${x.id}" placeholder="${t('modelHint')}" value="${v}"><datalist id="dl-${x.id}">${models.map((m) => html`<option value="${m}">`)}</datalist></div>${specs}`;
      return html`<div>${lab}<input data-af="${x.id}" maxlength="60" placeholder="${x.placeholder || ''}" value="${v}"></div>`;
    }
    if (x.type === 'multi') return html`<div class="span2">${lab}<div class="chips wrap">${x.options.map((o) => html`<button type="button" data-am="${x.id}" data-v="${o.id}" class="${(d.attrs[x.id] || []).includes(o.id) ? 'on' : ''}">${o[state.lang]}</button>`)}</div></div>`;
    return '';
  })}</div>`;
}

// Fiche technique du modèle choisi (voitures, téléphones) : Rjab propose, le vendeur choisit d'un geste.
let SPECS = null;
const loadSpecs = () => SPECS ? Promise.resolve(SPECS) : api('/specs').then((r) => (SPECS = r)).catch(() => null);
function specOf(d) {
  const table = SPECS?.specs?.[d.subcategory]?.[d.attrs.brand]; if (!table || !d.attrs.model) return null;
  const m = String(d.attrs.model).trim().toLowerCase();
  const key = Object.keys(table).find((k) => k.toLowerCase() === m) || Object.keys(table).find((k) => m.startsWith(k.toLowerCase() + ' '));
  return key ? { name: key, ...table[key] } : null;
}
function specTpl(d) {
  const sp = specOf(d); if (!sp) return '';
  const fields = fieldsOf(d.category, d.subcategory), fld = (id) => fields.find((x) => x.id === id);
  const chip = (id, v, label) => html`<button type="button" data-spec="${id}" data-v="${v}" class="${String(d.attrs[id] ?? '') === String(v) ? 'on' : ''}">${label}</button>`;
  const row = (title, chips) => html`<div class="specrow"><small>${title}</small><div class="chips wrap">${chips}</div></div>`;
  if (d.subcategory === 'cars') {
    const engines = sp.engines.filter((e) => !d.attrs.fuel || e.fuel === d.attrs.fuel);
    const trimBtn = (tv) => html`<button type="button" data-trim="${tv}" class="${d.attrs.trim === tv ? 'on' : ''}">${tv}</button>`;
    return html`<div class="specbox"><img src="${RJAB_IMG}" alt=""><div><b>${sp.name}</b> <span class="mut">· ${sp.from} – ${sp.to > new Date().getFullYear() ? t('today') : sp.to} · ${optName(fld('body'), sp.body)}</span>
      ${sp.fuels.length > 1 ? row(fld('fuel')[state.lang], sp.fuels.map((f) => chip('fuel', f, optName(fld('fuel'), f)))) : ''}
      ${row(t('pickEngine'), engines.map((e) => html`<button type="button" data-engine="${e.label}" data-fuel="${e.fuel}" class="${d.attrs.version === e.label ? 'on' : ''}">${e.label} <small>${optName(fld('fuel'), e.fuel)}</small></button>`))}
      ${sp.gearbox.length > 1 ? row(fld('gearbox')[state.lang], sp.gearbox.map((g) => chip('gearbox', g, optName(fld('gearbox'), g)))) : ''}
      ${sp.trims?.length ? row(fld('trim')?.[state.lang] || 'Finition', sp.trims.map(trimBtn)) : ''}
      ${row(fld('year')[state.lang], (() => { const ys = []; for (let y = Math.min(sp.to, new Date().getFullYear()); y >= sp.from && ys.length < 14; y--) ys.push(y); return ys.map((y) => chip('year', y, String(y))); })())}
      ${(() => { const auto = specAuto(d, sp); return auto.length ? html`<div class="row"><span class="mut">${t('specSuggest')} <b>${auto.map(([k, v]) => attrValue(fld(k), v)).join(' · ')}</b></span><button type="button" class="btn small" id="specapply">${t('apply')}</button></div>` : ''; })()}
    </div></div>`;
  }
  if (d.subcategory === 'motos') {
    return html`<div class="specbox"><img src="${RJAB_IMG}" alt=""><div><b>${sp.name}</b> <span class="mut">· ${sp.from} – ${sp.to > new Date().getFullYear() ? t('today') : sp.to} · ${sp.type} · ${sp.cc} cm³</span>
      ${row(fld('year')[state.lang], (() => { const ys = []; for (let y = Math.min(sp.to, new Date().getFullYear()); y >= sp.from && ys.length < 10; y--) ys.push(y); return ys.map((y) => chip('year', y, String(y))); })())}
    </div></div>`;
  }
  if (d.subcategory === 'smartphones') {
    return html`<div class="specbox"><img src="${RJAB_IMG}" alt=""><div><b>${sp.name}</b> <span class="mut">· ${t('releasedIn')} ${sp.year}</span>
      ${sp.storage.length ? row(fld('storage')[state.lang], sp.storage.map((v) => chip('storage', v, optName(fld('storage'), v)))) : ''}
      ${sp.ram.length > 1 ? row(fld('ram')[state.lang], sp.ram.map((v) => chip('ram', v, optName(fld('ram'), v)))) : ''}
      ${(() => { const auto = specAuto(d, sp); return auto.length ? html`<div class="row"><span class="mut">${t('specSuggest')} <b>${auto.map(([k, v]) => `${fld(k)[state.lang]} : ${attrValue(fld(k), v)}`).join(' · ')}</b></span><button type="button" class="btn small" id="specapply">${t('apply')}</button></div>` : ''; })()}
    </div></div>`;
  }
  if (d.subcategory === 'computers') {
    return html`<div class="specbox"><img src="${RJAB_IMG}" alt=""><div><b>${sp.name}</b> <span class="mut">· ${t('releasedIn')} ${sp.year} ${sp.screen ? '· ' + sp.screen + '"' : ''}</span>
      ${sp.cpu.length ? row('CPU', sp.cpu.map((v) => chip('cpu', v, v.toUpperCase()))) : ''}
      ${sp.ram.length > 1 ? row(fld('ram')?.[state.lang] || 'RAM', sp.ram.map((v) => chip('ram', v, v + ' Go'))) : ''}
      ${sp.storage.length ? row(fld('storage')?.[state.lang] || 'Stockage', sp.storage.map((v) => chip('storage', v, Number(v) >= 1000 ? Number(v) / 1000 + ' To' : v + ' Go'))) : ''}
    </div></div>`;
  }
  if (d.subcategory === 'tv') {
    return html`<div class="specbox"><img src="${RJAB_IMG}" alt=""><div><b>${sp.name}</b> <span class="mut">· ${t('releasedIn')} ${sp.year} · ${sp.panel}</span>
      ${sp.sizes.length ? row(fld('screen')?.[state.lang] || 'Taille', sp.sizes.map((v) => chip('screen', v, v + '"'))) : ''}
      <div class="specrow"><small>Résolution</small><div class="chips wrap">${sp.resolutions.map((r) => html`<span class="mut">${r}</span>`)}</div></div>
    </div></div>`;
  }
  return '';
}
// Ce qui n'a qu'une seule valeur possible pour ce modèle (et que le vendeur n'a pas encore rempli) : proposé en un clic.
function specAuto(d, sp) {
  const out = [], empty = (k) => d.attrs[k] == null || d.attrs[k] === '';
  if (d.subcategory === 'cars') {
    if (empty('body')) out.push(['body', sp.body]);
    if (empty('fuel') && sp.fuels.length === 1) out.push(['fuel', sp.fuels[0]]);
    if (empty('gearbox') && sp.gearbox.length === 1) out.push(['gearbox', sp.gearbox[0]]);
  } else if (d.subcategory === 'smartphones') {
    if (empty('ram') && sp.ram.length === 1) out.push(['ram', sp.ram[0]]);
    if (empty('storage') && sp.storage.length === 1) out.push(['storage', sp.storage[0]]);
  }
  return out;
}

route(/^\/sell$/, async (app, _m, params) => {
  if (!state.user) return needLogin(app, '/sell' + location.search);
  if (!state.user.profileComplete) return go('/me?next=' + encodeURIComponent('/sell'));
  const editId = params.get('edit');
  const d = { subcategory: '', attrs: {}, photos: [], condition: null, negotiable: false, exchange: false, delivery: false, is_gift: false, show_phone: false, title: '', description: '', category: '', price: '', governorate: state.user.governorate || '', city: '' };
  // Brouillon : si l'appli se ferme pendant « Vendre » (réseau, appel), on retrouve tout. Les photos non publiées sont gardées 1 jour par le serveur.
  const DRAFT = 'sellDraft:' + state.user.id;
  let draft = null;
  if (!editId) { try { draft = JSON.parse(localStorage[DRAFT] || 'null'); } catch { draft = null; } }
  if (draft && Date.now() - draft.at > 7 * 864e5) { localStorage.removeItem(DRAFT); draft = null; }
  // Un brouillon n'est digne de la question « reprendre ? » que s'il a vraiment du contenu.
  if (draft && !(draft.d?.photos?.length || draft.d?.title || draft.d?.description)) { localStorage.removeItem(DRAFT); draft = null; }
  let photosAt = draft?.photosAt || null;
  const keepDraft = () => {
    if (editId || !(d.photos.length || d.title || d.description)) return;
    if (d.photos.length && !photosAt) photosAt = Date.now();
    try { localStorage[DRAFT] = JSON.stringify({ at: Date.now(), step, d, photosAt }); } catch { /* stockage plein : tant pis */ }
  };
  if (!editId) { // pré-rempli par 3am Rjab (titre, catégorie, prix conseillé)
    if (params.get('title')) d.title = params.get('title').slice(0, 80);
    if (params.get('category')) d.category = params.get('category');
    if (params.get('sub') && subsOf(d.category).some((x) => x.id === params.get('sub'))) d.subcategory = params.get('sub');
    for (const [k, v] of params) if (k.startsWith('a.') && d.subcategory) {
      const fl = fieldsOf(d.category, d.subcategory).find((x) => x.id === k.slice(2));
      if (fl) d.attrs[fl.id] = fl.type === 'multi' ? v.split(',') : fl.type === 'number' ? Number(v) : v;
    }
    if (Number(params.get('price')) > 0) d.price = String(Math.round(Number(params.get('price'))));
    if (params.get('cond') && ['new', 'likenew', 'good', 'repair'].includes(params.get('cond'))) d.condition = params.get('cond');
  }
  if (editId) {
    const { listing } = await api('/listings/' + editId);
    Object.assign(d, { ...listing, price: listing.price ?? '', subcategory: listing.subcategory || '', attrs: listing.attrs || {} });
  }
  let step = 1;
  if (draft) {
    const ago = Math.round((Date.now() - draft.at) / 60e3);
    const ok = await new Promise((resolve) => {
      mount(app, html`<div class="page"><h1>📝 ${t('draftFound')}</h1><p class="mut">${t('draftHint').replace('%s', draft.d.title || '…').replace('%m', ago < 60 ? ago + ' min' : Math.round(ago / 60) + ' h')}</p>
        <button class="btn" id="dr1">${t('draftResume')}</button><button class="btn ghost" id="dr0">${t('draftRestart')}</button></div>`);
      $('#dr1').onclick = () => resolve(true); $('#dr0').onclick = () => resolve(false);
    });
    if (ok) { if (Date.now() - (draft.photosAt || draft.at) > 20 * 3600e3) { draft.d.photos = []; photosAt = null; } Object.assign(d, draft.d); step = d.photos.length ? draft.step || 1 : 1; }
    else { localStorage.removeItem(DRAFT); draft = null; }
  }
  const stepsBar = () => html`<div class="steps">${[1, 2, 3].map((i) => html`<i class="${i <= step ? 'on' : ''}"></i>`)}</div><p class="mut">${t('step')} ${step} ${t('of')} 3</p>`;
  const draw = () => {
    keepDraft();
    if (step === 1) {
      mount(app, html`<div class="page">${stepsBar()}<h1>${t('photosStep')}</h1><p class="mut">${t('photosHint')}</p>
        <div class="thumbs">${d.photos.map((p, i) => html`<div class="t"><img src="${photo(p, 'thumb')}" alt=""><button data-rm="${i}" aria-label="${t('delete')}">×</button></div>`)}
          ${d.photos.length < 8 ? html`<label class="add">${icon('plus')}<span>${t('addPhoto')}</span><input type="file" accept="image/*" multiple id="file"></label>` : ''}</div>
        <div class="err" id="er"></div><button class="btn" id="nx">${t('next')}</button></div>`);
      app.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { d.photos.splice(Number(b.dataset.rm), 1); draw(); });
      const file = $('#file');
      if (file) file.onchange = async () => {
        for (const f of [...file.files].slice(0, 8 - d.photos.length)) {
          $('#er').textContent = t('uploading');
          const fd = new FormData(); fd.append('photo', await shrinkPhoto(f), 'photo.jpg');
          try { d.photos.push((await api('/photos', { method: 'POST', body: fd })).id); } catch { toast(t('errorGeneric')); }
        }
        draw();
      };
      $('#nx').onclick = () => { if (!d.photos.length) return ($('#er').textContent = t('needPhoto')); step = 2; draw(); };
    } else if (step === 2) {
      mount(app, html`<div class="page">${stepsBar()}<h1>${t('infoStep')}</h1>
        <label for="ti">${t('title')}</label><input id="ti" maxlength="80" placeholder="${t('titlePh')}" value="${d.title}"><div id="guess"></div>
        <label>${t('category')}</label><div class="chips" style="flex-wrap:wrap">${state.meta.categories.map((c) => html`<button type="button" data-c="${c.id}" class="${d.category === c.id ? 'on' : ''}">${c[state.lang]}</button>`)}</div>
        ${subsOf(d.category).length ? html`<label>${t('subcategory')}</label><div class="chips" style="flex-wrap:wrap">${subsOf(d.category).map((x) => html`<button type="button" data-s="${x.id}" class="${d.subcategory === x.id ? 'on' : ''}">${x[state.lang]}</button>`)}</div>` : ''}
        ${attrFormTpl(d)}
        ${!['jobs', 'realestate'].includes(d.category) ? html`<label>${t('condition')}</label><div class="chips" style="flex-wrap:wrap">${['new', 'likenew', 'good', 'repair'].map((c) => html`<button type="button" data-cond="${c}" class="${d.condition === c ? 'on' : ''}">${t('cond_' + c)}</button>`)}</div>` : ''}
        <label for="de">${t('description')}</label><textarea id="de" maxlength="3000" placeholder="${t('descPh')}">${d.description}</textarea>
        <div class="err" id="er"></div><div class="row"><button class="btn ghost" id="bk">${t('back')}</button><button class="btn" id="nx">${t('next')}</button></div></div>`);
      const save = () => {
        d.title = $('#ti').value; d.description = $('#de').value; setTimeout(keepDraft);
        app.querySelectorAll('[data-af]').forEach((i) => { if (i.value === '') delete d.attrs[i.dataset.af]; else d.attrs[i.dataset.af] = i.type === 'number' ? Number(i.value) : i.value; });
      };
      app.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => { save(); if (d.category !== b.dataset.c) { d.subcategory = ''; d.attrs = {}; } d.category = b.dataset.c; draw(); });
      app.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => { save(); if (d.subcategory !== b.dataset.s) d.attrs = {}; d.subcategory = b.dataset.s; draw(); });
      app.querySelectorAll('[data-am]').forEach((b) => b.onclick = () => {
        save(); const set = new Set(d.attrs[b.dataset.am] || []); set.has(b.dataset.v) ? set.delete(b.dataset.v) : set.add(b.dataset.v); d.attrs[b.dataset.am] = [...set]; draw();
      });
      app.querySelectorAll('[data-cond]').forEach((b) => b.onclick = () => { save(); d.condition = d.condition === b.dataset.cond ? null : b.dataset.cond; draw(); });
      // La marque change la liste des modèles proposés
      const brandSel = app.querySelector('select[data-af="brand"]');
      if (brandSel && fieldsOf(d.category, d.subcategory).some((x) => x.id === 'model')) brandSel.onchange = () => { save(); delete d.attrs.model; delete d.attrs.version; draw(); };
      const forBrand = app.querySelector('select[data-af="forbrand"]');
      if (forBrand) forBrand.onchange = () => { save(); delete d.attrs.formodel; draw(); };
      // Modèle choisi → fiche technique proposée (années, moteurs, boîte, stockage…), le vendeur choisit.
      const modelIn = app.querySelector('input[data-af="model"]');
      if (modelIn && ['cars', 'motos', 'smartphones', 'computers', 'tv'].includes(d.subcategory)) {
        loadSpecs().then(() => { const box = $('#specs'); if (box && !box.innerHTML.trim() && specOf(d)) draw(); });
        modelIn.onchange = () => setTimeout(() => { save(); draw(); }); // après le « blur », sinon le navigateur proteste
      }
      app.querySelectorAll('[data-spec]').forEach((b) => b.onclick = () => { save(); const k = b.dataset.spec, v = b.dataset.v; d.attrs[k] = String(d.attrs[k]) === v ? undefined : (k === 'year' ? Number(v) : v); if (d.attrs[k] === undefined) delete d.attrs[k]; if (k === 'fuel' && d.attrs.version) delete d.attrs.version; draw(); });
      app.querySelectorAll('[data-engine]').forEach((b) => b.onclick = () => { save(); d.attrs.version = b.dataset.engine; d.attrs.fuel = b.dataset.fuel; draw(); });
      app.querySelectorAll('[data-trim]').forEach((b) => b.onclick = () => { save(); d.attrs.trim = d.attrs.trim === b.dataset.trim ? undefined : b.dataset.trim; if (d.attrs.trim === undefined) delete d.attrs.trim; draw(); });
      const sa = $('#specapply'); if (sa) sa.onclick = () => { save(); for (const [k, v] of specAuto(d, specOf(d))) d.attrs[k] = v; draw(); };
      // Marques de mode : liste des plus courantes, saisie libre possible.
      if (d.category === 'fashion') loadSpecs().then((r) => { const inp = app.querySelector('input[data-af="brand"]'); if (!inp || !r?.fashionBrands || inp.list) return;
        inp.setAttribute('list', 'dl-fbrand'); inp.insertAdjacentHTML('afterend', html`<datalist id="dl-fbrand">${r.fashionBrands.map((b) => html`<option value="${b}">`)}</datalist>`.s); });
      // Rjab lit le titre et propose catégorie / sous-catégorie / détails (sans rien imposer)
      let gt; const guess = async () => {
        const title = $('#ti')?.value.trim(); const box = $('#guess'); if (!box) return;
        if (!title || title.length < 4) { box.innerHTML = ''; return; }
        const desc = ($('#de')?.value || '').slice(0, 1500);
        let g; try { g = await api('/guess?title=' + encodeURIComponent(title) + (d.category ? '&category=' + d.category : '') + (desc ? '&desc=' + encodeURIComponent(desc) : '')); } catch { return; }
        if (!g.category) { box.innerHTML = ''; return; }
        const sameCat = g.category === d.category;
        const sub = g.sub && (!sameCat || !d.subcategory || d.subcategory === g.sub) ? g.sub : null;
        const targetSub = sub || (sameCat ? d.subcategory : null);
        const fields = fieldsOf(g.category, targetSub);
        const newAttrs = Object.entries(g.attrs || {}).filter(([k, v]) => fields.some((x) => x.id === k) && (!sameCat || d.attrs[k] == null || d.attrs[k] === '') && v !== '' && v != null);
        const parts = [];
        if (!sameCat) parts.push(catName(g.category));
        if (sub && sub !== d.subcategory) parts.push(subName(g.category, sub));
        for (const [k, v] of newAttrs) { const fl = fields.find((x) => x.id === k); parts.push(attrValue(fl, v)); }
        if (!parts.length) { box.innerHTML = ''; return; }
        mount(box, html`<div class="guessbox"><img src="${RJAB_IMG}" alt=""><span>${t('rjabGuess')} <b>${parts.join(' · ')}</b></span><button type="button" class="btn small" id="gap">${t('apply')}</button></div>`);
        $('#gap').onclick = () => {
          save();
          if (!sameCat) { d.category = g.category; d.subcategory = ''; d.attrs = {}; }
          if (sub) { if (d.subcategory !== sub) d.attrs = {}; d.subcategory = sub; }
          for (const [k, v] of newAttrs) d.attrs[k] = v;
          draw();
        };
      };
      $('#ti').oninput = () => { d.title = $('#ti').value; keepDraft(); clearTimeout(gt); gt = setTimeout(guess, 500); };
      $('#de').oninput = () => { d.description = $('#de').value; keepDraft(); clearTimeout(gt); gt = setTimeout(guess, 900); };
      if (d.title) guess();
      $('#bk').onclick = () => { save(); step = 1; draw(); };
      $('#nx').onclick = () => {
        save();
        if (d.title.trim().length < 3) return ($('#er').textContent = t('needTitle'));
        if (!d.category) return ($('#er').textContent = t('needCat'));
        if (subsOf(d.category).length && !d.subcategory) return ($('#er').textContent = t('needSub'));
        const miss = fieldsOf(d.category, d.subcategory).find((x) => x.required && (d.attrs[x.id] == null || d.attrs[x.id] === ''));
        if (miss) return ($('#er').textContent = t('needField') + ' ' + miss[state.lang]);
        if (d.description.trim().length < 20) return ($('#er').textContent = t('needDesc'));
        step = 3; draw();
      };
    } else {
      mount(app, html`<div class="page">${stepsBar()}${d.status === 'fix' && d.mod_note ? html`<div class="fixnote"><b>${t('fixBanner')}</b> ${d.mod_note}</div>` : ''}<div id="rcheck"></div><h1>${t('whereStep')}</h1>
        <div class="toggle gifttoggle"><div><b>🎁 ${t('giftQ')}</b><p class="mut" style="margin:4px 0 0">${t('giftHint')}</p></div><input type="checkbox" id="fgift" ${raw(d.is_gift ? 'checked' : '')}></div>
        ${!d.is_gift ? html`<label for="pr">${t('price')}</label><input id="pr" type="number" inputmode="numeric" min="0" placeholder="${t('pricePh')}" value="${d.price}">` : ''}
        <label for="go">${t('governorate')}</label><select id="go"><option value=""></option>
          ${state.meta.governorates.map((g) => html`<option value="${g.id}" ${raw(d.governorate === g.id ? 'selected' : '')}>${g[state.lang]}</option>`)}</select>
        <label for="ci">${t('city')}</label><input id="ci" maxlength="60" placeholder="${t('cityPh')}" value="${d.city}">
        ${!d.is_gift ? html`<div class="toggle"><span>💬 ${t('negotiable')}</span><input type="checkbox" id="fneg" ${raw(d.negotiable ? 'checked' : '')}></div>` : ''}
        <div class="toggle"><span>🔄 ${t('exchangeQ')}</span><input type="checkbox" id="fexc" ${raw(d.exchange ? 'checked' : '')}></div>
        <div class="toggle"><span>🚚 ${t('deliveryQ')}</span><input type="checkbox" id="fdel" ${raw(d.delivery ? 'checked' : '')}></div>
        ${state.user.phone ? html`<div class="toggle"><div><b>📞 ${t('showPhoneQ')}</b><p class="mut" style="margin:4px 0 0" dir="ltr">${state.user.phone.replace(/^\+216(\d{2})(\d{3})(\d{3})$/, '+216 $1 $2 $3')}</p></div><input type="checkbox" id="fph" ${raw(d.show_phone ? 'checked' : '')}></div>
        <p class="mut hint">${t('showPhoneHint')}</p>` : ''}
        <div class="err" id="er"></div><div class="row"><button class="btn ghost" id="bk">${t('back')}</button><button class="btn" id="pub">${editId ? t('save') : t('publish')}</button></div></div>`);
      const save = () => {
        d.is_gift = $('#fgift').checked;
        d.price = d.is_gift ? '' : ($('#pr')?.value ?? d.price);
        d.governorate = $('#go').value; d.city = $('#ci').value;
        d.negotiable = d.is_gift ? false : ($('#fneg')?.checked || false);
        d.exchange = $('#fexc').checked; d.delivery = $('#fdel').checked;
        if ($('#fph')) d.show_phone = $('#fph').checked; keepDraft();
      };
      $('#fgift').onchange = () => { save(); draw(); };
      app.querySelectorAll('input, select').forEach((i) => { if (i.id !== 'fgift') i.addEventListener('change', save); });
      // Les champs texte (prix, ville) ne déclenchent « change » qu'à la perte de focus. On garde le brouillon à chaque frappe aussi.
      ['pr', 'ci'].forEach((id) => { const el = $('#' + id); if (el) el.addEventListener('input', save); });
      $('#bk').onclick = () => { save(); step = 2; draw(); };
      rjabCheck();
      $('#pub').onclick = async (e) => {
        save();
        if (!d.governorate) return ($('#er').textContent = t('needGov'));
        e.target.disabled = true;
        const body = { subcategory: d.subcategory || null, attrs: d.attrs, condition: d.condition, negotiable: d.negotiable, exchange: d.exchange, delivery: d.delivery, isGift: d.is_gift, showPhone: !!d.show_phone, title: d.title, description: d.description, category: d.category, price: d.is_gift ? null : (d.price === '' ? null : Math.round(Number(d.price))), governorate: d.governorate, city: d.city, photos: d.photos };
        try {
          const id = editId ? (await api('/listings/' + editId, { method: 'PATCH', body }), editId) : (await api('/listings', { method: 'POST', body })).id;
          if (!editId) localStorage.removeItem(DRAFT);
          toast(editId ? (d.status === 'fix' ? t('fixedBack') : t('saved')) : t('published')); go('/annonce/' + id);
        } catch (err) {
          e.target.disabled = false;
          $('#er').textContent = err.code === 'bad_words' ? t('badWords').replace('%s', err.data?.word || '') : err.code === 'desc_short' ? t('needDesc') : err.code === 'photo_needed' ? t('needPhoto') : t('errorGeneric');
        }
      };
    }
  };
  // 3am Rjab relit l'annonce avant publication : il propose ce qu'il a trouvé dans le texte (ajouté si le vendeur dit oui)
  // et rappelle ce qui manque pour vendre plus vite. Rien n'est imposé, sauf les champs obligatoires déjà vérifiés.
  let rjabSkip = false;
  async function rjabCheck() {
    const box = $('#rcheck'); if (!box || !d.category) return;
    const fields = fieldsOf(d.category, d.subcategory);
    const empty = (id) => d.attrs[id] == null || d.attrs[id] === '' || (Array.isArray(d.attrs[id]) && !d.attrs[id].length);
    let found = [];
    if (!rjabSkip && d.subcategory) {
      try {
        const g = await api('/guess?title=' + encodeURIComponent(d.title) + '&category=' + d.category + '&desc=' + encodeURIComponent(d.description.slice(0, 1500)));
        found = Object.entries(g.attrs || {}).filter(([k, v]) => v != null && v !== '' && empty(k) && fields.some((f) => f.id === k));
      } catch { /* hors ligne : pas grave */ }
    }
    const missing = fields.filter((f) => f.filter && empty(f.id) && !found.some(([k]) => k === f.id)).slice(0, 4);
    const tips = [];
    if (d.photos.length < 3) tips.push(t('tipPhotos'));
    if (!d.is_gift && (d.price === '' || d.price == null)) tips.push(t('tipPrice'));
    if (d.description.trim().length < 60) tips.push(t('tipDesc'));
    if (!['jobs', 'realestate'].includes(d.category) && !d.condition) tips.push(t('tipCond'));
    const checks = [d.photos.length >= 3, d.is_gift || (d.price !== '' && d.price != null), d.description.trim().length >= 60, ...fields.filter((f) => f.filter).map((f) => !empty(f.id))];
    const score = Math.round(checks.filter(Boolean).length / checks.length * 100);
    if (!found.length && !missing.length && !tips.length) { mount(box, html`<div class="rjabcheck ok"><img src="${RJAB_IMG}" alt=""><div><b>${t('rjabAllGood')}</b></div></div>`); return; }
    mount(box, html`<div class="rjabcheck"><img src="${RJAB_IMG}" alt=""><div><b>${t('rjabCheck')}</b> <span class="mut">· ${t('scoreLabel')} ${score} %</span>
      <div class="meter"><i style="width:${score}%"></i></div>
      ${found.length ? html`<p>${t('rjabFound')} <b>${found.map(([k, v]) => { const f = fields.find((x) => x.id === k); return `${f[state.lang]} : ${attrValue(f, v)}`; }).join(' · ')}</b>. ${t('rjabAddQ')}</p>
        <div class="row"><button type="button" class="btn small" id="rjy">${t('yesAdd')}</button><button type="button" class="btn ghost small" id="rjn">${t('noThanks')}</button></div>` : ''}
      ${missing.length ? html`<p>${t('rjabMissing')} <b>${missing.map((f) => f[state.lang]).join(', ')}</b> <button type="button" class="linkbtn" id="rjc">${t('complete')}</button></p>` : ''}
      ${tips.length ? html`<ul>${tips.map((x) => html`<li>${x}</li>`)}</ul>` : ''}</div></div>`);
    const keep = () => { if ($('#fgift')) d.is_gift = $('#fgift').checked; if ($('#pr')) d.price = $('#pr').value; d.governorate = $('#go').value; d.city = $('#ci').value; if ($('#fneg')) d.negotiable = $('#fneg').checked; d.exchange = $('#fexc').checked; d.delivery = $('#fdel').checked; };
    if ($('#rjy')) $('#rjy').onclick = () => { keep(); for (const [k, v] of found) d.attrs[k] = v; toast(t('added')); draw(); };
    if ($('#rjn')) $('#rjn').onclick = () => { rjabSkip = true; keep(); draw(); };
    if ($('#rjc')) $('#rjc').onclick = () => { keep(); step = 2; draw(); };
  }
  draw();
});

// ---------- Messagerie ----------
route(/^\/messages$/, async (app) => {
  if (!state.user) return needLogin(app, '/messages');
  const { conversations } = await api('/conversations');
  mount(app, html`<div class="page"><h1>${t('messages')}</h1>
    ${conversations.length ? conversations.map((c) => html`<a class="conv" href="/c/${c.id}">
      <img src="${c.photo ? photo(c.photo, 'thumb') : ''}" alt="">
      <div class="cb"><b>${c.other_name || '?'} · ${c.title}</b><span>${c.last_body || ''}</span></div>
      ${c.unread ? html`<span class="un">${c.unread}</span>` : ''}</a>`) : html`<p class="mut center">${t('noMessages')}</p>`}</div>`);
});

route(/^\/c\/(\d+)$/, async (app, m) => {
  if (!state.user) return needLogin(app, '/messages');
  const id = m[1];
  let last = 0;
  const first = await api(`/conversations/${id}`);
  const c = first.conversation;
  mount(app, html`<div class="chat">
    <div class="head"><button class="ibtn" style="background:none;width:40px;height:40px" data-back="/messages" aria-label="${t('back')}">${icon('back', 'flip')}</button>
      <a href="/annonce/${c.listingId}"><b>${c.otherName || '?'}</b><small>${c.title} · ${fmtPrice(c.price)}</small></a>
      <button class="ibtn delconv" id="dblock" aria-label="${c.blockedByMe ? t('unblock') : t('block')}" title="${c.blockedByMe ? t('unblock') : t('block')}">${c.blockedByMe ? '🔓' : '⛔'}</button>
      <button class="ibtn delconv" id="dconv" aria-label="${t('delConv')}" title="${t('delConv')}">🗑</button></div>
    <div class="msgs" id="msgs"><div class="safety" style="align-self:stretch;margin:0 0 10px">${t('safety')}</div></div>
    ${c.blockedByMe || c.blockedMe ? html`<div class="blocked-note">${c.blockedByMe ? t('youBlocked') : t('blockedYou')}</div>` : ''}
    <form id="mf" ${raw(c.blockedByMe || c.blockedMe ? 'hidden' : '')}><textarea id="mi" class="chatbox" rows="1" autocomplete="off" enterkeyhint="send" maxlength="2000" placeholder="${t('writeMsg')}" aria-label="${t('writeMsg')}"></textarea><button aria-label="${t('send')}">${icon('send', 'flip')}</button></form></div>`);
  const box = $('#msgs');
  const add = (list) => {
    for (const msg of list) {
      if (msg.id <= last) continue; last = msg.id;
      box.insertAdjacentHTML('beforeend', html`<div class="bubble ${msg.mine ? 'mine' : ''} ${msg.deleted ? 'gone' : ''}" data-mid="${msg.id}">${msg.deleted ? html`🚫 ${t('msgDeleted')}` : msg.body}<time>${fmtTime(msg.created_at)}</time>${msg.mine && !msg.deleted ? html`<button class="mdel" data-mdel="${msg.id}" aria-label="${t('delete')}">✕</button>` : ''}${!msg.mine && !msg.deleted ? html`<button class="mrep" data-mrep="${msg.id}" aria-label="${t('reportMsg')}" title="${t('reportMsg')}">🚩</button>` : ''}</div>${msg.risky ? html`<div class="riskwarn">⚠️ ${t('riskWarn')}</div>` : ''}`.s);
    }
    box.scrollTop = box.scrollHeight;
  };
  add(first.messages);
  refreshUnread();
  box.addEventListener('click', async (e) => {
    const r = e.target.closest('[data-mrep]');
    if (r) {
      if (r.disabled || !(await confirmSheet(t('reportMsgQ'), t('reportMsg')))) return;
      try { await api(`/conversations/${id}/messages/${r.dataset.mrep}/report`, { method: 'POST', body: {} }); r.disabled = true; r.classList.add('done'); toast(t('reportMsgDone')); } catch { toast(t('errorGeneric')); }
      return;
    }
    const b = e.target.closest('[data-mdel]'); if (!b) return;
    if (!(await confirmSheet(t('delMsgQ'), t('delete')))) return;
    try { await api(`/conversations/${id}/messages/${b.dataset.mdel}`, { method: 'DELETE' }); const el = b.closest('.bubble'); el.classList.add('gone'); el.innerHTML = `🚫 ${t('msgDeleted')}`; } catch { toast(t('errorGeneric')); }
  });
  // Bloquer : plus aucun message entre vous deux (et il ne voit plus ton numéro).
  $('#dblock').onclick = async () => {
    if (!c.blockedByMe && !(await confirmSheet(t('blockQ').replace('%s', c.otherName || '?'), t('block')))) return;
    await api(`/users/${c.otherId}/block`, { method: c.blockedByMe ? 'DELETE' : 'PUT' });
    toast(c.blockedByMe ? t('unblocked') : t('blockedDone')); render();
  };
  $('#dconv').onclick = async () => { if (!(await confirmSheet(t('delConvQ'), t('delConv')))) return; await api(`/conversations/${id}`, { method: 'DELETE' }); refreshUnread(); go('/messages'); };
  // Après un vrai échange, l'acheteur peut noter le vendeur (étoiles + petit mot).
  if (c.canReview) {
    let stars = 0;
    box.insertAdjacentHTML('beforeend', html`<div class="reviewbox" id="rv"><b>${t('reviewAsk')} ${c.otherName || ''} ?</b>
      <div class="stars">${[1, 2, 3, 4, 5].map((n) => html`<button type="button" data-star="${n}" aria-label="${n}/5">★</button>`)}</div>
      <input id="rvc" maxlength="300" placeholder="${t('reviewPh')}"><button class="btn small" id="rvs" disabled>${t('send')}</button></div>`.s);
    box.querySelectorAll('[data-star]').forEach((b) => b.onclick = () => { stars = Number(b.dataset.star); box.querySelectorAll('[data-star]').forEach((x) => x.classList.toggle('on', Number(x.dataset.star) <= stars)); $('#rvs').disabled = false; });
    $('#rvs').onclick = async () => { try { await api(`/conversations/${id}/review`, { method: 'POST', body: { rating: stars, comment: $('#rvc').value } }); $('#rv').innerHTML = `<b>${t('reviewThanks')}</b>`; } catch { toast(t('errorGeneric')); } };
    box.scrollTop = box.scrollHeight;
  }
  if ($('#mi')) chatbox($('#mi'));
  $('#mf').onsubmit = async (e) => {
    e.preventDefault();
    const body = $('#mi').value.trim(); if (!body) return;
    $('#mi').value = '';
    let r;
    try { r = await api(`/conversations/${id}/messages`, { method: 'POST', body: { body } }); } catch (err) {
      $('#mi').value = body; return toast(err.code === 'bad_words' ? t('msgRude').replace('%s', err.data?.word || '') : err.code === 'blocked' ? t('blockedShort') : t('errorGeneric'));
    }
    add([r.message]);
    askPush('message');
  };
  const timer = setInterval(async () => {
    if (document.hidden) return;
    try { add((await api(`/conversations/${id}?after=${last}`)).messages); } catch {}
  }, 4000);
  return () => clearInterval(timer);
});

// ---------- Administration (réservée aux comptes admin, en français) ----------
// Carte « Repartir à zéro » : efface la démo, ou tout sauf les comptes admin. Irréversible : il faut taper EFFACER.
async function resetCard(box) {
  const r = await api('/admin/reset');
  mount(box, html`<h2>🧹 Repartir à zéro (avant la mise en production)</h2>
    <p class="mut">Irréversible. Les réglages, les mots interdits et le cerveau de Rjab sont gardés. Après ça, les annonces de démonstration ne reviennent plus.</p>
    <label class="radio"><input type="radio" name="rs" value="demo" checked> <span><b>Seulement la démo</b> : ${r.demo.listings} annonce(s) et ${r.demo.users} vendeur(s) fictifs.</span></label>
    <label class="radio"><input type="radio" name="rs" value="all"> <span><b>Tout</b> : ${r.all.listings} annonce(s), ${r.all.messages} message(s), favoris, alertes, et ${r.all.users} compte(s) non admin.</span></label>
    <form id="rsf" class="adm-search"><input name="c" autocomplete="off" placeholder="Tape EFFACER pour confirmer"><button class="btn small" style="background:#B8000F">Effacer</button></form><p class="err" id="rse"></p>`);
  box.querySelector('#rsf').onsubmit = async (e) => {
    e.preventDefault();
    const scope = box.querySelector('[name=rs]:checked').value, c = e.target.c.value.trim();
    if (c !== 'EFFACER') { box.querySelector('#rse').textContent = 'Tape EFFACER en majuscules.'; return; }
    try { const x = await api('/admin/reset', { method: 'POST', body: { scope, confirm: c } }); toast(`C'est fait : ${x.listings} annonce(s) et ${x.users} compte(s) retirés.`); resetCard(box); }
    catch (err) { box.querySelector('#rse').textContent = 'Erreur : ' + (err.code || err.message); }
  };
}
const ADM_TABS = [['dash', '📊 Tableau de bord'], ['visitors', '👣 Visiteurs'], ['reports', '🚩 Signalements'], ['listings', '📦 Annonces'], ['photos', '🖼 Photos'], ['users', '👥 Comptes'], ['reposts', '📥 Reprises Facebook'], ['words', '🤬 Mots interdits'], ['log', '📜 Journal'], ['brain', '🧠 Cerveau de Rjab'], ['rjab', '🎓 École de Rjab'], ['groq', '⚡ Rjab × Groq'], ['bureau', '🏢 Bureau virtuel']];
const ADM_ACT = { brain_add: '🧠 Mot ajouté au cerveau', brain_del: '🧠 Mot retiré du cerveau', brain_import: '🧠 Import de mots', brain_reply: '🧠 Réponse de Rjab modifiée', good_add: '✅ Mot autorisé', good_del: 'Mot autorisé retiré', ban: '⛔ Banni', unban: '✅ Débanni / réactivé', suspend: '⏸ Suspendu', verify: '☑️ Vérifié', unverify: 'Vérification retirée', wa_reset: '📵 Vérification WhatsApp retirée', hide: '🙈 Annonce masquée', fix: '↩️ Renvoyée au vendeur pour correction', fixed: '✏️ Corrigée par le vendeur', word_add: '🤬 Mot interdit ajouté', word_del: 'Mot interdit retiré', restore: '👁 Annonce remise en ligne', delete: '🗑 Annonce supprimée', dismiss: '👌 Signalement classé', msg_report_done: '💬 Signalement de message traité', groq_on: '⚡ Groq activé pour Rjab', groq_off: '⏸ Groq coupé (Rjab seul)', groq_batch: '🎓 Session d\'apprentissage Groq', rjab_ai_del: '🧠 Réponse Groq retirée', rjab_ai_keep: '⭐ Réponse Groq gardée' };
const ST_LABEL = { fix: 'À corriger', active: 'En ligne', sold: 'Vendue', hidden: 'Masquée', expired: 'Expirée', deleted: 'Supprimée', suspended: 'Suspendue (compte banni)' };
const dt = (d) => d ? new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
const userState = (u) => u.banned ? html`<span class="tag bad">Banni</span>` : u.suspended_until && new Date(u.suspended_until) > new Date() ? html`<span class="tag warn">Suspendu jusqu'au ${dt(u.suspended_until)}</span>` : html`<span class="tag ok">Actif</span>`;
// ---------- Cerveau de 3am Rjab : ce qu'il sait (mots, phrases, réponses), modifiable, et un testeur ----------
const BR_KIND = { cat: 'Rubrique', gov: 'Gouvernorat', syn: 'Synonyme' };
const BR_SRC = { base: ['base', 'g'], admin: ['ajouté', 'y'], ecole: ['école', 'y'], auto: ['🤖 appris seul', 'y'] };
const BR_LANG = { tn: 'derja', ar: 'derja AR', msa: 'arabe', fr: 'français', en: 'anglais' };
async function brainPage(app, params) {
  const sub = params.get('s') || 'words';
  const tabs = [['words', 'Mots et synonymes'], ['phrases', 'Phrases → intentions'], ['replies', 'Réponses (5 langues)'], ['test', 'Tester']];
  const head = (extra = '') => html`${admHead(app, 'brain')}<p class="mut">Tout ce que 3am Rjab connaît, sans IA externe. Ce que tu ajoutes ou retires marche tout de suite. Rien de grossier ne peut y entrer.${raw(extra)}</p>
    <div class="chips brain-tabs">${tabs.map(([k, n]) => html`<a href="/admin?t=brain&s=${k}" class="chip ${sub === k ? 'on' : ''}">${n}</a>`)}</div>`;
  if (sub === 'words') {
    const qs = params.get('q') || '', lang = params.get('lang') || '', kind = params.get('kind') || '';
    const r = await api('/admin/brain?' + new URLSearchParams({ q: qs, lang, kind }));
    const valueLabel = (w) => w.kind === 'cat' ? (r.categories.find((c) => c.id === w.value)?.fr || w.value) : w.kind === 'gov' ? (r.governorates.find((g) => g.id === w.value)?.fr || w.value) : '= ' + w.value;
    const L = r.counts.byLang;
    mount(app, html`<div class="page adm">${head(` <b>${r.counts.words.toLocaleString('fr-FR')} mots</b> (derja ${(L.tn || 0) + (L.ar || 0)}, arabe ${L.msa || 0}, français ${L.fr || 0}, anglais ${L.en || 0}) · <b>${r.counts.phrases}</b> phrases types · <b>${r.counts.replies}</b> réponses.`)}
      <form id="bq" class="adm-search"><input name="q" value="${qs}" placeholder="Chercher un mot (ex : karhba)">
        <select name="lang"><option value="">Toutes langues</option>${Object.entries(BR_LANG).map(([k, n]) => html`<option value="${k}" ${raw(lang === k ? 'selected' : '')}>${n}</option>`)}</select>
        <select name="kind"><option value="">Tous types</option>${Object.entries(BR_KIND).map(([k, n]) => html`<option value="${k}" ${raw(kind === k ? 'selected' : '')}>${n}</option>`)}</select><button class="btn small">OK</button></form>
      <details class="brain-add"><summary class="btn small">+ Ajouter un mot</summary>
        <form id="ba" class="adm-search"><input name="word" maxlength="60" placeholder="Mot (ex : bagnole)" required>
          <select name="kind" id="bak">${Object.entries(BR_KIND).map(([k, n]) => html`<option value="${k}">${n}</option>`)}</select>
          <select name="cat" id="bac">${r.categories.map((c) => html`<option value="${c.id}">${c.fr}</option>`)}</select>
          <select name="gov" id="bag" hidden>${r.governorates.map((g) => html`<option value="${g.id}">${g.fr}</option>`)}</select>
          <input name="syn" id="bas" maxlength="60" placeholder="veut dire (ex : voiture)" hidden>
          <select name="lang">${Object.entries(BR_LANG).map(([k, n]) => html`<option value="${k}">${n}</option>`)}</select><button class="btn small">Ajouter</button></form>
        <p class="mut">Plusieurs d'un coup : une ligne par mot « mot;type;valeur;langue » (type = cat, gov ou syn).</p>
        <form id="bi"><textarea name="csv" rows="4" placeholder="bagnole;cat;vehicles;fr&#10;mestir;gov;monastir;tn&#10;telfoun;syn;telephone;tn"></textarea><button class="btn small">Importer</button></form></details>
      <a class="btn ghost small" href="/api/admin/brain/words.csv" download>⬇️ Exporter tout (CSV)</a>
      <table class="brain"><thead><tr><th>Mot</th><th>Langue</th><th>Veut dire</th><th>Type</th><th>Source</th><th></th></tr></thead><tbody>
      ${r.words.map((w, i) => html`<tr><td dir="auto"><b>${w.word}</b></td><td>${w.lang ? html`<span class="pill">${BR_LANG[w.lang] || w.lang}</span>` : ''}</td><td dir="auto">${valueLabel(w)}</td><td>${BR_KIND[w.kind]}</td>
        <td><span class="pill ${(BR_SRC[w.source] || [])[1]}">${(BR_SRC[w.source] || [w.source])[0]}</span></td><td><button class="btn ghost small" data-rm="${i}" title="Retirer">🗑</button></td></tr>`)}</tbody></table>
      <p class="mut">${r.total > r.words.length ? `${r.words.length} affichés sur ${r.total} : affine la recherche.` : `${r.total} mot(s).`} Retirer un mot « base » le désactive seulement (tu peux le rajouter).</p></div>`);
    $('#bq').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); go('/admin?t=brain&s=words&' + new URLSearchParams([...f].filter(([, v]) => v))); };
    $('#bak').onchange = (e) => { const k = e.target.value; $('#bac').hidden = k !== 'cat'; $('#bag').hidden = k !== 'gov'; $('#bas').hidden = k !== 'syn'; };
    $('#ba').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target; const k = f.kind.value;
      try { await api('/admin/brain/words', { method: 'POST', body: { word: f.word.value, kind: k, value: k === 'cat' ? f.cat.value : k === 'gov' ? f.gov.value : f.syn.value, lang: f.lang.value } }); toast('Rjab connaît ce mot ✔'); render(); }
      catch (err) { toast(err.code === 'bad_words' ? 'Mot grossier refusé' : 'Vérifie le mot et sa valeur'); }
    };
    $('#bi').onsubmit = async (e) => { e.preventDefault(); const r2 = await api('/admin/brain/import', { method: 'POST', body: { csv: e.target.csv.value } }); toast(`${r2.added} mot(s) ajouté(s)${r2.errors.length ? `, ${r2.errors.length} refusé(s)` : ''}`); render(); };
    app.querySelectorAll('[data-rm]').forEach((b) => b.onclick = async () => {
      const w = r.words[Number(b.dataset.rm)]; if (!confirm(`Retirer « ${w.word} » du cerveau de Rjab ?`)) return;
      await api('/admin/brain/words/remove', { method: 'POST', body: w }); toast('Retiré ✔'); render();
    });
  } else if (sub === 'phrases') {
    const qs = params.get('q') || '';
    const r = await api('/admin/brain/phrases?q=' + encodeURIComponent(qs));
    const IL = { sell: 'Vendre / publier', price: 'Prix', alertCreate: 'Créer une alerte', favorites: 'Mes favoris', alerts: 'Mes alertes', messages: 'Mes messages', mine: 'Mes annonces', reco: 'Propositions / salutation', help: 'Aide', title: 'Aide au titre', search: 'Recherche', talk: 'Politesse', lang: 'Changer de langue', faq: 'Question sur Swikna', none: '?' };
    mount(app, html`<div class="page adm">${head()}
      <form id="pq" class="adm-search"><input name="q" value="${qs}" placeholder="Chercher une phrase"><button class="btn small">OK</button></form>
      <form id="pa" class="adm-search"><input name="text" maxlength="200" placeholder="Nouvelle phrase (ex : 3andi karhba n7eb nbi3ha)" required>
        <select name="intent">${r.intents.map((i) => html`<option value="${i}">${IL[i] || i}</option>`)}</select><button class="btn small">Apprendre</button></form>
      <table class="brain"><thead><tr><th>Phrase</th><th>Il comprend</th><th>Source</th><th></th></tr></thead><tbody>
      ${r.phrases.map((p) => html`<tr><td dir="auto">${p.text}</td><td>${IL[p.intent] || p.intent}</td><td><span class="pill ${(BR_SRC[p.source] || [])[1]}">${(BR_SRC[p.source] || [p.source])[0]}</span></td>
        <td>${p.id ? html`<button class="btn ghost small" data-pdel="${p.id}">🗑</button>` : ''}</td></tr>`)}</tbody></table>
      <p class="mut">${r.total} phrase(s). Les phrases « base » sont l'examen de Rjab (il doit toutes les réussir) : elles ne se suppriment pas.</p></div>`);
    $('#pq').onsubmit = (e) => { e.preventDefault(); go('/admin?t=brain&s=phrases&q=' + encodeURIComponent(e.target.q.value)); };
    $('#pa').onsubmit = async (e) => { e.preventDefault(); try { await api('/admin/rjab/teach', { method: 'POST', body: { kind: 'intent', text: e.target.text.value, value: e.target.intent.value } }); toast('Rjab a appris ✔'); render(); } catch (err) { toast(err.code === 'bad_words' ? 'Phrase grossière refusée' : 'Erreur'); } };
    app.querySelectorAll('[data-pdel]').forEach((b) => b.onclick = async () => { await api('/admin/rjab/learned/' + b.dataset.pdel, { method: 'DELETE' }); render(); });
  } else if (sub === 'replies') {
    const r = await api('/admin/brain/replies');
    const fq = (params.get('q') || '').toLowerCase();
    const list = r.replies.filter((x) => !fq || x.key.toLowerCase().includes(fq) || Object.values(x.texts).some((v) => String(v.custom || v.base || '').toLowerCase().includes(fq)));
    mount(app, html`<div class="page adm">${head()}
      <p class="mut">Chaque phrase de Rjab dans ses 5 langues. Garde les mots entre accolades ({n}, {title}…) : Rjab les remplace. Plusieurs versions : sépare-les par « || », il en choisira une au hasard. Vide = phrase de base.</p>
      <form id="rq" class="adm-search"><input name="q" value="${params.get('q') || ''}" placeholder="Chercher (ex : alerte, merci, prix)"><button class="btn small">OK</button></form>
      ${list.slice(0, 60).map((x) => html`<details class="reply-card"><summary><b>${x.key}</b> <span class="mut" dir="auto">${String(x.texts.fr.custom || x.texts.fr.base || x.texts.tn.base || '').slice(0, 90)}</span>${Object.values(x.texts).some((v) => v.custom) ? html` <span class="pill y">modifiée</span>` : ''}</summary>
        ${Object.entries(r.langs).map(([l, n]) => html`<label>${n}</label><textarea data-key="${x.key}" data-lang="${l}" rows="2" dir="${['ar', 'msa'].includes(l) ? 'rtl' : 'ltr'}" placeholder="${x.texts[l].base || ''}">${x.texts[l].custom || ''}</textarea>`)}
        <button class="btn small" data-save="${x.key}">Enregistrer</button></details>`)}
      ${list.length > 60 ? html`<p class="mut">${list.length - 60} autres : affine la recherche.</p>` : ''}</div>`);
    $('#rq').onsubmit = (e) => { e.preventDefault(); go('/admin?t=brain&s=replies&q=' + encodeURIComponent(e.target.q.value)); };
    app.querySelectorAll('[data-save]').forEach((b) => b.onclick = async () => {
      for (const ta of app.querySelectorAll(`textarea[data-key="${b.dataset.save}"]`)) {
        const x = r.replies.find((y) => y.key === b.dataset.save); const before = x.texts[ta.dataset.lang].custom || '';
        if (ta.value.trim() === before) continue;
        try { await api('/admin/brain/replies', { method: 'PUT', body: { key: b.dataset.save, lang: ta.dataset.lang, text: ta.value } }); }
        catch (err) { return toast(err.code === 'missing_vars' ? `Il manque ${err.data.vars.join(', ')} (${r.langs[ta.dataset.lang]})` : err.code === 'bad_words' ? 'Grossièreté refusée' : 'Erreur'); }
      }
      toast('Réponse enregistrée ✔');
    });
  } else {
    mount(app, html`<div class="page adm">${head()}
      <form id="tf" class="adm-search"><input name="t" maxlength="300" placeholder="Tape une phrase comme un visiteur (ex : ya3tik saha, a5er soum lel karhba ?)" required><button class="btn small">Tester</button></form>
      <div id="tr"></div></div>`);
    $('#tf').onsubmit = async (e) => {
      e.preventDefault(); const r = await api('/admin/brain/test', { method: 'POST', body: { text: e.target.t.value } });
      const f = r.filters || {};
      mount($('#tr'), html`<div class="brain-test"><p>Langue : <span class="pill">${BR_LANG[r.lang] || r.lang}</span> ${r.sure ? '' : html`<span class="mut">(message ambigu : langue par défaut)</span>`}
        · Intention : <span class="pill">${r.intent}</span>${r.learned ? html` <span class="mut">(par ressemblance ${Math.round(r.learned * 100)} %)</span>` : ''}
        ${f.category ? html` · Rubrique : ${catName(f.category)}` : ''}${f.governorate ? html` · ${govName(f.governorate)}` : ''}${f.max ? html` · ≤ ${f.max} DT` : ''}${f.q ? html` · mots : « ${f.q} »` : ''}
        · Gros mot : ${r.bad ? html`<span class="pill r">« ${r.bad} »</span>` : html`<span class="pill g">aucun</span>`}</p>
        <p dir="auto"><b>Réponse :</b> ${r.reply}</p></div>`);
    };
  }
}
function admHead(app, tab) {
  return html`<div class="adm-head"><h1>Administration</h1><nav class="adm-tabs">${ADM_TABS.map(([k, n]) => html`<a href="/admin?t=${k}" class="${tab === k ? 'on' : ''}">${n}</a>`)}</nav></div>`;
}
// Panneau « Rjab × Groq » : interrupteur, compteurs, session d'apprentissage (barre de progression).
let groqTimer = null;
async function groqPage(app) {
  clearTimeout(groqTimer);
  const n = (x) => Number(x || 0).toLocaleString('fr-FR');
  const draw = (s) => {
    const pct = Math.min(100, Math.round((s.usedToday / (s.dailyMax || 1)) * 100));
    const j = s.job || {}, jp = j.total ? Math.round((j.done / j.total) * 100) : 0;
    mount(app, html`<div class="page adm">${admHead(app, 'groq')}
      <div class="groq-card">
        <div class="row" style="justify-content:space-between;align-items:center"><div><b>Groq pour Rjab</b>
          <span class="groq-badge ${s.on ? 'on' : 'off'}">${s.on ? '● ACTIVÉ' : s.hasKey ? '● COUPÉ' : '● PAS DE CLÉ'}</span></div>
          ${s.hasKey ? html`<button class="btn ${s.enabled ? 'ghost' : ''}" id="gtg">${s.enabled ? '⏸ Couper Groq' : '⚡ Activer Groq'}</button>` : ''}</div>
        <p class="mut">${!s.hasKey ? 'La clé GROQ_API_KEY n\'est pas posée dans Render : Rjab répond seul.' : s.enabled ? `Quand Rjab ne comprend pas, il demande à Groq (${s.model}) puis retient la réponse.` : 'Rjab se débrouille seul : ses règles et tout ce qu\'il a déjà appris. Aucun appel à Groq.'}</p>
        ${s.lastError ? html`<p class="groq-err">⚠️ Groq a refusé le dernier appel (erreur ${s.lastError.status}${s.lastError.message ? ` : ${s.lastError.message}` : ''}).</p>` : ''}
      </div>
      <div class="adm-kpis">
        <div class="adm-kpi"><b>${n(s.tokens)}</b><span>tokens consommés depuis le début</span></div>
        <div class="adm-kpi"><b>${n(s.calls)}</b><span>appels à Groq</span></div>
        <div class="adm-kpi"><b>${n(s.learnedLive + s.learnedBatch)}</b><span>réponses apprises grâce à Groq (${n(s.learnedLive)} en direct, ${n(s.learnedBatch)} en session)</span></div>
        <div class="adm-kpi"><b>${n(s.reused)}</b><span>fois où Rjab a répondu seul grâce à elles</span></div>
        <div class="adm-kpi"><b>${n(s.tokensToday)}</b><span>tokens aujourd'hui</span></div>
        <div class="adm-kpi"><b>${pct} %</b><span>du plafond du jour (${n(s.usedToday)}/${n(s.dailyMax)} appels)</span></div>
        <div class="adm-kpi"><b>${n(s.rate?.delayed)}</b><span>appels retardés (file d'attente, ${Math.round((s.rate?.spacing?.min || 0) / 1000)}-${Math.round((s.rate?.spacing?.max || 0) / 1000)} s entre deux)</span></div>
        <div class="adm-kpi"><b>${Math.ceil((s.rate?.pauseRemainingMs || 0) / 1000)} s</b><span>Groq en pause (0 = normal)</span></div>
        <div class="adm-kpi"><b>${n(s.rate?.hits429)}</b><span>refus 429 depuis le démarrage${s.rate?.last429At ? ` · dernier ${new Date(s.rate.last429At).toLocaleTimeString('fr-FR')}` : ''}</span></div>
      </div>
      <div class="groq-bar"><i style="width:${raw(pct + '%')}"></i></div>
      <div class="groq-card">
        <b>🎓 Session d'apprentissage</b>
        <p class="mut">Rjab envoie à Groq les phrases qu'il n'a pas comprises (${n(s.pending)} en attente, ${s.batchMax} au plus par session) et retient chaque réponse : la prochaine fois, il répondra seul. Compte environ 2 à 3 minutes.</p>
        ${j.running ? html`<div class="groq-bar big"><i style="width:${raw(jp + '%')}"></i></div><p>⏳ ${j.done}/${j.total} phrases… ${j.learned} apprises</p>`
          : html`${j.finished ? html`<p class="groq-done">✅ Dernière session : <b>${j.learned} phrase(s) apprise(s)</b>${j.failed ? ` · ${j.failed} sans réponse utilisable` : ''}${j.stopped === 'groq_error' ? ' · arrêtée car Groq refuse les appels' : j.stopped === 'budget' ? ' · arrêtée : plafond du jour atteint' : ''}</p>` : ''}
            <button class="btn" id="gbt" ${raw(!s.hasKey || !s.pending ? 'disabled' : '')}>🍽 Lancer une session d'apprentissage</button>
            ${!s.pending ? html`<p class="mut">Aucune phrase en attente 👌</p>` : ''}`}
        <p class="mut">Les réponses apprises se relisent et se retirent dans l'<a href="/admin?t=rjab">École de Rjab</a>.</p>
      </div></div>`);
    $('#gtg')?.addEventListener('click', async () => { const r = await api('/admin/groq/toggle', { method: 'POST', body: { on: !s.enabled } }); toast(r.enabled ? 'Groq activé ⚡' : 'Groq coupé : Rjab répond seul'); draw(r); });
    $('#gbt')?.addEventListener('click', async () => {
      try { draw(await api('/admin/groq/learn-batch', { method: 'POST' })); poll(); } catch (e) { toast(e.message === 'running' ? 'Une session tourne déjà' : 'Erreur : ' + e.message); }
    });
  };
  const poll = () => { groqTimer = setTimeout(async () => {
    if (!location.search.includes('t=groq')) return;
    const s = await api('/admin/groq/stats'); draw(s);
    if (s.job?.running) poll(); else if (s.job?.finished) toast(`Session terminée : ${s.job.learned} phrase(s) apprise(s) 🎓`);
  }, 2000); };
  const s = await api('/admin/groq/stats'); draw(s); if (s.job?.running) poll();
}

// ---- Bureau virtuel (/admin?t=bureau) : équipe de 4 personas IA, protégée par double code TOTP ----
// Bureau virtuel v2 (26/12) : 4 collègues, chacun UN métier clair, cartes + bouton "Donner une mission".
const PERSONA_FACES = {
  leila: { emoji: '🧭', color: '#4f46e5', title: 'Observatrice UX', role: 'Elle regarde comment les gens utilisent Swikna.' },
  amira: { emoji: '📣', color: '#e11d48', title: 'Marketing et SEO', role: 'Elle fait venir des gens sur Swikna.' },
  hichem: { emoji: '🔧', color: '#0ea5e9', title: 'Détective des bugs', role: 'Il surveille la santé du site.' },
  walid: { emoji: '📊', color: '#059669', title: 'Santé de la base', role: 'Il s\'occupe des annonces et des vendeurs.' },
  admin: { emoji: '👑', color: '#111', title: 'Admin' },
  system: { emoji: '⚙️', color: '#6b7280', title: 'Système' },
};
const DRAFT_KIND_LABEL = { post_fb: 'Post Facebook / Insta', reply_fb: 'Réponse à un commentaire', post_ig: 'Post Instagram', dm_pro: 'Message à un pro', idea: 'Idée', report: 'Rapport', video_script: 'Script vidéo', summary: 'Synthèse' };

async function bureauPage(app) {
  mount(app, html`<div class="page adm">${admHead(app, 'bureau')}<div class="loader"></div></div>`);
  const state = await api('/admin/bureau/state');
  if (!state.unlocked) { await bureauLock(app, state); return; }
  await bureauMain(app);
}

// Écran de déverrouillage : si le TOTP n'est pas encore activé, on propose le setup (secret + QR).
// Sinon, on demande le code à 6 chiffres.
async function bureauLock(app, state) {
  const row = await api('/admin/totp');
  if (!row.hasSecret) {
    // Setup : on génère un secret, on affiche l'URL otpauth (à ouvrir dans l'appli d'authentification ou à saisir à la main).
    let setup = row.pending ? null : await api('/admin/totp/setup', { method: 'POST' });
    const render = () => mount(app, html`<div class="page adm">${admHead(app, 'bureau')}
      <div class="bu-lock">
        <h2>🔐 Première ouverture du bureau</h2>
        <p class="mut">Pour entrer dans le bureau virtuel, tu dois ajouter un deuxième code. Ouvre une appli d'authentification gratuite sur ton téléphone : Google Authenticator, FreeOTP, Authy, Microsoft Authenticator… N'importe laquelle. Aucun SMS, aucun coût, à vie.</p>
        ${setup ? html`
          <div class="bu-setup">
            <p><b>1.</b> Dans l'appli, choisis « Ajouter » puis « Saisir une clé de configuration » et colle la clé ci-dessous :</p>
            <div class="bu-secret"><code id="busk">${setup.secret.match(/.{1,4}/g).join(' ')}</code>
              <button class="btn ghost small" id="bucp">Copier</button></div>
            <p class="mut small">Nom du compte : « Swikna Bureau », type : « Clé à durée limitée (TOTP) ».</p>
            <p><b>2.</b> L'appli va afficher un code à 6 chiffres qui change toutes les 30 secondes. Tape-le ici :</p>
            <form id="buf"><input name="code" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="123456" required>
              <button class="btn blue">Activer le bureau</button></form>
            <p class="mut small"><a href="/admin?t=bureau" id="bur">Recommencer la configuration</a></p>
          </div>` : html`<p class="mut">Configuration en cours mais le secret a été oublié. <a href="#" id="burr">Recommencer</a>.</p>`}
      </div></div>`);
    render();
    $('#bucp')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(setup.secret); toast('Clé copiée ✔'); } catch { /* ignoré */ } });
    $('#buf')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const r = await api('/admin/totp/confirm', { method: 'POST', body: { code: new FormData(e.target).get('code') } });
        toast('Bureau déverrouillé ✔');
        if (r.backups?.length) { try { localStorage.setItem('bureauBackups', JSON.stringify(r.backups)); } catch { /* ignoré */ } }
        await bureauMain(app, r.backups);
      } catch (err) { toast(err.code === 'bad_code' ? 'Code refusé, réessaie' : 'Erreur : ' + (err.message || err.code || 'inconnue')); }
    });
    $('#burr')?.addEventListener('click', async (e) => { e.preventDefault(); await api('/admin/totp/reset', { method: 'POST' }); await bureauPage(app); });
    return;
  }
  // Déjà activé : on demande juste le code.
  mount(app, html`<div class="page adm">${admHead(app, 'bureau')}
    <div class="bu-lock">
      <h2>🔐 Bureau virtuel</h2>
      <p class="mut">Ouvre ton appli d'authentification et tape le code à 6 chiffres. Un code de secours (XXXXX-XXXXX) marche aussi.</p>
      <form id="buf"><input name="code" inputmode="text" autocomplete="one-time-code" maxlength="11" placeholder="123456" required autofocus>
        <button class="btn blue">Déverrouiller</button></form>
      <p class="mut small">${row.backups} code(s) de secours restant(s). <a href="#" id="burs">Remettre la 2FA à zéro</a> (tu devras rescanner).</p>
    </div></div>`);
  $('#buf').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/admin/totp/check', { method: 'POST', body: { code: new FormData(e.target).get('code') } });
      await bureauMain(app);
    } catch (err) { toast(err.code === 'bad_code' ? 'Code refusé' : 'Erreur : ' + (err.message || err.code || 'inconnue')); }
  });
  $('#burs').addEventListener('click', async (ev) => { ev.preventDefault(); if (!confirm('Remettre la 2FA à zéro ? Tu devras rescanner avec l\'appli d\'authentification.')) return; await api('/admin/totp/reset', { method: 'POST' }); await bureauPage(app); });
}

// Nouvelle page du bureau virtuel : 4 cartes-personnes avec missions suggérées + bouton
// « Donner une mission » qui ouvre un champ texte. Chaque carte montre l'état et le dernier rapport.
async function bureauMain(app, backupsToShow) {
  const PERSONA_ORDER = ['leila', 'amira', 'hichem', 'walid'];
  let suggestions = {};
  const face = (k) => PERSONA_FACES[k] || PERSONA_FACES.system;

  const render = async () => {
    const [state, day, meta] = await Promise.all([
      api('/admin/bureau/state'),
      api('/admin/bureau/day').catch(() => ({ day: '', tasks: [], drafts: [], messages: [] })),
      api('/admin/bureau/meta/status').catch(() => ({ configured: false })),
    ]);
    if (!Object.keys(suggestions).length) {
      suggestions = await api('/admin/bureau/suggestions').catch(() => ({}));
    }
    window.__swiknaMeta = meta;
    const pending = day.drafts.filter((d) => d.status === 'pending');
    const approved = day.drafts.filter((d) => d.status === 'approved');
    const rejected = day.drafts.filter((d) => d.status === 'rejected');
    const pct = Math.min(100, Math.round((state.calls / (state.dailyMax || 1)) * 100));

    const statusFor = (k) => {
      if (state.runningPersona === k) return { emoji: '⚙️', label: 'En mission…', cls: 'busy' };
      const ready = day.drafts.find((d) => d.persona === k && d.status === 'pending');
      if (ready) return { emoji: '📬', label: 'Rapport prêt', cls: 'ready' };
      return { emoji: '💤', label: 'Au repos', cls: 'idle' };
    };
    const lastDraftFor = (k) => [...day.drafts].reverse().find((d) => d.persona === k);

    mount(app, html`<div class="page adm">${admHead(app, 'bureau')}
      ${backupsToShow?.length ? html`<div class="bu-backups">
        <b>📝 8 codes de secours (garde-les en lieu sûr, chacun ne marche qu'une seule fois)</b>
        <div class="bu-codes">${backupsToShow.map((c) => html`<code>${c}</code>`)}</div>
        <p class="mut small">Imprime-les ou copie-les. Je ne pourrai pas te les montrer à nouveau.</p>
      </div>` : ''}

      <div class="bu-bar">
        <div><b>${state.enabled ? 'Bureau ouvert' : 'Bureau fermé'}</b>
          ${state.hasKey ? '' : html` <span class="pill r">pas de clé Groq</span>`}
          ${state.running ? html` <span class="pill g">${state.runningPersona || 'quelqu\'un'} travaille…</span>` : ''}
          ${state.lastRunDay ? html` <span class="mut">dernière journée : ${state.lastRunDay}</span>` : html` <span class="mut">jamais lancé</span>`}
        </div>
        <div class="bu-actions">
          <button class="btn ${state.enabled ? 'ghost' : ''}" id="buto">${state.enabled ? '⏸ Fermer' : '▶️ Rouvrir'}</button>
          <button class="btn blue" id="burun" ${raw(state.running || !state.enabled || !state.hasKey ? 'disabled' : '')}>🌙 Lancer la journée</button>
          <button class="btn ghost small" id="bulock">🔒 Verrouiller</button>
        </div>
      </div>

      <div class="adm-kpis">
        <div class="adm-kpi"><b>${state.calls}</b><span>appels du bureau aujourd'hui · plafond ${state.dailyMax}</span></div>
        <div class="adm-kpi"><b>${pct} %</b><span>plafond du bureau consommé</span></div>
        <div class="adm-kpi"><b>${state.rjabPct} %</b><span>Rjab a consommé · seuil ${state.rjabSafe} %</span></div>
        <div class="adm-kpi"><b>${pending.length}</b><span>rapports à relire</span></div>
      </div>
      ${state.lastError ? html`<p class="groq-err">⚠️ Dernière erreur : ${state.lastError.status} ${state.lastError.message || ''}</p>` : ''}

      <div class="bu-meta ${meta.ok ? 'ok' : 'off'}">
        ${meta.ok ? html`<span>📘 Connecté à <b>${meta.pageName || 'ta page Facebook'}</b>${meta.linkedIgId ? html` + 📸 Instagram` : ''}${meta.lastPost ? html` · dernier envoi ${dt(meta.lastPost.created_at)}` : ''}</span>
          <span class="bu-meta-actions"><span class="mut small">${meta.tokenExpiresAt ? `Jeton expire : ${new Date(meta.tokenExpiresAt).toLocaleDateString('fr-FR')}` : 'Jeton longue durée'}</span>
            <button class="btn small" id="metacom" ${raw(state.running || !state.enabled || !state.hasKey ? 'disabled' : '')}>💬 Préparer les réponses</button>
            <button class="btn ghost small" id="metadis">Déconnecter</button></span>`
          : meta.appConfigured ? html`<span>🔌 Pas encore connecté à Facebook.</span>
            <button class="btn small" id="metacon">📘 Connecter Facebook</button>`
          : html`<span>🔌 Pas connecté. Il manque <code>META_APP_ID</code> et <code>META_APP_SECRET</code> dans Render. <a href="#" id="metahlp">Comment faire ?</a></span>`}
        ${meta.reason === 'token_error' ? html`<span class="mut small">⚠️ ${meta.error || 'jeton refusé'}</span>` : ''}
      </div>

      <div class="bu-team">
        ${PERSONA_ORDER.map((k) => {
          const f = face(k);
          const p = state.personas?.find((x) => x.key === k) || { name: f.title, title: f.title, role: f.role };
          const st = statusFor(k);
          const last = lastDraftFor(k);
          const chips = (suggestions[k] || []).slice(0, 3);
          return html`<div class="bu-card ${st.cls}" data-k="${k}" style="--c:${f.color}">
            <div class="bu-card-head">
              <div class="bu-avatar" style="background:${f.color}">${f.emoji}</div>
              <div class="bu-id">
                <div class="bu-name">${p.name}</div>
                <div class="bu-role">${p.title}</div>
              </div>
              <div class="bu-state">${st.emoji} ${st.label}</div>
            </div>
            <div class="bu-sub">${p.role || f.role || ''}</div>

            ${chips.length ? html`<div class="bu-chips">${chips.map((c, i) => html`<button class="bu-chip" data-chip="${k}" data-i="${i}">${c.label}</button>`)}</div>` : ''}

            <button class="btn blue bu-main" data-mission="${k}" ${raw(state.runningPersona === k || !state.enabled || !state.hasKey ? 'disabled' : '')}>✉️ Donner une mission</button>

            ${last ? html`<a class="bu-last" href="#" data-open="${last.id}">
              <span class="bu-last-dot">📬</span>
              <span class="bu-last-title"><b>Dernier rapport :</b> ${last.title}</span>
            </a>` : ''}
          </div>`;
        })}
      </div>

      <div class="bu-cols">
        <div class="bu-col">
          <h3>📬 Rapports à relire${day.day ? ` · ${day.day}` : ''}</h3>
          ${pending.length ? pending.map(draftCard) : html`<p class="mut">Aucun rapport en attente de relecture.</p>`}
          ${approved.length ? html`<h3 style="margin-top:1.5em">✅ Validés</h3>${approved.map(draftCard)}` : ''}
          ${rejected.length ? html`<details><summary class="mut">${rejected.length} refusé(s)</summary>${rejected.map(draftCard)}</details>` : ''}
        </div>
        <div class="bu-col">
          <h3>💬 Fil du bureau</h3>
          ${day.messages.length ? html`<div class="bu-chat">${day.messages.map((m) => html`<div class="bu-msg" style="--c:${face(m.from_who).color}">
            <span class="bu-who">${face(m.from_who).emoji} ${m.from_who}</span>
            <span class="bu-body">${m.body}</span>
            <span class="mut small">${dt(m.created_at)}</span></div>`)}</div>` : html`<p class="mut">Aucune discussion aujourd'hui.</p>`}
        </div>
      </div>
    </div>`);

    // Actions de la barre du haut
    $('#buto').addEventListener('click', async () => { await api('/admin/bureau/toggle', { method: 'POST', body: { on: !state.enabled } }); await render(); });
    $('#burun').addEventListener('click', async () => {
      if (!confirm('Lancer la journée maintenant ? (hors du créneau nocturne, cela consommera du quota Groq tout de suite)')) return;
      const r = await api('/admin/bureau/run', { method: 'POST', body: { force: true } }).catch((e) => ({ ok: false, reason: e.code || e.message }));
      if (!r.ok) toast('Non lancé : ' + (r.reason || 'inconnu'));
      else toast('Journée terminée ✔');
      suggestions = {};
      await render();
    });
    $('#bulock').addEventListener('click', async () => { await api('/admin/totp/lock', { method: 'POST' }); await bureauPage(app); });

    // Mission par chip (suggérée)
    app.querySelectorAll('[data-chip]').forEach((b) => b.addEventListener('click', async () => {
      const k = b.dataset.chip; const i = Number(b.dataset.i) || 0;
      const chip = (suggestions[k] || [])[i];
      if (!chip) return;
      await runOneMission(k, chip.instruction, 'chip', chip.label);
    }));

    // Mission libre (bouton gros)
    app.querySelectorAll('[data-mission]').forEach((b) => b.addEventListener('click', async () => {
      const k = b.dataset.mission;
      openMissionForm(k);
    }));

    // Ouvre un rapport (défilement)
    app.querySelectorAll('[data-open]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      const id = a.dataset.open;
      const card = app.querySelector(`.bu-draft[data-id="${id}"]`);
      if (card) { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 1500); }
    }));

    // Boutons valider / refuser / copier / modifier des brouillons
    app.querySelectorAll('[data-dec]').forEach((b) => b.addEventListener('click', async () => {
      await api('/admin/bureau/drafts/' + b.dataset.dec + '/decide', { method: 'POST', body: { decision: b.dataset.v, note: '' } });
      toast(b.dataset.v === 'approve' ? 'Validé ✔' : 'Refusé');
      await render();
    }));
    app.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); toast('Texte copié ✔'); } catch { toast('Copie impossible'); }
    }));
    // Connecter / déconnecter Facebook (OAuth Meta) depuis le bandeau du haut.
    $('#metacon')?.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        const r = await api('/admin/bureau/meta/oauth/start', { method: 'POST' });
        if (r.ok && r.url) window.location.href = r.url;
        else toast('Non démarré : ' + (r.error || 'inconnu'));
      } catch (err) { toast('Erreur : ' + (err.code || err.message || 'inconnue')); }
    });
    $('#metacom')?.addEventListener('click', async (e) => {
      e.target.disabled = true; e.target.textContent = '… lecture des commentaires';
      try {
        const r = await api('/admin/bureau/meta/comments', { method: 'POST' });
        toast(!r.ok ? 'Non fait : ' + (r.reason || 'inconnu') : r.drafted ? `${r.drafted} réponse(s) à valider${r.remaining ? `, encore ${r.remaining} à préparer` : ''}` : 'Aucun nouveau commentaire');
      } catch (err) { toast('Erreur : ' + (err.code || err.message || 'inconnue')); }
      await render();
    });
    $('#metadis')?.addEventListener('click', async () => {
      if (!confirm('Déconnecter Facebook ? Les publications via l\'admin seront désactivées jusqu\'à la prochaine connexion.')) return;
      await api('/admin/bureau/meta/disconnect', { method: 'POST' }).catch(() => {});
      toast('Déconnecté');
      await render();
    });
    $('#metahlp')?.addEventListener('click', async (e) => {
      e.preventDefault();
      const info = await api('/admin/bureau/meta/oauth/info').catch(() => ({}));
      alert(`Étapes depuis ton téléphone :\n\n1) developers.facebook.com/apps -> Créer une app Business\n2) Paramètres -> De base : copie l\'ID d\'application (App ID) et le Secret\n3) Dans Render -> service soukna-h19h -> Environment : ajoute META_APP_ID et META_APP_SECRET\n4) Dans l\'app Meta -> Facebook Login -> Settings : colle cette URL exacte dans "Valid OAuth Redirect URIs" :\n\n${info.redirectUri || 'https://swikna.com/api/admin/bureau/meta/oauth/callback'}\n\n5) Reviens ici, clique "Connecter Facebook".`);
    });

    // Publication Meta : pour Instagram, Meta exige une image publique en HTTPS.
    app.querySelectorAll('[data-pub]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.id, kind = b.dataset.pub;
      let imageUrl = null;
      if (kind === 'ig') {
        imageUrl = prompt('URL d\'une image publique (HTTPS) pour Instagram :\n(ex : https://swikna.com/visuels/carre-1080x1080.png)');
        if (!imageUrl) return;
      } else if (b.dataset.reply) {
        if (!confirm('Envoyer cette réponse sur Facebook ?')) return;
      } else if (confirm('Ajouter une image à ce post Facebook ?')) {
        imageUrl = prompt('URL de l\'image (HTTPS). Laisse vide pour un post texte seul :') || null;
      }
      b.disabled = true; b.textContent = '… en cours';
      try {
        const r = await api(`/admin/bureau/drafts/${id}/publish-${kind}`, { method: 'POST', body: { imageUrl } });
        if (r.ok) {
          toast(kind === 'ig' ? 'Publié sur Instagram ✔' : 'Publié sur Facebook ✔');
          if (r.externalUrl) window.open(r.externalUrl, '_blank', 'noopener');
        } else toast('Non publié : ' + (r.error || 'erreur inconnue'));
      } catch (e) { toast('Erreur : ' + (e.code || e.message || 'inconnue')); }
      finally { await render(); }
    }));
    app.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.edit;
      const card = b.closest('.bu-draft');
      const body = card.querySelector('.bu-draft-body');
      if (card.classList.contains('editing')) return;
      card.classList.add('editing');
      const ta = document.createElement('textarea'); ta.value = body.textContent; ta.rows = 6; ta.className = 'bu-edit';
      body.replaceWith(ta);
      const save = document.createElement('button'); save.className = 'btn blue small'; save.textContent = 'Enregistrer';
      b.replaceWith(save);
      save.addEventListener('click', async () => {
        await api('/admin/bureau/drafts/' + id, { method: 'PUT', body: { title: card.dataset.title, body: ta.value } });
        toast('Enregistré ✔'); await render();
      });
    }));
  };

  // Formulaire de mission libre : s'ouvre sous la carte, textarea + 2 boutons.
  const openMissionForm = (k) => {
    const card = app.querySelector(`.bu-card[data-k="${k}"]`);
    if (!card || card.querySelector('.bu-form')) return;
    const f = PERSONA_FACES[k] || PERSONA_FACES.system;
    const form = document.createElement('div');
    form.className = 'bu-form';
    form.innerHTML = `
      <label>Dis à ${f.title.toLowerCase().includes('observa') ? 'Leïla' : (PERSONAS_LABEL[k] || k)} ce que tu veux. Tu peux écrire en derja ou en français.</label>
      <textarea class="bu-mission-ta" rows="3" placeholder="Exemple : prépare un post Facebook sur les dons gratuits, court et chaleureux."></textarea>
      <div class="row wrap">
        <button class="btn blue small bu-send">✈️ Envoyer la mission</button>
        <button class="btn ghost small bu-cancel">Annuler</button>
      </div>
    `;
    card.appendChild(form);
    const ta = form.querySelector('textarea');
    ta.focus();
    form.querySelector('.bu-cancel').addEventListener('click', () => form.remove());
    form.querySelector('.bu-send').addEventListener('click', async () => {
      const text = ta.value.trim();
      if (text.length < 5) { toast('Mission trop courte'); return; }
      form.remove();
      await runOneMission(k, text, 'free');
    });
  };

  // Lance une mission (suggérée ou libre), affiche un état « en mission » et met à jour.
  const runOneMission = async (k, instruction, trigger, label) => {
    const card = app.querySelector(`.bu-card[data-k="${k}"]`);
    if (card) card.classList.add('busy');
    toast((label ? 'Mission : ' + label : 'Mission envoyée') + ' · en cours…');
    const r = await api('/admin/bureau/mission', { method: 'POST', body: { persona: k, instruction, trigger } }).catch((e) => ({ ok: false, reason: e.code || e.message }));
    if (!r.ok) toast('Échec : ' + (r.reason || 'erreur'));
    else toast('Rapport prêt ✔');
    await render();
  };

  await render();
  if (backupsToShow?.length) { try { localStorage.removeItem('bureauBackups'); } catch { /* ignoré */ } }
}

// Noms simples utilisés dans la phrase « Dis à … » du formulaire de mission libre.
const PERSONAS_LABEL = { leila: 'Leïla', amira: 'Amira', hichem: 'Hichem', walid: 'Walid' };

// Une carte de brouillon (texte copiable, boutons valider / refuser / modifier).
function draftCard(d) {
  const face = PERSONA_FACES[d.persona] || PERSONA_FACES.system;
  const pending = d.status === 'pending';
  const meta = window.__swiknaMeta || { ok: false };
  const canPublish = d.status === 'approved' && d.kind === 'post_fb' && meta.ok;
  return html`<div class="bu-draft" data-id="${d.id}" data-title="${d.title}" style="--c:${face.color}">
    <div class="bu-draft-head"><span>${face.emoji} <b>${d.title}</b></span>
      <span class="mut small">${DRAFT_KIND_LABEL[d.kind] || d.kind} · ${d.persona}${d.meta?.target ? ' · ' + d.meta.target : ''}</span></div>
    ${d.kind === 'reply_fb' ? html`<p class="mut small">💬 Commentaire : « ${d.meta?.comment || ''} »</p>` : ''}
    <pre class="bu-draft-body">${d.body}</pre>
    <div class="bu-draft-actions">
      ${pending ? html`<button class="btn blue small" data-dec="${d.id}" data-v="approve">✅ Valider</button>
        <button class="btn ghost small" data-dec="${d.id}" data-v="reject">❌ Refuser</button>
        <button class="btn ghost small" data-edit="${d.id}">✏️ Modifier</button>` : ''}
      ${canPublish ? html`<button class="btn small" data-pub="fb" data-id="${d.id}">📘 Publier sur Facebook</button>
        ${meta.linkedIgId ? html`<button class="btn small" data-pub="ig" data-id="${d.id}">📸 Publier sur Instagram</button>` : ''}` : ''}
      ${d.status === 'approved' && d.kind === 'reply_fb' && meta.ok ? html`<button class="btn small" data-pub="fb" data-reply="1" data-id="${d.id}">📘 Répondre sur Facebook</button>` : ''}
      <button class="btn ghost small" data-copy="${d.body}">📋 Copier le texte</button>
      ${!pending ? html`<span class="mut small">${d.status === 'approved' ? '✅ validé' : '❌ refusé'} · ${d.decided_at ? dt(d.decided_at) : ''}</span>` : ''}
    </div>
  </div>`;
}
// Une ligne « annonce » avec les actions de modération (même présentation partout dans l'admin).
const admLRow = (l, extra = '') => html`<div class="adm-row" data-row="${l.id}">
  <div class="adm-lr">${l.photo ? html`<img src="${photo(l.photo, 'thumb')}" alt="" width="480" height="640" loading="lazy" decoding="async">` : ''}<div><a href="/annonce/${l.id}"><b>${l.title}</b></a>
    <span class="mut">#${l.id}${l.price != null ? ` · ${Number(l.price).toLocaleString('fr-FR')} DT` : ''} · ${ST_LABEL[l.status] || l.status}${l.np != null ? ` · ${l.np} photo(s) · description ${l.desc_len} car.` : ''}${l.views != null ? ` · ${l.views} vues` : ''}${l.reports ? ` · 🚩 ${l.reports}` : ''}</span>
    ${l.seller_name || l.user_id ? html`<span class="mut">Vendeur : <a href="/admin/u/${l.user_id}">${l.seller_name || '#' + l.user_id}</a>${l.created_at ? ` · ${dt(l.created_at)}` : ''}</span>` : ''}
    ${l.mod_note ? html`<span class="adm-note">💬 ${l.mod_note}</span>` : ''}${raw(extra)}</div></div>
  ${l.status !== 'deleted' ? html`<input class="rs" maxlength="500" placeholder="Message au vendeur (ex : ajoute le kilométrage)">` : ''}
  <div class="row wrap">${['active', 'hidden'].includes(l.status) ? html`<button class="btn small" data-la="fix" data-id="${l.id}">↩️ À corriger</button>` : ''}
    ${l.status === 'active' || l.status === 'fix' ? html`<button class="btn ghost small" data-la="hide" data-id="${l.id}">🙈 Masquer</button>` : ''}
    ${['hidden', 'deleted', 'fix'].includes(l.status) ? html`<button class="btn ghost small" data-la="restore" data-id="${l.id}">👁 Remettre en ligne</button>` : ''}
    ${l.status !== 'deleted' ? html`<button class="btn ghost small danger" data-la="delete" data-id="${l.id}">🗑 Supprimer</button>` : ''}
    ${l.reports ? html`<button class="btn ghost small" data-la="dismiss" data-id="${l.id}">👌 Classer les signalements</button>` : ''}</div></div>`;
function bindLActions(root) {
  root.querySelectorAll('[data-la]').forEach((b) => b.onclick = () => {
    const a = b.dataset.la, reason = b.closest('[data-row]')?.querySelector('.rs')?.value.trim() || '';
    if (a === 'fix' && reason.length < 5) return toast('Écris au vendeur ce qu\'il doit corriger');
    if (a === 'delete' && !confirmBox('Supprimer cette annonce ?')) return;
    admAct('/admin/listings/' + b.dataset.id, { action: a, reason }, ADM_ACT[a]);
  });
}
async function admAct(url, body, msg) {
  try { await api(url, { method: 'POST', body }); toast(msg || 'Fait ✔'); render(); } catch (e) { toast(e.message === 'not_on_admin' ? 'Impossible sur un compte admin' : 'Erreur : ' + e.message); }
}

// ---- Reprises Facebook (/admin?t=reposts) : brouillons d'annonces reprises avec accord du vendeur ----
const REPOST_STATUS = { draft: '📝 À préparer', sent: '📤 Message envoyé', yes: '✅ Oui reçu', no: '🚫 Non', published: '🟢 En ligne' };
async function repostsPage(app, sp) {
  const id = Number(sp.get('id')) || 0;
  if (id) return repostsOne(app, id);
  const st = sp.get('st') || '';
  const r = await api('/admin/reposts' + (st ? '?status=' + st : ''));
  const chips = Object.entries(REPOST_STATUS).map(([k, label]) => html`<a class="pill ${st === k ? 'on' : ''}" href="/admin?t=reposts&st=${k}">${label}${r.counts[k] ? ` (${r.counts[k]})` : ''}</a>`);
  mount(app, html`<div class="page adm">${admHead(app, 'reposts')}
    <p class="mut">Tu reprends une annonce vue sur Facebook, avec l'accord du vendeur, et tu la publies sur Swikna. Rien ne part sans ton geste. Facebook interdit l'envoi automatique de messages à des inconnus (compte bloqué) : tu copies le message préparé et tu l'envoies toi-même sur Messenger.</p>
    <div class="row wrap"><button class="btn" id="new">➕ Nouvelle reprise</button> <a class="pill" href="/admin/reprises/bouton">🧲 Bouton Facebook</a> <a class="pill" href="/admin/reprises/extension">🧩 Extension Chrome</a> <a class="pill ${!st ? 'on' : ''}" href="/admin?t=reposts">Toutes</a> ${chips}</div>
    <div class="adm-list">${r.drafts.length ? r.drafts.map((d) => html`<a class="adm-row link" href="/admin?t=reposts&id=${d.id}">
      <span><b>${d.title || '(sans titre)'}</b> <span class="mut">#${d.id}</span></span>
      <span class="mut">${REPOST_STATUS[d.status] || d.status}${d.seller_phone ? ' · ' + d.seller_phone : ''}${d.category ? ' · ' + (catName(d.category) || d.category) : ''}${d.listing_id ? html` · <a href="/annonce/${d.listing_id}" onclick="event.stopPropagation()">voir l'annonce</a>` : ''}</span>
      <span class="mut">${dt(d.updated_at)}</span></a>`) : html`<p class="mut">Aucune reprise pour l'instant. Touche « ➕ Nouvelle reprise » ou partage un post Facebook vers Swikna depuis ton téléphone.</p>`}</div></div>`);
  $('#new').onclick = async () => {
    try { const n = await api('/admin/reposts', { method: 'POST', body: { fb_link: '', fb_text: '' } }); go('/admin?t=reposts&id=' + n.draft.id); }
    catch (e) { toast('Erreur : ' + e.message); }
  };
}

async function repostsOne(app, id) {
  const { draft: d0, langs, categories, governorates } = await api('/admin/reposts/' + id);
  const d = { ...d0, photo_ids: d0.photo_ids || [] };
  const draw = () => {
    const pubReady = d.status === 'yes' && d.title && d.category && d.governorate && d.photo_ids.length > 0;
    mount(app, html`<div class="page adm">${admHead(app, 'reposts')}
      <p class="mut"><a href="/admin?t=reposts">← Toutes les reprises</a> · <b>#${d.id}</b> · ${REPOST_STATUS[d.status] || d.status}${d.listing_id ? html` · <a href="/annonce/${d.listing_id}">voir l'annonce publiée</a>` : ''}</p>

      <h2>1 · Annonce Facebook</h2>
      <label for="rfbl">Lien du post Facebook</label><input id="rfbl" value="${d.fb_link}" placeholder="https://facebook.com/...">
      <label for="rfbp">Lien du profil Facebook du vendeur</label><input id="rfbp" value="${d.fb_profile}" placeholder="https://facebook.com/username">
      <label for="rfbt">Texte de l'annonce (colle depuis Facebook)</label><textarea id="rfbt" rows="5" placeholder="Colle ici le texte de l'annonce">${d.fb_text}</textarea>
      <div class="row wrap"><button class="btn ghost small" id="rpaste">📋 Coller depuis le presse-papier</button> <button class="btn ghost small" id="rdetect">🔎 Deviner (langue, numéro, titre)</button> <button class="btn ghost small" id="rscrape">📥 Lire depuis Facebook</button></div>
      <p class="mut small">« Lire depuis Facebook » essaie de prendre le texte et les photos d'un post public. Si le post demande une connexion, colle à la main.</p>

      <h2>2 · Photos (depuis ta galerie ou celle que Facebook partage)</h2>
      <div class="thumbs">${d.photo_ids.map((pid, i) => html`<div class="t"><img src="${photo(pid, 'thumb')}" alt=""><button data-rm="${i}" aria-label="Retirer">×</button></div>`)}
        ${d.photo_ids.length < 10 ? html`<label class="add">${icon('plus')}<span>Ajouter</span><input type="file" accept="image/*" multiple id="rfile"></label>` : ''}</div>

      <h2>3 · Infos du vendeur et de l'annonce</h2>
      <label for="rsname">Prénom du vendeur (facultatif)</label><input id="rsname" value="${d.seller_name}" maxlength="80">
      <label for="rsphone">Numéro de téléphone</label><input id="rsphone" value="${d.seller_phone}" placeholder="+216XXXXXXXX" inputmode="tel">
      <label for="rtitle">Titre de l'annonce</label><input id="rtitle" value="${d.title}" maxlength="80">
      <label for="rprice">Prix en DT (vide = à débattre)</label><input id="rprice" type="number" inputmode="numeric" value="${d.price != null ? d.price : ''}" min="0">
      <label>Catégorie</label><div class="chips" style="flex-wrap:wrap" id="rcats">${categories.map((c) => html`<button type="button" data-c="${c.id}" class="${d.category === c.id ? 'on' : ''}">${c[state.lang] || c.fr}</button>`)}</div>
      <label>Gouvernorat</label><div class="chips" style="flex-wrap:wrap" id="rgovs">${governorates.map((g) => html`<button type="button" data-g="${g.id}" class="${d.governorate === g.id ? 'on' : ''}">${g[state.lang] || g.fr}</button>`)}</div>

      <h2>4 · Message privé au vendeur</h2>
      <p class="mut">Choisis la langue, écris ton prénom, puis « Préparer le message ». Tu copies et tu l'envoies toi-même depuis Messenger.</p>
      <label>Langue</label><div class="chips">${Object.entries(langs).map(([k, n]) => html`<button type="button" data-l="${k}" class="${d.lang === k ? 'on' : ''}">${n}</button>`)}</div>
      <label for="rname">Ton prénom (remplace [اسمك] / [ton prénom])</label><input id="rname" value="${d.seller_name && d.lang !== 'ar' ? '' : ''}" placeholder="ex : Mehdi" maxlength="40">
      <div class="row wrap"><button class="btn small" id="rprep">✨ Préparer le message</button></div>
      <label for="rmsg">Message à envoyer</label><textarea id="rmsg" rows="10" dir="${d.lang === 'ar' ? 'rtl' : 'ltr'}">${d.message}</textarea>
      <div class="row wrap"><button class="btn" id="rcopy">📋 Copier le message</button> <a class="btn ghost" id="rmsg-msgr" href="https://m.me/" target="_blank" rel="noopener">💬 Ouvrir Messenger</a></div>
      <p class="mut small">Astuce : si tu connais l'identifiant Facebook du vendeur, l'adresse <code>https://m.me/&lt;id&gt;</code> ouvre la conversation directement.</p>

      <h2>5 · Suivi</h2>
      <div class="row wrap">
        <button class="btn ghost small" id="rsent">📤 J'ai envoyé le message</button>
        <button class="btn ghost small" id="ryes">✅ Il a dit oui</button>
        <button class="btn ghost small" id="rno">🚫 Il a refusé</button>
        <button class="btn ${pubReady ? '' : 'ghost'}" id="rpub" ${pubReady ? '' : 'disabled'}>🟢 Publier maintenant</button>
        <button class="btn ghost small danger" id="rdel">🗑 Supprimer le brouillon</button>
      </div>
      ${!pubReady && d.status !== 'published' ? html`<p class="mut small">Pour publier : marque « Oui reçu », remplis titre + catégorie + gouvernorat et ajoute au moins une photo.</p>` : ''}
      ${d.status === 'published' ? html`<p class="ok">Annonce publiée · <a href="/annonce/${d.listing_id}">voir</a>. Le message de remerciement est déjà dans le champ ci-dessus, prêt à copier.</p>
      <div class="row wrap"><button class="btn ghost small danger" id="rtake">🗑 Retirer l'annonce (si le vendeur le demande)</button></div>` : ''}
    </div>`);

    const save = async (patch, msg) => {
      try { const r = await api('/admin/reposts/' + id, { method: 'PUT', body: patch }); Object.assign(d, r.draft); if (msg) toast(msg); return true; }
      catch (e) { toast('Erreur : ' + e.message); return false; }
    };
    const readForm = () => ({
      fb_link: $('#rfbl').value.trim(), fb_profile: $('#rfbp').value.trim(), fb_text: $('#rfbt').value, lang: d.lang,
      seller_name: $('#rsname').value.trim(), seller_phone: $('#rsphone').value.trim(),
      title: $('#rtitle').value.trim(), price: $('#rprice').value === '' ? null : Number($('#rprice').value),
      category: d.category, governorate: d.governorate, photo_ids: d.photo_ids, message: $('#rmsg').value,
    });
    const autosave = () => save(readForm());
    ['rfbl', 'rfbp', 'rfbt', 'rsname', 'rsphone', 'rtitle', 'rprice', 'rmsg'].forEach((eid) => { const el = $('#' + eid); if (el) el.onchange = autosave; });

    app.querySelectorAll('[data-rm]').forEach((b) => b.onclick = async () => { d.photo_ids.splice(Number(b.dataset.rm), 1); await save({ photo_ids: d.photo_ids }); draw(); });
    const file = $('#rfile');
    if (file) file.onchange = async () => {
      for (const f of [...file.files].slice(0, 10 - d.photo_ids.length)) {
        const fd = new FormData(); fd.append('photo', await shrinkPhoto(f), 'photo.jpg');
        try { d.photo_ids.push((await api('/photos', { method: 'POST', body: fd })).id); } catch { toast('Photo refusée'); }
      }
      await save({ photo_ids: d.photo_ids }); draw();
    };
    app.querySelectorAll('#rcats [data-c]').forEach((b) => b.onclick = async () => { d.category = b.dataset.c; await save({ category: d.category }); draw(); });
    app.querySelectorAll('#rgovs [data-g]').forEach((b) => b.onclick = async () => { d.governorate = b.dataset.g; await save({ governorate: d.governorate }); draw(); });
    app.querySelectorAll('[data-l]').forEach((b) => b.onclick = async () => { d.lang = b.dataset.l; await save({ lang: d.lang, message: '' }); draw(); });

    $('#rpaste').onclick = async () => {
      try { const t = await navigator.clipboard.readText(); if (!t) return toast('Presse-papier vide'); $('#rfbt').value = (($('#rfbt').value ? $('#rfbt').value + '\n' : '') + t).slice(0, 4000); await autosave(); toast('Texte collé'); }
      catch { toast('Autorise l\'accès au presse-papier'); }
    };
    $('#rdetect').onclick = async () => { await autosave(); const r = await api('/admin/reposts/' + id); Object.assign(d, r.draft); draw(); toast('Détection faite'); };
    $('#rscrape').onclick = async () => {
      const url = $('#rfbl').value.trim();
      if (!url) return toast('Colle d\'abord le lien du post Facebook');
      await autosave();
      const btn = $('#rscrape'); btn.disabled = true; const prev = btn.textContent; btn.textContent = '⏳ Lecture...';
      try {
        const s = await api('/admin/reprises/scrape', { method: 'POST', body: { url } });
        const patch = {};
        if (s.text) patch.fb_text = (d.fb_text ? d.fb_text + '\n\n' : '') + s.text;
        if (Array.isArray(s.photo_ids) && s.photo_ids.length) patch.photo_ids = [...(d.photo_ids || []), ...s.photo_ids].slice(0, 10);
        if (Object.keys(patch).length) { await save(patch); toast('Lecture OK' + (s.photo_ids?.length ? ` · ${s.photo_ids.length} photo(s)` : '')); draw(); }
        else toast('Rien à reprendre sur ce post');
      } catch (e) {
        const isShare = /facebook\.com\/share\/p\//i.test(url);
        const wallHint = isShare
          ? 'les liens facebook.com/share/p/... sont bloqués par Facebook pour les visiteurs anonymes. Ouvre le post dans ton navigateur (où tu es connecté à Facebook), attends qu\'il s\'ouvre en entier, puis copie l\'URL depuis la barre d\'adresse (facebook.com/<nom>/posts/<id>). Colle celle-là. Sinon colle le texte et les photos à la main.'
          : 'le post demande une connexion Facebook. Ouvre-le dans ton navigateur et copie l\'URL depuis la barre d\'adresse après ouverture complète. Sinon colle le texte à la main.';
        const why = { login_wall: wallHint, not_found: 'le post n\'est plus visible', bad_url: 'le lien n\'est pas reconnu', empty: 'rien de lisible sur ce post', rate_limited: 'ralentis un peu' }[e.message] || e.message;
        toast('Lecture impossible : ' + why);
      } finally { btn.disabled = false; btn.textContent = prev; }
    };
    $('#rprep').onclick = async () => { await save({ ...readForm(), name_tag: $('#rname').value.trim(), message: '' }); draw(); toast('Message prêt'); };
    $('#rcopy').onclick = async () => { try { await navigator.clipboard.writeText($('#rmsg').value); toast('Message copié ✔'); } catch { toast('Copie impossible, sélectionne et copie à la main'); } };
    $('#rsent').onclick = async () => { await autosave(); await admAct('/admin/reposts/' + id + '/mark-sent', {}, 'Marqué comme envoyé'); go('/admin?t=reposts&id=' + id); };
    $('#ryes').onclick = async () => { await autosave(); await admAct('/admin/reposts/' + id + '/decide', { choice: 'yes' }, 'OK, note que le vendeur a dit oui'); go('/admin?t=reposts&id=' + id); };
    $('#rno').onclick = async () => { await autosave(); await admAct('/admin/reposts/' + id + '/decide', { choice: 'no' }, 'Note que le vendeur a refusé'); go('/admin?t=reposts&id=' + id); };
    $('#rpub').onclick = async () => {
      if ($('#rpub').disabled) return;
      if (!confirm('Publier maintenant cette annonce sur Swikna ?')) return;
      await autosave();
      try { const r = await api('/admin/reposts/' + id + '/publish', { method: 'POST' }); toast('Annonce publiée ✔'); go('/annonce/' + r.listing_id); }
      catch (e) { toast('Impossible de publier : ' + e.message); }
    };
    $('#rdel').onclick = async () => {
      if (!confirm('Supprimer ce brouillon ? Les photos partagées resteront dans ton espace admin.')) return;
      try { await api('/admin/reposts/' + id, { method: 'DELETE' }); toast('Supprimé'); go('/admin?t=reposts'); }
      catch (e) { toast('Erreur : ' + e.message); }
    };
    const take = $('#rtake');
    if (take) take.onclick = async () => {
      if (!confirm('Retirer l\'annonce publiée ? Elle disparaît du site dans la seconde.')) return;
      try { await api('/admin/listings/' + d.listing_id, { method: 'POST', body: { action: 'delete', reason: 'Retrait demandé par le vendeur' } }); toast('Annonce retirée ✔'); go('/admin?t=reposts'); }
      catch (e) { toast('Erreur : ' + e.message); }
    };
  };
  draw();
}
// Partage Android : la PWA Swikna s'inscrit dans le menu « Partager » de Facebook (manifest.webmanifest).
// Facebook partage en général l'URL seule, parfois le texte. On crée un brouillon et on ouvre l'éditeur.
route(/^\/admin\/reprises\/partage$/, async (app) => {
  if (state.user?.role !== 'admin') return go('/');
  const sp = new URLSearchParams(location.search);
  const fbLink = (sp.get('url') || '').slice(0, 500);
  const parts = [sp.get('title'), sp.get('text')].filter(Boolean);
  let fbText = parts.join('\n').slice(0, 4000);
  mount(app, html`<div class="page"><h1>Reprise d'annonce en cours...</h1>
    <p class="mut" id="rstep">On prépare le brouillon...</p><div class="loader"></div></div>`);
  let draftId = 0;
  try {
    const n = await api('/admin/reposts', { method: 'POST', body: { fb_link: fbLink, fb_text: fbText } });
    draftId = n.draft.id;
  } catch (e) { toast('Erreur : ' + e.message); return go('/admin?t=reposts'); }

  // Si on a un lien Facebook, on tente l'extraction auto (texte + photos). L'admin peut
  // continuer sans attendre : on l'enverra sur l'éditeur même si la lecture échoue.
  const step = document.getElementById('rstep');
  if (fbLink && /facebook|fb\.watch|fb\.me/i.test(fbLink)) {
    if (step) step.textContent = 'On lit le post Facebook (texte et photos)...';
    try {
      const s = await api('/admin/reprises/scrape', { method: 'POST', body: { url: fbLink } });
      const patch = {};
      if (s.text && !fbText) patch.fb_text = s.text.slice(0, 4000);
      if (Array.isArray(s.photo_ids) && s.photo_ids.length) patch.photo_ids = s.photo_ids.slice(0, 10);
      if (Object.keys(patch).length) await api('/admin/reposts/' + draftId, { method: 'PUT', body: patch });
      if (s.photo_ids?.length) toast(`${s.photo_ids.length} photo(s) reprise(s)`);
    } catch (e) {
      // Repli propre : on dit à l'admin de coller le texte à la main, puis on ouvre l'éditeur.
      const isShare = /facebook\.com\/share\/p\//i.test(fbLink);
      const wallHint = isShare
        ? 'Facebook bloque les liens share/p/... pour les visiteurs. Colle le texte et les photos à la main dans le brouillon.'
        : 'le post demande une connexion Facebook. Colle le texte et les photos à la main.';
      const why = { login_wall: wallHint, not_found: 'le post n\'est plus visible', bad_url: 'le lien n\'est pas reconnu', empty: 'rien de lisible sur ce post', rate_limited: 'Facebook nous demande de ralentir' }[e.message] || 'lecture refusée par Facebook';
      toast('Impossible de lire le post : ' + why);
    }
  }
  go('/admin?t=reposts&id=' + draftId);
});

// Bouton Facebook (bookmarklet) : page d'installation. L'admin voit le jeton,
// un lien prêt à glisser dans la barre des favoris, et la procédure en 2 étapes.
route(/^\/admin\/reprises\/bouton$/, async (app) => {
  if (state.user?.role !== 'admin') return go('/');
  let tok;
  try { tok = await api('/admin/reprises/bookmarklet-token'); }
  catch (e) { return mount(app, html`<div class="page"><p>Erreur : ${e.message}</p></div>`); }
  // Repli : le serveur peut nous rediriger ici avec ?err=bad_token ou ?err=rate_limited
  // quand la soumission depuis le bookmarklet échoue (jeton inconnu ou trop d'essais).
  const ERR = { bad_token: 'Jeton invalide : refais l\'étape 2 avec le nouveau lien.', rate_limited: 'Trop d\'appels d\'un coup. Attends une petite heure.' };
  const errParam = new URLSearchParams(location.search).get('err');
  if (errParam && ERR[errParam]) toast(ERR[errParam]);
  const draw = () => {
    const origin = location.origin;
    const js = buildBookmarkletJs(origin, tok.token);
    const href = 'javascript:' + js;
    mount(app, html`<div class="page adm">${admHead(app, 'reposts')}
      <h1>🧲 Bouton Facebook</h1>
      <p class="mut">Un petit lien à glisser dans la barre des favoris de ton navigateur sur ton ordinateur. Quand tu es sur un post Facebook et que tu es connecté à ton compte, un clic sur le bouton lit le texte et les photos du post et crée un brouillon de reprise ici, sans rien demander à Facebook.</p>

      <h2>Étape 1 · Afficher la barre des favoris</h2>
      <p class="mut">Dans Chrome, appuie sur <b>Ctrl + Maj + B</b>. Une fine barre apparaît juste sous l'adresse.</p>

      <h2>Étape 2 · Glisser le bouton</h2>
      <p class="mut">Maintiens le bouton bleu ci-dessous enfoncé et glisse-le sur la barre des favoris. C'est tout, tu peux l'utiliser.</p>
      <p><a id="bm" class="btn" href="${href}" draggable="true">📥 Reprendre depuis Facebook</a></p>

      <h2>Comment s'en servir</h2>
      <ol class="mut">
        <li>Ouvre le post Facebook dans ton navigateur.</li>
        <li>Quand le post est bien ouvert, clique sur le bouton <b>📥 Reprendre depuis Facebook</b> dans la barre des favoris.</li>
        <li>Swikna s'ouvre dans un nouvel onglet avec le brouillon prêt. Tu complètes et tu publies.</li>
      </ol>

      <h2>Détails</h2>
      <ul class="mut">
        <li>Le bouton prend jusqu'à 8 photos du post.</li>
        <li>Le texte et les photos passent par un jeton personnel : personne d'autre ne peut créer des brouillons à ta place avec ce bouton.</li>
        <li>Jeton créé le ${dt(tok.created_at)}${tok.last_used_at ? ' · dernière utilisation ' + dt(tok.last_used_at) : ' · pas encore utilisé'}.</li>
      </ul>

      <details><summary class="mut">Si tu dois le remplacer</summary>
        <p class="mut">Clique sur « Changer le jeton » : l'ancien bouton ne marche plus et tu recommences l'étape 2 avec le nouveau lien.</p>
        <button class="btn ghost small" id="rot">🔄 Changer le jeton</button>
      </details>
    </div>`);
    const bm = document.getElementById('bm');
    if (bm) bm.onclick = (e) => { e.preventDefault(); toast('Ne clique pas ici. Glisse ce bouton vers la barre des favoris en haut.'); };
    const rot = document.getElementById('rot');
    if (rot) rot.onclick = async () => {
      if (!confirm('Changer le jeton ? L\'ancien bouton ne marchera plus et tu devras le remettre sur ta barre des favoris.')) return;
      try { tok = await api('/admin/reprises/bookmarklet-token/rotate', { method: 'POST' }); toast('Nouveau jeton créé. Reglisse le bouton bleu.'); draw(); }
      catch (e) { toast('Erreur : ' + e.message); }
    };
  };
  draw();
});

// Extension Chrome : page d'installation. L'admin voit le jeton à coller dans
// les réglages de l'extension et le récap d'activité (Mode 3).
route(/^\/admin\/reprises\/extension$/, async (app) => {
  if (state.user?.role !== 'admin') return go('/');
  let tok, act;
  try { [tok, act] = await Promise.all([api('/admin/reprises/extension-token'), api('/admin/reprises/extension-activity')]); }
  catch (e) { return mount(app, html`<div class="page"><p>Erreur : ${e.message}</p></div>`); }
  const draw = () => {
    mount(app, html`<div class="page adm">${admHead(app, 'reposts')}
      <h1>🧩 Extension Chrome Swikna</h1>
      <p class="mut">Une extension à installer une fois dans ton Chrome. Trois modes : bouton sur les posts Facebook, scan d'une page vendeur, surveillance automatique toutes les 12h. Tout tourne dans ton navigateur avec ta session Facebook, aucun token Claude ou Groq utilisé.</p>

      <h2>Étape 1 · Télécharger l'extension</h2>
      <p class="mut">L'extension est dans le dépôt Swikna, dossier <code>extension/</code>. Télécharge-la en zip depuis GitHub (bouton « Code » → « Download ZIP »), décompresse sur ton bureau.</p>

      <h2>Étape 2 · Installer dans Chrome</h2>
      <ol class="mut">
        <li>Ouvre <code>chrome://extensions</code> dans Chrome.</li>
        <li>Active le <b>mode développeur</b> en haut à droite.</li>
        <li>Clique sur <b>« Charger l'extension non empaquetée »</b> et choisis le dossier <code>extension/</code>.</li>
        <li>L'icône Swikna apparaît à côté de la barre d'adresse.</li>
      </ol>

      <h2>Étape 3 · Coller ton jeton</h2>
      <p class="mut">Clique sur l'icône Swikna, puis sur l'engrenage ⚙ en haut à droite. Colle ton jeton ci-dessous :</p>
      <pre class="adm-code">${tok.token}</pre>
      <p class="mut small">Jeton créé le ${dt(tok.created_at)}${tok.last_used_at ? ' · dernière utilisation ' + dt(tok.last_used_at) : ' · pas encore utilisé'}.</p>

      <h2>Ce que tu peux faire</h2>
      <ul class="mut">
        <li><b>Mode 1</b> · Va sur Facebook. Un petit bouton rouge « S · Swikna » apparaît sur chaque post. Clic = brouillon prêt dans /admin.</li>
        <li><b>Mode 2</b> · Ouvre le popup de l'extension, colle l'URL d'une page vendeur, clic sur Scanner. Coche les annonces à publier.</li>
        <li><b>Mode 3</b> · Onglet Surveillance du popup. Ajoute les pages approuvées, coche « Publier automatiquement ». L'extension check toutes les 12h.</li>
      </ul>

      <h2>Règles photos appliquées</h2>
      <p class="mut small">Pas de doublon (hash perceptuel), pas de photo noire, pas de capture vidéo avec carte titre. Jamais de photo prise ailleurs que dans le post. Max 6 photos, redimensionnées à 900 px, JPEG qualité 0.72.</p>

      ${act.reports.length ? html`<h2>Derniers cycles de surveillance</h2>
        <div class="adm-list">${act.reports.slice(0, 5).map((r) => {
          let body = {}; try { body = typeof r.report === 'string' ? JSON.parse(r.report) : r.report; } catch {}
          const pages = Array.isArray(body.pages) ? body.pages : [];
          const pub = pages.reduce((n, p) => n + ((p.published && p.published.length) || 0), 0);
          const fresh = pages.reduce((n, p) => n + (p.fresh || 0), 0);
          return html`<div class="adm-row"><span>${fresh} nouveautés, ${pub} publiés sur ${pages.length} pages</span><span class="mut">${dt(r.created_at)}</span></div>`;
        })}</div>` : ''}

      ${act.events.length ? html`<h2>Dernières reprises de l'extension</h2>
        <div class="adm-list">${act.events.slice(0, 8).map((e) => html`<div class="adm-row">
          <span>${e.source === 'watch' ? '⏰ Auto' : e.source === 'scan' ? '📋 Scan' : '🖱 Bouton'} · ${e.photo_count} photos · <a href="/admin?t=reposts&id=${e.draft_id}">brouillon #${e.draft_id}</a></span>
          <span class="mut">${dt(e.created_at)}</span>
        </div>`)}</div>` : html`<p class="mut">Aucune reprise de l'extension pour l'instant.</p>`}

      <details><summary class="mut">Si tu dois remplacer le jeton</summary>
        <p class="mut">Clique sur « Changer le jeton » : l'ancien ne marche plus, tu recolles le nouveau dans les réglages de l'extension.</p>
        <button class="btn ghost small" id="rot">🔄 Changer le jeton</button>
      </details>
    </div>`);
    const rot = document.getElementById('rot');
    if (rot) rot.onclick = async () => {
      if (!confirm('Changer le jeton ? L\'ancien ne marchera plus, tu devras le recoller dans l\'extension.')) return;
      try { tok = await api('/admin/reprises/extension-token/rotate', { method: 'POST' }); toast('Nouveau jeton créé. Recolle-le dans les réglages de l\'extension.'); draw(); }
      catch (e) { toast('Erreur : ' + e.message); }
    };
  };
  draw();
});

// Construit le JS du bookmarklet. Doit rester identique à bookmarkletCode() côté serveur.
// Si un `[role="dialog"]` contient le `[data-ad-preview="message"]` (post ouvert
// en modal depuis un feed, un profil ou un permalink pfbid), on restreint la
// cueillette au modal : sinon og:description est vide et les images sont
// polluées par le reste de la page. Sinon, on retombe sur le document entier.
// Le POST passe par un formulaire urlencoded (contournement du CSP connect-src
// de facebook.com), l'onglet d'attente est ouvert sous le clic.
function buildBookmarkletJs(origin, token) {
  const o = String(origin).replace(/[^a-zA-Z0-9:/.-]/g, '');
  const t = String(token).replace(/[^a-zA-Z0-9_-]/g, '');
  return `(async()=>{const n='swikna_fb_'+Date.now();const w=window.open('about:blank',n);if(w){try{w.document.write('<title>Swikna</title><p style=font:14px/1.4 system-ui;padding:20px>Reprise en cours...</p>');}catch(e){}}try{const T='[data-ad-preview="message"],[data-ad-comet-preview="message"]';const dlg=[...document.querySelectorAll('[role="dialog"]')].find(d=>d.querySelector(T));const sc=dlg||document;const te=sc.querySelector(T);const u=document.querySelector('meta[property="og:url"]')?.content||location.href;const x=(te&&te.innerText.trim())||document.querySelector('meta[property="og:description"]')?.content||document.querySelector('meta[name="description"]')?.content||'';const ii=[...sc.querySelectorAll('img')].filter(i=>i.naturalWidth>400&&/scontent|fbcdn/.test(i.src)).slice(0,8);const bs=await Promise.all(ii.map(i=>fetch(i.src).then(r=>r.blob()).catch(()=>null)));const ds=(await Promise.all(bs.filter(Boolean).map(b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.onerror=()=>r('');f.readAsDataURL(b);})))).filter(Boolean);const p=JSON.stringify({token:'${t}',url:u,text:x,images:ds});const f=document.createElement('form');f.method='POST';f.action='${o}/bookmarklet/reprises-form';f.target=w?n:'_blank';f.style.display='none';const i=document.createElement('input');i.type='hidden';i.name='payload';i.value=p;f.appendChild(i);document.body.appendChild(f);f.submit();setTimeout(()=>f.remove(),2000);}catch(e){if(w){try{w.close();}catch(e2){}}alert('Swikna : '+e.message);}})();`;
}

route(/^\/admin\/u\/(\d+)$/, async (app, m) => {
  if (state.user?.role !== 'admin') return go('/');
  const { user: u, listings, reports, log, msgReports } = await api('/admin/users/' + m[1]);
  const isAdm = u.role === 'admin';
  mount(app, html`<div class="page adm">${admHead(app, 'users')}
    <a class="linkbtn" href="/admin?t=users">← Tous les comptes</a>
    <div class="adm-card"><div class="adm-u"><span class="avatar">${(u.display_name || '?')[0].toUpperCase()}</span><div>
      <h2>${u.display_name || 'Sans nom'} <span class="mut">#${u.id}</span> ${u.verified ? html`<span class="tag blue">☑️ Vérifié</span>` : ''} ${isAdm ? html`<span class="tag">Admin</span>` : ''}</h2>
      <div>${userState(u)}</div></div></div>
      <dl class="adm-dl"><dt>E-mail</dt><dd>${u.email || '—'}</dd><dt>Téléphone</dt><dd>${u.phone || '—'}${u.phone_verified_at ? html` <span class="tag ok">✅ WhatsApp</span>` : ''}</dd>${u.phone_verified_at ? html`<dt>Vérifié par WhatsApp le</dt><dd>${dt(u.phone_verified_at)}</dd>` : ''}<dt>Gouvernorat</dt><dd>${u.governorate || '—'}</dd>
        <dt>Inscrit le</dt><dd>${dt(u.created_at)}</dd><dt>Dernière connexion</dt><dd>${dt(u.last_login)}</dd><dt>Invité par</dt><dd>${u.invited_by_name || '—'}</dd>
        <dt>Annonces</dt><dd>${u.listings}</dd><dt>Signalements reçus</dt><dd>${u.reports}</dd>${u.mod_note ? html`<dt>Dernière raison</dt><dd>${u.mod_note}</dd>` : ''}</dl>
      ${isAdm ? html`<p class="mut">Compte administrateur : on ne peut pas le suspendre ni le bannir.</p>` : html`<div class="adm-actions">
        <input id="reason" placeholder="Raison (gardée dans le journal)" maxlength="300">
        <div class="row wrap">${u.banned || (u.suspended_until && new Date(u.suspended_until) > new Date()) ? html`<button class="btn small" data-ua="unban">✅ Réactiver le compte</button>` : html`
          <select id="days"><option value="1">1 jour</option><option value="3">3 jours</option><option value="7" selected>7 jours</option><option value="30">30 jours</option></select>
          <button class="btn ghost small" data-ua="suspend">⏸ Suspendre</button><button class="btn small danger" data-ua="ban">⛔ Bannir</button>`}
          <button class="btn ghost small" data-ua="${u.verified ? 'unverify' : 'verify'}">${u.verified ? 'Retirer « Vérifié »' : '☑️ Marquer vérifié'}</button></div>
        <p class="mut small">Bannir = déconnexion immédiate et toutes ses annonces sont cachées (elles reviennent si tu le réactives). Suspendre = il ne peut plus se connecter pendant la durée choisie.</p></div>`}
      ${u.phone_verified_at ? html`<div class="adm-actions"><div class="row wrap"><button class="btn ghost small" data-ua="wa_reset">📵 Retirer la vérification WhatsApp</button></div>
        <p class="mut small">Le ✅ disparaît de son profil, son numéro reste, et il peut refaire « Vérifier avec WhatsApp » depuis le début.</p></div>` : ''}</div>
    <h2>Annonces (${listings.length})</h2>
    ${listings.length ? html`<div class="adm-list">${listings.map((l) => admLRow(l))}</div>` : html`<p class="mut">Aucune annonce.</p>`}
    ${reports.length ? html`<h2>Signalements sur ses annonces</h2><div class="adm-list">${reports.map((r) => html`<div class="adm-row"><b>${r.title}</b><span>« ${r.reason} »</span><span class="mut">${r.status === 'open' ? 'À traiter' : 'Traité'} · ${dt(r.created_at)}</span></div>`)}</div>` : ''}
    ${msgReports?.length ? html`<h2>Messages signalés (${msgReports.length})</h2><div class="adm-list">${msgReports.map((r) => html`<div class="adm-row"><span class="adm-msg">💬 « ${r.body} »</span>${r.reason ? html`<span>Raison : ${r.reason}</span>` : ''}<span class="mut">${r.status === 'open' ? 'À traiter' : 'Traité'} · ${dt(r.created_at)}</span></div>`)}</div>` : ''}
    <h2>Historique des actions</h2>
    ${log.length ? html`<div class="adm-list">${log.map((g) => html`<div class="adm-row"><span>${ADM_ACT[g.action] || g.action}${g.details ? ` · ${g.details}` : ''}</span><span class="mut">par ${g.admin || '?'} · ${dt(g.created_at)}</span></div>`)}</div>` : html`<p class="mut">Aucune action pour l'instant.</p>`}</div>`);
  app.querySelectorAll('[data-ua]').forEach((b) => b.onclick = () => {
    const a = b.dataset.ua, reason = $('#reason')?.value.trim() || '';
    if ((a === 'ban' || a === 'suspend') && !reason) return toast('Écris une raison avant');
    if (a === 'ban' && !confirmBox('Bannir ce compte ?')) return;
    if (a === 'wa_reset' && !confirmBox('Retirer la vérification WhatsApp de ce compte ?')) return;
    admAct('/admin/users/' + u.id, { action: a, reason, days: $('#days')?.value }, ADM_ACT[a]);
  });
  bindLActions(app);
});
// Petite confirmation sans boîte « confirm() » du navigateur : second clic dans les 4 secondes.
let pendingConfirm = 0;
function confirmBox(msg) { if (Date.now() - pendingConfirm < 4000) { pendingConfirm = 0; return true; } pendingConfirm = Date.now(); toast(msg + ' Appuie encore pour confirmer.'); return false; }

route(/^\/admin$/, async (app) => {
  if (state.user?.role !== 'admin') return go('/');
  const sp = new URLSearchParams(location.search);
  const tab = sp.get('t') || 'dash';
  if (tab === 'dash') {
    const { stats: s, days } = await api('/admin/stats');
    const max = Math.max(1, ...days.map((d) => Math.max(d.u, d.l)));
    const k = (n, label, href) => html`<a class="adm-kpi" href="${href || '#'}"><b>${n}</b><span>${label}</span></a>`;
    mount(app, html`<div class="page adm">${admHead(app, tab)}
      <div class="adm-kpis">${k(s.users, `comptes · +${s.users7} en 7 j`, '/admin?t=users')}${k(s.active7, 'connectés en 7 j', '/admin?t=users')}
        ${k(s.listings, `annonces en ligne · +${s.listings7} en 7 j`)}${k(s.messages7, 'messages en 7 j')}
        ${k(s.reports, 'signalements à traiter', '/admin?t=reports')}${k(s.blocked, 'comptes bloqués', '/admin?t=users&f=blocked')}</div>
      <div class="adm-card"><h2>14 derniers jours</h2><div class="adm-chart">${days.map((d) => html`<div class="bar" title="${d.d} : ${d.u} inscrits, ${d.l} annonces">
        <i class="u" style="height:${Math.round(d.u / max * 100)}%"></i><i class="l" style="height:${Math.round(d.l / max * 100)}%"></i><small>${d.d.slice(0, 2)}</small></div>`)}</div>
        <p class="mut small"><i class="dot u"></i> nouveaux comptes &nbsp; <i class="dot l"></i> nouvelles annonces</p></div>
      <div class="adm-card danger" id="reset"><div class="loader"></div></div></div>`);
    resetCard($('#reset'));
  } else if (tab === 'visitors') {
    const { counts, avg, top, langs, days } = await api('/admin/visitors');
    const maxV = Math.max(1, ...days.map((d) => d.v));
    const maxP = Math.max(1, ...top.map((t) => t.n));
    const fmt = (n) => Number(n || 0).toLocaleString('fr-FR');
    const secs = (s) => { const m = Math.floor(s / 60), r = s % 60; return m ? `${m} min ${String(r).padStart(2, '0')} s` : `${r} s`; };
    const pretty = (p) => p === '/' ? 'Accueil' : p === '/annonce/:id' ? 'Fiches d\'annonce' : p === '/search' ? 'Recherche' : p === '/sell' ? 'Vendre' : p === '/me' ? 'Mon compte' : p === '/messages' ? 'Messages' : p === '/decouvrir' ? 'Découvrir' : p === '/favorites' ? 'Favoris' : p === '/login' ? 'Connexion' : p === '/aide' ? 'Aide' : p;
    const LANG_LBL = { fr: 'Français', ar: 'العربية', en: 'English', '?': 'Inconnue' };
    const k = (n, label) => html`<div class="adm-kpi"><b>${n}</b><span>${label}</span></div>`;
    mount(app, html`<div class="page adm">${admHead(app, tab)}
      <p class="mut">Comptage anonyme et interne à Swikna. Aucune donnée n'est envoyée à Google, Facebook ou qui que ce soit. On garde seulement, pendant 30 jours, un numéro au hasard par navigateur, la page visitée, la langue et mobile/PC. Pas d'adresse IP, pas de nom, pas de téléphone. Les pages /admin ne sont pas comptées.</p>
      <div class="adm-kpis">
        ${k(fmt(counts.v1), 'visiteurs aujourd\'hui')}${k(fmt(counts.v7), 'visiteurs sur 7 jours')}${k(fmt(counts.v30), 'visiteurs sur 30 jours')}
        ${k(fmt(counts.p1), 'pages vues aujourd\'hui')}${k(fmt(counts.p7), 'pages vues sur 7 jours')}${k(secs(avg.secs), 'temps moyen sur le site (7 j)')}
        ${k(Number(avg.pages).toFixed(1), 'pages par visite (7 j)')}
        ${k(`${fmt(counts.mobile7)} / ${fmt(counts.pc7)}`, 'mobile / PC (7 j)')}
      </div>
      <div class="adm-card"><h2>14 derniers jours</h2><div class="adm-chart">${days.map((d) => html`<div class="bar" title="${d.d} : ${d.v} visiteur(s), ${d.p} page(s) vue(s)">
        <i class="u" style="height:${Math.round(d.v / maxV * 100)}%"></i><small>${d.d.slice(0, 2)}</small></div>`)}</div>
        <p class="mut small"><i class="dot u"></i> visiteurs uniques par jour</p></div>
      <div class="adm-card"><h2>Pages les plus vues (7 jours)</h2>
        ${top.length ? html`<div class="adm-list">${top.map((row) => html`<div class="adm-row"><span><b>${pretty(row.path)}</b> <span class="mut">${row.path}</span></span>
          <span class="row"><i class="bar-h" style="width:${Math.round(row.n / maxP * 100)}%"></i> <b>${fmt(row.n)}</b> <span class="mut">vues · ${fmt(row.v)} visiteur(s)</span></span></div>`)}</div>` : html`<p class="mut">Pas encore de pages vues. Reviens dans quelques heures.</p>`}
      </div>
      <div class="adm-card"><h2>Langues affichées (7 jours)</h2>
        ${langs.length ? html`<div class="chips">${langs.map((l) => html`<span class="pill">${LANG_LBL[l.lang] || l.lang} · ${fmt(l.v)}</span>`)}</div>` : html`<p class="mut">—</p>`}
      </div></div>`);
  } else if (tab === 'users') {
    const qv = sp.get('q') || '', f = sp.get('f') || 'all';
    const { users, more } = await api(`/admin/users?q=${encodeURIComponent(qv)}&f=${f}`);
    const F = [['all', 'Tous'], ['blocked', 'Bloqués'], ['reported', 'Signalés'], ['verified', 'Vérifiés'], ['admin', 'Admins']];
    mount(app, html`<div class="page adm">${admHead(app, tab)}
      <form id="usf" class="adm-search"><input name="q" type="search" value="${qv}" placeholder="Nom, e-mail, téléphone ou n°"><button class="btn small">Chercher</button></form>
      <div class="pills">${F.map(([v, n]) => html`<a class="pill ${f === v ? 'on' : ''}" href="/admin?t=users&f=${v}${qv ? '&q=' + encodeURIComponent(qv) : ''}">${n}</a>`)}</div>
      <div class="adm-list">${users.length ? users.map((u) => html`<a class="adm-row link" href="/admin/u/${u.id}"><span><b>${u.display_name || 'Sans nom'}</b> <span class="mut">#${u.id}</span> ${u.verified ? '☑️' : ''} ${u.role === 'admin' ? html`<span class="tag">Admin</span>` : ''}</span>
        <span class="mut">${u.email || u.phone || ''}</span><span>${userState(u)} <span class="mut">· ${u.listings} annonce(s)${u.reports ? ` · 🚩 ${u.reports}` : ''} · inscrit ${dt(u.created_at)}</span></span></a>`) : html`<p class="mut">Aucun compte trouvé.</p>`}</div>
      ${more ? html`<p class="mut">Seuls les 50 plus récents sont affichés : affine la recherche.</p>` : ''}</div>`);
    $('#usf').onsubmit = (e) => { e.preventDefault(); go(`/admin?t=users&f=${f}&q=${encodeURIComponent(e.target.q.value.trim())}`); };
  } else if (tab === 'reports') {
    const { reports, messages = [] } = await api('/admin/reports');
    mount(app, html`<div class="page adm">${admHead(app, tab)}
      <h2>Annonces signalées (${reports.length})</h2>
      ${reports.length ? html`<div class="adm-list">${reports.map((r) => admLRow({ id: r.listing_id, title: r.title, status: r.status, user_id: r.user_id, seller_name: r.seller_name, reports: r.n }, html`<span class="adm-note">🚩 « ${r.reason} » · ${dt(r.created_at)}</span>`.s))}</div>` : html`<p class="mut">Aucune annonce signalée 👌</p>`}
      <h2>Messages signalés (${messages.length})</h2>
      <p class="mut small">Seul le message signalé est visible ici, copié tel qu'il a été reçu : le reste de la conversation n'est jamais affiché. Les insultes connues sont déjà bloquées avant l'envoi.</p>
      ${messages.length ? html`<div class="adm-list">${messages.map((r) => html`<div class="adm-row">
        <span class="adm-msg">💬 « ${r.body} »</span>
        <span>De <a href="/admin/u/${r.sender_id}"><b>${r.sender_name || '?'}</b></a> <span class="mut">#${r.sender_id}${r.n > 1 ? ` · 🚩 ${r.n} messages signalés` : ''}</span> → ${r.reporter_id ? html`<a href="/admin/u/${r.reporter_id}">${r.reporter_name || '?'}</a>` : html`<span class="mut">compte supprimé</span>`}${r.title ? html` <span class="mut">· annonce « ${r.title} »</span>` : ''}</span>
        ${r.reason ? html`<span>Raison : ${r.reason}</span>` : ''}
        <span class="mut">${dt(r.created_at)}</span>
        <div class="row wrap"><a class="btn ghost small" href="/admin/u/${r.sender_id}">👤 Voir l'auteur (suspendre, bannir)</a><button class="btn small" data-mrd="${r.id}">👌 Traité</button><button class="btn ghost small" data-mword="${r.id}">🤬 Ajouter un mot interdit</button></div></div>`)}</div>` : html`<p class="mut">Aucun message signalé 👌</p>`}</div>`);
    bindLActions(app);
    app.querySelectorAll('[data-mrd]').forEach((b) => b.onclick = () => admAct('/admin/message-reports/' + b.dataset.mrd, {}, ADM_ACT.msg_report_done));
    app.querySelectorAll('[data-mword]').forEach((b) => b.onclick = () => go('/admin?t=words'));
  } else if (tab === 'listings') {
    const qv = sp.get('q') || '', st = sp.get('st') || '';
    const { listings } = await api(`/admin/listings?q=${encodeURIComponent(qv)}&st=${st}`);
    const F = [['', 'Toutes'], ['active', 'En ligne'], ['fix', 'À corriger'], ['hidden', 'Masquées'], ['sold', 'Vendues'], ['deleted', 'Supprimées']];
    mount(app, html`<div class="page adm">${admHead(app, tab)}
      <form id="lsf" class="adm-search"><input name="q" type="search" value="${qv}" placeholder="Titre, mot ou n° d'annonce"><button class="btn small">Chercher</button></form>
      <div class="pills">${F.map(([v, n]) => html`<a class="pill ${st === v ? 'on' : ''}" href="/admin?t=listings&st=${v}${qv ? '&q=' + encodeURIComponent(qv) : ''}">${n}</a>`)}</div>
      <p class="mut small">« À corriger » met l'annonce en pause et envoie ton message au vendeur (notification + e-mail). Dès qu'il la modifie, elle revient en ligne.</p>
      <div class="adm-list">${listings.length ? listings.map((l) => admLRow(l)) : html`<p class="mut">Aucune annonce.</p>`}</div></div>`);
    $('#lsf').onsubmit = (e) => { e.preventDefault(); go(`/admin?t=listings&st=${st}&q=${encodeURIComponent(e.target.q.value.trim())}`); };
    bindLActions(app);
  } else if (tab === 'photos') {
    const { photos } = await api('/admin/photos');
    mount(app, html`<div class="page adm">${admHead(app, tab)}<p class="mut">Les 60 dernières photos publiées. Touche une photo choquante pour ouvrir l'annonce, puis masque-la ou supprime-la.</p>
      <div class="adm-photos">${photos.map((p) => html`<a href="/annonce/${p.listing_id}" title="${p.title}"><img src="${photo(p.id, 'thumb')}" alt="" loading="lazy">${p.status !== 'active' ? html`<em>${ST_LABEL[p.status]}</em>` : ''}</a>`)}</div></div>`);
  } else if (tab === 'words') {
    const { words, good } = await api('/admin/words');
    mount(app, html`<div class="page adm">${admHead(app, tab)}
      <p class="mut">Swikna bloque déjà les grossièretés courantes en derja (même écrites avec 3, 7, 9, des points, des espaces ou des émojis au milieu), en arabe, en français et en anglais : annonces, messages, noms, adresses, avis, et tout ce qu'on apprend à Rjab. Ajoute ici les mots que tu veux bloquer en plus.</p>
      <form id="wf" class="adm-search"><input name="w" maxlength="40" placeholder="Mot à bloquer"><button class="btn small">Bloquer</button></form>
      <div class="pills">${words.length ? words.map((w) => html`<button class="pill" data-wdel="${w}">${w} ✕</button>`) : html`<span class="mut">Aucun mot ajouté pour l'instant.</span>`}</div>
      <h2>✅ Mots autorisés</h2><p class="mut">Un mot normal est bloqué par erreur (une marque, un prénom, un objet) ? Ajoute-le ici et il passera toujours.</p>
      <form id="gf" class="adm-search"><input name="w" maxlength="40" placeholder="Mot à autoriser"><button class="btn small">Autoriser</button></form>
      <div class="pills">${good.length ? good.map((w) => html`<button class="pill" data-gdel="${w}">${w} ✕</button>`) : html`<span class="mut">Aucun pour l'instant.</span>`}</div>
      <h2>🔍 Vérifier une phrase</h2><form id="cf" class="adm-search"><input name="t" maxlength="500" placeholder="Colle une phrase pour voir si elle passe"><button class="btn small">Vérifier</button></form><p id="cr" class="mut"></p></div>`);
    $('#wf').onsubmit = async (e) => { e.preventDefault(); const w = e.target.w.value.trim(); if (!w) return; await api('/admin/words', { method: 'POST', body: { word: w } }); toast('Mot bloqué ✔'); render(); };
    $('#gf').onsubmit = async (e) => { e.preventDefault(); const w = e.target.w.value.trim(); if (!w) return; await api('/admin/words', { method: 'POST', body: { word: w, good: true } }); toast('Mot autorisé ✔'); render(); };
    $('#cf').onsubmit = async (e) => { e.preventDefault(); const r = await api('/admin/words/check', { method: 'POST', body: { text: e.target.t.value } }); $('#cr').textContent = r.bad ? `⛔ Bloqué à cause de « ${r.bad} »` : '✅ Cette phrase passe.'; };
    app.querySelectorAll('[data-wdel]').forEach((b) => b.onclick = async () => { await api('/admin/words', { method: 'POST', body: { word: b.dataset.wdel, remove: true } }); render(); });
    app.querySelectorAll('[data-gdel]').forEach((b) => b.onclick = async () => { await api('/admin/words', { method: 'POST', body: { word: b.dataset.gdel, remove: true, good: true } }); render(); });
  } else if (tab === 'brain') {
    await brainPage(app, sp);
  } else if (tab === 'groq') {
    await groqPage(app);
  } else if (tab === 'bureau') {
    await bureauPage(app);
  } else if (tab === 'reposts') {
    await repostsPage(app, sp);
  } else if (tab === 'log') {
    const { log } = await api('/admin/log');
    mount(app, html`<div class="page adm">${admHead(app, tab)}<p class="mut">Toutes les actions faites depuis l'administration, les plus récentes d'abord.</p>
      ${log.length ? html`<div class="adm-list">${log.map((g) => html`<div class="adm-row"><span>${ADM_ACT[g.action] || g.action} : ${g.target_type === 'user' ? html`<a href="/admin/u/${g.target_id}">${g.target || '#' + g.target_id}</a>` : g.target_type === 'listing' ? html`<a href="/annonce/${g.target_id}">${g.target || '#' + g.target_id}</a>` : ''}</span>
        ${g.details ? html`<span>${g.details}</span>` : ''}<span class="mut">par ${g.admin || '?'} · ${dt(g.created_at)}</span></div>`)}</div>` : html`<p class="mut">Rien pour l'instant.</p>`}</div>`);
  } else {
    mount(app, html`<div class="page adm">${admHead(app, tab)}</div>`);
  // École de Rjab : ce qu'il n'a pas compris (anonyme) et ce qu'on lui apprend.
  const box = document.createElement('div'); box.className = 'page school'; app.appendChild(box);
  const IL = { sell: 'Vendre / publier', price: 'Prix (combien ça vaut)', alertCreate: 'Créer une alerte', favorites: 'Mes favoris', alerts: 'Mes alertes', messages: 'Mes messages', mine: 'Mes annonces', reco: 'Propositions', help: 'Aide', title: 'Aide au titre' };
  const school = async () => {
    const [{ misses, learned, intents }, ai, vt] = await Promise.all([api('/admin/rjab'), api('/admin/rjab/ai').catch(() => ({ status: {}, answers: [] })), api('/admin/rjab/votes').catch(() => ({ week: {}, bySource: [], downs: [], candidates: [] }))]);
    const fx = await api('/admin/rjab/fixes').catch(() => ({ fixes: [] }));
    const SRC = { rules: 'règles de Rjab', memory: 'mémoire Groq', groq: 'Groq en direct' };
    const sel = (id) => html`<select data-int="${id}"><option value="">Il voulait…</option>${intents.map((i) => html`<option value="${i}">${IL[i] || i}</option>`)}</select>`;
    mount(box, html`<h1>🎓 École de 3am Rjab</h1>
      <p class="mut">Les phrases qu'il n'a pas comprises (sans nom ni compte). Choisis ce que la personne voulait : il s'en souviendra tout de suite, et comprendra aussi les phrases qui y ressemblent.</p>
      ${misses.length ? misses.map((m) => html`<div class="seller" style="display:block"><b>« ${m.text} »</b> <span class="mut">×${m.n}</span>
        <div class="row">${sel(m.id)}<button class="btn small" data-teach="${m.id}">Apprendre</button><button class="btn ghost small" data-ign="${m.id}">Ignorer</button></div></div>`) : html`<p class="mut">Rien pour l'instant 👌</p>`}
      <h2>Apprendre un mot</h2><p class="mut">Ex : « nhabit » veut dire « vendre », « chlaka » veut dire « sandale ».</p>
      <div class="row"><input id="ww" placeholder="mot (ex : chlaka)" maxlength="40"><input id="wm" placeholder="veut dire (ex : sandale)" maxlength="60"><button class="btn small" id="wadd">Apprendre</button></div>
      <h2>Déjà appris (${learned.length})</h2>
      ${learned.map((l) => html`<div class="row" style="justify-content:space-between"><span>${l.kind === 'word' ? `« ${l.text} » = « ${l.value} »` : `« ${l.text} » → ${IL[l.value] || l.value}`}${l.source === 'auto' ? ' 🤖 appris tout seul' : ''}</span><button class="btn ghost small" data-del="${l.id}">Oublier</button></div>`)}
      <h2>👍 / 👎 des visiteurs</h2>
      <p class="mut">7 derniers jours : <b>${vt.week.up || 0} 👍</b> · <b>${vt.week.down || 0} 👎</b>${vt.week.rate != null ? html` · <b>${vt.week.rate} %</b> de réponses aimées` : ''}${vt.bySource.length ? ' (' + vt.bySource.map((x) => `${SRC[x.source] || x.source} : ${x.up} 👍 / ${x.down} 👎`).join(' · ') + ')' : ''}. Anonyme : ni compte ni adresse. Une réponse Groq qui reçoit au moins 2 👎, et plus de 👎 que de 👍, n'est plus redite.</p>
      ${vt.candidates.length ? html`<h3>⭐ Candidates à garder (${vt.candidates.length})</h3><p class="mut">Réponses Groq avec au moins 3 👍 et aucun 👎. « Garder » = Rjab la garde pour de bon.</p>
        ${vt.candidates.map((a) => html`<div class="seller" style="display:block"><b>« ${a.text} »</b> <span class="mut">${a.lang} · ${a.up} 👍</span><p>${a.reply}</p><button class="btn small" data-keep="${a.id}">Garder</button> <button class="btn ghost small" data-aidel="${a.id}">Retirer</button></div>`)}` : ''}
      <h3>👎 À relire (${vt.downs.length})</h3>
      ${vt.downs.length ? vt.downs.map((d) => html`<div class="seller" style="display:block"><b>« ${d.text} »</b> <span class="mut">${d.lang || ''} · ${SRC[d.source] || d.source}${d.intent ? ' · ' + d.intent : ''}</span><p>${d.reply}</p><button class="btn small" data-fixv="${d.id}">✏️ Corriger</button> <button class="btn ghost small" data-seen="${d.id}">Vu</button></div>`) : html`<p class="mut">Aucun 👎 à relire 👌</p>`}
      <h2>✏️ Corriger Rjab en direct</h2>
      <p class="mut">Tu as vu une mauvaise réponse ? Écris la phrase du visiteur et la bonne réponse : Rjab la dira à la place dès maintenant. Dans la fenêtre de Rjab, tu as aussi un bouton ✏️ Corriger sous chaque réponse (visible seulement par toi).</p>
      <div class="rjfix-new"></div><button class="btn small" id="fxnew">Corriger une phrase</button>
      <h3>Mots faux → bons mots (${fx.fixes.length})</h3>
      <p class="mut">Rjab remplace le mot partout, tout de suite, et Groq est prévenu. Laisse « bon mot » vide pour que le mot disparaisse.</p>
      <div class="row"><input id="fxb" placeholder="mot faux (ex : t9alib)" maxlength="40"><input id="fxg" placeholder="bon mot (ex : tlawej)" maxlength="60"><input id="fxo" placeholder="note (facultatif)" maxlength="200"><button class="btn small" id="fxadd">Ajouter</button></div>
      ${fx.fixes.map((f) => html`<div class="row" style="justify-content:space-between"><span>« ${f.bad} » → ${f.good ? html`« ${f.good} »` : html`<i>enlevé</i>`}${f.note ? html` <span class="mut">· ${f.note}</span>` : ''}</span><button class="btn ghost small" data-fxdel="${f.bad}">Supprimer</button></div>`)}
      <h2>🧠 Réponses apprises de Groq (${ai.answers.length})</h2>
      <p class="mut">${ai.status.on ? `Groq branché (${ai.status.model}) : ${ai.status.usedToday}/${ai.status.dailyMax} questions aujourd'hui.` : 'Groq pas encore branché (clé GROQ_API_KEY à poser dans Render).'} Quand Rjab ne comprend pas, il demande à Groq puis retient la réponse : la fois suivante il répond seul. Retire une réponse qui ne te plaît pas.</p>
      ${ai.answers.map((a) => html`<div class="seller" style="display:block"><b>« ${a.text} »</b> <span class="mut">${a.lang} · ×${a.hits}</span><p>${a.reply}</p>${a.up || a.down ? html`<span class="mut">${a.up} 👍 · ${a.down} 👎${a.source === 'groq_live' ? ' · ⭐ gardée' : ''} </span>` : ''}${a.source === 'admin' ? html`<span class="mut">✏️ corrigée par toi${a.note ? ' : ' + a.note : ''} </span>` : ''}<button class="btn small" data-fixa="${a.id}">✏️ Corriger</button> <button class="btn ghost small" data-aidel="${a.id}">Retirer</button></div>`)}`);
    box.querySelectorAll('[data-keep]').forEach((b) => b.onclick = async () => { await api('/admin/rjab/ai/' + b.dataset.keep + '/keep', { method: 'POST' }); toast('Rjab la garde ⭐'); school(); });
    box.querySelectorAll('[data-seen]').forEach((b) => b.onclick = async () => { await api('/admin/rjab/votes/' + b.dataset.seen + '/seen', { method: 'POST' }); school(); });
    box.querySelectorAll('[data-fixv]').forEach((b) => b.onclick = () => { const d = vt.downs.find((x) => String(x.id) === b.dataset.fixv); fixForm(b.parentElement, { text: d.text, lang: d.lang || 'tn', reply: d.reply, voteId: d.id }, school); });
    box.querySelectorAll('[data-fixa]').forEach((b) => b.onclick = () => { const a = ai.answers.find((x) => String(x.id) === b.dataset.fixa); fixForm(b.parentElement, { text: a.text, lang: a.lang, reply: a.reply }, school); });
    $('#fxnew').onclick = () => {
      const host = box.querySelector('.rjfix-new');
      if (host.querySelector('.fxq')) return;
      host.innerHTML = html`<div class="row"><input class="fxq" maxlength="200" placeholder="Phrase du visiteur (ex : chnowa t9alib ?)"><select class="fxl"><option value="tn">derja (lettres latines)</option><option value="ar">derja (lettres arabes)</option><option value="fr">français</option><option value="en">anglais</option><option value="msa">arabe littéraire</option></select><button type="button" class="btn small fxgo">Suivant</button></div>`.s;
      host.querySelector('.fxgo').onclick = () => { const q = host.querySelector('.fxq').value.trim(); if (!q) return toast('Écris la phrase'); fixForm(host, { text: q, lang: host.querySelector('.fxl').value, reply: '' }, school); };
    };
    $('#fxadd').onclick = async () => {
      const b = $('#fxb').value.trim(); if (b.length < 2) return toast('Écris le mot faux');
      await api('/admin/rjab/fixes', { method: 'POST', body: { bad: b, good: $('#fxg').value.trim(), note: $('#fxo').value.trim() } }); toast('Mot corrigé ✔'); school();
    };
    box.querySelectorAll('[data-fxdel]').forEach((b) => b.onclick = async () => { await api('/admin/rjab/fixes/' + encodeURIComponent(b.dataset.fxdel), { method: 'DELETE' }); school(); });
    box.querySelectorAll('[data-aidel]').forEach((b) => b.onclick = async () => { await api('/admin/rjab/ai/' + b.dataset.aidel, { method: 'DELETE' }); toast('Réponse retirée'); school(); });
    box.querySelectorAll('[data-teach]').forEach((b) => b.onclick = async () => {
      const m = misses.find((x) => String(x.id) === b.dataset.teach); const v = box.querySelector(`[data-int="${m.id}"]`).value; if (!v) return toast('Choisis ce qu\'il voulait');
      await api('/admin/rjab/teach', { method: 'POST', body: { kind: 'intent', text: m.text, value: v } }); toast('Rjab a appris ✔'); school();
    });
    box.querySelectorAll('[data-ign]').forEach((b) => b.onclick = async () => { const m = misses.find((x) => String(x.id) === b.dataset.ign); await api('/admin/rjab/ignore', { method: 'POST', body: { text: m.text } }); school(); });
    box.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { await api('/admin/rjab/learned/' + b.dataset.del, { method: 'DELETE' }); school(); });
    $('#wadd').onclick = async () => {
      const w = $('#ww').value.trim(), m = $('#wm').value.trim(); if (!w || !m || /\s/.test(w)) return toast('Un seul mot, et son sens');
      await api('/admin/rjab/teach', { method: 'POST', body: { kind: 'word', text: w, value: m } }); toast('Rjab a appris ✔'); school();
    };
  };
  school();
  }
});

// ---------- Aide (questions fréquentes, mêmes réponses que 3am Rjab) ----------
route(/^\/contact$/, () => { history.replaceState(null, '', '/aide#contact'); render(); });
route(/^\/aide$/, async (app) => {
  const { items } = await api('/faq?lang=' + state.lang);
  mount(app, html`<div class="page help"><h1>${t('helpTitle')}</h1><p class="mut">${t('helpIntro')}</p>
    <input id="hq" class="help-search" placeholder="${t('helpSearch')}" aria-label="${t('helpSearch')}">
    <div id="hl">${items.map((x) => html`<details class="faq" data-t="${(x.q + ' ' + x.a).toLowerCase()}"><summary>${x.q}</summary><p>${x.a}</p>${x.link ? html`<a class="btn ghost small" href="${x.link.href}">${x.link.label}</a>` : ''}</details>`)}</div>
    <div class="safety">${t('helpMore')} <button type="button" class="linkbtn" id="hrj">${t('askRjab')}</button></div>
    <div class="help-contact" id="contact"><b>✉️ ${t('contactTitle')}</b><p class="mut">${t('contactHint')}</p><a class="btn ghost small" href="mailto:contact@swikna.com">contact@swikna.com</a></div></div>`);
  $('#hq').oninput = (e) => { const v = e.target.value.toLowerCase().trim(); app.querySelectorAll('.faq').forEach((d) => { d.hidden = v && !d.dataset.t.includes(v); }); };
  $('#hrj').onclick = () => openRjab();
  if (location.hash === '#contact') $('#contact').scrollIntoView({ block: 'center' });
});

// ---------- Pages légales ----------
route(/^\/legal\/(cgu|terms|privacy)$/, async (app, m) => {
  const res = await fetch(`/legal-${m[1] === 'terms' ? 'cgu' : m[1]}.html`);
  app.innerHTML = `<div class="page legal">${await res.text()}</div>`; // contenu statique écrit par nous
  // Sommaire : défilement sans passer par le routeur (un lien #ancre relancerait le rendu).
  app.querySelectorAll('a[href^="#"]').forEach((a) => a.onclick = (e) => { e.preventDefault(); app.querySelector(a.getAttribute('href'))?.scrollIntoView({ behavior: 'smooth' }); });
});


// ---------- Suggestions pendant la frappe ----------
function attachSuggest(input) {
  const box = document.createElement('div');
  box.className = 'suggest'; box.hidden = true;
  input.closest('form').after(box);
  let timer, seq = 0;
  const close = () => { box.hidden = true; };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const v = input.value.trim();
    if (v.length < 2) return close();
    timer = setTimeout(async () => {
      const my = ++seq;
      const { suggestions } = await api('/suggest?q=' + encodeURIComponent(v)).catch(() => ({ suggestions: [] }));
      if (my !== seq || !input.isConnected) return;
      if (!suggestions.length) return close();
      mount(box, html`${suggestions.map((sg, i) => html`<button type="button" data-i="${i}">
        ${sg.type === 'smart' ? html`<img src="${RJAB_IMG}" alt=""><span><b>${sg.label}</b><small>${smartLabel(sg.filters)}</small></span>`
          : sg.type === 'category' ? html`${catIcon(sg.id)}<span>${catName(sg.id)}</span>` : html`${icon('search')}<span>${sg.label}</span>`}</button>`)}`);
      box.hidden = false;
      box.querySelectorAll('button').forEach((b) => b.onclick = () => {
        const sg = suggestions[Number(b.dataset.i)]; close();
        if (sg.type === 'smart') return go('/search?' + filtersToQuery(sg.filters));
        if (sg.type === 'category') return go('/search?category=' + sg.id);
        go('/search?q=' + encodeURIComponent(sg.label));
      });
    }, 180);
  });
  input.addEventListener('blur', () => setTimeout(close, 200));
}
const filtersToQuery = (f) => new URLSearchParams(Object.entries({ q: f.q, category: f.category, sub: f.category && f.sub, ...(f.category && f.sub ? f.attrs || {} : {}), governorate: f.governorate, min: f.min, max: f.max,
  delivery: f.delivery ? '1' : '', exchange: f.exchange ? '1' : '', gift: f.gift ? '1' : '' }).filter(([, v]) => v)).toString();
const smartLabel = (f) => [f.sub ? subName(f.category, f.sub) : f.category && catName(f.category), ...(f.sub ? attrFilterLabels(f.category, f.sub, f.attrs || {}) : []), f.governorate && govName(f.governorate), f.min && '≥ ' + fmtPrice(f.min), f.max && '≤ ' + fmtPrice(f.max),
  f.delivery && t('deliveryShort'), f.exchange && t('exchangeShort'), f.gift && '🎁 ' + t('giftShort')].filter(Boolean).join(' · ');

// ---------- Filtres avant de chercher ----------
function sheet(content) {
  const el = document.createElement('div');
  el.className = 'sheet-bg';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${content.s}</div>`;
  document.body.appendChild(el);
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-close]')) el.remove(); });
  requestAnimationFrame(() => el.classList.add('open'));
  return el;
}
// confirm() natif = bloque sur certains navigateurs (PWA Windows, in-app Instagram…). On garde la main avec une feuille.
function confirmSheet(message, okLabel = null, cancelLabel = null) {
  return new Promise((resolve) => {
    const el = sheet(html`<div class="confirm-ask"><p>${message}</p>
      <div class="row"><button type="button" class="btn ghost" data-no>${cancelLabel || t('cancel')}</button><button type="button" class="btn danger" data-yes>${okLabel || t('confirm')}</button></div></div>`);
    let done = false;
    const finish = (v) => { if (done) return; done = true; el.remove(); resolve(v); };
    el.querySelector('[data-yes]').onclick = () => finish(true);
    el.querySelector('[data-no]').onclick = () => finish(false);
    el.addEventListener('click', (e) => { if (e.target === el) finish(false); }, true);
  });
}
function openFilters(f = {}) {
  const el = sheet(html`<h2>${t('filters')}</h2><form id="ff" data-live="1">
    <div class="toggle gifttoggle"><span>🎁 ${t('gifts')}</span><input type="checkbox" name="gift" value="1" ${raw(f.gift ? 'checked' : '')}></div>
    <label>${t('category')}</label><select name="category"><option value="">${t('allCats')}</option>${state.meta.categories.map((c) => html`<option value="${c.id}" ${raw(f.category === c.id ? 'selected' : '')}>${c[state.lang]}</option>`)}</select>
    <div id="ffsubw" hidden><label>${t('subcategory')}</label><select name="sub" id="ffsub"></select></div>
    <div id="ffattrs"></div>
    <label>${t('governorate')}</label><select name="governorate"><option value="">${t('allGovs')}</option>${state.meta.governorates.map((g) => html`<option value="${g.id}" ${raw(f.governorate === g.id ? 'selected' : '')}>${g[state.lang]}</option>`)}</select>
    <label>${t('price')}</label><div class="row"><input name="min" type="number" inputmode="numeric" placeholder="${t('priceMin')}"><input name="max" type="number" inputmode="numeric" placeholder="${t('priceMax')}"></div>
    <div id="ffcond"></div>
    <div class="toggle"><span>🚚 ${t('delivery')}</span><input type="checkbox" name="delivery" value="1" ${raw(f.delivery ? 'checked' : '')}></div>
    <div class="toggle"><span>🔄 ${t('exchange')}</span><input type="checkbox" name="exchange" value="1" ${raw(f.exchange ? 'checked' : '')}></div>
    <input type="hidden" name="q" value="${f.q || ''}">
    <button class="btn" id="seeres">${icon('search')} <span>${t('seeResults')}</span></button></form>`);
  const form = el.querySelector('#ff'), catSel = form.elements.category, subSel = el.querySelector('#ffsub');
  // Catégorie → sous-catégorie → ses filtres (marque, année, taille…) tout de suite, avant même de chercher.
  const drawAttrs = () => {
    const vals = Object.fromEntries([...new FormData(form)].filter(([, v]) => v));
    const cur = { ...vals, category: catSel.value, sub: subSel.value };
    mount(el.querySelector('#ffattrs'), attrFiltersTpl(cur) || html``);
    mount(el.querySelector('#ffcond'), conditionTpl(cur) || html``);
    bindAttrFilters(form);
    form.querySelector('select[name=sub]').onchange = drawAttrs;
    form.querySelector('select[name=category]').onchange = fillSubs;
    form.querySelectorAll('select[name=governorate], input[type=checkbox]').forEach((x) => x.onchange = () => form.querySelector('input[name=min]').dispatchEvent(new Event('input')));
    form.querySelector('input[name=min]').dispatchEvent(new Event('input'));
  };
  const fillSubs = () => {
    const subs = subsOf(catSel.value);
    el.querySelector('#ffsubw').hidden = !subs.length;
    subSel.innerHTML = html`<option value="">${t('allSubs')}</option>${subs.map((x) => html`<option value="${x.id}" ${raw(f.sub === x.id && f.category === catSel.value ? 'selected' : '')}>${x[state.lang]}</option>`)}`.s;
    drawAttrs();
  };
  form.addEventListener('refresh', drawAttrs);
  fillSubs();
  form.onsubmit = (e) => {
    e.preventDefault();
    const p = new URLSearchParams([...new FormData(form)].filter(([, v]) => v));
    el.remove(); go('/search?' + p);
  };
}

// ---------- Rjab eSamsar : recherche assistée ----------
// ---------- 3am Rjab flottant en bas de l'écran, façon assistant des sites d'antan ----------
const RJAB_HIDDEN = /^\/(decouvrir|c\/|login|admin|legal)/;
let rjabTipTimer;
let rjabHelloTimer;
let voteSeq = 0;
// 3am Rjab et les nouveaux : compteur par visite, remis une seule fois par session.
// Dès que l'utilisateur ouvre Rjab une seule fois, on arrête tout pour toujours.
function rjabIsNew() {
  try {
    if (localStorage.rjabOpenedOnce === '1') return 0;
    if (!sessionStorage.rjVisitCounted) {
      const n = Math.min(Number(localStorage.rjabVisitCount || 0) + 1, 9);
      localStorage.rjabVisitCount = String(n);
      sessionStorage.rjVisitCounted = '1';
    }
    const n = Number(localStorage.rjabVisitCount || 0);
    return n >= 1 && n <= 3 ? n : 0;
  } catch { return 0; }
}
function rjabMarkOpened() { try { localStorage.rjabOpenedOnce = '1'; } catch {} }
function rjabInputFocused() {
  const a = document.activeElement;
  return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable));
}
function rjabPickHello() {
  const list = t('rjabHelloBubble').split('||').map((x) => x.trim()).filter(Boolean);
  if (!list.length) return '';
  const prev = Number(sessionStorage.rjHelloIdx ?? -1);
  let i = Math.floor(Math.random() * list.length);
  if (i === prev && list.length > 1) i = (i + 1) % list.length;
  sessionStorage.rjHelloIdx = String(i);
  return list[i];
}
const VOTE_TXT = { tn: { thanks: '3aychek 🙏', up: 'Jawba behia', down: 'Jawba mouch behia' }, ar: { thanks: 'يعيشك 🙏', up: 'جواب باهي', down: 'جواب موش باهي' }, msa: { thanks: 'شكرًا لك 🙏', up: 'إجابة جيدة', down: 'إجابة غير جيدة' },
  fr: { thanks: 'Merci 🙏', up: 'Bonne réponse', down: 'Réponse pas terrible' }, en: { thanks: 'Thanks 🙏', up: 'Good answer', down: 'Not a good answer' } };
function renderRjabFab(path) {
  let fab = $('#rjabfab');
  if (!fab) {
    fab = document.createElement('div'); fab.id = 'rjabfab';
    fab.innerHTML = html`<div class="rj-tip" hidden><button type="button" class="rj-tip-x" aria-label="${t('close')}">✕</button><span></span></div>
      <button type="button" class="rj-fab" aria-label="Rjab eSamsar"><img src="${RJAB_IMG}" alt=""></button>`.s;
    document.body.appendChild(fab);
    fab.querySelector('.rj-fab').onclick = () => { hideTip(); openRjab(fab.dataset.ask || ''); };
    fab.querySelector('.rj-tip span').onclick = () => { hideTip(); openRjab(fab.dataset.ask || ''); };
    fab.querySelector('.rj-tip-x').onclick = (e) => { e.stopPropagation(); hideTip(); sessionStorage.rjTipOff = '1'; };
  }
  const hideTip = () => { fab.querySelector('.rj-tip').hidden = true; };
  fab.hidden = RJAB_HIDDEN.test(path.slice(0)) ;
  hideTip(); clearTimeout(rjabTipTimer); clearTimeout(rjabHelloTimer); fab.dataset.ask = '';
  const newVisit = rjabIsNew();
  fab.classList.toggle('is-new', newVisit > 0);
  fab.classList.remove('is-waving', 'is-winking');
  if (fab.hidden) return;
  // Accueil des nouveaux visiteurs : salut + bulle sur l'accueil, uniquement pour les 2 premières visites.
  if (newVisit && path === '/' && !sessionStorage.rjTipOff) {
    const delay = newVisit === 1 ? 2500 : 3500;
    const anim = newVisit === 1 ? 'is-waving' : 'is-winking';
    const animDur = newVisit === 1 ? 1600 : 900;
    rjabHelloTimer = setTimeout(() => {
      if (window.scrollY > 80 || rjabInputFocused()) return;
      fab.classList.add(anim);
      setTimeout(() => fab.classList.remove(anim), animDur);
      const text = rjabPickHello();
      if (text) {
        fab.querySelector('.rj-tip span').textContent = text;
        fab.querySelector('.rj-tip').hidden = false;
        sessionStorage.rjTips = String(Number(sessionStorage.rjTips || 0) + 1);
        clearTimeout(rjabTipTimer);
        rjabTipTimer = setTimeout(hideTip, 5500);
      }
    }, delay);
    return;
  }
  if (sessionStorage.rjTipOff) return;
  const shown = Number(sessionStorage.rjTips || 0);
  if (shown >= 3) return;
  rjabTipTimer = setTimeout(() => {
    let tip = t('rjTipHome');
    if (path.startsWith('/annonce/')) {
      const title = $('#app h1')?.textContent?.trim();
      if (title) { tip = t('rjTipListing'); fab.dataset.ask = ({ ar: 'قداش ', en: 'How much is ' })[state.lang] || '9addech ' + title.split(/[,(–-]/)[0].trim(); }
    } else if (path.startsWith('/search')) tip = t('rjTipSearch');
    else if (path.startsWith('/me') || path.startsWith('/favorites')) tip = t('rjTipMe');
    fab.querySelector('.rj-tip span').textContent = tip;
    fab.querySelector('.rj-tip').hidden = false;
    sessionStorage.rjTips = shown + 1;
    rjabTipTimer = setTimeout(hideTip, 9000);
  }, path === '/' ? 2500 : 4000);
}

// Accueil de Rjab : différent si on a déjà parlé avec lui tout à l'heure.
function rjabWelcome() {
  let mem = {}; try { mem = JSON.parse(sessionStorage.rjabMem || '{}'); } catch { mem = {}; }
  const back = mem.convo && Date.now() - mem.convo.at < 30 * 60e3;
  const list = t(back ? 'rjabHelloBack' : 'rjabHello').split('||');
  return list[Math.floor(Math.random() * list.length)].trim();
}
// Champ de discussion : un <textarea> d'une ligne et non un <input>, sinon Chrome sur Android colle au-dessus du clavier
// sa barre noire de saisie automatique (clé, carte bancaire, adresse). Entrée envoie, Maj+Entrée va à la ligne, il grandit jusqu'à 4 lignes.
function chatbox(ta) {
  const fit = () => { ta.style.height = ''; ta.style.height = Math.min(ta.scrollHeight + 2, 120) + 'px'; };
  ta.addEventListener('input', fit);
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ta.form.requestSubmit(); ta.style.height = ''; }
  });
}
// Admin : corriger une réponse de Rjab sur place (note + réponse de remplacement, ou juste « ne plus la dire »).
function fixForm(host, { text, lang, reply, voteId }, done) {
  if (host.querySelector('.rjfix')) return;
  host.insertAdjacentHTML('beforeend', html`<div class="rjfix"><p class="mut">Phrase : « ${text} » · ${lang || ''}</p>
    <input class="fxn" maxlength="200" placeholder="Note (ex : mot marocain, hors sujet, trop long…)">
    <textarea class="fxr" rows="3" maxlength="600" placeholder="La bonne réponse que Rjab dira à la place (vide = il ne la redit plus, c'est tout)">${reply || ''}</textarea>
    <div class="row"><button type="button" class="btn small fxs">Enregistrer</button><button type="button" class="btn ghost small fxc">Annuler</button></div></div>`.s);
  const f = host.querySelector('.rjfix');
  f.querySelector('.fxc').onclick = () => f.remove();
  f.querySelector('.fxs').onclick = async () => {
    const r = f.querySelector('.fxr').value.trim();
    try {
      await api('/admin/rjab/fix', { method: 'POST', body: { text, lang, reply: r === (reply || '').trim() ? '' : r, note: f.querySelector('.fxn').value.trim(), voteId } });
      toast(r && r !== (reply || '').trim() ? 'Corrigé ✔ Rjab dira ta réponse' : 'Bloquée ✔ Rjab ne la redira plus'); f.remove(); done?.();
    } catch { toast('Erreur, réessaie'); }
  };
}
function openRjab(prefill = '') {
  rjabMarkOpened();
  const el = sheet(html`<div class="rjab-head"><img src="${RJAB_IMG}" alt=""><div><b>Rjab eSamsar</b><small>${t('rjabTag')}</small></div><button class="ibtn" data-close aria-label="${t('back')}" style="margin-inline-start:auto;background:none">✕</button></div>
    <div class="rjab-chat" id="rchat"><div class="bubble">${rjabWelcome()}</div>
      <div class="chips" style="flex-wrap:wrap">${t('rjabExamples').split('|').map((x) => html`<button type="button" data-ex="${x}">${x}</button>`)}</div></div>
    <form id="rform" class="rjab-form"><textarea id="rin" class="chatbox" rows="1" autocomplete="off" enterkeyhint="send" maxlength="300" placeholder="${t('rjabPh')}" aria-label="${t('rjabPh')}"></textarea><button aria-label="${t('send')}">${icon('send', 'flip')}</button></form>`);
  const chat = el.querySelector('#rchat'), input = el.querySelector('#rin');
  const say = (tpl, mine) => { chat.insertAdjacentHTML('beforeend', html`<div class="bubble ${mine ? 'mine' : ''}" dir="auto">${tpl}</div>`.s); chat.scrollTop = chat.scrollHeight; };
  const ask = async (text) => {
    if (!text.trim()) return;
    say(text, true); input.value = '';
    // Rjab se souvient de la recherche en cours (pour « w fi Sousse ? ») et de la dernière phrase pas comprise (pour apprendre de la reformulation).
    const mem = JSON.parse(sessionStorage.rjabMem || '{}');
    const fresh = (x) => x && Date.now() - x.at < 5 * 60e3;
    // Langues des derniers messages (pour répondre dans la langue habituelle quand le message est ambigu : « ok », « iphone 13 »).
    let hist = []; try { hist = JSON.parse(localStorage.rjabHist || '[]'); } catch { hist = []; }
    // Carnet de la conversation (30 min) : ce que Rjab a déjà dit, le sujet en cours, le ton… pour qu'il ne se répète pas.
    const convo = mem.convo && Date.now() - mem.convo.at < 30 * 60e3 ? mem.convo.text : '';
    const r = await api('/assistant', { method: 'POST', body: { text, lang: state.lang, pref: localStorage.rjabLang || '', hist, context: fresh(mem.ctx) ? mem.ctx.text : '', prevMiss: fresh(mem.miss) ? mem.miss.text : '', memo: convo } });
    if (r.memo) mem.convo = { text: r.memo, at: Date.now() };
    if (r.setLang) localStorage.rjabLang = r.setLang;
    if (r.clearLang) localStorage.removeItem('rjabLang');
    if (r.detected) localStorage.rjabHist = JSON.stringify([...hist, r.detected].slice(-5));
    if (['none', 'off'].includes(r.intent)) mem.miss = { text, at: Date.now() }; else if (r.intent !== 'talk') delete mem.miss;
    if (r.context) mem.ctx = { text: r.context, at: Date.now() };
    sessionStorage.rjabMem = JSON.stringify(mem);
    const f = r.filters || {}; const summary = r.query ? smartLabel(f) : '';
    chat.insertAdjacentHTML('beforeend', html`<div class="bubble" dir="${['ar', 'msa'].includes(r.lang) ? 'rtl' : 'ltr'}">${r.reply}${r.query && (summary || f.q) ? html`<small class="rj-sum">${[f.q && '« ' + f.q + ' »', summary].filter(Boolean).join(' · ')}</small>` : ''}</div>
      ${r.listings.length ? html`<div class="hrow rj-row">${r.listings.map((l) => cardTpl(l))}</div>` : ''}
      ${r.links && r.links.length ? html`<div class="row rj-actions">${r.links.map((k) => html`<a class="btn ghost small" href="${k.href}">${k.label}</a>`)}</div>` : ''}
      ${r.query ? html`<div class="row rj-actions"><a class="btn small" href="/search?${r.query}" data-close>${t('seeAll')}</a><button class="btn ghost small" data-alertq="${r.query}">🔔 ${t('createAlert')}</button></div>` : ''}
      <div class="rj-vote" data-vid="${++voteSeq}"><button type="button" data-v="1" aria-label="${VOTE_TXT[state.lang]?.up || VOTE_TXT.fr.up}">👍</button><button type="button" data-v="-1" aria-label="${VOTE_TXT[state.lang]?.down || VOTE_TXT.fr.down}">👎</button>${state.user?.role === 'admin' ? html`<button type="button" class="rj-fixbtn" aria-label="Corriger (admin)">✏️ Corriger</button>` : ''}</div>`.s);
    // 👍 / 👎 : un seul vote par réponse, anonyme ; Rjab dit juste merci dans la langue de sa réponse.
    const vbox = chat.querySelector(`.rj-vote[data-vid="${voteSeq}"]`);
    const fb = vbox.querySelector('.rj-fixbtn');
    if (fb) { fb.onclick = () => { const host = document.createElement('div'); vbox.after(host); fixForm(host, { text, lang: r.lang, reply: r.reply }, () => host.remove()); }; fb.remove(); vbox.appendChild(fb); }
    vbox.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => {
      api('/assistant/vote', { method: 'POST', body: { text, reply: r.reply, lang: r.lang, intent: r.intent, source: r.ai || 'rules', vote: Number(b.dataset.v) } }).catch(() => {});
      vbox.textContent = (VOTE_TXT[r.lang] || VOTE_TXT.fr).thanks; vbox.classList.add('done');
    });
    chat.scrollTop = chat.scrollHeight;
    chat.querySelectorAll('a[href]').forEach((a) => a.addEventListener('click', () => el.remove()));
    chat.querySelectorAll('[data-alertq]').forEach((b) => b.onclick = async () => {
      if (!state.user) { el.remove(); return go('/login?next=/'); }
      await api('/alerts', { method: 'POST', body: Object.fromEntries(new URLSearchParams(b.dataset.alertq)) }); toast(t('alertSaved')); b.disabled = true;
    });
  };
  el.querySelectorAll('[data-ex]').forEach((b) => b.onclick = () => ask(b.dataset.ex));
  el.querySelector('#rform').onsubmit = (e) => { e.preventDefault(); ask(input.value); input.style.height = ''; };
  chatbox(input);
  // Clavier du téléphone : la fenêtre prend la hauteur visible (au-dessus du clavier), le champ reste à l'écran.
  const panel = input.closest('.sheet');
  if (panel) {
    panel.classList.add('rjab-sheet');
    const vv = window.visualViewport;
    if (vv) {
      // iPhone : le fond fixe ne remonte pas avec le clavier, on le cale sur la partie visible de l'écran.
      const bg = panel.parentElement;
      const fit = () => {
        if (!panel.isConnected) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); return; }
        panel.style.setProperty('--vvh', Math.round(vv.height * 0.94) + 'px');
        bg.style.height = Math.round(vv.height) + 'px'; bg.style.top = Math.round(vv.offsetTop) + 'px'; bg.style.bottom = 'auto';
        if (document.activeElement === input) chat.scrollTop = chat.scrollHeight;
      };
      vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
    }
  }
  if (prefill) ask(prefill); else setTimeout(() => input.focus(), 300);
}

// ---------- Notifications push (proposées au bon moment, jamais à l'ouverture) ----------
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function b64ToUint8(b64) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return false;
  const { key } = await api('/push/key'); if (!key) return false;
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(key) }));
  await api('/push/subscribe', { method: 'POST', body: sub.toJSON() });
  return true;
}
function askPush(reason) {
  if (!state.user || !pushSupported() || Notification.permission !== 'default' || localStorage.pushAsked) return;
  localStorage.pushAsked = '1';
  const bar = document.createElement('div');
  bar.className = 'pushbar';
  bar.innerHTML = html`<p>${reason === 'message' ? t('pushAskMsg') : reason === 'alert' ? t('pushAskAlert') : t('pushAskFollow')}</p>
    <div class="row"><button class="btn ghost small" data-no>${t('later')}</button><button class="btn small" data-yes>${t('yesNotify')}</button></div>`.s;
  document.body.appendChild(bar);
  bar.querySelector('[data-no]').onclick = () => bar.remove();
  bar.querySelector('[data-yes]').onclick = async () => { bar.remove(); if (await enablePush()) toast(t('pushOn')); };
}

// ---------- Messages non lus ----------
async function refreshUnread() {
  if (!state.user) return;
  try { const { unread } = await api('/unread'); if (unread !== state.unread) { state.unread = unread; renderTabs(location.pathname); } } catch {}
}
let unreadTimer;
function startUnreadPolling() { clearInterval(unreadTimer); refreshUnread(); unreadTimer = setInterval(() => { if (!document.hidden) refreshUnread(); }, 20000); }

// ---------- Démarrage ----------
(async () => {
  applyLang();
  const [meta, me] = await Promise.all([api('/meta'), api('/me')]);
  state.meta = meta; state.user = me.user;
  if (state.user?.lang && !localStorage.lang) { state.lang = state.user.lang; applyLang(); }
  if (state.user) startUnreadPolling();
  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
