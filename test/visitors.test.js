// Comptage anonyme des visiteurs (lot 28/12) : POST /api/track + GET /api/admin/visitors.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

process.env.DEMO_SHOW_CODE = 'true';
process.env.NODE_ENV = 'test';
process.env.PORT = '3998';
process.env.ADMIN_EMAILS = 'admin@test.tn';
const { server } = await import('../src/server.js');
const { pool, q } = await import('../src/db.js');
const B = 'http://localhost:3998/api';

function client() {
  let cookie = '';
  return async (path, { method = 'GET', body } = {}) => {
    const headers = { Origin: 'http://localhost:3998', cookie };
    if (body) headers['Content-Type'] = 'application/json';
    const res = await fetch(B + path, { method, headers, body: body && JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
    return { status: res.status, data };
  };
}

before(async () => {
  await pool.query('TRUNCATE page_views RESTART IDENTITY');
});

test('visiteurs : /api/track refuse ce qui ne doit pas être compté', async () => {
  const c = client();
  // Chemin admin : rien stocké
  let r = await c('/track', { method: 'POST', body: { vid: 'aaaa1111bbbb2222', path: '/admin?t=dash', lang: 'fr', mobile: false } });
  assert.equal(r.status, 204);
  // API : rien stocké
  r = await c('/track', { method: 'POST', body: { vid: 'aaaa1111bbbb2222', path: '/api/me', lang: 'fr', mobile: false } });
  assert.equal(r.status, 204);
  // vid trop court : rien stocké
  r = await c('/track', { method: 'POST', body: { vid: 'ab', path: '/', lang: 'fr', mobile: false } });
  assert.equal(r.status, 204);
  const n = await pool.query('SELECT count(*)::int n FROM page_views');
  assert.equal(n.rows[0].n, 0);
});

test('visiteurs : /api/track enregistre un passage et normalise /annonce/42', async () => {
  const c = client();
  for (const p of ['/', '/annonce/42', '/annonce/999', '/sell']) {
    const r = await c('/track', { method: 'POST', body: { vid: 'cccc3333dddd4444', path: p, lang: 'fr', mobile: true } });
    assert.equal(r.status, 204);
  }
  const rows = await pool.query('SELECT path FROM page_views ORDER BY id');
  const paths = rows.rows.map((r) => r.path);
  assert.ok(paths.includes('/'));
  assert.ok(paths.includes('/sell'));
  // Les deux fiches sont rangées sous le même chemin groupé.
  assert.equal(paths.filter((p) => p === '/annonce/:id').length, 2);
  assert.equal(paths.filter((p) => p.match(/^\/annonce\/\d+$/)).length, 0);
});

test('visiteurs : /api/admin/visitors refuse un visiteur et sert un admin', async () => {
  // Un visiteur anonyme : 401
  const anon = client();
  assert.equal((await anon('/admin/visitors')).status, 401);

  // Un admin par e-mail
  const a = client();
  const rc = await a('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
  await a('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: rc.data.demoCode } });
  // Pose quelques passages avec des langues et des types d'écran variés
  await pool.query('TRUNCATE page_views RESTART IDENTITY');
  const put = (vid, path, lang, mobile) => q(
    `INSERT INTO page_views(vid, path, lang, is_mobile) VALUES ($1,$2,$3,$4)`, [vid, path, lang, mobile]
  );
  await put('11111111aaaaaaaa', '/', 'fr', true);
  await put('11111111aaaaaaaa', '/annonce/:id', 'fr', true);
  await put('22222222bbbbbbbb', '/', 'ar', false);
  await put('22222222bbbbbbbb', '/search', 'ar', false);
  await put('33333333cccccccc', '/', 'en', true);
  const r = await a('/admin/visitors');
  assert.equal(r.status, 200);
  assert.equal(r.data.counts.v7, 3);
  assert.equal(r.data.counts.p7, 5);
  // 2 mobiles distincts (vid 1 et 3), 1 PC (vid 2) sur 7 jours
  assert.equal(r.data.counts.mobile7, 2);
  assert.equal(r.data.counts.pc7, 1);
  // Pages triées par nombre de vues (l'accueil en tête)
  assert.equal(r.data.top[0].path, '/');
  assert.equal(r.data.top[0].n, 3);
  assert.equal(r.data.top[0].v, 3);
  // 14 cases dans les jours
  assert.equal(r.data.days.length, 14);
  const today = r.data.days.at(-1);
  assert.equal(today.v, 3);
  assert.equal(today.p, 5);
  const langs = Object.fromEntries(r.data.langs.map((l) => [l.lang, l.v]));
  assert.equal(langs.fr, 1);
  assert.equal(langs.ar, 1);
  assert.equal(langs.en, 1);
});

test('visiteurs : les pages avec id numérique sont regroupées, longueur bornée', async () => {
  const c = client();
  await c('/track', { method: 'POST', body: { vid: 'eeeeeeee99999999', path: '/admin/u/42', lang: 'fr', mobile: false } });
  // /admin/* est exclu → rien enregistré
  const n = await pool.query(`SELECT count(*)::int n FROM page_views WHERE vid='eeeeeeee99999999'`);
  assert.equal(n.rows[0].n, 0);
  // Chemin trop long tronqué à 200 car. (le reste est accepté).
  const longPath = '/x' + 'a'.repeat(300);
  await c('/track', { method: 'POST', body: { vid: 'eeeeeeee99999999', path: longPath, lang: 'fr', mobile: false } });
  const row = await pool.query(`SELECT path FROM page_views WHERE vid='eeeeeeee99999999'`);
  assert.equal(row.rows.length, 1);
  assert.ok(row.rows[0].path.length <= 200);
});
