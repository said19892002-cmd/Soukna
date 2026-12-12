import { STRINGS } from './i18n.js';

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

const state = { user: null, meta: null, lang: localStorage.lang || 'fr', unread: 0 };
const t = (k) => STRINGS[state.lang][k] ?? STRINGS.fr[k] ?? k;
const catName = (id) => state.meta.categories.find((c) => c.id === id)?.[state.lang] || '';
const govName = (id) => state.meta.governorates.find((g) => g.id === id)?.[state.lang] || '';
// Les isolants \u2066…\u2069 gardent « 32 500 » dans le bon ordre, même en arabe.
const fmtPrice = (p) => (p == null ? t('priceFree') : '\u2066' + Number(p).toLocaleString('fr-FR').replace(/\s/g, ' ') + '\u2069 ' + t('dt'));
const photo = (id, size = 'full') => `/api/photos/${Number(id)}/${size}`;
const fmtDate = (d) => new Date(d).toLocaleDateString(state.lang === 'ar' ? 'ar-TN' : 'fr-FR', { month: 'long', year: 'numeric' });
const fmtTime = (d) => new Date(d).toLocaleTimeString(state.lang === 'ar' ? 'ar-TN' : 'fr-FR', { hour: '2-digit', minute: '2-digit' });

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
  if (!res.ok) { const e = new Error(data.error || 'http_' + res.status); e.status = res.status; e.code = data.error; throw e; }
  return data;
}

const ICON = {
  home: '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  heart: '<path d="M12 21s-7.5-4.6-9.5-9.3C1.1 8.3 3.3 4.5 7 4.5c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.7 0 5.9 3.8 4.5 7.2C19.5 16.4 12 21 12 21z"/>',
  share: '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
};
const icon = (n, cls = '') => raw(`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`);

function applyLang() {
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
}

// ---------- Navigation ----------
const routes = [];
const route = (re, fn) => routes.push([re, fn]);
let cleanup = null;
async function render() {
  if (cleanup) { cleanup(); cleanup = null; }
  const path = location.pathname;
  const params = new URLSearchParams(location.search);
  const app = $('#app');
  renderTabs(path);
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
  const tabs = [['/', 'home', t('forYou')], ['/search', 'search', t('search')], ['/sell', 'plus', t('sell')], ['/messages', 'chat', t('messages')], ['/me', 'user', t('me')]];
  mount($('#tabbar'), html`${tabs.map(([p, ic, label]) => html`<a href="${p}" class="${p === '/sell' ? 'sell ' : ''}${(p === '/' ? path === '/' : path.startsWith(p)) ? 'on' : ''}">
    ${p === '/sell' ? html`<span class="plus">${icon(ic)}</span>` : icon(ic)}<span>${label}</span>
    ${p === '/messages' && state.unread ? html`<span class="badge">${state.unread}</span>` : ''}</a>`)}`);
}

function needLogin(app, back) {
  mount(app, html`<div class="page center"><h1>${t('loginToContinue')}</h1><a class="btn" href="/login?next=${encodeURIComponent(back)}">${t('loginBtn')}</a></div>`);
}

