// Popup de l'extension.
// Toute la logique métier est dans background.js (service worker).
// Ici on se contente de lire/écrire les réglages et d'afficher les retours.

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function send(msg) {
  return new Promise((resolve) => chrome.runtime.sendMessage(msg, (r) => resolve(r || { ok: false })));
}

// Onglets.
$$('.tab').forEach((t) => t.addEventListener('click', () => {
  $$('.tab').forEach((x) => x.classList.toggle('is-on', x === t));
  $$('.pane').forEach((p) => p.classList.toggle('is-hidden', p.dataset.pane !== t.dataset.tab));
}));

let lastScan = null;

async function refresh() {
  const s = await send({ type: 'get_settings' });
  const settings = s.settings || {};
  if (!settings.token) {
    $('#tokenHint').innerHTML = 'Jeton admin non réglé. <a href="options.html" target="_blank">Réglages</a>';
  } else {
    $('#tokenHint').textContent = 'Connecté à ' + (settings.origin || 'swikna.com');
  }
  renderWatched(settings.watched || []);
  $('#autoPublish').checked = !!settings.autoPublish;
}

function renderWatched(list) {
  const root = $('#watchList');
  root.innerHTML = '';
  if (!list.length) {
    const li = document.createElement('li'); li.className = 'muted small'; li.textContent = 'Aucune page surveillée.'; root.appendChild(li);
    return;
  }
  for (let i = 0; i < list.length; i++) {
    const w = list[i];
    const li = document.createElement('li');
    const name = document.createElement('div'); name.className = 'pname';
    const strong = document.createElement('strong'); strong.textContent = w.name || w.url;
    const meta = document.createElement('div'); meta.className = 'pmeta';
    meta.textContent = w.lastCheckedAt ? 'Vérifié ' + timeAgo(w.lastCheckedAt) : 'Jamais vérifié';
    name.appendChild(strong); name.appendChild(meta);
    const tgl = document.createElement('div'); tgl.className = 'toggle' + (w.enabled ? ' on' : '');
    tgl.addEventListener('click', async () => {
      w.enabled = !w.enabled;
      await send({ type: 'set_watched', watched: list });
      renderWatched(list);
    });
    const rm = document.createElement('button'); rm.className = 'rm'; rm.type = 'button'; rm.textContent = '✕';
    rm.addEventListener('click', async () => {
      list.splice(i, 1);
      await send({ type: 'set_watched', watched: list });
      renderWatched(list);
    });
    li.appendChild(name); li.appendChild(tgl); li.appendChild(rm);
    root.appendChild(li);
  }
}

function timeAgo(ts) {
  const d = Date.now() - ts;
  if (d < 60e3) return 'à l\'instant';
  if (d < 3600e3) return Math.floor(d / 60e3) + ' min';
  if (d < 86400e3) return Math.floor(d / 3600e3) + ' h';
  return Math.floor(d / 86400e3) + ' j';
}

$('#btnScan').addEventListener('click', async () => {
  const url = $('#pageUrl').value.trim();
  if (!url) return;
  $('#scanStatus').textContent = 'Lecture de la page...'; $('#scanStatus').className = 'status';
  const r = await send({ type: 'scan_page', pageUrl: url });
  if (!r.ok) { $('#scanStatus').textContent = 'Erreur : ' + r.error; $('#scanStatus').className = 'status err'; return; }
  lastScan = r.posts || [];
  renderScanResults(lastScan);
  $('#scanStatus').textContent = lastScan.length + ' annonces trouvées.';
  $('#scanStatus').className = 'status ok';
  $('#btnPublish').classList.toggle('is-hidden', !lastScan.length);
});

function renderScanResults(posts) {
  const root = $('#scanResults');
  root.innerHTML = '';
  for (const p of posts) {
    const li = document.createElement('li');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = p.url;
    cb.checked = !p.alreadyReposted; cb.disabled = !!p.alreadyReposted;
    const txt = document.createElement('div'); txt.className = 'ptxt' + (p.alreadyReposted ? ' pdup' : '');
    const line1 = document.createElement('div'); line1.textContent = p.preview || '(sans texte)';
    const line2 = document.createElement('div'); line2.className = 'pmeta';
    line2.textContent = (p.alreadyReposted ? '✓ Déjà sur Swikna · ' : '') + p.imageCount + ' images';
    txt.appendChild(line1); txt.appendChild(line2);
    li.appendChild(cb); li.appendChild(txt);
    root.appendChild(li);
  }
}

$('#btnPublish').addEventListener('click', async () => {
  const selected = $$('#scanResults input:checked').map((i) => i.value);
  if (!selected.length) { $('#publishStatus').textContent = 'Rien de coché.'; return; }
  $('#btnPublish').disabled = true;
  $('#publishStatus').textContent = 'Publication de ' + selected.length + ' brouillons...'; $('#publishStatus').className = 'status';
  const r = await send({ type: 'publish_selected', pageUrl: $('#pageUrl').value.trim(), selected });
  $('#btnPublish').disabled = false;
  if (!r.ok) { $('#publishStatus').textContent = 'Erreur : ' + r.error; $('#publishStatus').className = 'status err'; return; }
  const ok = r.results.filter((x) => x.ok).length;
  const ko = r.results.length - ok;
  $('#publishStatus').textContent = ok + ' publiés' + (ko ? ', ' + ko + ' en erreur' : '') + '. Va dans /admin.';
  $('#publishStatus').className = 'status ok';
});

$('#btnAddWatch').addEventListener('click', async () => {
  const url = $('#watchUrl').value.trim();
  const name = $('#watchName').value.trim();
  if (!url) return;
  const s = await send({ type: 'get_settings' });
  const list = (s.settings && s.settings.watched) || [];
  list.push({ url, name: name || url, enabled: true, lastCheckedAt: 0, lastSeenUrls: [] });
  await send({ type: 'set_watched', watched: list });
  $('#watchUrl').value = ''; $('#watchName').value = '';
  renderWatched(list);
});

$('#autoPublish').addEventListener('change', (e) => send({ type: 'set_auto_publish', value: e.target.checked }));

$('#btnRunNow').addEventListener('click', async () => {
  $('#watchStatus').textContent = 'Vérification en cours...'; $('#watchStatus').className = 'status';
  const r = await send({ type: 'run_watch_now' });
  if (!r.ok) { $('#watchStatus').textContent = 'Erreur : ' + r.error; $('#watchStatus').className = 'status err'; return; }
  const totalFresh = (r.pages || []).reduce((n, p) => n + (p.fresh || 0), 0);
  const totalPub = (r.pages || []).reduce((n, p) => n + ((p.published || []).length), 0);
  $('#watchStatus').textContent = totalFresh + ' nouveautés, ' + totalPub + ' publiés.';
  $('#watchStatus').className = 'status ok';
  await refresh();
});

refresh();
