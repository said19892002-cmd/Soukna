import express from 'express';
import crypto from 'node:crypto';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import { q, one, many } from './db.js';
import { CATEGORIES, GOVERNORATES, isCategory, isGovernorate } from './catalog.js';
import { expandQuery } from './search.js';
import { sendSms } from './sms.js';
import { processPhoto } from './images.js';
import sharp from 'sharp';
import { notifyUser, pushKey } from './push.js';
import { parseQuery, replyFor } from './assistant.js';
import { normalizePhone, hashCode, createSession, destroySession, requireUser, requireAdmin } from './auth.js';

export const api = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 1 } });
const limiter = (max, minutes) => rateLimit({ windowMs: minutes * 60e3, limit: max, standardHeaders: true, legacyHeaders: false, skip: () => process.env.NODE_ENV === 'test' });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const bad = (res, error) => res.status(400).json({ error });

// ---------- Infos générales ----------
api.get('/meta', (_req, res) => res.json({ categories: CATEGORIES, governorates: GOVERNORATES, demoCodes: process.env.DEMO_SHOW_CODE === 'true' }));

// ---------- Connexion par SMS ----------
api.post('/auth/request-code', limiter(5, 15), wrap(async (req, res) => {
  const phone = normalizePhone(req.body.phone, req.body.country);
  if (!phone) return bad(res, 'bad_phone');
  const recent = await one(`SELECT count(*)::int n FROM otp_codes WHERE phone=$1 AND created_at>now()-interval '1 hour'`, [phone]);
  if (recent.n >= 5) return res.status(429).json({ error: 'too_many' });
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  await q(`INSERT INTO otp_codes(phone, code_hash, expires_at) VALUES ($1,$2, now()+interval '5 minutes')`, [phone, hashCode(phone, code)]);
  await sendSms(phone, `Soukna : ton code est ${code}. Ne le partage avec personne.`);
  res.json({ ok: true, ...(process.env.DEMO_SHOW_CODE === 'true' ? { demoCode: code } : {}) });
}));

api.post('/auth/verify', limiter(10, 15), wrap(async (req, res) => {
  const phone = normalizePhone(req.body.phone, req.body.country);
  const code = str(req.body.code, 6);
  if (!phone || !/^\d{6}$/.test(code)) return bad(res, 'bad_code');
  const otp = await one(`SELECT * FROM otp_codes WHERE phone=$1 AND expires_at>now() ORDER BY created_at DESC LIMIT 1`, [phone]);
  if (!otp || otp.attempts >= 5) return bad(res, 'bad_code');
  const ok = crypto.timingSafeEqual(Buffer.from(otp.code_hash), Buffer.from(hashCode(phone, code)));
  if (!ok) { await q('UPDATE otp_codes SET attempts=attempts+1 WHERE id=$1', [otp.id]); return bad(res, 'bad_code'); }
  await q('DELETE FROM otp_codes WHERE phone=$1', [phone]);
  let user = await one('SELECT * FROM users WHERE phone=$1', [phone]);
  if (!user) {
    const admins = (process.env.ADMIN_PHONES || '').split(',').map(normalizePhone).filter(Boolean);
    user = await one('INSERT INTO users(phone, role) VALUES ($1,$2) RETURNING *', [phone, admins.includes(phone) ? 'admin' : 'user']);
  }
  if (user.banned) return res.status(403).json({ error: 'banned' });
  await createSession(res, user.id);
  res.json({ user: publicMe(user) });
}));

api.post('/auth/logout', wrap(async (req, res) => { await destroySession(req, res); res.json({ ok: true }); }));

const publicMe = (u) => u && ({
  id: u.id, displayName: u.display_name, governorate: u.governorate, lang: u.lang,
  personalize: u.personalize, notify: u.notify, whatsapp: u.whatsapp, role: u.role, phoneEnd: u.phone.slice(-2),
});

api.get('/me', (req, res) => res.json({ user: publicMe(req.user) }));

api.patch('/me', requireUser, wrap(async (req, res) => {
  const b = req.body;
  const name = b.displayName !== undefined ? str(b.displayName, 40) : req.user.display_name;
  if (b.displayName !== undefined && name.length < 2) return bad(res, 'bad_name');
  const gov = b.governorate !== undefined ? (isGovernorate(b.governorate) ? b.governorate : null) : req.user.governorate;
  const lang = ['fr', 'ar'].includes(b.lang) ? b.lang : req.user.lang;
  const personalize = typeof b.personalize === 'boolean' ? b.personalize : req.user.personalize;
  const notify = typeof b.notify === 'boolean' ? b.notify : req.user.notify;
  const whatsapp = typeof b.whatsapp === 'boolean' ? b.whatsapp : req.user.whatsapp;
  // Désactiver la personnalisation efface immédiatement l'historique utilisé pour le feed.
  if (!personalize) await q('DELETE FROM interest_events WHERE user_id=$1', [req.user.id]);
  const u = await one(`UPDATE users SET display_name=$2, governorate=$3, lang=$4, personalize=$5, notify=$6, whatsapp=$7 WHERE id=$1 RETURNING *`,
    [req.user.id, name, gov, lang, personalize, notify, whatsapp]);
  res.json({ user: publicMe(u) });
}));