// ---------- Feed « Pour toi » ----------
function reelTpl(l) {
  const photos = l.photos.length ? l.photos : [];
  const mine = state.user && state.user.id === l.seller_id;
  return html`<article class="reel" data-id="${l.id}">
    <div class="shots">${photos.map((p, i) => html`<img src="${photo(p)}" alt="${l.title}" draggable="false" ${i ? raw('loading="lazy"') : ''}>`)}</div>
    ${photos.length > 1 ? html`<div class="bars">${photos.map((_, i) => html`<i class="${i === 0 ? 'on' : ''}"></i>`)}</div>` : ''}
    <div class="shade"></div>
    <div class="info">
      <div class="who"><span class="avatar sm">${(l.seller_name || '?')[0].toUpperCase()}</span><b>${l.seller_name || ''}</b><span class="vtick" title="${t('verified')}">✓</span>
        ${mine ? '' : html`<button class="follow ${l.is_following ? 'on' : ''}" data-act="follow">${l.is_following ? t('following') : t('follow')}</button>`}</div>
      <a href="/annonce/${l.id}">
      <span class="pill">${fmtPrice(l.price)}</span>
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
  return state.lang === 'ar' ? `منذ ${v} ${{ min: 'دق', h: 'س', j: 'يوم' }[u]}` : `il y a ${v} ${u}`;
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

route(/^\/$/, async (app, _m, params) => {
  let mode = params.get('mode') || (state.user?.personalize ? 'personal' : 'recent');
  if (!state.user && mode !== 'recent') mode = 'recent';
  const tabs = [state.user?.personalize && ['personal', t('forYou')], state.user && ['following', t('followingTab')], ['recent', t('recent')]].filter(Boolean);
  mount(app, html`<div class="feed-top">
      <a class="logo" href="/">Souk<b>na</b></a>
      ${tabs.map(([k, label]) => html`<button data-mode="${k}" class="${mode === k ? 'on' : ''}">${label}</button>`)}
    </div><div id="newpill" class="newpill" hidden></div><div class="feed" id="feed"><div class="loader"></div></div>`);
  app.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => go('/?mode=' + b.dataset.mode));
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
        <a class="btn" href="${mode === 'following' ? '/?mode=recent' : '/sell'}">${mode === 'following' ? t('discover') : t('sell')}</a></div></div>`);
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
  async follow(l, btn) {
    if (!state.user) return go('/login?next=/');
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
    if (!state.user.displayName) return go('/me?next=' + encodeURIComponent('/annonce/' + l.id));
    const { id } = await api('/conversations', { method: 'POST', body: { listingId: l.id } });
    go('/c/' + id);
  },
  async share(l) {
    const url = location.origin + '/annonce/' + l.id;
    const text = `${l.title} – ${fmtPrice(l.price)} sur Soukna`;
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
  return html`<a class="card" href="/annonce/${l.id}">
    <img src="${l.photos[0] ? photo(l.photos[0], 'thumb') : ''}" alt="" loading="lazy">
    ${l.status === 'sold' ? html`<span class="tag">${t('sold')}</span>` : l.status === 'hidden' ? html`<span class="tag">${t('hidden')}</span>` : ''}
    <div class="ct"><b>${fmtPrice(l.price)}</b><span>${l.title}</span><span>${govName(l.governorate)}</span></div>${raw(extra)}</a>`;
}

route(/^\/search$/, async (app, _m, params) => {
  const f = Object.fromEntries(params);
  const cats = state.meta.categories, govs = state.meta.governorates;
  mount(app, html`<div class="page">
    <form id="sf">
      <input name="q" type="search" placeholder="${t('searchPh')}" value="${f.q || ''}" enterkeyhint="search" aria-label="${t('search')}">
      <div class="chips" style="margin-top:10px">
        <button type="button" data-cat="" class="${!f.category ? 'on' : ''}">${t('allCats')}</button>
        ${cats.map((c) => html`<button type="button" data-cat="${c.id}" class="${f.category === c.id ? 'on' : ''}">${c[state.lang]}</button>`)}
      </div>
      <div class="row">
        <select name="governorate" aria-label="${t('governorate')}"><option value="">${t('allGovs')}</option>
          ${govs.map((g) => html`<option value="${g.id}" ${raw(f.governorate === g.id ? 'selected' : '')}>${g[state.lang]}</option>`)}</select>
        <select name="sort" aria-label="Tri">
          ${[['', t('sortRecent')], ['price_asc', t('sortAsc')], ['price_desc', t('sortDesc')]].map(([v, l]) => html`<option value="${v}" ${raw(f.sort === v ? 'selected' : '')}>${l}</option>`)}</select>
      </div>
      <div class="row" style="margin-top:10px">
        <input name="min" type="number" inputmode="numeric" placeholder="${t('priceMin')}" value="${f.min || ''}">
        <input name="max" type="number" inputmode="numeric" placeholder="${t('priceMax')}" value="${f.max || ''}">
      </div>
      <input type="hidden" name="category" value="${f.category || ''}">
    </form>
    <div id="res" style="margin-top:16px"><div class="loader"></div></div></div>`);
  const form = $('#sf');
  const submit = () => {
    const p = new URLSearchParams([...new FormData(form)].filter(([, v]) => v));
    go('/search' + (p.toString() ? '?' + p : ''));
  };
  form.onsubmit = (e) => { e.preventDefault(); submit(); };
  form.querySelectorAll('select').forEach((s) => s.onchange = submit);
  form.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => { form.category.value = b.dataset.cat; submit(); });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
  const { listings } = await api('/listings?' + qs);
  mount($('#res'), listings.length ? html`<div class="grid">${listings.map((l) => cardTpl(l))}</div>` : html`<p class="mut center">${t('noResults')}</p>`);
});

