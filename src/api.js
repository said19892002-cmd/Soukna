import express from 'express';
import crypto from 'node:crypto';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import { q, one, many } from './db.js';
import { CATEGORIES, GOVERNORATES, isCategory, isGovernorate } from './catalog.js';
import { expandQuery } from './search.js';
import { SPECS, FASHION_BRANDS } from './specs.js';
import { SUBCATEGORIES, MODELS, subOf, subList, cleanAttrs, attrFilters, pickFilters, matchFilters, attrSort } from './taxonomy.js';
import { guessAttrs } from './backfill.js';
import { sendSms } from './sms.js';
import { sendMail, normalizeEmail } from './mail.js';
import { processPhoto } from './images.js';
import sharp from 'sharp';
import { notifyUser, pushKey } from './push.js';
import { parseQuery, replyFor, detectLang, LEARNED_SYN } from './assistant.js';
import { r2On, putPhoto, getPhoto, dropPhotoFiles } from './storage.js';
import { guessIntent, logMiss, loadLearned, TEACHABLE, matchFaq, learnFromRephrase } from './rjab-learn.js';
import { smallTalk, hello, flavor } from './rjab-voice.js';
import { findBadWord, addBadWord, delBadWord, customWords } from './profanity.js';
import { normalizePhone, hashCode, createSession, destroySession, requireUser, requireAdmin } from './auth.js';

export const api = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 1 } });
const limiter = (max, minutes) => rateLimit({ windowMs: minutes * 60e3, limit: max, standardHeaders: true, legacyHeaders: false, skip: () => process.env.NODE_ENV === 'test' });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const bad = (res, error, extra = {}) => res.status(400).json({ error, ...extra });
// Refuse poliment un texte grossier, en disant quel mot pose problème.
const rude = (res, ...texts) => { const w = findBadWord(...texts); if (w) { bad(res, 'bad_words', { word: w }); return true; } return false; };

// ---------- Infos générales ----------
// Fiches techniques (marque → modèle → années, moteurs, stockage…) : chargées seulement par le formulaire « Vendre ».
api.get('/specs', (_req, res) => { res.set('Cache-Control', 'public, max-age=86400'); res.json({ specs: SPECS, fashionBrands: FASHION_BRANDS }); });
api.get('/meta', (_req, res) => res.json({ categories: CATEGORIES, subcategories: SUBCATEGORIES, models: MODELS, governorates: GOVERNORATES, demoCodes: process.env.DEMO_SHOW_CODE === 'true', smsLogin: smsOn() }));
// Connexion par SMS désactivée tant que LOGIN_SMS n'est pas à true (bêta : e-mail seulement, gratuit).
const smsOn = () => process.env.LOGIN_SMS === 'true' || process.env.NODE_ENV === 'test';

// ---------- Connexion par SMS ----------
// Identifiant de connexion : une adresse e-mail (gratuit) ou un numéro de téléphone (SMS).
function loginId(b) {
  if (b.email !== undefined) { const e = normalizeEmail(b.email); return e ? { kind: 'email', id: e } : null; }
  const p = normalizePhone(b.phone, b.country); return p ? { kind: 'phone', id: p } : null;
}
api.post('/auth/request-code', limiter(5, 15), wrap(async (req, res) => {
  if (req.body.email === undefined && !smsOn()) return bad(res, 'sms_disabled');
  const li = loginId(req.body);
  if (!li) return bad(res, req.body.email !== undefined ? 'bad_email' : 'bad_phone');
  const recent = await one(`SELECT count(*)::int n FROM otp_codes WHERE phone=$1 AND created_at>now()-interval '1 hour'`, [li.id]);
  if (recent.n >= 5) return res.status(429).json({ error: 'too_many' });
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  await q(`INSERT INTO otp_codes(phone, code_hash, expires_at) VALUES ($1,$2, now()+interval '10 minutes')`, [li.id, hashCode(li.id, code)]);
  if (li.kind === 'email') await sendMail(li.id, `Swikna : ton code ${code}`, `Ahla ! Ton code de connexion Swikna est ${code}.\nIl est valable 10 minutes. Ne le partage avec personne.\n\nSi ce n'est pas toi, ignore simplement ce message.`);
  else await sendSms(li.id, `Swikna : ton code est ${code}. Ne le partage avec personne.`);
  res.json({ ok: true, ...(process.env.DEMO_SHOW_CODE === 'true' ? { demoCode: code } : {}) });
}));

api.post('/auth/verify', limiter(10, 15), wrap(async (req, res) => {
  const li = loginId(req.body);
  const code = str(req.body.code, 6);
  if (!li || !/^\d{6}$/.test(code)) return bad(res, 'bad_code');
  const otp = await one(`SELECT * FROM otp_codes WHERE phone=$1 AND expires_at>now() ORDER BY created_at DESC LIMIT 1`, [li.id]);
  if (!otp || otp.attempts >= 5) return bad(res, 'bad_code');
  const ok = crypto.timingSafeEqual(Buffer.from(otp.code_hash), Buffer.from(hashCode(li.id, code)));
  if (!ok) { await q('UPDATE otp_codes SET attempts=attempts+1 WHERE id=$1', [otp.id]); return bad(res, 'bad_code'); }
  await q('DELETE FROM otp_codes WHERE phone=$1', [li.id]);
  const col = li.kind === 'email' ? 'lower(email)' : 'phone';
  let user = await one(`SELECT * FROM users WHERE ${col}=$1`, [li.id]);
  if (!user) {
    const admins = li.kind === 'email' ? (process.env.ADMIN_EMAILS || '').split(',').map(normalizeEmail).filter(Boolean)
      : (process.env.ADMIN_PHONES || '').split(',').map((p) => normalizePhone(p)).filter(Boolean);
    const ref = Number(req.body.ref);
    const inviter = Number.isSafeInteger(ref) && ref > 0 ? await one('SELECT id FROM users WHERE id=$1 AND NOT banned', [ref]) : null;
    user = await one(`INSERT INTO users(${li.kind}, role, invited_by) VALUES ($1,$2,$3) RETURNING *`, [li.id, admins.includes(li.id) ? 'admin' : 'user', inviter?.id || null]);
  }
  if (user.banned) return res.status(403).json({ error: 'banned' });
  if (user.suspended_until && new Date(user.suspended_until) > new Date()) return res.status(403).json({ error: 'suspended', until: user.suspended_until });
  await createSession(res, user.id);
  res.json({ user: publicMe(user) });
}));

// Bêta : combien d'amis ont rejoint Swikna grâce à mon lien d'invitation.
api.get('/me/invites', requireUser, wrap(async (req, res) => {
  const r = await one('SELECT count(*)::int n FROM users WHERE invited_by=$1', [req.user.id]);
  res.json({ count: r.n });
}));

api.post('/auth/logout', wrap(async (req, res) => { await destroySession(req, res); res.json({ ok: true }); }));

const publicMe = (u) => u && ({
  id: u.id, displayName: u.display_name, governorate: u.governorate, lang: u.lang,
  personalize: u.personalize, notify: u.notify, whatsapp: u.whatsapp, role: u.role, phoneEnd: u.phone ? u.phone.slice(-2) : null, email: u.email ? u.email.replace(/^(.).*?@/, '$1•••@') : null, hasPhone: !!u.phone,
});

api.get('/me', (req, res) => res.json({ user: publicMe(req.user) }));

api.patch('/me', requireUser, wrap(async (req, res) => {
  const b = req.body;
  const name = b.displayName !== undefined ? str(b.displayName, 40) : req.user.display_name;
  if (b.displayName !== undefined && name.length < 2) return bad(res, 'bad_name');
  if (b.displayName !== undefined && rude(res, name)) return;
  const gov = b.governorate !== undefined ? (isGovernorate(b.governorate) ? b.governorate : null) : req.user.governorate;
  const lang = ['fr', 'ar', 'en'].includes(b.lang) ? b.lang : req.user.lang;
  const personalize = typeof b.personalize === 'boolean' ? b.personalize : req.user.personalize;
  const notify = typeof b.notify === 'boolean' ? b.notify : req.user.notify;
  const whatsapp = (typeof b.whatsapp === 'boolean' ? b.whatsapp : req.user.whatsapp) && !!req.user.phone; // WhatsApp seulement avec un numéro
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
    compte: { ...publicMe(req.user), phone: req.user.phone, email: req.user.email, createdAt: req.user.created_at },
    annonces: await many('SELECT id,title,description,price,category,governorate,city,status,created_at FROM listings WHERE user_id=$1', [id]),
    favoris: await many('SELECT listing_id, created_at FROM favorites WHERE user_id=$1', [id]),
    messages: await many('SELECT conversation_id, body, created_at FROM messages WHERE sender_id=$1', [id]),
    personnalisation: await many('SELECT kind, category, governorate, price, created_at FROM interest_events WHERE user_id=$1', [id]),
  };
  res.set('Content-Disposition', 'attachment; filename="mes-donnees-swikna.json"').json(data);
}));

// Droit à l'effacement : supprime le compte et tout ce qui y est lié.
api.delete('/me', requireUser, wrap(async (req, res) => {
  // Droit à l'effacement : compte, annonces, photos (aussi sur R2), messages, favoris, alertes, avis donnés… tout part.
  await dropPhotoFiles(await many('SELECT storage_key FROM photos WHERE user_id=$1 AND storage_key IS NOT NULL', [req.user.id]));
  await q('DELETE FROM users WHERE id=$1', [req.user.id]);
  await destroySession(req, res);
  res.json({ ok: true });
}));

// ---------- Photos ----------
// Petit cache mémoire des photos R2 les plus vues (vignettes surtout), pour répondre vite.
const PHOTO_CACHE = new Map(); let photoCacheBytes = 0;
async function cachedPhoto(key) {
  if (PHOTO_CACHE.has(key)) { const b = PHOTO_CACHE.get(key); PHOTO_CACHE.delete(key); PHOTO_CACHE.set(key, b); return b; }
  const b = await getPhoto(key);
  PHOTO_CACHE.set(key, b); photoCacheBytes += b.length;
  for (const [k, v] of PHOTO_CACHE) { if (photoCacheBytes <= 40e6) break; PHOTO_CACHE.delete(k); photoCacheBytes -= v.length; }
  return b;
}
api.post('/photos', requireUser, limiter(60, 15), upload.single('photo'), wrap(async (req, res) => {
  if (!req.file) return bad(res, 'no_file');
  let out;
  try { out = await processPhoto(req.file.buffer); } catch { return bad(res, 'bad_image'); }
  if (r2On()) { // en ligne : photos sur Cloudflare R2, la base reste légère
    const key = `p/${crypto.randomUUID()}`;
    await Promise.all([putPhoto(key + '/full.webp', out.full), putPhoto(key + '/thumb.webp', out.thumb)]);
    const p = await one('INSERT INTO photos(user_id, storage_key) VALUES ($1,$2) RETURNING id', [req.user.id, key]);
    return res.json({ id: p.id });
  }
  const p = await one('INSERT INTO photos(user_id, full_data, thumb_data) VALUES ($1,$2,$3) RETURNING id', [req.user.id, out.full, out.thumb]);
  res.json({ id: p.id });
}));