// Droit d'accès (loi 2004-63) : l'utilisateur télécharge ses données.
api.get('/me/export', requireUser, wrap(async (req, res) => {
  const id = req.user.id;
  const data = {
    compte: { ...publicMe(req.user), phone: req.user.phone, createdAt: req.user.created_at },
    annonces: await many('SELECT id,title,description,price,category,governorate,city,status,created_at FROM listings WHERE user_id=$1', [id]),
    favoris: await many('SELECT listing_id, created_at FROM favorites WHERE user_id=$1', [id]),
    messages: await many('SELECT conversation_id, body, created_at FROM messages WHERE sender_id=$1', [id]),
    personnalisation: await many('SELECT kind, category, governorate, price, created_at FROM interest_events WHERE user_id=$1', [id]),
  };
  res.set('Content-Disposition', 'attachment; filename="mes-donnees-soukna.json"').json(data);
}));

// Droit à l'effacement : supprime le compte et tout ce qui y est lié.
api.delete('/me', requireUser, wrap(async (req, res) => {
  await q('DELETE FROM users WHERE id=$1', [req.user.id]);
  await destroySession(req, res);
  res.json({ ok: true });
}));

// ---------- Photos ----------
api.post('/photos', requireUser, limiter(60, 15), upload.single('photo'), wrap(async (req, res) => {
  if (!req.file) return bad(res, 'no_file');
  let out;
  try { out = await processPhoto(req.file.buffer); } catch { return bad(res, 'bad_image'); }
  const p = await one('INSERT INTO photos(user_id, full_data, thumb_data) VALUES ($1,$2,$3) RETURNING id', [req.user.id, out.full, out.thumb]);
  res.json({ id: p.id });
}));

api.get('/photos/:id/:size', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id)) return res.sendStatus(404);
  const col = req.params.size === 'thumb' ? 'thumb_data' : 'full_data';
  const p = await one(`SELECT ${col} AS data FROM photos WHERE id=$1`, [id]);
  if (!p?.data) return res.sendStatus(404);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  // Format « og » : JPEG 1200×630 pour les aperçus WhatsApp / Facebook.
  if (req.params.size === 'og') return res.type('image/jpeg').send(await sharp(p.data).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 80 }).toBuffer());
  res.type('image/webp').send(p.data);
}));

// ---------- Annonces ----------
const LISTING_COLS = `l.id, l.title, l.description, l.price, l.category, l.governorate, l.city, l.status,
  l.negotiable, l.exchange, l.delivery, l.condition, u.whatsapp AS seller_whatsapp,
  l.created_at, l.user_id, l.user_id AS seller_id, u.display_name AS seller_name, u.created_at AS seller_since,
  (SELECT count(*)::int FROM listings x WHERE x.user_id=l.user_id AND x.status='active') AS seller_count,
  COALESCE((SELECT json_agg(p.id ORDER BY p.position) FROM photos p WHERE p.listing_id=l.id), '[]') AS photos`;
const favCol = (uid) => uid ? `, EXISTS(SELECT 1 FROM favorites f WHERE f.listing_id=l.id AND f.user_id=${Number(uid)}) AS is_fav,
  EXISTS(SELECT 1 FROM follows fo WHERE fo.seller_id=l.user_id AND fo.follower_id=${Number(uid)}) AS is_following` : ', false AS is_fav, false AS is_following';

function validListing(b) {
  const title = str(b.title, 80), description = str(b.description, 3000), city = str(b.city, 60);
  const price = b.price === '' || b.price == null ? null : Number(b.price);
  if (title.length < 3) return { error: 'bad_title' };
  if (!isCategory(b.category)) return { error: 'bad_category' };
  if (!isGovernorate(b.governorate)) return { error: 'bad_governorate' };
  if (price !== null && (!Number.isInteger(price) || price < 0 || price > 50_000_000)) return { error: 'bad_price' };
  const condition = ['new', 'likenew', 'good', 'repair'].includes(b.condition) ? b.condition : null;
  return { title, description, city, price, category: b.category, governorate: b.governorate, condition,
    negotiable: b.negotiable === true, exchange: b.exchange === true, delivery: b.delivery === true };
}