// ---------- Détail d'une annonce ----------
route(/^\/annonce\/(\d+)/, async (app, m) => {
  const { listing: l } = await api('/listings/' + m[1]);
  mount(app, html`<div class="page detail">
    <div class="topbar"><button data-back aria-label="${t('back')}">${icon('back', 'flip')}</button></div>
    <div class="gallery">${l.photos.map((p) => html`<img src="${photo(p)}" alt="${l.title}">`)}</div>
    <div class="price">${fmtPrice(l.price)} ${l.status === 'sold' ? html`<span class="pill sold">${t('sold')}</span>` : ''}</div>
    <h1 style="margin-top:0">${l.title}</h1>
    <p class="mut">${[l.city, govName(l.governorate)].filter(Boolean).join(', ')} · ${catName(l.category)} · ${new Date(l.created_at).toLocaleDateString()}</p>
    <p class="desc">${l.description}</p>
    <div class="seller"><div class="avatar">${(l.seller_name || '?')[0].toUpperCase()}</div>
      <div><b>${l.seller_name || t('seller')}</b> <span class="verified">✓ ${t('verified')}</span><div class="mut">${t('memberSince')} ${fmtDate(l.seller_since)}${l.seller_count > 1 ? ` · ${l.seller_count} ${t('listingsWord')}` : ''}</div></div></div>
    ${l.is_mine ? html`
      <div class="safety">${l.views || 0} ${t('views')} · ${t('shareTip')}</div>
      <button class="btn" data-act="share">${icon('share')} ${t('shareMine')}</button>
      <div class="row"><a class="btn ghost" href="/sell?edit=${l.id}">${t('edit')}</a>
      <button class="btn ghost" id="bump" ${raw(l.can_bump && l.status === 'active' ? '' : 'disabled')}>${t('bump')}</button></div>
      ${!l.can_bump ? html`<p class="mut">${t('bumpLater')}</p>` : ''}` : html`
      <button class="btn" data-act="chat">${icon('chat')} ${t('contact')}</button>
      <div class="row"><button class="btn ghost ${l.is_fav ? 'on' : ''}" data-act="fav">${icon('heart')} ${t('fav')}</button>
      <button class="btn ghost" data-act="share">${icon('share')} ${t('share')}</button></div>
      <div class="safety">${t('safety')}</div>
      <button class="btn ghost small" style="margin-top:16px" data-act="report">${icon('flag')} ${t('report')}</button>`}
  </div>`);
  app.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => actions[b.dataset.act](l, b).then(() => {
    if (b.dataset.act === 'fav') toast(l.is_fav ? '♥' : '♡');
  }));
  const bump = $('#bump');
  if (bump) bump.onclick = async () => { try { await api(`/listings/${l.id}/bump`, { method: 'POST' }); toast(t('bumped')); bump.disabled = true; } catch { toast(t('bumpLater')); } };
  const { listings: sim } = await api(`/listings/${l.id}/similar`);
  if (sim.length) app.querySelector('.detail').insertAdjacentHTML('beforeend', html`<h2>${t('similar')}</h2><div class="grid">${sim.map((x) => cardTpl(x))}</div>`.s);
});