api.get('/photos/:id/:size', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id)) return res.sendStatus(404);
  const thumb = req.params.size === 'thumb';
  const p = await one(`SELECT ${thumb ? 'thumb_data' : 'full_data'} AS data, storage_key FROM photos WHERE id=$1`, [id]);
  if (p && !p.data && p.storage_key) p.data = await cachedPhoto(`${p.storage_key}/${thumb ? 'thumb' : 'full'}.webp`).catch(() => null);
  if (!p?.data) return res.sendStatus(404);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  // Format « og » : JPEG 1200×630 pour les aperçus WhatsApp / Facebook.
  if (req.params.size === 'og') return res.type('image/jpeg').send(await sharp(p.data).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 80 }).toBuffer());
  res.type('image/webp').send(p.data);
}));

// ---------- Annonces ----------
const LISTING_COLS = `l.id, l.title, l.description, l.mod_note, l.price, l.category, l.subcategory, l.attrs, l.governorate, l.city, l.status,
  l.negotiable, l.exchange, l.delivery, l.condition, u.whatsapp AS seller_whatsapp,
  l.created_at, l.user_id, l.user_id AS seller_id, u.display_name AS seller_name, u.created_at AS seller_since, u.verified AS seller_verified,
  (SELECT count(*)::int FROM listings x WHERE x.user_id=l.user_id AND x.status='active') AS seller_count,
  (SELECT round(avg(rating)::numeric, 1)::float FROM reviews r WHERE r.seller_id=l.user_id) AS seller_rating,
  (SELECT count(*)::int FROM reviews r WHERE r.seller_id=l.user_id) AS seller_reviews,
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
  const subcategory = subOf(b.category, b.subcategory) ? b.subcategory : null;
  const attrs = subcategory ? cleanAttrs(b.category, subcategory, b.attrs) : {};
  const miss = (subOf(b.category, subcategory)?.fields || []).find((f) => f.required && attrs[f.id] == null);
  if (miss) return { error: 'missing_' + miss.id };
  return { title, description, city, price, category: b.category, subcategory, attrs, governorate: b.governorate, condition,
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
  if (rude(res, v.title, v.description, v.city)) return;
  if (!Array.isArray(req.body.photos) || req.body.photos.length === 0) return bad(res, 'photo_needed');
  if (v.description.length < 20) return bad(res, 'desc_short');
  const l = await one(`INSERT INTO listings(user_id,title,description,price,category,governorate,city,condition,negotiable,exchange,delivery,subcategory,attrs)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
    [req.user.id, v.title, v.description, v.price, v.category, v.governorate, v.city, v.condition, v.negotiable, v.exchange, v.delivery, v.subcategory, JSON.stringify(v.attrs)]);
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
    if (l.status === 'hidden' || l.status === 'fix') return res.status(403).json({ error: 'moderated' });
    await q('UPDATE listings SET status=$2 WHERE id=$1', [l.id, req.body.status]);
    return res.json({ ok: true });
  }
  const v = validListing({ ...l, ...req.body });
  if (v.error) return bad(res, v.error);
  if (rude(res, v.title, v.description, v.city)) return;
  await q(`UPDATE listings SET title=$2,description=$3,price=$4,category=$5,governorate=$6,city=$7,condition=$8,negotiable=$9,exchange=$10,delivery=$11,subcategory=$12,attrs=$13 WHERE id=$1`,
    [l.id, v.title, v.description, v.price, v.category, v.governorate, v.city, v.condition, v.negotiable, v.exchange, v.delivery, v.subcategory, JSON.stringify(v.attrs)]);
  if (req.body.photos) await attachPhotos(req.user.id, l.id, req.body.photos);
  // Annonce renvoyée « à corriger » : une fois modifiée par le vendeur, elle revient en ligne (et c'est noté au journal).
  if (l.status === 'fix') {
    await q(`UPDATE listings SET status='active', mod_note=NULL, bumped_at=now() WHERE id=$1`, [l.id]);
    await q(`INSERT INTO admin_log(admin_id, action, target_type, target_id, details) VALUES ($1,'fixed','listing',$2,'corrigée par le vendeur')`, [req.user.id, l.id]);
  }
  res.json({ ok: true, status: l.status === 'fix' ? 'active' : l.status });
}));

// Remonter son annonce en tête du fil, gratuitement une fois tous les 7 jours.
api.post('/listings/:id/bump', requireUser, wrap(async (req, res) => {
  const l = await one(`UPDATE listings SET bumped_at=now() WHERE id=$1 AND user_id=$2 AND status='active'
    AND bumped_at < now() - interval '7 days' RETURNING id`, [Number(req.params.id), req.user.id]);
  if (!l) return res.status(429).json({ error: 'too_soon' });
  res.json({ ok: true });
}));

// Nombre exact de résultats, pour le bouton « Voir 128 annonces » pendant qu'on règle les filtres.
api.get('/listings/count', wrap(async (req, res) => {
  const { where, params } = searchWhere(req.query, null);
  const r = await one(`SELECT count(*)::int n FROM listings l WHERE ${where.join(' AND ')}`, params);
  res.json({ count: r.n });
}));
api.get('/listings/:id/similar', wrap(async (req, res) => {
  const base = await one('SELECT id, category, governorate, price FROM listings WHERE id=$1', [Number(req.params.id)]);
  if (!base) return res.json({ listings: [] });
  const rows = await many(`SELECT ${LISTING_COLS} ${favCol(req.user?.id)} FROM listings l JOIN users u ON u.id=l.user_id
    WHERE l.status='active' AND l.category=$1 AND l.id<>$2
    ORDER BY (l.governorate=$3) DESC, abs(COALESCE(l.price,0) - COALESCE($4::int,0)) ASC, l.bumped_at DESC LIMIT 10`,
    [base.category, base.id, base.governorate, base.price]);
  // « Ça peut aussi te plaire » : d'autres annonces récentes pour ne jamais laisser une page vide.
  const more = rows.length >= 10 ? [] : await many(`SELECT ${LISTING_COLS} ${favCol(req.user?.id)} FROM listings l JOIN users u ON u.id=l.user_id
    WHERE l.status='active' AND l.category<>$1 AND l.id<>$2 ORDER BY (l.governorate=$3) DESC, l.bumped_at DESC LIMIT 10`, [base.category, base.id, base.governorate]);
  [...rows, ...more].forEach((r) => delete r.user_id);
  res.json({ listings: rows, more });
}));

api.delete('/listings/:id', requireUser, wrap(async (req, res) => {
  // L'annonce disparaît tout de suite ; elle et ses photos sont effacées pour de bon après 30 jours (temps de traiter un litige).
  await q(`UPDATE listings SET status='deleted', deleted_at=now() WHERE id=$1 AND user_id=$2`, [Number(req.params.id), req.user.id]);
  res.json({ ok: true });
}));