async function attachPhotos(userId, listingId, ids) {
  const list = (Array.isArray(ids) ? ids : []).map(Number).filter(Number.isSafeInteger).slice(0, 8);
  await q('UPDATE photos SET listing_id=NULL WHERE listing_id=$1 AND user_id=$2 AND NOT (id = ANY($3))', [listingId, userId, list]);
  for (const [i, pid] of list.entries()) {
    await q('UPDATE photos SET listing_id=$1, position=$2 WHERE id=$3 AND user_id=$4', [listingId, i, pid, userId]);
  }
}

api.post('/listings', requireUser, limiter(20, 60), wrap(async (req, res) => {
  if (!req.user.display_name) return bad(res, 'profile_needed');
  const v = validListing(req.body);
  if (v.error) return bad(res, v.error);
  if (!Array.isArray(req.body.photos) || req.body.photos.length === 0) return bad(res, 'photo_needed');
  const l = await one(`INSERT INTO listings(user_id,title,description,price,category,governorate,city,condition,negotiable,exchange,delivery)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
    [req.user.id, v.title, v.description, v.price, v.category, v.governorate, v.city, v.condition, v.negotiable, v.exchange, v.delivery]);
  await attachPhotos(req.user.id, l.id, req.body.photos);
  matchSavedSearches({ id: l.id, userId: req.user.id, ...v }).catch(() => {});
  // Prévenir (gentiment) les abonnés du vendeur.
  many('SELECT follower_id FROM follows WHERE seller_id=$1 LIMIT 5000', [req.user.id]).then((rows) => {
    for (const r of rows) notifyUser(r.follower_id, { title: `${req.user.display_name} a publié une annonce`, body: `${v.title}${v.price != null ? ' · ' + v.price + ' DT' : ''}`, url: `/annonce/${l.id}`, tag: `seller-${req.user.id}` }).catch(() => {});
  }).catch(() => {});
  res.json({ id: l.id });
}));

api.patch('/listings/:id', requireUser, wrap(async (req, res) => {
  const l = await one('SELECT * FROM listings WHERE id=$1 AND user_id=$2 AND status<>$3', [Number(req.params.id), req.user.id, 'deleted']);
  if (!l) return res.sendStatus(404);
  if (req.body.status) {
    if (!['active', 'sold'].includes(req.body.status)) return bad(res, 'bad_status');
    if (l.status === 'hidden') return res.status(403).json({ error: 'moderated' });
    await q('UPDATE listings SET status=$2 WHERE id=$1', [l.id, req.body.status]);
    return res.json({ ok: true });
  }
  const v = validListing({ ...l, ...req.body });
  if (v.error) return bad(res, v.error);
  await q(`UPDATE listings SET title=$2,description=$3,price=$4,category=$5,governorate=$6,city=$7,condition=$8,negotiable=$9,exchange=$10,delivery=$11 WHERE id=$1`,
    [l.id, v.title, v.description, v.price, v.category, v.governorate, v.city, v.condition, v.negotiable, v.exchange, v.delivery]);
  if (req.body.photos) await attachPhotos(req.user.id, l.id, req.body.photos);
  res.json({ ok: true });
}));

// Remonter son annonce en tête du fil, gratuitement une fois tous les 7 jours.
api.post('/listings/:id/bump', requireUser, wrap(async (req, res) => {
  const l = await one(`UPDATE listings SET bumped_at=now() WHERE id=$1 AND user_id=$2 AND status='active'
    AND bumped_at < now() - interval '7 days' RETURNING id`, [Number(req.params.id), req.user.id]);
  if (!l) return res.status(429).json({ error: 'too_soon' });
  res.json({ ok: true });
}));

api.get('/listings/:id/similar', wrap(async (req, res) => {
  const base = await one('SELECT id, category, governorate, price FROM listings WHERE id=$1', [Number(req.params.id)]);
  if (!base) return res.json({ listings: [] });
  const rows = await many(`SELECT ${LISTING_COLS} ${favCol(req.user?.id)} FROM listings l JOIN users u ON u.id=l.user_id
    WHERE l.status='active' AND l.category=$1 AND l.id<>$2
    ORDER BY (l.governorate=$3) DESC, abs(COALESCE(l.price,0) - COALESCE($4::int,0)) ASC, l.bumped_at DESC LIMIT 6`,
    [base.category, base.id, base.governorate, base.price]);
  rows.forEach((r) => delete r.user_id);
  res.json({ listings: rows });
}));

api.delete('/listings/:id', requireUser, wrap(async (req, res) => {
  await q(`UPDATE listings SET status='deleted' WHERE id=$1 AND user_id=$2`, [Number(req.params.id), req.user.id]);
  res.json({ ok: true });
}));

api.get('/listings/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id)) return res.sendStatus(404);
  const l = await one(`SELECT ${LISTING_COLS} ${favCol(req.user?.id)} FROM listings l JOIN users u ON u.id=l.user_id
    WHERE l.id=$1 AND (l.status IN ('active','sold') OR l.user_id=$2)`, [id, req.user?.id || 0]);
  if (!l) return res.sendStatus(404);
  if (req.user?.id !== l.user_id) {
    await q('UPDATE listings SET views=views+1 WHERE id=$1', [id]);
    if (req.user?.personalize) track(req.user.id, 'view', l);
  }
  l.is_mine = req.user?.id === l.user_id;
  if (l.is_mine) { const x = await one('SELECT views, bumped_at FROM listings WHERE id=$1', [id]); l.views = x.views; l.can_bump = Date.now() - new Date(x.bumped_at) > 7 * 864e5; }
  delete l.user_id;
  res.json({ listing: l });
}));

function track(userId, kind, l) {
  q('INSERT INTO interest_events(user_id, kind, category, governorate, price) VALUES ($1,$2,$3,$4,$5)',
    [userId, kind, l.category || null, l.governorate || null, l.price ?? null]).catch(() => {});
}

// Recherche + filtres
async function searchListings(query, user) {
  const req = { query, user };
  const where = [`l.status='active'`];
  const params = [];
  const add = (v) => { params.push(v); return '$' + params.length; };
  if (isCategory(req.query.category)) where.push(`l.category=${add(req.query.category)}`);
  if (isGovernorate(req.query.governorate)) where.push(`l.governorate=${add(req.query.governorate)}`);
  if (req.query.delivery === '1') where.push('l.delivery');
  if (req.query.exchange === '1') where.push('l.exchange');
  if (req.query.min) where.push(`l.price>=${add(Number(req.query.min) || 0)}`);
  if (req.query.max) where.push(`l.price<=${add(Number(req.query.max) || 0)}`);
  if (req.query.mine === '1' && req.user) { where[0] = `l.status IN ('active','sold','hidden')`; where.push(`l.user_id=${add(req.user.id)}`); }
  for (const group of expandQuery(req.query.q)) {
    const ors = group.map((w) => `unaccent(lower(l.title || ' ' || l.description || ' ' || l.city)) LIKE '%' || unaccent(${add(w)}) || '%'`);
    where.push('(' + ors.join(' OR ') + ')');
  }
  if (req.user?.personalize && (req.query.q || req.query.category)) {
    track(req.user.id, 'search', { category: isCategory(req.query.category) ? req.query.category : null, governorate: isGovernorate(req.query.governorate) ? req.query.governorate : null });
  }
  const sort = req.query.sort === 'price_asc' ? 'l.price ASC NULLS LAST' : req.query.sort === 'price_desc' ? 'l.price DESC NULLS LAST' : 'l.bumped_at DESC';
  const offset = Math.max(0, Math.min(5000, Number(req.query.offset) || 0));
  const rows = await many(`SELECT ${LISTING_COLS} ${favCol(req.user?.id)} FROM listings l JOIN users u ON u.id=l.user_id
    WHERE ${where.join(' AND ')} ORDER BY ${sort} LIMIT 24 OFFSET ${offset}`, params);
  rows.forEach((r) => delete r.user_id);
  return rows;
}
api.get('/listings', wrap(async (req, res) => res.json({ listings: await searchListings(req.query, req.user) })));

// Feed : « Pour toi » si personnalisation activée, sinon les plus récentes.
api.get('/feed', wrap(async (req, res) => {
  const offset = Math.max(0, Math.min(5000, Number(req.query.offset) || 0));
  const uid = req.user?.id || 0;
  if (req.query.mode === 'following') {
    if (!req.user) return res.json({ listings: [], mode: 'following' });
    const rows = await many(`SELECT ${LISTING_COLS} ${favCol(uid)} FROM listings l JOIN users u ON u.id=l.user_id
      JOIN follows fo ON fo.seller_id=l.user_id AND fo.follower_id=$1 WHERE l.status='active' ORDER BY l.bumped_at DESC LIMIT 12 OFFSET ${offset}`, [uid]);
    rows.forEach((r) => delete r.user_id);
    return res.json({ listings: rows, mode: 'following' });
  }
  const personal = req.user?.personalize && req.query.mode !== 'recent';
  let order = 'l.bumped_at DESC';
  if (personal) {
    // Score simple et explicable : intérêt pour la catégorie et la région, plus la fraîcheur.
    order = `(COALESCE(ic.w,0)*3 + COALESCE(ig.w,0)*2 + CASE WHEN l.governorate=${'$2'} THEN 2 ELSE 0 END
      - EXTRACT(EPOCH FROM now()-l.bumped_at)/86400.0) DESC`;
  }
  const join = personal ? `
    LEFT JOIN (SELECT category, LEAST(count(*),10)/10.0*5 w FROM interest_events WHERE user_id=$1 AND created_at>now()-interval '90 days' GROUP BY category) ic ON ic.category=l.category
    LEFT JOIN (SELECT governorate, LEAST(count(*),10)/10.0*5 w FROM interest_events WHERE user_id=$1 AND created_at>now()-interval '90 days' GROUP BY governorate) ig ON ig.governorate=l.governorate` : '';
  const params = personal ? [uid, req.user.governorate || ''] : [];
  const rows = await many(`SELECT ${LISTING_COLS} ${favCol(uid)} FROM listings l JOIN users u ON u.id=l.user_id ${join}
    WHERE l.status='active' AND l.user_id<>${Number(uid)} ORDER BY ${order} LIMIT 12 OFFSET ${offset}`, params);
  rows.forEach((r) => delete r.user_id);
  res.json({ listings: rows, mode: personal ? 'personal' : 'recent' });
}));

// Nombre de nouvelles annonces depuis la dernière visite (date gardée sur le téléphone).
api.get('/feed/new-count', wrap(async (req, res) => {
  const since = new Date(Number(req.query.since) || 0);
  if (Number.isNaN(since.getTime())) return res.json({ count: 0 });
  const r = await one(`SELECT count(*)::int n FROM listings WHERE status='active' AND created_at > $1 AND user_id<>$2`, [since, req.user?.id || 0]);
  res.json({ count: r.n });
}));

// Catégories de l'accueil : une vraie photo d'annonce tendance par catégorie,
// triées selon les goûts de l'utilisateur (s'il a la personnalisation) puis selon l'activité du moment.
api.get('/categories', wrap(async (req, res) => {
  const uid = req.user?.personalize ? req.user.id : 0;
  const rows = await many(`
    WITH stats AS (
      SELECT category, count(*)::int AS total,
        count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS fresh,
        COALESCE(sum(views) FILTER (WHERE bumped_at > now() - interval '14 days'), 0)::int AS heat
      FROM listings WHERE status='active' GROUP BY category),
    top AS (
      SELECT DISTINCT ON (l.category) l.category, p.id AS photo
      FROM listings l JOIN photos p ON p.listing_id=l.id AND p.position=0
      WHERE l.status='active'
      ORDER BY l.category, (l.views + 20 * (l.bumped_at > now() - interval '3 days')::int) DESC, l.bumped_at DESC),
    mine AS (
      SELECT category, count(*)::int AS w FROM interest_events
      WHERE user_id=$1 AND created_at > now() - interval '90 days' AND category IS NOT NULL GROUP BY category)
    SELECT s.category, s.total, s.fresh, t.photo, COALESCE(m.w, 0) AS mine, s.heat
    FROM stats s LEFT JOIN top t USING (category) LEFT JOIN mine m USING (category)`, [uid]);
  const by = Object.fromEntries(rows.map((r) => [r.category, r]));
  const list = CATEGORIES.map((c, i) => {
    const r = by[c.id] || {};
    return { id: c.id, photo: r.photo || null, total: r.total || 0, fresh: r.fresh || 0,
      score: (r.mine || 0) * 100 + (r.heat || 0) + (r.fresh || 0) * 5 - i * 0.01 };
  }).sort((a, b) => b.score - a.score);
  list.forEach((x) => delete x.score);
  res.set('Cache-Control', 'private, max-age=60').json({ categories: list });
}));

// Suggestions pendant la frappe : catégories, villes et titres d'annonces existantes.
api.get('/suggest', limiter(300, 5), wrap(async (req, res) => {
  const raw = str(req.query.q, 60);
  if (raw.length < 2) return res.json({ suggestions: [] });
  const f = parseQuery(raw);
  const out = [];
  if (f.category || f.governorate || f.max) out.push({ type: 'smart', label: raw, filters: f });
  const n = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const rows = await many(`SELECT title, count(*) OVER (PARTITION BY lower(title)) c FROM listings
    WHERE status='active' AND unaccent(lower(title)) LIKE '%' || unaccent($1) || '%' ORDER BY views DESC LIMIT 20`, [n.replace(/[%_\\]/g, '')]);
  const seen = new Set();
  for (const r of rows) {
    const t = r.title.split(/[,(–-]/)[0].trim().slice(0, 50);
    if (!seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push({ type: 'title', label: t }); }
    if (out.length >= 6) break;
  }
  for (const c of CATEGORIES) if (out.length < 8 && (c.fr.toLowerCase().includes(n) || c.ar.includes(raw))) out.push({ type: 'category', label: c.fr, id: c.id });
  res.json({ suggestions: out.slice(0, 8) });
}));

// Rjab eSamsar : recherche assistée en langage naturel.
api.post('/assistant', limiter(60, 5), wrap(async (req, res) => {
  const f = parseQuery(req.body.text);
  const params = new URLSearchParams(Object.entries({ q: f.q, category: f.category, governorate: f.governorate, min: f.min, max: f.max,
    delivery: f.delivery ? '1' : '', exchange: f.exchange ? '1' : '' }).filter(([, v]) => v));
  const empty = !f.q && !f.category && !f.governorate && !f.min && !f.max;
  let listings = [];
  if (!empty) {
    listings = await searchListings(Object.fromEntries(params), req.user);
  }
  res.json({ filters: f, query: params.toString(), reply: replyFor(f, req.body.lang, empty ? null : listings.length), listings: listings.slice(0, 6) });
}));

// ---------- Abonnements aux vendeurs ----------
api.put('/follow/:id', requireUser, wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id === req.user.id) return bad(res, 'bad_seller');
  const u = await one('SELECT id FROM users WHERE id=$1 AND NOT banned', [id]);
  if (!u) return res.sendStatus(404);
  await q('INSERT INTO follows(follower_id, seller_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, id]);
  res.json({ ok: true });
}));
api.delete('/follow/:id', requireUser, wrap(async (req, res) => {
  await q('DELETE FROM follows WHERE follower_id=$1 AND seller_id=$2', [req.user.id, Number(req.params.id)]);
  res.json({ ok: true });
}));

// ---------- Notifications ----------
api.get('/push/key', (_req, res) => res.json({ key: pushKey() }));
api.post('/push/subscribe', requireUser, wrap(async (req, res) => {
  const sub = req.body || {};
  const endpoint = str(sub.endpoint, 1000), p256dh = str(sub.keys?.p256dh, 200), auth = str(sub.keys?.auth, 100);
  if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) return bad(res, 'bad_sub');
  await q(`INSERT INTO push_subs(user_id, endpoint, p256dh, auth) VALUES ($1,$2,$3,$4)
    ON CONFLICT (endpoint) DO UPDATE SET user_id=EXCLUDED.user_id, p256dh=EXCLUDED.p256dh, auth=EXCLUDED.auth`, [req.user.id, endpoint, p256dh, auth]);
  res.json({ ok: true });
}));
api.post('/push/unsubscribe', requireUser, wrap(async (req, res) => {
  await q('DELETE FROM push_subs WHERE endpoint=$1 AND user_id=$2', [str(req.body.endpoint, 1000), req.user.id]);
  res.json({ ok: true });
}));

// ---------- Contact WhatsApp (seulement si le vendeur l'a accepté, et pour les membres connectés) ----------
api.get('/listings/:id/whatsapp', requireUser, limiter(30, 60), wrap(async (req, res) => {
  const r = await one(`SELECT u.phone, l.title, l.id FROM listings l JOIN users u ON u.id=l.user_id
    WHERE l.id=$1 AND l.status='active' AND u.whatsapp`, [Number(req.params.id)]);
  if (!r) return res.sendStatus(404);
  const text = `Salam, je suis intéressé(e) par ton annonce « ${r.title} » sur Soukna : ${process.env.PUBLIC_URL || ''}/annonce/${r.id}`;
  res.json({ url: `https://wa.me/${r.phone.replace('+', '')}?text=${encodeURIComponent(text)}` });
}));

// ---------- Alertes de recherche ----------
api.get('/alerts', requireUser, wrap(async (req, res) => {
  res.json({ alerts: await many('SELECT * FROM saved_searches WHERE user_id=$1 ORDER BY created_at DESC', [req.user.id]) });
}));
api.post('/alerts', requireUser, wrap(async (req, res) => {
  const b = req.body;
  const n = await one('SELECT count(*)::int n FROM saved_searches WHERE user_id=$1', [req.user.id]);
  if (n.n >= 20) return bad(res, 'too_many');
  const a = await one(`INSERT INTO saved_searches(user_id, q, category, governorate, min_price, max_price) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [req.user.id, str(b.q, 100), isCategory(b.category) ? b.category : null, isGovernorate(b.governorate) ? b.governorate : null,
      Number(b.min) > 0 ? Math.round(Number(b.min)) : null, Number(b.max) > 0 ? Math.round(Number(b.max)) : null]);
  res.json({ alert: a });
}));
api.delete('/alerts/:id', requireUser, wrap(async (req, res) => {
  await q('DELETE FROM saved_searches WHERE id=$1 AND user_id=$2', [Number(req.params.id), req.user.id]);
  res.json({ ok: true });
}));

const normTxt = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
async function matchSavedSearches(l) {
  const rows = await many(`SELECT * FROM saved_searches WHERE user_id<>$1 AND (category IS NULL OR category=$2)
    AND (governorate IS NULL OR governorate=$3) AND (min_price IS NULL OR $4::int >= min_price) AND (max_price IS NULL OR $4::int <= max_price)`,
    [l.userId, l.category, l.governorate, l.price]);
  const text = normTxt(`${l.title} ${l.description} ${l.city}`);
  const notified = new Set();
  for (const a of rows) {
    if (notified.has(a.user_id)) continue;
    if (!expandQuery(a.q).every((group) => group.some((w) => text.includes(w)))) continue;
    notified.add(a.user_id);
    notifyUser(a.user_id, { title: `Nouvelle annonce pour « ${a.q || 'ta recherche'} »`, body: `${l.title}${l.price != null ? ' · ' + l.price + ' DT' : ''}`, url: `/annonce/${l.id}`, tag: `alert-${a.id}` }).catch(() => {});
  }
  return notified.size;
}
export { matchSavedSearches };

// ---------- Favoris ----------
api.get('/favorites', requireUser, wrap(async (req, res) => {
  const rows = await many(`SELECT ${LISTING_COLS}, true AS is_fav FROM favorites f JOIN listings l ON l.id=f.listing_id
    JOIN users u ON u.id=l.user_id WHERE f.user_id=$1 AND l.status IN ('active','sold') ORDER BY f.created_at DESC`, [req.user.id]);
  rows.forEach((r) => delete r.user_id);
  res.json({ listings: rows });
}));
api.put('/favorites/:id', requireUser, wrap(async (req, res) => {
  const l = await one(`SELECT id, category, governorate, price FROM listings WHERE id=$1 AND status='active'`, [Number(req.params.id)]);
  if (!l) return res.sendStatus(404);
  await q('INSERT INTO favorites(user_id, listing_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, l.id]);
  if (req.user.personalize) track(req.user.id, 'favorite', l);
  res.json({ ok: true });
}));
api.delete('/favorites/:id', requireUser, wrap(async (req, res) => {
  await q('DELETE FROM favorites WHERE user_id=$1 AND listing_id=$2', [req.user.id, Number(req.params.id)]);
  res.json({ ok: true });
}));

// ---------- Messagerie ----------
api.post('/conversations', requireUser, limiter(30, 60), wrap(async (req, res) => {
  if (!req.user.display_name) return bad(res, 'profile_needed');
  const l = await one(`SELECT id, user_id, category, governorate, price FROM listings WHERE id=$1 AND status='active'`, [Number(req.body.listingId)]);
  if (!l) return res.sendStatus(404);
  if (l.user_id === req.user.id) return bad(res, 'own_listing');
  const c = await one(`INSERT INTO conversations(listing_id, buyer_id, seller_id) VALUES ($1,$2,$3)
    ON CONFLICT (listing_id, buyer_id) DO UPDATE SET listing_id=EXCLUDED.listing_id RETURNING id`, [l.id, req.user.id, l.user_id]);
  if (req.user.personalize) track(req.user.id, 'message', l);
  res.json({ id: c.id });
}));

api.get('/conversations', requireUser, wrap(async (req, res) => {
  const rows = await many(`SELECT c.id, c.last_at, l.id AS listing_id, l.title, l.price,
      (SELECT p.id FROM photos p WHERE p.listing_id=l.id ORDER BY p.position LIMIT 1) AS photo,
      CASE WHEN c.buyer_id=$1 THEN s.display_name ELSE b.display_name END AS other_name,
      (SELECT body FROM messages m WHERE m.conversation_id=c.id ORDER BY id DESC LIMIT 1) AS last_body,
      (SELECT count(*)::int FROM messages m WHERE m.conversation_id=c.id AND m.sender_id<>$1 AND m.read_at IS NULL) AS unread
    FROM conversations c JOIN listings l ON l.id=c.listing_id JOIN users s ON s.id=c.seller_id JOIN users b ON b.id=c.buyer_id
    WHERE (c.buyer_id=$1 OR c.seller_id=$1) AND EXISTS(SELECT 1 FROM messages m WHERE m.conversation_id=c.id)
    ORDER BY c.last_at DESC LIMIT 100`, [req.user.id]);
  res.json({ conversations: rows });
}));

api.get('/unread', requireUser, wrap(async (req, res) => {
  const r = await one(`SELECT count(*)::int n FROM messages m JOIN conversations c ON c.id=m.conversation_id
    WHERE (c.buyer_id=$1 OR c.seller_id=$1) AND m.sender_id<>$1 AND m.read_at IS NULL`, [req.user.id]);
  res.json({ unread: r.n });
}));

async function myConversation(req) {
  return one(`SELECT c.*, l.title, l.price, l.id AS listing_id,
      CASE WHEN c.buyer_id=$2 THEN s.display_name ELSE b.display_name END AS other_name
    FROM conversations c JOIN listings l ON l.id=c.listing_id JOIN users s ON s.id=c.seller_id JOIN users b ON b.id=c.buyer_id
    WHERE c.id=$1 AND (c.buyer_id=$2 OR c.seller_id=$2)`, [Number(req.params.id), req.user.id]);
}

api.get('/conversations/:id', requireUser, wrap(async (req, res) => {
  const c = await myConversation(req);
  if (!c) return res.sendStatus(404);
  const after = Number(req.query.after) || 0;
  const msgs = await many(`SELECT id, body, created_at, sender_id=$2 AS mine FROM messages WHERE conversation_id=$1 AND id>$3 ORDER BY id LIMIT 200`, [c.id, req.user.id, after]);
  await q('UPDATE messages SET read_at=now() WHERE conversation_id=$1 AND sender_id<>$2 AND read_at IS NULL', [c.id, req.user.id]);
  res.json({ conversation: { id: c.id, listingId: c.listing_id, title: c.title, price: c.price, otherName: c.other_name }, messages: msgs });
}));

api.post('/conversations/:id/messages', requireUser, limiter(60, 5), wrap(async (req, res) => {
  const c = await myConversation(req);
  if (!c) return res.sendStatus(404);
  const body = str(req.body.body, 2000);
  if (!body) return bad(res, 'empty');
  const m = await one('INSERT INTO messages(conversation_id, sender_id, body) VALUES ($1,$2,$3) RETURNING id, body, created_at, true AS mine', [c.id, req.user.id, body]);
  await q('UPDATE conversations SET last_at=now() WHERE id=$1', [c.id]);
  const other = c.buyer_id === req.user.id ? c.seller_id : c.buyer_id;
  notifyUser(other, { title: `${req.user.display_name} · ${c.title}`, body: body.slice(0, 120), url: `/c/${c.id}`, tag: `conv-${c.id}` }).catch(() => {});
  res.json({ message: m });
}));

// ---------- Signalements et modération ----------
api.post('/listings/:id/report', requireUser, limiter(10, 60), wrap(async (req, res) => {
  const reason = str(req.body.reason, 300);
  if (!reason) return bad(res, 'empty');
  const l = await one('SELECT id FROM listings WHERE id=$1', [Number(req.params.id)]);
  if (!l) return res.sendStatus(404);
  await q('INSERT INTO reports(listing_id, reporter_id, reason) VALUES ($1,$2,$3)', [l.id, req.user.id, reason]);
  // Masquage automatique après 3 signalements de comptes vérifiés différents (pas l'auteur), en attendant une vérification humaine.
  const n = await one(`SELECT count(DISTINCT r.reporter_id)::int n FROM reports r JOIN listings l ON l.id=r.listing_id WHERE r.listing_id=$1 AND r.status='open' AND r.reporter_id<>l.user_id`, [l.id]);
  if (n.n >= 3) await q(`UPDATE listings SET status='hidden' WHERE id=$1 AND status='active'`, [l.id]);
  res.json({ ok: true });
}));

api.get('/admin/reports', requireUser, requireAdmin, wrap(async (_req, res) => {
  res.json({ reports: await many(`SELECT r.id, r.reason, r.created_at, l.id AS listing_id, l.title, l.status
    FROM reports r JOIN listings l ON l.id=r.listing_id WHERE r.status='open' ORDER BY r.created_at DESC LIMIT 200`) });
}));
api.post('/admin/listings/:id', requireUser, requireAdmin, wrap(async (req, res) => {
  const action = req.body.action;
  if (!['hide', 'restore'].includes(action)) return bad(res, 'bad_action');
  await q(`UPDATE listings SET status=$2 WHERE id=$1`, [Number(req.params.id), action === 'hide' ? 'hidden' : 'active']);
  await q(`UPDATE reports SET status='done' WHERE listing_id=$1`, [Number(req.params.id)]);
  res.json({ ok: true });
}));