// ---------- Connexion ----------
route(/^\/login$/, async (app, _m, params) => {
  const next = params.get('next') || '/';
  let phone = '', country = localStorage.cc || '216';
  const step1 = () => {
    mount(app, html`<div class="page"><h1>${t('loginTitle')}</h1><p class="mut">${t('loginIntro')}</p>
      <form id="f1"><label for="ph">${t('phone')}</label>
      <div class="row" style="align-items:center"><select id="cc" aria-label="Pays" dir="ltr" style="flex:0 0 auto;width:auto">
        ${[['216', 'Tunisie'], ['33', 'France'], ['32', 'Belgique'], ['41', 'Suisse'], ['49', 'Allemagne'], ['39', 'Italie'], ['1', 'Canada'], ['44', 'Royaume-Uni']].map(([c, n]) => html`<option value="${c}">${n} +${c}</option>`)}</select>
      <input id="ph" name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="16" placeholder="XX XXX XXX" dir="ltr" required></div>
      <div class="err" id="e1"></div><button class="btn">${t('sendCode')}</button></form></div>`);
    $('#cc').value = country;
    $('#ph').placeholder = country === '216' ? 'XX XXX XXX' : '6 12 34 56 78';
    $('#cc').onchange = () => { $('#ph').placeholder = $('#cc').value === '216' ? 'XX XXX XXX' : '6 12 34 56 78'; };
    $('#f1').onsubmit = async (e) => {
      e.preventDefault(); phone = $('#ph').value; country = localStorage.cc = $('#cc').value;
      try { const r = await api('/auth/request-code', { method: 'POST', body: { phone, country } }); step2(r.demoCode); }
      catch (err) { $('#e1').textContent = err.code === 'bad_phone' ? t('badPhone') : err.status === 429 ? t('tooMany') : t('errorGeneric'); }
    };
  };
  const step2 = (demo) => {
    mount(app, html`<div class="page"><h1>${t('code')}</h1>
      ${demo ? html`<div class="safety">${t('demoCode')} <b dir="ltr">${demo}</b></div>` : ''}
      <form id="f2"><input id="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}" dir="ltr" style="font-size:28px;letter-spacing:8px;text-align:center;margin-top:16px" required>
      <div class="err" id="e2"></div><button class="btn">${t('verify')}</button>
      <button type="button" class="btn ghost" id="chg">${t('changeNumber')}</button></form></div>`);
    $('#code').focus();
    $('#chg').onclick = step1;
    $('#f2').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const r = await api('/auth/verify', { method: 'POST', body: { phone, country, code: $('#code').value } });
        state.user = r.user; startUnreadPolling();
        go(r.user.displayName ? next : '/me?next=' + encodeURIComponent(next));
      } catch (err) { $('#e2').textContent = err.status === 429 ? t('tooMany') : t('badCode'); }
    };
  };
  step1();
});