api.get('/listings/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id)) return res.sendStatus(404);
  const l = await one(`SELECT ${LISTING_COLS} ${favCol(req.user?.id)} FROM listings l JOIN users u ON u.id=l.user_id
    WHERE l.id=$1 AND (l.status IN ('active','sold') OR l.user_id=$2 OR $3)`, [id, req.user?.id || 0, req.user?.role === 'admin']);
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
const CONDITIONS = ['new', 'likenew', 'good', 'repair'];
const pickConditions = (v) => String(v || '').split(',').filter((x) => CONDITIONS.includes(x));
function searchWhere(query, user) {
  const req = { query, user };
  const where = [`l.status='active'`];
  const params = [];
  const add = (v) => { params.push(v); return '$' + params.length; };
  if (isCategory(req.query.category)) where.push(`l.category=${add(req.query.category)}`);
  if (isCategory(req.query.category) && subList(req.query.category, req.query.sub).length) {
    // Les anciennes annonces sans sous-catégorie restent visibles (tant qu'aucun filtre de caractéristique n'est demandé).
    where.push(`(l.subcategory = ANY(${add(subList(req.query.category, req.query.sub))}) OR l.subcategory IS NULL)`);
    where.push(...attrFilters(req.query.category, req.query.sub, req.query, add));
  }
  if (isGovernorate(req.query.governorate)) where.push(`l.governorate=${add(req.query.governorate)}`);
  if (req.query.delivery === '1') where.push('l.delivery');
  if (req.query.exchange === '1') where.push('l.exchange');
  if (pickConditions(req.query.condition).length) where.push(`l.condition = ANY(${add(pickConditions(req.query.condition))})`);
  if (req.query.min) where.push(`l.price>=${add(Number(req.query.min) || 0)}`);
  if (req.query.max) where.push(`l.price<=${add(Number(req.query.max) || 0)}`);
  if (req.query.mine === '1' && req.user) { where[0] = `l.status IN ('active','sold','hidden','fix')`; where.push(`l.user_id=${add(req.user.id)}`); }
  for (const group of expandQuery(req.query.q)) {
    const ors = group.map((w) => `unaccent(lower(l.title || ' ' || l.description || ' ' || l.city)) LIKE '%' || unaccent(${add(w)}) || '%'`);
    where.push('(' + ors.join(' OR ') + ')');
  }
  if (req.user?.personalize && (req.query.q || req.query.category)) {
    track(req.user.id, 'search', { category: isCategory(req.query.category) ? req.query.category : null, governorate: isGovernorate(req.query.governorate) ? req.query.governorate : null });
  }
  return { where, params };
}
export async function searchListings(query, user) {
  const req = { query, user };
  const { where, params } = searchWhere(query, user);
  const sort = (isCategory(req.query.category) && attrSort(req.query.category, req.query.sub, req.query.sort)) || (req.query.sort === 'price_asc' ? 'l.price ASC NULLS LAST' : req.query.sort === 'price_desc' ? 'l.price DESC NULLS LAST' : 'l.bumped_at DESC');
  const offset = Math.max(0, Math.min(5000, Number(req.query.offset) || 0));
  const rows = await many(`SELECT ${LISTING_COLS} ${favCol(req.user?.id)} FROM listings l JOIN users u ON u.id=l.user_id
    WHERE ${where.join(' AND ')} ORDER BY ${sort} LIMIT 24 OFFSET ${offset}`, params);
  rows.forEach((r) => delete r.user_id);
  return rows;
}
api.get('/listings', wrap(async (req, res) => res.json({ listings: await searchListings(req.query, req.user) })));

// Nombre d'annonces par sous-catégorie (pour les pastilles « Voitures 12 · Motos 3 »).
api.get('/subcounts', wrap(async (req, res) => {
  if (!isCategory(req.query.category)) return res.json({ counts: {} });
  const rows = await many(`SELECT subcategory, count(*)::int n FROM listings WHERE status='active' AND category=$1 GROUP BY subcategory`, [req.query.category]);
  res.json({ counts: Object.fromEntries(rows.filter((r) => r.subcategory).map((r) => [r.subcategory, r.n])) });
}));

// « Vendre » : Rjab devine la catégorie, la sous-catégorie et les détails à partir du titre.
api.get('/guess', limiter(120, 60), wrap(async (req, res) => {
  const title = str(req.query.title, 120);
  // Recherche : on comprend la phrase comme Rjab (catégorie, sous-catégorie, filtres, ville, prix) pour afficher les bons filtres.
  if (req.query.mode === 'search') {
    const f = parseQuery(title);
    if (!f.category && !f.governorate && !f.min && !f.max) return res.json({});
    return res.json({ q: f.q, category: f.category, sub: f.category ? f.sub : null, attrs: f.category && f.sub ? f.attrs : {}, governorate: f.governorate, min: f.min, max: f.max, delivery: f.delivery, exchange: f.exchange });
  }
  const category = isCategory(req.query.category) ? req.query.category : parseQuery(title).category;
  if (!category) return res.json({});
  const desc = str(req.query.desc, 3000);
  const g = guessAttrs(category, desc ? `${title}\n${desc}` : title, title);
  res.json({ category, sub: g.sub, attrs: g.attrs });
}));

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

// Rjab eSamsar : assistant qui comprend la darija / l'arabe / le français et, pour un membre connecté,
// s'appuie sur SON profil (favoris, alertes, annonces, messages, goûts « Pour toi ») — jamais sur les données des autres.
const nrm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '');
const INTENT_WORDS = /\b(9addech|qaddech|9adech|combien|vaut|coute|ça|ca|est|bon|juste|correct|moyen|prix|soum|cher|ou|pas|vendre|je|vends|veux|nbi3|n7eb|nheb|publier|mettre|en|vente|à|a|quel|un|une|mon|ma)\b|قداش|سوم|نبيع|بقداش|نحب|[?!،,]/gi;
const INTENTS = [
  ['help', /^(aide|aide[- ]moi|help|3awenni|عاوني)[\s!?.]*$|que sais[- ]tu faire|tu sais faire quoi|what can you do|chnowa ta3ref|شنوة تعرف|kifech nesta3mlek|kifech nesta3mel|kifeh nesta3mlek|chnowa tnajem ta3mel|chnowa ta3mel enti|comment (tu marches|ca marche|t utiliser)/],
  ['alertCreate', /^(alerte|alert|tanbih|تنبيه)\s+(?!mte3i|mta3i|mte3ek|متاعي)\S|(cree|creer|fais|mets|ajoute|met|create|set|add|a3mel|a3melli|اعمل).{0,25}(alerte|alert|tanbih|تنبيه)|previens[- ]moi|(etre|être) (notifie|notifié|prevenu|prévenu|averti)|notifie[- ]moi|nabbahni|nabahni|نبهني|عيطلي|notify me|let me know|ki (ywalli|yji|tji|ywsel|tousel|yatla3)\b.*\b(9olli|qolli|kalamni|nabbahni|3ayetli|khabarni)|3ayatli|3ayetli|3ayatlii|kal+[ae]mni ki|kal+[ae]mni kif|khabarni|khabbarni|5abarni|5abbarni|خبرني|بلغني|ballaghni|bala8ni|9olli ki|qolli ki|عيّطلي/],
  ['title', /titre|title|3onwen|عنوان|nom de (mon|l|l')? ?annonce|redige|rediger|ecris|description|decris|ktebli|اكتبلي|write (my|a|the)|chnowa nekteb|chnoua nekteb|kifech nekteb|kifeh nekteb|nekteb chnowa/],
  ['favorites', /favori|mfadl|mfaddel|المفضل|\bfav\b|elli 3ajbouni|qui me plaisent|my favou?rites|saved items/],
  ['alerts', /alerte|tanbih|تنبيه|my alerts|\balerts?\b/],
  ['messages', /message|\bmsg\b|mesaj|رسائل|ميساج|conversation|repondu|jaweb|inbox|b3athli|ba3thli|jawbouni|jawebni|jawbni|raddouli|raddou 3lia|ba3thouli|b3athouli|kalmouni|chkoun kallamni|(m a|m'a|ma) (ecrit|repondu|contacte)|qui m a|wrote (to )?me|replied/],
  ['mine', /mes annonces|nfassa5|fassa5|nfasakh|supprimer (mon|l|une|cette) annonce|modifier (mon|l|une|cette) annonce|nbadel|nbaddel|badel taswira|zid taswira|nzid taswira|ajouter (une )?photo|i3lani\b|chef i3lan|chafou|chef annonce|mon annonce|i3lanet|i3lenet|annonces? mte3i|إعلاناتي|اعلاناتي|ma vente|statistique|\bvues\b|my (ads|listings)|my stats/],
  ['sell', /vendre|je vends|nbi3|nebi3|nbe3|nbiii3|نبيع|نحط اعلان|نهبط|publier|\bn?h(a|e)b+[aie]?t\b|\bnhabtou?\b|\bhabatli\b|\bhbat(li)?\b|\bn(7|h)ot+ (i3lan|annonce|karhbti|telifouni|dari|7aja)|\bn7ott?\b.{0,20}\b(lel|lil) ?bi3|\bnensher\b|\bnenchor\b|\bnpubli(y|i)?\b|nouvelle annonce|annonce jdida|i3lan jdid|\bdeposer\b|\bpost(er)? (an?|my|une|mon) (ad|annonce)|n7ot i3lan|n7ot annonce|nhot i3lan|nhot annonce|nzid annonce|nzid i3lan|nposti|ajouter une annonce|poster une annonce|mettre une annonce|mettre en vente|deposer|\bsell\b|selling/],
  ['price', /bon prix|prix correct|juste prix|combien (vaut|coute|ca vaut|ça vaut)|9addech|qaddech|9adech|9adeh|bkadech|b9adech|b9addech|bqaddech|bqadech|bkaddech|chhal|ch7al|yeswa|yiswa|tiswa|يسوى|بقداش|قداش|\bsoum\b|سوم|prix moyen|cher ou pas|c est cher|est cher|trop cher|ghali walla|ghalia walla|how much|good price|worth|price of/],
  ['reco', /propos|\bdes idees\b|\bideas?\b|a3tini (fekra|afkar)|conseil|suggere|suggest|recommend|quoi de neuf|nouveaut|chnowa fama|chnoua fama|chnowa jdid|tansa7ni|tensa7ni|tnasa7ni|nasa7ni|a3tini 7ajet|warrini|warini|farjini|forjini|7ajet behin|اقترح|pour moi|surprends|what's new|whats new/],
];
// Hors sujet : Rjab reste dans son rôle (le site), il ne parle pas de politique, météo, devoirs, etc.
const OFFTOPIC = /\brais\b|president|priere|\bsalat\b|elections?|ministre|wazir|meteo|quel temps|weather|ta9es|طقس|politi|foot(ball)? score|match|recette|recipe|devoir|homework|traduis|translate|qui es[- ]tu vraiment|chatgpt|religion|bitcoin|crypto|bourse|actualite|news|horoscope|code python|programm/;
// Salutations seules (« Salem », « 3aslema ya Rjab », « sbe7 el khir »…), même avec des lettres doublées.
const GREET_W = new Set(('salut slt salam salem slm salamou salemou bonjour bjr bonsoir ahla ahlan aslema asslema aslama 3aslema 3asslema 3aslama marhba mar7ba merhba ' +
  'bik bikom sahla w marhbe hello hi hey yo cc coucou sbe7 sba7 sabah el l lkhir khir elkhir mse msa masa ennour nour enour ya rjab rajab 3am sidi khouya bro chef ' +
  'سلام السلام اهلا أهلا عسلامة مرحبا صباح مساء الخير النور يا رجب عم').split(' '));
const isGreet = (s) => { const w = s.replace(/[!.?,;:]+/g, ' ').trim().split(/\s+/).map((x) => x.replace(/(.)\1+/g, '$1')); return w.length <= 5 && w.every((x) => GREET_W.has(x) || GREET_W.has(x.replace(/(.)\1+/g, '$1'))) && !w.every((x) => /^(ya|rjab|rajab|3am|sidi)$/.test(x)); };
const catLabel = (id, ar) => { const c = CATEGORIES.find((x) => x.id === id); return c ? (ar ? c.ar : c.fr) : ''; };
const subLabel = (cat, sub, ar) => String(sub).split(',').map((x) => subOf(cat, x)?.[ar ? 'ar' : 'fr']).filter(Boolean).join(' / ');
// « Diesel », « 2015 et + », « ≤ 150 000 km » : les caractéristiques comprises par Rjab, pour qu'il les répète.
function attrLabels(f, ar) {
  if (!f.category || !f.sub) return [];
  const out = [];
  for (const x of String(f.sub).split(',').flatMap((s) => subOf(f.category, s)?.fields || [])) {
    const a = f.attrs || {};
    if (x.type === 'select' && a[x.id]) out.push(x.options.find((o) => o.id === a[x.id])?.[ar ? 'ar' : 'fr']);
    if (x.type === 'multi' && a[x.id]) out.push(String(a[x.id]).split(',').map((v) => x.options.find((o) => o.id === v)?.[ar ? 'ar' : 'fr']).join(', '));
    if (x.type === 'number') {
      const u = x.unit ? ' ' + x.unit : '';
      if (a[x.id + '_min'] != null && a[x.id + '_min'] === a[x.id + '_max']) out.push(a[x.id + '_min'] + u);
      else { if (a[x.id + '_min'] != null) out.push(x.id === 'year' ? `${a.year_min}+` : `≥ ${a[x.id + '_min']}${u}`); if (a[x.id + '_max'] != null) out.push(x.id === 'year' ? `≤ ${a.year_max}` : `≤ ${Number(a[x.id + '_max']).toLocaleString('fr-FR')}${u}`); }
    }
  }
  return [...new Set(out.filter(Boolean))];
}
const govLabel = (id, ar) => { const g = GOVERNORATES.find((x) => x.id === id); return g ? (ar ? g.ar : g.fr) : ''; };
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const fmt = (n) => Math.round(n).toLocaleString('fr-FR').replace(/ /g, ' ') + ' DT';

async function topInterests(uid) {
  const cat = await one(`SELECT category FROM interest_events WHERE user_id=$1 AND category IS NOT NULL AND created_at>now()-interval '90 days'
    GROUP BY category ORDER BY count(*) DESC LIMIT 1`, [uid]);
  const gov = await one(`SELECT governorate FROM interest_events WHERE user_id=$1 AND governorate IS NOT NULL AND created_at>now()-interval '90 days'
    GROUP BY governorate ORDER BY count(*) DESC LIMIT 1`, [uid]);
  return { category: cat?.category || null, governorate: gov?.governorate || null };
}
async function priceStats(f) {
  let rows = await searchListings({ q: f.q, category: f.category || '', governorate: '' }, null);
  // Trop de détails (couleur, capacité…) : on compare sur les 2 premiers mots (« iphone 13 »).
  if (!rows.length && f.q && f.q.split(' ').length > 2) rows = await searchListings({ q: f.q.split(' ').slice(0, 2).join(' '), category: f.category || '', governorate: '' }, null);
  const prices = rows.map((r) => r.price).filter((p) => p > 0);
  return prices.length ? { n: prices.length, med: median(prices), min: Math.min(...prices), max: Math.max(...prices) } : null;
}
function toQuery(f) {
  return new URLSearchParams(Object.entries({ q: f.q, category: f.category, sub: f.category && f.sub, ...(f.category && f.sub ? f.attrs || {} : {}), governorate: f.governorate, min: f.min, max: f.max,
    delivery: f.delivery ? '1' : '', exchange: f.exchange ? '1' : '', sort: f.sort || '' }).filter(([, v]) => v != null && v !== '' && v !== false)).toString();
}

// « Parle-moi en français », « bil tounsi », « in English »… : Rjab change de langue et s'en souvient.
const LANG_ASK = [
  ['fr', /fran[cç]ais|fransi|fransawi|francais|french|فرنساوي|بالفرنسي/],
  ['en', /anglais|english|ingliz|engliz|inglizi|انقليزي|انجليزي/],
  ['tn', /tounsi|tunisien|tunisian|darja|derja|darija|دارجة|تونسي/],
  ['ar', /arabe|3arbi|arabic|عربي|بالعربي/],
];
const LANG_OK = {
  fr: 'Avec plaisir, on continue en français 😊 Dis-moi ce que tu cherches !',
  en: 'Sure, let\'s switch to English 😊 What are you looking for?',
  tn: 'Behi, n7kiw bel tounsi 😎 9olli chnowa tlawej !',
  ar: 'باهي، نحكيو بالعربي 😊 قلّي شنوة تلوّج!',
};
export async function rjabAnswer(text, uiLang, user, pref, extra = {}) {
  const ctx = { prev: extra.prev ? String(extra.prev).slice(0, 1500) : '' };
  const r = await rjabInner(text, uiLang, user, pref, ctx);
  const missed = ['none', 'off'].includes(ctx.intent);
  if (missed && process.env.NODE_ENV !== 'test') logMiss(text, detectLang(text, uiLang));
  // La personne a reformulé une phrase ratée et cette fois Rjab a compris : il retient le lien (appris après 2 fois).
  let selfLearned = null;
  if (!missed && extra.prevMiss && !['talk', 'faq', 'lang'].includes(ctx.intent) && !ctx.followUp) selfLearned = await learnFromRephrase(extra.prevMiss, ctx.intent, text);
  return { ...r, intent: r.setLang ? 'lang' : ctx.intent, ...(ctx.learned ? { learned: ctx.learned.score } : {}), ...(ctx.faq ? { faq: ctx.faq } : {}), ...(ctx.followUp ? { followUp: true } : {}), ...(selfLearned ? { selfLearned } : {}),
    context: !missed && ctx.searchFilters ? JSON.stringify({ t: ctx.searchBase, f: ctx.searchFilters }) : '' };
}
async function rjabInner(text, uiLang, user, pref, ctx) {
  const words = String(text || '').trim().split(/\s+/).length;
  if (words <= 7) {
    const low = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const hit = LANG_ASK.find(([, re]) => re.test(low));
    if (hit && !/annonce|i3lan|cours|prof|livre|book|ktab/.test(low)) return { reply: LANG_OK[hit[0]], listings: [], links: [], setLang: hit[0] };
  }
  const lang = ['fr', 'en', 'tn', 'ar'].includes(pref) ? pref : detectLang(text, uiLang);
  const ar = lang === 'ar', en = lang === 'en', tn = lang === 'tn';
  // tn = darija écrite en lettres latines (« 3arbi bel 7rouf ») : Rjab répond pareil.
  const T = (fr, a, e, t) => (ar ? a : en ? (e || fr) : tn ? (t || fr) : fr);
  const s = nrm(text).trim().split(/\s+/).map((w) => LEARNED_SYN.get(w) || w).join(' ');
  const uid = user?.id;
  const name = user?.display_name ? ' ' + user.display_name.split(' ')[0] : '';
  const intent = ctx.force || (isGreet(s) || isGreet(s.replace(/(.)\1+/g, '$1')) ? 'reco' : (INTENTS.find(([, re]) => re.test(s)) || [])[0]);
  // Pas compris par les règles : Rjab cherche la phrase connue la plus ressemblante (ce qu'il a appris).
  const learnRetry = () => { if (ctx.force) return null; const g = guessIntent(text); if (!g) return null; ctx.force = g.intent; ctx.learned = g; return rjabInner(text, uiLang, user, pref, ctx); };
  const needLogin = { reply: T('Pour ça, connecte-toi d\'abord : je ne regarde que TON compte 🔒', 'لازمك تدخل لحسابك قبل، وما نشوف كان حسابك انت 🔒', 'Please log in first: I only look at YOUR account 🔒', 'Lazmek todkhel l compte mte3ek 9bal : ena ma nchouf ken compte mte3ek enti 🔒'),
    links: [{ href: '/login', label: T('Me connecter', 'ندخل', 'Log in', 'Odkhel') }], listings: [] };
  const scope = T('Moi je m\'occupe de Swikna : chercher une annonce, te proposer des affaires, estimer un prix, t\'aider à rédiger ton annonce, créer des alertes, résumer tes favoris, messages et annonces.',
    'أنا نخدم كان على سويقنا: نلوّجلك، نقترحلك، نقلّك السوم، نعاونك تكتب إعلانك، نعمللك تنبيهات، ونلخّصلك المفضّلة والميساجات والإعلانات متاعك.',
    'I take care of Swikna: finding listings, suggesting deals, estimating prices, helping you write your ad, creating alerts, and summarising your favourites, messages and ads.', 'Ena nekhdem ken 3la Swikna : nlawajlek 3al i3lanet, n9tara7lek affaires behin, n9ollek el soum, n3awnek tekteb i3lanek, na3mellek alertes, w nlakhaslek el favoris, el messages w el i3lanet mte3ek.');

  const hint = T('Dis-moi par exemple « karhba fi Sfax » ou « 9addech iPhone 13 ? » 😉', 'قلّي مثلا «كرهبة في صفاقس» ولا «قداش ايفون 13؟» 😉', 'Try e.g. "car in Sfax" or "how much is an iPhone 13?" 😉', '9olli mathalan « karhba fi Sfax » walla « 9addech iPhone 13 ? » 😉');
  ctx.intent = intent || 'search';
  if (!intent && OFFTOPIC.test(s)) {
    ctx.intent = 'off';
    return { reply: T('Ça, ce n\'est pas mon rayon 😅 ', 'هاذي موش خدمتي 😅 ', 'That\'s not my department 😅 ', 'Hedhi mouch khedemti ya khouya 😅 ') + hint, listings: [], links: [] };
  }
  if (intent === 'help') return { reply: scope, listings: [], links: [] };
  // Politesse et petites conversations : Rjab répond comme un Tunisien bien élevé, puis revient à son rôle.
  const talk = smallTalk(text, lang, name);
  if (talk) { ctx.intent = 'talk'; return { reply: talk, listings: [], links: [] }; }
  // Questions sur le fonctionnement de Swikna (gratuit ? supprimer ? arnaque ? livraison ?…)
  if (!ctx.force) {
    const fq = matchFaq(text);
    // Jamais quand la phrase parle d'un objet (« iPhone avec livraison » reste une recherche).
    const asks = /\?|(?<![\p{L}\d])(comment|kifech|kifeh|kifach|how|est[- ]ce|pourquoi|3lech|3leh|why|wach|famma|fama|c'?est quoi|what|can i|puis[- ]je|je peux|nnajjem|nejjem|n9der|كيفاش|علاش|فما|هل|شنوة)(?![\p{L}\d])/iu.test(text);
    const pq = fq ? parseQuery(text) : {};
    // « famma echange iphone » reste une recherche (objet précis) ; « vous livrez à Sfax ? » est une question.
    const product = fq && ((!asks && pq.category) || (['exchange', 'delivery'].includes(fq.topic.id) && pq.sub));
    const weak = !intent || ['help', 'sell', 'mine', 'price'].includes(intent);
    if (fq && !product && ((fq.kw && weak) || fq.score >= 0.78 || (fq.score >= 0.6 && (!intent || intent === 'help')))) {
      ctx.intent = 'faq'; ctx.faq = fq.topic.id;
      const [fr, a, e, tnx] = fq.topic.a;
      const L = fq.topic.link;
      return { reply: T(fr, a, e, tnx), listings: [], links: L ? [{ href: L[0], label: T(L[1], L[2], L[3], L[4]) }] : [] };
    }
  }

  if (intent === 'alertCreate') {
    const f = parseQuery(String(text).replace(/(?<![\p{L}\d])(cr[ée]e?r?|fais|mets|ajoute|create|set|add|an?|alerte?s?|tanbih|تنبيه|pr[ée]viens[- ]moi|nabbahni|nabahni|نبهني|notify me|let me know|a3mell?i|اعمل|pour|for|quand|when|une|me)(?![\p{L}\d])/giu, ' '));
    if (!f.q && !f.category && !f.governorate && !f.max) return { reply: T('Avec plaisir ! Dis-moi quoi surveiller, ex : « alerte iPhone à Tunis moins de 2000 DT ».', 'بكل فرحة! قلّي شنوة نراقب، مثلا «تنبيه ايفون في تونس أقل من 2000».', 'Sure! Tell me what to watch, e.g. "alert iPhone in Tunis under 2000 DT".', 'B kol far7a ! 9olli chnowa nraqeblek, mathalan « alerte iPhone fi Tunis a9al men 2000 DT ».'), listings: [], links: [] };
    if (!uid) return needLogin;
    const n = await one('SELECT count(*)::int n FROM saved_searches WHERE user_id=$1', [uid]);
    if (n.n >= 20) return { reply: T('Tu as déjà 20 alertes, supprime-en une dans ton profil 🙏', 'عندك 20 تنبيه، فسخ واحد من حسابك 🙏', 'You already have 20 alerts, delete one from your profile 🙏', '3andek deja 20 alerte, fassa5 wa7da men compte mte3ek 🙏'), listings: [], links: [{ href: '/me', label: T('Mes alertes', 'التنبيهات', 'My alerts', 'Alertes mte3i') }] };
    const sub = f.category && f.sub ? f.sub : null;
    await q('INSERT INTO saved_searches(user_id, q, category, governorate, min_price, max_price, subcategory, filters) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [uid, f.q.slice(0, 100), f.category, f.governorate, f.min, f.max, sub, JSON.stringify(sub ? pickFilters(f.category, sub, f.attrs || {}) : {})]);
    const what = [f.q && '« ' + f.q + ' »', f.sub ? subLabel(f.category, f.sub, ar) : catLabel(f.category, ar), ...attrLabels(f, ar), govLabel(f.governorate, ar), f.max && '≤ ' + fmt(f.max), f.min && '≥ ' + fmt(f.min)].filter(Boolean).join(' · ');
    return { reply: T(`C'est noté 🔔 Je surveille : ${what}. Je te préviens dès qu'une annonce arrive !`, `تسجّل 🔔 نراقبلك: ${what}. نعلمك أول ما يجي إعلان!`, `Done 🔔 I'm watching: ${what}. I'll let you know as soon as a listing shows up!`, `Tsajjel 🔔 Nraqbelek : ${what}. Nkhabrek awel ma yji i3lan, rani mafay9 !`), listings: [], links: [{ href: '/me', label: T('Mes alertes', 'التنبيهات', 'My alerts', 'Alertes mte3i') }], alertCreated: true };
  }

  if (intent === 'title') {
    const f = parseQuery(String(text).replace(/(?<![\p{L}\d])(titre|title|nom|annonce|r[ée]dige[rz]?|[ée]cris|description|d[ée]cris|ktebli|اكتبلي|عنوان|write|my|a|the|for|pour|mon|ma|de|du|l|aide[- ]moi|help me|with|3onwen)(?![\p{L}\d])/giu, ' '));
    // Caractéristiques comprises (« diesel », « 2016 », « 128 go ») : elles vont dans le titre et pré-remplissent le formulaire.
    const sub1 = f.category && f.sub ? f.sub.split(',')[0] : null;
    const exact = {};
    for (const [k, v] of Object.entries(f.attrs || {})) { const b = k.replace(/_(min|max)$/, ''); if (exact[b] == null) exact[b] = v; }
    const specWords = [];
    for (const x of subOf(f.category, sub1)?.fields || []) {
      const v = exact[x.id]; if (v == null) continue;
      if (['fuel', 'gearbox', 'cpu', 'platform'].includes(x.id)) specWords.push(x.options.find((o) => o.id === v)?.fr);
      else if (x.id === 'storage') specWords.push(x.options.find((o) => o.id === v)?.fr);
      else if (x.id === 'ram') specWords.push(x.options.find((o) => o.id === v)?.fr + ' RAM');
      else if (x.id === 'rooms') specWords.push('S+' + v);
      else if (x.id === 'year') specWords.push(String(v));
      else if (x.id === 'km') specWords.push(Number(v).toLocaleString('fr-FR').replace(/\s/g, ' ') + ' km');
    }
    if (!f.q && !specWords.length) return { reply: T('Dis-moi ce que tu vends avec les détails, ex : « titre pour iPhone 13 128 Go noir ».', 'قلّي شنوة تبيع بالتفاصيل، مثلا «عنوان لايفون 13 128 جيغا كحل».', 'Tell me what you\'re selling with details, e.g. "title for iPhone 13 128GB black".', '9olli chnowa tbi3 bel tafasil, mathalan « titre l iPhone 13 128 Go k7al ».'), listings: [], links: [] };
    const BRAND = { iphone: 'iPhone', ipad: 'iPad', ps5: 'PS5', ps4: 'PS4', bmw: 'BMW', tv: 'TV', go: 'Go', gb: 'Go', to: 'To', pc: 'PC' };
    const words = (f.q ? f.q.split(' ') : []).map((w) => BRAND[w] || (/^\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1)));
    const base = [...words, ...specWords.filter((w) => w && !words.join(' ').toLowerCase().includes(String(w).toLowerCase()))].join(' ').replace(/\s+/g, ' ').trim();
    const extra = { phones: T('très bon état', 'حالة ممتازة', 'excellent condition'), vehicles: T('première main', 'يد أولى', 'first owner'), realestate: T('bien situé', 'بلاصة باهية', 'great location'), home: T('comme neuf', 'كيف الجديد', 'like new') }[f.category] || T('bon état', 'حالة باهية', 'good condition');
    const title = `${base}, ${extra}`.slice(0, 80);
    const st = await priceStats(f);
    const desc = T('Dans la description, précise : l\'état réel, l\'âge, ce qui est fourni (boîte, facture, accessoires), la raison de la vente et où on peut voir l\'objet.',
      'في الوصف قول: الحالة، قدّاش عندو، شنوة معاه (كرطونة، فاتورة، أكسسوارات)، علاش تبيع، ووين تنجم الناس تشوفو.',
      'In the description, mention: real condition, age, what\'s included (box, receipt, accessories), why you\'re selling, and where it can be seen.', 'Fel description 9oul : el 7ala el 7a9i9iya, 9addech 3andou, chnowa m3ah (carton, facture, accessoires), 3lech tbi3, w win tnajem ennes tchoufou.');
    const price = st ? T(` Prix conseillé : autour de ${fmt(st.med * 0.95)}.`, ` السوم المقترح: حوالي ${fmt(st.med * 0.95)}.`, ` Suggested price: around ${fmt(st.med * 0.95)}.`, ` Soum n9tara7houlek : 7awel ${fmt(st.med * 0.95)}.`) : '';
    const prefill = sub1 ? Object.fromEntries(Object.entries(cleanAttrs(f.category, sub1, { ...exact, features: exact.features ? String(exact.features).split(',') : undefined })).map(([k, v]) => ['a.' + k, Array.isArray(v) ? v.join(',') : String(v)])) : {};
    const qs = new URLSearchParams({ title, ...(f.category ? { category: f.category } : {}), ...(sub1 ? { sub: sub1 } : {}), ...prefill, ...(st ? { price: String(Math.round(st.med * 0.95)) } : {}) }).toString();
    return { reply: T(`Je te propose ce titre : « ${title} ». `, `نقترحلك العنوان هذا: «${title}». `, `Here's a title for you: "${title}". `, `N9tara7lek el 3onwen hedha : « ${title} ». `) + desc + price, listings: [], links: [{ href: '/sell?' + qs, label: T('Publier avec ce titre', 'نحط إعلان بالعنوان هذا', 'Post with this title', 'Na7ot i3lan bel 3onwen hedha') }] };
  }

  if (intent === 'favorites') {
    if (!uid) return needLogin;
    const rows = await many(`SELECT ${LISTING_COLS} ${favCol(uid)} FROM favorites fa JOIN listings l ON l.id=fa.listing_id JOIN users u ON u.id=l.user_id
      WHERE fa.user_id=$1 AND l.status='active' ORDER BY fa.created_at DESC LIMIT 6`, [uid]);
    rows.forEach((r) => delete r.user_id);
    return { reply: rows.length ? T(`Tes ${rows.length} derniers coups de cœur${name} ❤️ N'attends pas trop, les bonnes affaires partent vite !`, `هاذم آخر ${rows.length} حاجات عجبوك ❤️ ما تستناش برشا، الحاجات الباهية تمشي فيسع!`, `Your ${rows.length} latest favourites${name} ❤️ Don't wait too long, good deals go fast!`, `Hedhom akher ${rows.length} 7ajet 3ajbouk${name} ❤️ Ma tostannech barcha, el 7ajet el behia temchi fisa3 !`)
      : T('Tu n\'as pas encore de favoris. Touche le ❤️ sur une annonce et je la garde pour toi.', 'ما عندك حتى مفضّل توة. انزل على ❤️ في إعلان ونخبيهولك.', 'No favourites yet. Tap ❤️ on a listing and I\'ll keep it for you.', 'Ma 3andek 7atta favori tawa. Enzel 3al ❤️ fi i3lan w nkhabihoulek.'), listings: rows, links: [{ href: '/favorites', label: T('Mes favoris', 'المفضّلة', 'My favourites', 'Favoris mte3i') }] };
  }
  if (intent === 'alerts') {
    if (!uid) return needLogin;
    const rows = await many('SELECT * FROM saved_searches WHERE user_id=$1 ORDER BY created_at DESC LIMIT 10', [uid]);
    const lines = rows.map((r) => [r.q && '« ' + r.q + ' »', catLabel(r.category, ar), govLabel(r.governorate, ar), r.max_price && '≤ ' + fmt(r.max_price)].filter(Boolean).join(' · '));
    return { reply: rows.length ? T(`Je surveille ${rows.length} recherche${rows.length > 1 ? 's' : ''} pour toi 🔔 : ${lines.join(' | ')}`, `نراقبلك ${rows.length} بحث 🔔: ${lines.join(' | ')}`, `I'm watching ${rows.length} search${rows.length > 1 ? 'es' : ''} for you 🔔: ${lines.join(' | ')}`, `Nraqbelek ${rows.length} recherche 🔔 : ${lines.join(' | ')}`)
      : T('Aucune alerte pour l\'instant. Dis-moi par exemple « alerte karhba à Sfax » et je m\'en occupe.', 'ما عندك حتى تنبيه. قلّي مثلا «تنبيه كرهبة في صفاقس» ونتكفّل.', 'No alerts yet. Just say e.g. "alert car in Sfax" and I\'ll handle it.', 'Ma 3andek 7atta alerte. 9olli mathalan « alerte karhba fi Sfax » w ena netkaffel.'), listings: [], links: [{ href: '/me', label: T('Gérer mes alertes', 'التنبيهات متاعي', 'Manage alerts', 'Alertes mte3i') }] };
  }
  if (intent === 'messages') {
    if (!uid) return needLogin;
    const r = await one(`SELECT count(*)::int n FROM messages m JOIN conversations c ON c.id=m.conversation_id
      WHERE (c.buyer_id=$1 OR c.seller_id=$1) AND m.sender_id<>$1 AND m.read_at IS NULL`, [uid]);
    return { reply: r.n ? T(`Tu as ${r.n} message${r.n > 1 ? 's' : ''} non lu${r.n > 1 ? 's' : ''} 📩 Réponds vite, ça rassure les acheteurs !`, `عندك ${r.n} ميساج ما قريتهمش 📩 جاوب فيسع، هكا الناس تثق فيك!`, `You have ${r.n} unread message${r.n > 1 ? 's' : ''} 📩 Reply fast, buyers love it!`, `3andek ${r.n} message ma 9rithomch 📩 Jaweb fisa3, haka ennes tethi9 fik !`)
      : T('Rien de nouveau dans tes messages 👌', 'ما فما حتى ميساج جديد 👌', 'No new messages 👌', 'Ma famma 7atta message jdid 👌'), listings: [], links: [{ href: '/messages', label: T('Mes messages', 'الميساجات', 'My messages', 'Messages mte3i') }] };
  }
  if (intent === 'mine') {
    if (!uid) return needLogin;
    const rows = await many(`SELECT l.id, l.title, l.views, l.price, l.status, l.bumped_at, (SELECT count(*)::int FROM photos p WHERE p.listing_id=l.id) np,
      (SELECT count(*)::int FROM favorites f WHERE f.listing_id=l.id) nfav FROM listings l WHERE l.user_id=$1 AND l.status IN ('active','hidden','fix') ORDER BY l.bumped_at DESC LIMIT 10`, [uid]);
    if (!rows.length) return { reply: T('Tu n\'as pas encore d\'annonce. On en publie une ensemble ? Ça prend 2 minutes 😉', 'ما عندك حتى إعلان. نحطو واحد مع بعضنا؟ دقيقتين برك 😉', 'No ads yet. Shall we post one together? It takes 2 minutes 😉', 'Ma 3andek 7atta i3lan. Na7otou wa7ed m3a b3adhna ? D9i9tin bark 😉'), listings: [], links: [{ href: '/sell', label: T('Publier une annonce', 'نحط إعلان', 'Post an ad', 'Na7ot i3lan') }] };
    const tips = [];
    for (const l of rows) {
      if (l.np < 3) tips.push(T(`« ${l.title} » : ajoute des photos (3 minimum), ça double les contacts.`, `«${l.title}»: زيد تصاور (3 على الأقل)، هكا يكلموك أكثر.`, `"${l.title}": add photos (3 minimum), it doubles contacts.`, `« ${l.title} » : zid tsawer (3 3al a9al), haka ykalmouk akthar.`));
      else if (Date.now() - new Date(l.bumped_at) > 7 * 864e5) tips.push(T(`« ${l.title} » : remonte-la en tête, c'est gratuit.`, `«${l.title}»: طلّعها للفوق، بلاش.`, `"${l.title}": bump it to the top, it's free.`, `« ${l.title} » : tala3ha lfou9, bleche.`));
    }
    const stats = rows.map((l) => `${l.title} : ${l.views} ${T('vues', 'مشاهدة', 'views')}, ${l.nfav} ❤️`).join(' | ');
    return { reply: T('Tes annonces 📊 ', 'إعلاناتك 📊 ', 'Your ads 📊 ', 'I3lanetek 📊 ') + stats + (tips.length ? ' — ' + T('Mes conseils : ', 'نصايحي: ', 'My tips: ', 'Nsaye7i : ') + tips.slice(0, 3).join(' ') : ''), listings: [], links: [{ href: '/me', label: T('Mes annonces', 'إعلاناتي', 'My ads', 'I3lanet mte3i') }] };
  }
  if (intent === 'sell' || intent === 'price') {
    const f = parseQuery(String(text).replace(INTENT_WORDS, ' ').replace(/\b(how|much|is|worth|good|price|of|sell|selling|my|want|to)\b/gi, ' '));
    const st = (f.q || f.category) ? await priceStats(f) : null;
    let reply;
    if (!f.q && !f.category) reply = intent === 'sell' ? T('Super ! Qu\'est-ce que tu veux vendre ? Ex : « nbi3 iPhone 13 » et je te dis à quel prix ça part.', 'باهي! شنوة تحب تبيع؟ مثلا «نبيع ايفون 13» ونقلك بقداش يتباع.', 'Great! What do you want to sell? E.g. "sell iPhone 13" and I\'ll tell you the going price.', 'Behi barcha ! Chnowa t7eb tbi3 ? Mathalan « nbi3 iPhone 13 » w n9ollek b9addech yetbe3.') : T('Dis-moi l\'objet, ex : « 9addech iPhone 13 ? »', 'قلّي الحاجة، مثلا «قداش ايفون 13؟»', 'Tell me the item, e.g. "how much is an iPhone 13?"', '9olli el 7aja, mathalan « 9addech iPhone 13 ? »');
    else if (!st) reply = T('Je n\'ai pas encore assez d\'annonces comparables pour te donner un prix fiable 🤔', 'ما عنديش برشا إعلانات كيفها باش نعطيك سوم مضبوط 🤔', 'Not enough similar listings yet to give a reliable price 🤔', 'Ma 3andich barcha i3lanet kifha bech na3tik soum madhbout 🤔');
    else {
      const range = st.min < st.max;
      reply = T(`Sur ${st.n} annonce${st.n > 1 ? 's' : ''} comparable${st.n > 1 ? 's' : ''}, le prix tourne autour de ${fmt(st.med)}${range ? ` (de ${fmt(st.min)} à ${fmt(st.max)})` : ''}.`,
        `على ${st.n} إعلان كيفو، السوم حوالي ${fmt(st.med)}${range ? ` (من ${fmt(st.min)} لـ ${fmt(st.max)})` : ''}.`,
        `Based on ${st.n} similar listing${st.n > 1 ? 's' : ''}, the price is around ${fmt(st.med)}${range ? ` (${fmt(st.min)} to ${fmt(st.max)})` : ''}.`, `3la ${st.n} i3lan kifou, el soum 7awel ${fmt(st.med)}${range ? ` (men ${fmt(st.min)} l ${fmt(st.max)})` : ''}.`)
        + (intent === 'sell' ? ' ' + T(`Pour vendre vite, vise un peu en dessous, vers ${fmt(st.med * 0.95)}, avec 3 belles photos à la lumière du jour 📸`, `باش تبيع فيسع، حط شوية تحت، حوالي ${fmt(st.med * 0.95)}، مع 3 تصاور باهين في الضوء 📸`, `To sell fast, aim a bit lower, around ${fmt(st.med * 0.95)}, with 3 nice daylight photos 📸`, `Bech tbi3 fisa3, 7ot chwaya ta7t, 7awel ${fmt(st.med * 0.95)}, m3a 3 tsawer behin fel dhaw 📸`) : '');
    }
    const links = intent === 'sell' ? [{ href: '/sell' + (f.category ? '?category=' + f.category : ''), label: T('Publier mon annonce', 'نحط إعلاني', 'Post my ad', 'Na7ot i3lani') }] : (f.q || f.category ? [{ href: '/search?' + toQuery({ q: f.q, category: f.category }), label: T('Voir les annonces', 'شوف الإعلانات', 'See listings', 'Chouf el i3lanet') }] : []);
    return { reply, listings: [], links, filters: f };
  }
  if (intent === 'reco') {
    const it = uid && user.personalize ? await topInterests(uid) : { category: null, governorate: null };
    const gov = it.governorate || user?.governorate || null;
    const tries = [{ category: it.category, governorate: gov }, { category: it.category, governorate: '' }, { category: '', governorate: gov }, {}];
    let rows = [];
    for (const t of tries) { rows = (await searchListings({ q: '', category: t.category || '', governorate: t.governorate || '' }, user)).filter((r) => r.seller_id !== uid); if (rows.length) break; }
    const why = it.category ? T(` Comme tu regardes souvent « ${catLabel(it.category)} »${gov ? ' vers ' + govLabel(gov) : ''}, voilà les dernières :`, ` خاطر ديما تتفرّج على «${catLabel(it.category, true)}»${gov ? ' في ' + govLabel(gov, true) : ''}، هاذم آخر حاجات:`, ` Since you often look at "${catLabel(it.category)}"${gov ? ' around ' + govLabel(gov) : ''}, here are the latest:`, ` Khater dima tetfarrej 3la « ${catLabel(it.category)} »${gov ? ' fi ' + govLabel(gov) : ''}, hedhom akher el 7ajet :`)
      : T(' Voilà les nouveautés du moment :', ' هاذم آخر الحاجات:', ' Here\'s what\'s new:', ' Hedhom akher el 7ajet :');
    const extra = uid ? '' : T(' (Connecte-toi et je te ferai des propositions à ton goût.)', ' (ادخل لحسابك ونعطيك حاجات على ذوقك.)', ' (Log in and I\'ll tailor suggestions to your taste.)', ' (Odkhel l compte mte3ek w na3tik 7ajet 3la dhaw9ek.)');
    return { reply: hello(lang, name) + ' 😎' + why + extra + flavor(lang), listings: rows.slice(0, 6), links: [{ href: '/', label: T('Tout voir', 'شوف الكل', 'See all', 'Chouf el kol') }] };
  }

  // Par défaut : recherche en langage naturel, avec plans B si rien ne correspond.
  let f = parseQuery(text);
  // Suite de la conversation : « w fi Sousse ? », « a9al men 500 », « diesel ? », « ar5es » complètent la recherche d'avant.
  const cheaper = /(?<![\p{L}\d])(ar[5k]h?[ae]s|arkhes|a9al soum|moins cher|moins chere?s?|pas cher|le moins cher|cheaper|cheapest|ارخص|أرخص)(?![\p{L}\d])/iu.test(text);
  if (ctx.prev && !f.category && (!f.q || cheaper || String(text).trim().split(/\s+/).length <= 4)) {
    // Le contexte est la recherche d'avant : { t: sa phrase de départ, f: ses filtres }.
    let pc = null; try { pc = JSON.parse(ctx.prev); } catch { pc = { t: ctx.prev, f: parseQuery(ctx.prev) }; }
    const before = pc?.f && typeof pc.f === 'object' ? pc.f : {};
    const baseText = String(pc?.t || '').slice(0, 200);
    if (before.category || before.q) {
      const both = parseQuery(baseText + ' ' + text.replace(/(?<![\p{L}\d])(w|et|and|ou|walla|fi|f|à|a|in|ar[5k]h?[ae]s|moins cher|cheaper|ارخص|أرخص)(?![\p{L}\d])/giu, ' '));
      const g = { ...before, ...both, governorate: f.governorate || before.governorate, min: f.min ?? before.min, max: f.max ?? before.max, q: before.q };
      if (both.attrs && Object.keys(both.attrs).length) g.attrs = { ...(before.attrs || {}), ...both.attrs };
      if (cheaper) g.sort = 'price_asc';
      const changed = JSON.stringify([g.governorate, g.min, g.max, g.attrs, g.sort]) !== JSON.stringify([before.governorate, before.min, before.max, before.attrs, before.sort]);
      if (changed || cheaper) { f = g; ctx.followUp = true; ctx.searchBase = baseText; }
    }
  }
  ctx.searchFilters = f; if (!ctx.searchBase) ctx.searchBase = text;
  const empty = !f.q && !f.category && !f.governorate && !f.min && !f.max;
  if (empty) { const r = await learnRetry(); if (r) return r; }
  if (empty) ctx.intent = 'none';
  if (empty) return { filters: f, query: '', reply: T('Je n\'ai pas bien compris 🤔 ', 'ما فهمتكش مليح 🤔 ', 'I didn\'t quite get that 🤔 ', 'Ma fhemtekch mli7 🤔 ') + hint, listings: [] };
  let query = toQuery(f);
  let listings = await searchListings(Object.fromEntries(new URLSearchParams(query)), user);
  let reply = replyFor(f, lang, listings.length);
  // Phrase sans rien de reconnaissable (ni catégorie, ni ville, ni prix) et aucun résultat : sûrement hors sujet.
  if (!listings.length && !f.category && !f.governorate && !f.min && !f.max) {
    const r = await learnRetry(); if (r) return r;
    ctx.intent = 'none';
    return { filters: f, query: '', reply: T('Je n\'ai pas bien compris 😅 ', 'ما فهمتكش 😅 ', 'I didn\'t get that 😅 ', 'Ma fhemtekch 😅 ') + hint, listings: [], links: [] };
  }
  if (!listings.length && f.q && f.category) {
    const keep = [];
    for (const w of f.q.split(' ').slice(0, 6).filter((x) => !/^\d+$/.test(x))) if ((await searchListings(Object.fromEntries(new URLSearchParams(toQuery({ ...f, q: w }))), null)).length) keep.push(w);
    const g = { ...f, q: keep.join(' ') };
    const alt = await searchListings(Object.fromEntries(new URLSearchParams(toQuery(g))), user);
    if (alt.length) { f.q = g.q; query = toQuery(f); listings = alt; reply = replyFor(f, lang, alt.length); }
  }
  if (!listings.length && f.attrs && Object.keys(f.attrs).length) { // trop précis (année, km…) : on garde la sous-catégorie, on lâche les détails
    const g = { ...f, attrs: {} };
    const alt = await searchListings(Object.fromEntries(new URLSearchParams(toQuery(g))), user);
    if (alt.length) { reply = T(`Rien avec exactement ces caractéristiques, mais voilà ${alt.length} annonce${alt.length > 1 ? 's' : ''} proche${alt.length > 1 ? 's' : ''} 👇 Dis « crée une alerte » et je surveille pour toi !`, `ما لقيتش بالمواصفات هاذي بالضبط، أما هاذم ${alt.length} قراب 👇 قول «اعمل تنبيه» ونراقبلك!`, `Nothing with those exact specs, but here are ${alt.length} close ones 👇 Say "create an alert" and I'll watch for you!`, `Ma l9itech b el caractéristiques hedhom bel dhabt, ama hedhom ${alt.length} 9rab 👇 9oul « a3mel alerte » w nraqbelek !`); listings = alt; query = toQuery(g); }
  }
  if (!listings.length && (f.governorate || f.max || f.min)) {
    const g = { ...f, governorate: null, min: null, max: null };
    const alt = await searchListings(Object.fromEntries(new URLSearchParams(toQuery(g))), user);
    if (alt.length) { reply = T(`Rien d'exact, mais en élargissant (autre région ou autre prix) j'en ai ${alt.length} 👇 Dis « crée une alerte » pour la recherche exacte !`, `ما لقيتش بالضبط، أما كي وسّعت (ولاية ولا سوم آخر) لقيت ${alt.length} 👇 قول «اعمل تنبيه» للبحث متاعك!`, `Nothing exact, but widening the search (other region or price) I found ${alt.length} 👇 Say "create an alert" for the exact search!`, `Ma l9itech bel dhabt, ama ki wassa3t (wilaya walla soum ekher) l9it ${alt.length} 👇 9oul « a3mel alerte » lel recherche mte3ek !`); listings = alt; }
  }
  return { filters: f, query, reply: reply + (listings.length ? flavor(lang) : ''), listings: listings.slice(0, 6), links: [] };
}

api.post('/assistant', limiter(60, 5), wrap(async (req, res) => {
  const out = await rjabAnswer(str(req.body.text, 300), req.body.lang, req.user, str(req.body.pref, 4), { prev: str(req.body.context, 1500), prevMiss: str(req.body.prevMiss, 200) });
  res.json({ filters: {}, query: '', links: [], ...out });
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
  const text = `Salam, je suis intéressé(e) par ton annonce « ${r.title} » sur Swikna : ${process.env.PUBLIC_URL || ''}/annonce/${r.id}`;
  if (!r.phone) return res.sendStatus(404);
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
  const cat = isCategory(b.category) ? b.category : null, sub = cat && subList(cat, b.sub).length ? subList(cat, b.sub).join(',') : null;
  const a = await one(`INSERT INTO saved_searches(user_id, q, category, governorate, min_price, max_price, subcategory, filters) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [req.user.id, str(b.q, 100), cat, isGovernorate(b.governorate) ? b.governorate : null,
      Number(b.min) > 0 ? Math.round(Number(b.min)) : null, Number(b.max) > 0 ? Math.round(Number(b.max)) : null, sub, JSON.stringify({ ...(sub ? pickFilters(cat, sub, b) : {}), ...(pickConditions(b.condition).length ? { condition: pickConditions(b.condition).join(',') } : {}) })]);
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
    if (a.filters?.condition && !String(a.filters.condition).split(',').includes(l.condition)) continue;
    if (a.subcategory && (!a.subcategory.split(',').includes(l.subcategory) || !matchFilters(l.category, a.subcategory, a.filters || {}, l.attrs || {}))) continue;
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
      (SELECT CASE WHEN deleted_at IS NULL THEN body ELSE '🚫' END FROM messages m WHERE m.conversation_id=c.id ORDER BY id DESC LIMIT 1) AS last_body,
      (SELECT count(*)::int FROM messages m WHERE m.conversation_id=c.id AND m.sender_id<>$1 AND m.read_at IS NULL) AS unread
    FROM conversations c JOIN listings l ON l.id=c.listing_id JOIN users s ON s.id=c.seller_id JOIN users b ON b.id=c.buyer_id
    WHERE ((c.buyer_id=$1 AND NOT c.hidden_buyer) OR (c.seller_id=$1 AND NOT c.hidden_seller)) AND EXISTS(SELECT 1 FROM messages m WHERE m.conversation_id=c.id)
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

// Anti-arnaque : messages qui ressemblent aux escroqueries courantes (avance, code reçu par SMS, virement à l'étranger, lien…).
const RISKY = /\b(avance|acompte|arr?h?ou?bou?n|3arbou?n|3rbou?n|payer? (avant|d'abord|en avance)|paiement (avant|d'avance|anticipe)|khal+e?s 9bal|ab3ath (el|l) ?flous|b3athli (el|l) ?flous|western|moneygram|ria money|mandat (minute|cash)|carte (bancaire|bleue)|numero de (ta |la )?carte|cvv|code (de )?(confirmation|verification|validation|sms|recu)|a3tini (el|l) ?code|ab3athli (el|l) ?code|douane|frais de (livraison|transport|dossier) (a|à) payer|transfert d'argent|send (me )?(the )?code|pay (first|in advance)|wire transfer)\b|https?:\/\/|www\.|عربون|ابعثلي الكود|خلّص قبل|خلص قبل/i;
const isRisky = (b) => RISKY.test(String(b).normalize('NFD').replace(/[\u0300-\u036f]/g, ''));

api.get('/conversations/:id', requireUser, wrap(async (req, res) => {
  const c = await myConversation(req);
  if (!c) return res.sendStatus(404);
  const after = Number(req.query.after) || 0;
  const msgs = await many(`SELECT id, body, created_at, sender_id=$2 AS mine, deleted_at IS NOT NULL AS deleted FROM messages WHERE conversation_id=$1 AND id>$3 ORDER BY id LIMIT 200`, [c.id, req.user.id, after]);
  for (const m of msgs) if (!m.mine && !m.deleted && isRisky(m.body)) m.risky = true;
  await q('UPDATE messages SET read_at=now() WHERE conversation_id=$1 AND sender_id<>$2 AND read_at IS NULL', [c.id, req.user.id]);
  // L'acheteur peut noter le vendeur une fois qu'ils se sont vraiment écrit (chacun au moins un message).
  let canReview = false;
  if (!after && c.buyer_id === req.user.id) {
    const r = await one(`SELECT bool_or(sender_id=c.buyer_id) b, bool_or(sender_id=c.seller_id) s,
      EXISTS (SELECT 1 FROM reviews WHERE listing_id=$2 AND reviewer_id=$3) done FROM messages, conversations c WHERE c.id=$1 AND conversation_id=c.id`, [c.id, c.listing_id, req.user.id]);
    canReview = Boolean(r?.b && r?.s && !r.done);
  }
  res.json({ conversation: { id: c.id, listingId: c.listing_id, title: c.title, price: c.price, otherName: c.other_name, canReview }, messages: msgs });
}));

api.post('/conversations/:id/messages', requireUser, limiter(60, 5), wrap(async (req, res) => {
  const c = await myConversation(req);
  if (!c) return res.sendStatus(404);
  const body = str(req.body.body, 2000);
  if (!body) return bad(res, 'empty');
  if (rude(res, body)) return;
  const m = await one('INSERT INTO messages(conversation_id, sender_id, body) VALUES ($1,$2,$3) RETURNING id, body, created_at, true AS mine', [c.id, req.user.id, body]);
  await q('UPDATE conversations SET last_at=now(), hidden_buyer=FALSE, hidden_seller=FALSE WHERE id=$1', [c.id]);
  const other = c.buyer_id === req.user.id ? c.seller_id : c.buyer_id;
  notifyUser(other, { title: `${req.user.display_name} · ${c.title}`, body: body.slice(0, 120), url: `/c/${c.id}`, tag: `conv-${c.id}` }).catch(() => {});
  res.json({ message: m });
}));

// Effacer un de ses messages : le texte est supprimé pour de bon, les deux voient « Message supprimé ».
api.delete('/conversations/:id/messages/:mid', requireUser, wrap(async (req, res) => {
  const c = await myConversation(req);
  if (!c) return res.sendStatus(404);
  const m = await one(`UPDATE messages SET body='', deleted_at=now() WHERE id=$1 AND conversation_id=$2 AND sender_id=$3 RETURNING id`, [Number(req.params.mid) || 0, c.id, req.user.id]);
  if (!m) return res.sendStatus(404);
  res.json({ ok: true });
}));
// Supprimer une conversation de sa liste. Quand les deux l'ont supprimée, elle est effacée pour de bon.
api.delete('/conversations/:id', requireUser, wrap(async (req, res) => {
  const c = await myConversation(req);
  if (!c) return res.sendStatus(404);
  await q(`UPDATE conversations SET ${c.buyer_id === req.user.id ? 'hidden_buyer' : 'hidden_seller'}=TRUE WHERE id=$1`, [c.id]);
  await q('UPDATE messages SET read_at=now() WHERE conversation_id=$1 AND sender_id<>$2 AND read_at IS NULL', [c.id, req.user.id]);
  await q('DELETE FROM conversations WHERE id=$1 AND hidden_buyer AND hidden_seller', [c.id]);
  res.json({ ok: true });
}));

// ---------- Avis ----------
api.post('/conversations/:id/review', requireUser, limiter(20, 60), wrap(async (req, res) => {
  const c = await myConversation(req);
  if (!c || c.buyer_id !== req.user.id) return res.sendStatus(404);
  const rating = Number(req.body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return bad(res, 'bad_rating');
  const r = await one(`SELECT bool_or(sender_id=$2) b, bool_or(sender_id=$3) s FROM messages WHERE conversation_id=$1`, [c.id, c.buyer_id, c.seller_id]);
  if (!r?.b || !r?.s) return bad(res, 'no_exchange');
  const ins = await one(`INSERT INTO reviews(listing_id, reviewer_id, seller_id, rating, comment) VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (listing_id, reviewer_id) DO NOTHING RETURNING id`, [c.listing_id, req.user.id, c.seller_id, rating, str(req.body.comment, 300) || null]);
  if (!ins) return bad(res, 'already');
  res.json({ ok: true });
}));
api.get('/users/:id/reviews', wrap(async (req, res) => {
  const rows = await many(`SELECT r.rating, r.comment, r.created_at, split_part(coalesce(u.display_name, '?'), ' ', 1) AS name FROM reviews r
    JOIN users u ON u.id=r.reviewer_id WHERE r.seller_id=$1 ORDER BY r.created_at DESC LIMIT 20`, [Number(req.params.id) || 0]);
  res.json({ reviews: rows });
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

// Admin : ce que Rjab n'a pas compris, et ce qu'on lui apprend.
api.get('/admin/rjab', requireUser, requireAdmin, wrap(async (_req, res) => {
  const misses = await many(`SELECT min(id)::int id, lower(text) text, count(*)::int n, max(created_at) last FROM rjab_misses WHERE NOT handled
    GROUP BY lower(text) ORDER BY count(*) DESC, max(created_at) DESC LIMIT 60`);
  const learned = await many(`SELECT id::int, kind, text, value, source, created_at FROM rjab_learned ORDER BY id DESC LIMIT 200`);
  res.json({ misses, learned, intents: TEACHABLE });
}));
api.post('/admin/rjab/teach', requireUser, requireAdmin, wrap(async (req, res) => {
  const kind = req.body.kind === 'word' ? 'word' : 'intent';
  const text = str(req.body.text, 200).trim(), value = str(req.body.value, 60).trim();
  if (!text || !value || (kind === 'intent' && !TEACHABLE.includes(value)) || (kind === 'word' && /\s/.test(text))) return bad(res, 'bad_teach');
  await q(`INSERT INTO rjab_learned(kind, text, value) VALUES ($1,$2,$3)`, [kind, text, value]);
  await q(`UPDATE rjab_misses SET handled=true WHERE lower(text)=lower($1)`, [req.body.miss || text]);
  await loadLearned();
  res.json({ ok: true });
}));
api.post('/admin/rjab/ignore', requireUser, requireAdmin, wrap(async (req, res) => {
  await q(`UPDATE rjab_misses SET handled=true WHERE lower(text)=lower($1)`, [str(req.body.text, 200)]);
  res.json({ ok: true });
}));
api.delete('/admin/rjab/learned/:id', requireUser, requireAdmin, wrap(async (req, res) => {
  await q(`DELETE FROM rjab_learned WHERE id=$1`, [Number(req.params.id) || 0]);
  await loadLearned();
  res.json({ ok: true });
}));

// ---------- Administration (réservée aux comptes admin ; chaque action est journalisée) ----------
const alog = (req, action, type, id, details) => q('INSERT INTO admin_log(admin_id, action, target_type, target_id, details) VALUES ($1,$2,$3,$4,$5)',
  [req.user.id, action, type, id ?? null, details ? String(details).slice(0, 500) : null]);

api.get('/admin/stats', requireUser, requireAdmin, wrap(async (_req, res) => {
  const s = await one(`SELECT
    (SELECT count(*)::int FROM users) users,
    (SELECT count(*)::int FROM users WHERE created_at > now() - interval '7 days') users7,
    (SELECT count(*)::int FROM users WHERE created_at > now() - interval '1 day') users1,
    (SELECT count(DISTINCT user_id)::int FROM sessions WHERE created_at > now() - interval '7 days') active7,
    (SELECT count(*)::int FROM listings WHERE status='active') listings,
    (SELECT count(*)::int FROM listings WHERE created_at > now() - interval '7 days' AND status<>'deleted') listings7,
    (SELECT count(*)::int FROM messages WHERE created_at > now() - interval '7 days') messages7,
    (SELECT count(*)::int FROM reports WHERE status='open') reports,
    (SELECT count(*)::int FROM users WHERE banned OR suspended_until > now()) blocked`);
  const days = await many(`SELECT to_char(g.day, 'DD/MM') d,
      (SELECT count(*)::int FROM users WHERE created_at::date = g.day::date) u,
      (SELECT count(*)::int FROM listings WHERE created_at::date = g.day::date) l
    FROM generate_series(current_date - 13, current_date, interval '1 day') g(day) ORDER BY g.day`);
  res.json({ stats: s, days });
}));

const USER_COLS = `u.id, u.display_name, u.email, u.phone, u.governorate, u.role, u.banned, u.verified, u.suspended_until, u.mod_note, u.created_at,
  (SELECT count(*)::int FROM listings l WHERE l.user_id=u.id AND l.status<>'deleted') listings,
  (SELECT count(*)::int FROM reports r JOIN listings l ON l.id=r.listing_id WHERE l.user_id=u.id) reports,
  (SELECT max(created_at) FROM sessions s WHERE s.user_id=u.id) last_login`;

api.get('/admin/users', requireUser, requireAdmin, wrap(async (req, res) => {
  const qs = str(req.query.q, 80);
  const f = String(req.query.f || 'all');
  const where = [], args = [];
  if (qs) { args.push(`%${qs.toLowerCase()}%`); const n = Number(qs.replace(/^#/, '')); args.push(Number.isSafeInteger(n) ? n : 0);
    where.push(`(lower(coalesce(u.display_name,'')) LIKE $1 OR lower(coalesce(u.email,'')) LIKE $1 OR coalesce(u.phone,'') LIKE $1 OR u.id=$2)`); }
  if (f === 'blocked') where.push('(u.banned OR u.suspended_until > now())');
  if (f === 'verified') where.push('u.verified');
  if (f === 'admin') where.push(`u.role='admin'`);
  if (f === 'reported') where.push(`EXISTS (SELECT 1 FROM reports r JOIN listings l ON l.id=r.listing_id WHERE l.user_id=u.id)`);
  const page = Math.max(0, Number(req.query.page) || 0);
  const rows = await many(`SELECT ${USER_COLS} FROM users u ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY u.created_at DESC LIMIT 51 OFFSET ${page * 50}`, args);
  res.json({ users: rows.slice(0, 50), more: rows.length > 50 });
}));

api.get('/admin/users/:id', requireUser, requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const user = await one(`SELECT ${USER_COLS}, (SELECT display_name FROM users i WHERE i.id=u.invited_by) invited_by_name FROM users u WHERE u.id=$1`, [id]);
  if (!user) return res.sendStatus(404);
  const [listings, reports, log] = await Promise.all([
    many(`SELECT id, title, price, status, views, created_at FROM listings WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100`, [id]),
    many(`SELECT r.id, r.reason, r.status, r.created_at, l.id listing_id, l.title FROM reports r JOIN listings l ON l.id=r.listing_id WHERE l.user_id=$1 ORDER BY r.created_at DESC LIMIT 50`, [id]),
    many(`SELECT g.action, g.details, g.created_at, a.display_name admin FROM admin_log g LEFT JOIN users a ON a.id=g.admin_id WHERE g.target_type='user' AND g.target_id=$1 ORDER BY g.created_at DESC LIMIT 30`, [id]),
  ]);
  res.json({ user, listings, reports, log });
}));

api.post('/admin/users/:id', requireUser, requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const { action } = req.body;
  const reason = str(req.body.reason, 300);
  const u = await one('SELECT id, role FROM users WHERE id=$1', [id]);
  if (!u) return res.sendStatus(404);
  if (['ban', 'suspend'].includes(action) && (u.id === req.user.id || u.role === 'admin')) return bad(res, 'not_on_admin');
  if (action === 'ban') {
    await q('UPDATE users SET banned=TRUE, mod_note=$2 WHERE id=$1', [id, reason]);
    await q(`UPDATE listings SET status='suspended' WHERE user_id=$1 AND status='active'`, [id]);
    await q('DELETE FROM sessions WHERE user_id=$1', [id]);
  } else if (action === 'unban') {
    await q('UPDATE users SET banned=FALSE, suspended_until=NULL WHERE id=$1', [id]);
    await q(`UPDATE listings SET status='active' WHERE user_id=$1 AND status='suspended'`, [id]);
  } else if (action === 'suspend') {
    const days = Math.min(365, Math.max(1, Number(req.body.days) || 7));
    await q(`UPDATE users SET suspended_until=now() + make_interval(days => $2), mod_note=$3 WHERE id=$1`, [id, days, reason]);
    await q('DELETE FROM sessions WHERE user_id=$1', [id]);
  } else if (action === 'verify' || action === 'unverify') {
    await q('UPDATE users SET verified=$2 WHERE id=$1', [id, action === 'verify']);
  } else return bad(res, 'bad_action');
  await alog(req, action, 'user', id, [action === 'suspend' ? `${Math.min(365, Math.max(1, Number(req.body.days) || 7))} j` : '', reason].filter(Boolean).join(' · '));
  res.json({ ok: true });
}));

api.get('/admin/reports', requireUser, requireAdmin, wrap(async (_req, res) => {
  res.json({ reports: await many(`SELECT r.id, r.reason, r.created_at, l.id AS listing_id, l.title, l.status, l.user_id, u.display_name AS seller_name,
      (SELECT count(*)::int FROM reports x WHERE x.listing_id=l.id AND x.status='open') n
    FROM reports r JOIN listings l ON l.id=r.listing_id JOIN users u ON u.id=l.user_id WHERE r.status='open' ORDER BY r.created_at DESC LIMIT 200`) });
}));
api.get('/admin/listings', requireUser, requireAdmin, wrap(async (req, res) => {
  const qs = str(req.query.q, 80).toLowerCase();
  const st = ['active', 'fix', 'hidden', 'deleted', 'sold', 'suspended'].includes(req.query.st) ? req.query.st : null;
  const args = [], where = [];
  if (st) { args.push(st); where.push(`l.status=$${args.length}`); } else where.push(`l.status<>'deleted'`);
  if (qs) { args.push(`%${qs}%`); const n = Number(qs.replace(/^#/, '')); args.push(Number.isSafeInteger(n) ? n : 0);
    where.push(`(lower(l.title || ' ' || l.description) LIKE $${args.length - 1} OR l.id=$${args.length})`); }
  res.json({ listings: await many(`SELECT l.id, l.title, l.price, l.status, l.mod_note, l.category, l.views, l.created_at, l.user_id, u.display_name seller_name,
      length(l.description) desc_len, (SELECT count(*)::int FROM photos p WHERE p.listing_id=l.id) np,
      (SELECT id FROM photos p WHERE p.listing_id=l.id ORDER BY position LIMIT 1) photo,
      (SELECT count(*)::int FROM reports r WHERE r.listing_id=l.id AND r.status='open') reports
    FROM listings l JOIN users u ON u.id=l.user_id WHERE ${where.join(' AND ')} ORDER BY l.created_at DESC LIMIT 100`, args) });
}));
api.post('/admin/listings/:id', requireUser, requireAdmin, wrap(async (req, res) => {
  const action = req.body.action;
  const STATUS = { hide: 'hidden', restore: 'active', delete: 'deleted', fix: 'fix' };
  if (!STATUS[action] && action !== 'dismiss') return bad(res, 'bad_action');
  const id = Number(req.params.id) || 0;
  const reason = str(req.body.reason, 500);
  if (action === 'fix' && reason.length < 5) return bad(res, 'reason_needed');
  const l = await one(`SELECT l.id, l.title, l.user_id, u.email, u.lang FROM listings l JOIN users u ON u.id=l.user_id WHERE l.id=$1`, [id]);
  if (!l) return res.sendStatus(404);
  if (STATUS[action]) await q(`UPDATE listings SET status=$2, mod_note=$3, deleted_at=CASE WHEN $2='deleted' THEN now() END WHERE id=$1`, [id, STATUS[action], action === 'restore' ? null : reason || null]);
  await q(`UPDATE reports SET status='done' WHERE listing_id=$1 AND status='open'`, [id]);
  await alog(req, action, 'listing', id, reason);
  // On prévient le vendeur (notification + e-mail) quand on touche à son annonce.
  const MSG = {
    fix: [`Ton annonce « ${l.title} » est à corriger`, `L'équipe Swikna te demande une petite correction : ${reason}\nTon annonce est en pause. Corrige-la ici, elle reviendra en ligne tout de suite :`],
    hide: [`Ton annonce « ${l.title} » a été masquée`, `Elle ne respecte pas les règles de Swikna${reason ? ' : ' + reason : '.'}\nTu peux répondre à ce message si tu penses que c'est une erreur.`],
    delete: [`Ton annonce « ${l.title} » a été retirée`, `Elle ne respecte pas les règles de Swikna${reason ? ' : ' + reason : '.'}`],
  }[action];
  if (MSG) {
    const url = action === 'fix' ? `/sell?edit=${id}` : '/me';
    notifyUser(l.user_id, { title: MSG[0], body: reason || MSG[1].split('\n')[0], url, tag: `mod-${id}` }).catch(() => {});
    if (l.email && process.env.NODE_ENV !== 'test') sendMail(l.email, `Swikna : ${MSG[0]}`, `Ahla,\n\n${MSG[1]}${action === 'fix' ? `\n${process.env.PUBLIC_URL || 'https://soukna-h19h.onrender.com'}${url}` : ''}\n\nL'équipe Swikna`).catch(() => {});
  }
  res.json({ ok: true });
}));
api.get('/admin/words', requireUser, requireAdmin, wrap(async (_req, res) => res.json({ words: customWords() })));
api.post('/admin/words', requireUser, requireAdmin, wrap(async (req, res) => {
  const w = str(req.body.word, 40).toLowerCase();
  if (w.length < 2) return bad(res, 'bad_word');
  if (req.body.remove) await delBadWord(w); else await addBadWord(w);
  await alog(req, req.body.remove ? 'word_del' : 'word_add', 'word', null, w);
  res.json({ words: customWords() });
}));
// Dernières photos publiées, pour un coup d'œil rapide (modération des images sans IA payante).
api.get('/admin/photos', requireUser, requireAdmin, wrap(async (req, res) => {
  const before = Number(req.query.before) || 0;
  res.json({ photos: await many(`SELECT p.id, p.listing_id, l.title, l.status FROM photos p JOIN listings l ON l.id=p.listing_id
    WHERE l.status IN ('active','fix','hidden') ${before ? 'AND p.id < $1' : 'AND $1=0'} ORDER BY p.id DESC LIMIT 60`, [before]) });
}));
api.get('/admin/log', requireUser, requireAdmin, wrap(async (_req, res) => {
  res.json({ log: await many(`SELECT g.id, g.action, g.target_type, g.target_id, g.details, g.created_at, a.display_name admin,
      CASE WHEN g.target_type='user' THEN (SELECT coalesce(display_name, '#' || id) FROM users WHERE id=g.target_id)
           WHEN g.target_type='listing' THEN (SELECT title FROM listings WHERE id=g.target_id) END target
    FROM admin_log g LEFT JOIN users a ON a.id=g.admin_id ORDER BY g.created_at DESC LIMIT 100`) });
}));