// ---------- Profil et réglages ----------
route(/^\/me$/, async (app, _m, params) => {
  if (!state.user) return needLogin(app, '/me');
  const u = state.user;
  const firstTime = !u.displayName;
  mount(app, html`<div class="page">
    <h1>${t('profileTitle')}</h1>
    <form id="pf"><label for="dn">${t('yourName')}</label><input id="dn" name="displayName" maxlength="40" value="${u.displayName || ''}" required>
      <label for="gv">${t('yourGov')}</label><select id="gv" name="governorate"><option value=""></option>
      ${state.meta.governorates.map((g) => html`<option value="${g.id}" ${raw(u.governorate === g.id ? 'selected' : '')}>${g[state.lang]}</option>`)}</select>
      <div class="err" id="pe"></div><button class="btn">${t('save')}</button></form>
    ${firstTime ? '' : html`
    <h2>${t('myListings')}</h2><div id="mine"><div class="loader"></div></div>
    <h2><a href="/favorites" style="text-decoration:none">${t('favorites')} ›</a></h2>
    <h2>${t('settings')}</h2>
    <div class="toggle"><span>${t('language')}</span><div class="chips">
      <button data-lang="fr" class="${state.lang === 'fr' ? 'on' : ''}">Français</button><button data-lang="ar" class="${state.lang === 'ar' ? 'on' : ''}">العربية</button></div></div>
    <div class="toggle"><div><b>${t('personalize')}</b><p class="mut" style="margin:6px 0 0">${t('personalizeHint')}</p></div>
      <input type="checkbox" id="pers" ${raw(u.personalize ? 'checked' : '')} aria-label="${t('personalize')}"></div>
    ${pushSupported() ? html`<div class="toggle"><div><b>${t('notifications')}</b><p class="mut" style="margin:6px 0 0">${t('notifHint')}</p></div>
      <input type="checkbox" id="notif" ${raw(u.notify && Notification.permission === 'granted' ? 'checked' : '')} aria-label="${t('notifications')}"></div>` : ''}
    ${u.role === 'admin' ? html`<a class="btn blue" href="/admin">${t('moderation')}</a>` : ''}
    <a class="btn ghost" href="/api/me/export" download>${t('exportData')}</a>
    <button class="btn ghost" id="lo">${t('logout')}</button>
    <button class="btn ghost" id="del" style="color:#FF6B6B">${t('deleteAccount')}</button>
    <div class="footer-links"><a href="/legal/cgu">${t('terms')}</a><a href="/legal/privacy">${t('privacy')}</a></div>`}
  </div>`);
  $('#pf').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await api('/me', { method: 'PATCH', body: { displayName: $('#dn').value, governorate: $('#gv').value } });
      state.user = r.user; toast(t('saved'));
      if (params.get('next')) go(params.get('next')); else if (firstTime) render();
    } catch { $('#pe').textContent = t('errorGeneric'); }
  };
  if (firstTime) return;
  app.querySelectorAll('[data-lang]').forEach((b) => b.onclick = async () => {
    state.lang = localStorage.lang = b.dataset.lang; applyLang();
    state.user = (await api('/me', { method: 'PATCH', body: { lang: state.lang } })).user; render();
  });
  const notif = $('#notif');
  if (notif) notif.onchange = async (e) => {
    if (e.target.checked && !(await enablePush())) { e.target.checked = false; return toast(t('pushBlocked')); }
    state.user = (await api('/me', { method: 'PATCH', body: { notify: e.target.checked } })).user; toast(t('saved'));
  };
  $('#pers').onchange = async (e) => { state.user = (await api('/me', { method: 'PATCH', body: { personalize: e.target.checked } })).user; toast(t('saved')); };
  $('#lo').onclick = async () => { await api('/auth/logout', { method: 'POST' }); state.user = null; state.unread = 0; go('/'); };
  $('#del').onclick = async () => { if (!confirm(t('confirmDeleteAccount'))) return; await api('/me', { method: 'DELETE' }); state.user = null; go('/'); };
  const { listings } = await api('/listings?mine=1');
  const mine = $('#mine');
  mount(mine, listings.length ? html`<div class="grid">${listings.map((l) => html`<div>${cardTpl(l)}
      <div class="row" style="margin-top:6px">${l.status !== 'hidden' ? html`<button class="btn ghost small" data-st="${l.id}" data-to="${l.status === 'sold' ? 'active' : 'sold'}">${l.status === 'sold' ? t('markActive') : t('markSold')}</button>` : ''}
      <button class="btn ghost small" data-del="${l.id}">${t('delete')}</button></div></div>`)}</div>` : html`<p class="mut">${t('noListings')}</p>`);
  mine.querySelectorAll('[data-st]').forEach((b) => b.onclick = async () => { await api('/listings/' + b.dataset.st, { method: 'PATCH', body: { status: b.dataset.to } }); render(); });
  mine.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { if (!confirm(t('confirmDelete'))) return; await api('/listings/' + b.dataset.del, { method: 'DELETE' }); render(); });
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
route(/^\/sell$/, async (app, _m, params) => {
  if (!state.user) return needLogin(app, '/sell');
  if (!state.user.displayName) return go('/me?next=' + encodeURIComponent('/sell'));
  const editId = params.get('edit');
  const d = { photos: [], title: '', description: '', category: '', price: '', governorate: state.user.governorate || '', city: '' };
  if (editId) {
    const { listing } = await api('/listings/' + editId);
    Object.assign(d, { ...listing, price: listing.price ?? '' });
  }
  let step = 1;
  const stepsBar = () => html`<div class="steps">${[1, 2, 3].map((i) => html`<i class="${i <= step ? 'on' : ''}"></i>`)}</div><p class="mut">${t('step')} ${step} ${t('of')} 3</p>`;
  const draw = () => {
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
        <label for="ti">${t('title')}</label><input id="ti" maxlength="80" placeholder="${t('titlePh')}" value="${d.title}">
        <label>${t('category')}</label><div class="chips" style="flex-wrap:wrap">${state.meta.categories.map((c) => html`<button type="button" data-c="${c.id}" class="${d.category === c.id ? 'on' : ''}">${c[state.lang]}</button>`)}</div>
        <label for="de">${t('description')}</label><textarea id="de" maxlength="3000" placeholder="${t('descPh')}">${d.description}</textarea>
        <div class="err" id="er"></div><div class="row"><button class="btn ghost" id="bk">${t('back')}</button><button class="btn" id="nx">${t('next')}</button></div></div>`);
      const save = () => { d.title = $('#ti').value; d.description = $('#de').value; };
      app.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => { save(); d.category = b.dataset.c; draw(); });
      $('#bk').onclick = () => { save(); step = 1; draw(); };
      $('#nx').onclick = () => {
        save();
        if (d.title.trim().length < 3) return ($('#er').textContent = t('needTitle'));
        if (!d.category) return ($('#er').textContent = t('needCat'));
        step = 3; draw();
      };
    } else {
      mount(app, html`<div class="page">${stepsBar()}<h1>${t('whereStep')}</h1>
        <label for="pr">${t('price')}</label><input id="pr" type="number" inputmode="numeric" min="0" placeholder="${t('pricePh')}" value="${d.price}">
        <label for="go">${t('governorate')}</label><select id="go"><option value=""></option>
          ${state.meta.governorates.map((g) => html`<option value="${g.id}" ${raw(d.governorate === g.id ? 'selected' : '')}>${g[state.lang]}</option>`)}</select>
        <label for="ci">${t('city')}</label><input id="ci" maxlength="60" placeholder="${t('cityPh')}" value="${d.city}">
        <div class="err" id="er"></div><div class="row"><button class="btn ghost" id="bk">${t('back')}</button><button class="btn" id="pub">${editId ? t('save') : t('publish')}</button></div></div>`);
      const save = () => { d.price = $('#pr').value; d.governorate = $('#go').value; d.city = $('#ci').value; };
      $('#bk').onclick = () => { save(); step = 2; draw(); };
      $('#pub').onclick = async (e) => {
        save();
        if (!d.governorate) return ($('#er').textContent = t('needGov'));
        e.target.disabled = true;
        const body = { title: d.title, description: d.description, category: d.category, price: d.price === '' ? null : Math.round(Number(d.price)), governorate: d.governorate, city: d.city, photos: d.photos };
        try {
          const id = editId ? (await api('/listings/' + editId, { method: 'PATCH', body }), editId) : (await api('/listings', { method: 'POST', body })).id;
          toast(editId ? t('saved') : t('published')); go('/annonce/' + id);
        } catch { e.target.disabled = false; $('#er').textContent = t('errorGeneric'); }
      };
    }
  };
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
      <a href="/annonce/${c.listingId}"><b>${c.otherName || '?'}</b><small>${c.title} · ${fmtPrice(c.price)}</small></a></div>
    <div class="msgs" id="msgs"><div class="safety" style="align-self:stretch;margin:0 0 10px">${t('safety')}</div></div>
    <form id="mf"><input id="mi" autocomplete="off" maxlength="2000" placeholder="${t('writeMsg')}" aria-label="${t('writeMsg')}"><button aria-label="${t('send')}">${icon('send', 'flip')}</button></form></div>`);
  const box = $('#msgs');
  const add = (list) => {
    for (const msg of list) {
      if (msg.id <= last) continue; last = msg.id;
      box.insertAdjacentHTML('beforeend', html`<div class="bubble ${msg.mine ? 'mine' : ''}">${msg.body}<time>${fmtTime(msg.created_at)}</time></div>`.s);
    }
    box.scrollTop = box.scrollHeight;
  };
  add(first.messages);
  refreshUnread();
  $('#mf').onsubmit = async (e) => {
    e.preventDefault();
    const body = $('#mi').value.trim(); if (!body) return;
    $('#mi').value = '';
    const r = await api(`/conversations/${id}/messages`, { method: 'POST', body: { body } });
    add([r.message]);
    askPush('message');
  };
  const timer = setInterval(async () => {
    if (document.hidden) return;
    try { add((await api(`/conversations/${id}?after=${last}`)).messages); } catch {}
  }, 4000);
  return () => clearInterval(timer);
});

// ---------- Modération (admin) ----------
route(/^\/admin$/, async (app) => {
  if (state.user?.role !== 'admin') return go('/');
  const { reports } = await api('/admin/reports');
  mount(app, html`<div class="page"><h1>${t('moderation')}</h1>
    ${reports.length ? reports.map((r) => html`<div class="seller" style="display:block"><a href="/annonce/${r.listing_id}"><b>${r.title}</b></a> <span class="mut">(${r.status})</span>
      <p>${r.reason}</p><div class="row"><button class="btn small" data-a="hide" data-id="${r.listing_id}">Masquer</button>
      <button class="btn ghost small" data-a="restore" data-id="${r.listing_id}">Garder en ligne</button></div></div>`) : html`<p class="mut">Aucun signalement en attente.</p>`}</div>`);
  app.querySelectorAll('[data-a]').forEach((b) => b.onclick = async () => { await api('/admin/listings/' + b.dataset.id, { method: 'POST', body: { action: b.dataset.a } }); render(); });
});

// ---------- Pages légales ----------
route(/^\/legal\/(cgu|privacy)$/, async (app, m) => {
  const res = await fetch(`/legal-${m[1]}.html`);
  app.innerHTML = `<div class="page legal">${await res.text()}</div>`; // contenu statique écrit par nous
});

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
  bar.innerHTML = html`<p>${reason === 'message' ? t('pushAskMsg') : t('pushAskFollow')}</p>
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
