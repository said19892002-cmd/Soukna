import express from 'express';
import crypto from 'node:crypto';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import { q, one, many } from './db.js';
import { CATEGORIES, GOVERNORATES, isCategory, isGovernorate } from './catalog.js';
import { expandQuery, stripEdge } from './search.js';
import { SPECS, FASHION_BRANDS } from './specs.js';
import { SUBCATEGORIES, MODELS, subOf, subList, cleanAttrs, attrFilters, pickFilters, matchFilters, attrSort } from './taxonomy.js';
import { guessAttrs } from './backfill.js';
import { sendSms } from './sms.js';
import { sendMail, normalizeEmail } from './mail.js';
import { processPhoto } from './images.js';
import sharp from 'sharp';
import { notifyUser, pushKey } from './push.js';
import { parseQuery, replyFor, chooseLang, detectLangInfo, brainBase, wordLang, LEARNED_SYN } from './assistant.js';
import { CORPUS } from './rjab-corpus.js';
import { say, allReplies, setReply, LANGS, LANG_NAMES, placeholders, REPLIES } from './rjab-replies.js';
import { helpList } from './help.js';
import { r2On, putPhoto, getPhoto, dropPhotoFiles } from './storage.js';
import { guessIntent, logMiss, loadLearned, TEACHABLE, matchFaq, learnFromRephrase } from './rjab-learn.js';
import { smallTalk, hello, flavor, insult } from './rjab-voice.js';
import { Convo, hash } from './rjab-memory.js';
import { genderize, paceCalls } from './rjab-gender.js';
import { aiFallback, aiStatus, loadAiMemory, setGroqEnabled, startBatch, batchState, pendingMisses, BATCH_MAX, recordVote, voteStats, keepAnswer, adminAnswer, fixAnswer, applyFixes, listFixes, addFix, delFix } from './rjab-groq.js';
import { findBadWord, addBadWord, delBadWord, customWords, addGoodWord, delGoodWord, goodWords } from './profanity.js';
import { waConfigured, startCheck } from './whatsapp.js';
import { normalizePhone, normalizeMobile, hashCode, createSession, destroySession, requireUser, requireAdmin } from './auth.js';
import { getTotp, startTotpSetup, confirmTotpSetup, checkTotpCode, resetTotp, openTotpSession, totpSessionValid, closeTotpSession, otpauthUrl } from './totp.js';
import { bureauState, runBureau, readDay, decideDraft, editDraft, setBureauEnabled, PERSONAS, suggestMissions, runMission, draftCommentReplies } from './bureau.js';
import { metaStatus, publishToFacebook, replyToComment, publishToInstagram, metaHistory, metaConfiguredAsync, metaInstaReadyAsync, metaAppConfigured, metaOauthStartUrl, metaOauthFinish, clearConnection, metaRedirectUri } from './meta.js';
import { detect as repostDetect, buildMessage as repostMsg, buildDescription as repostDesc, REPOST_LANGS, LANG_NAMES as REPOST_LANG_NAMES } from './reposts.js';
import { scrapeFacebook, downloadImage, normalizeUrl as normalizeFbUrl } from './fb-scrape.js';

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
// Détection auto à partir d'un texte libre (version/motorisation) : renvoie fuel/gearbox/trim/engineLabel.
// Exemple : POST /api/detect-version { text: "1.6 HDi 92 ch Allure", brand: "peugeot", model: "208" }
api.post('/detect-version', async (req, res) => {
  const { detectFromVersion, detectBrandModel } = await import('./attrs-nlp.js');
  const text = str(req.body?.text, 200);
  const brand = str(req.body?.brand, 40) || undefined;
  const model = str(req.body?.model, 60) || undefined;
  const category = str(req.body?.category, 20) || 'cars';
  if (!text) return res.json({});
  const detected = detectFromVersion(text, { brand, model, category });
  const bm = (!brand || !model) ? detectBrandModel(text, category) : {};
  res.json({ ...bm, ...detected });
});
api.get('/faq', (req, res) => res.json({ items: helpList(String(req.query.lang || 'fr')) }));
api.get('/meta', (_req, res) => res.json({ categories: CATEGORIES, subcategories: SUBCATEGORIES, models: MODELS, governorates: GOVERNORATES, demoCodes: process.env.DEMO_SHOW_CODE === 'true', smsLogin: smsOn(), waVerify: waConfigured() }));
// Connexion par SMS désactivée tant que LOGIN_SMS n'est pas à true (bêta : e-mail seulement, gratuit).
const smsOn = () => process.env.LOGIN_SMS === 'true' || process.env.NODE_ENV === 'test';

// ---------- Connexion par SMS ----------
// Identifiant de connexion : une adresse e-mail (gratuit) ou un numéro de téléphone (SMS).
function loginId(b) {
  if (b.email !== undefined) { const e = normalizeEmail(b.email); return e ? { kind: 'email', id: e } : null; }
  const p = normalizePhone(b.phone, b.country); return p ? { kind: 'phone', id: p } : null;
}
const userByLogin = (li) => one(`SELECT * FROM users WHERE ${li.kind === 'email' ? 'lower(email)' : 'phone'}=$1`, [li.id]);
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
  // Un seul formulaire : si l'adresse a déjà un compte, le code sert à se connecter ; sinon, à créer le compte.
  const exists = !!(await userByLogin(li));
  res.json({ ok: true, exists, ...(process.env.DEMO_SHOW_CODE === 'true' ? { demoCode: code } : {}) });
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
  let user = await userByLogin(li);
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

// Vérifier son numéro par WhatsApp : lien wa.me avec un code (voir src/whatsapp.js).
api.post('/me/phone/whatsapp', requireUser, limiter(10, 3600), wrap(async (req, res) => {
  if (!waConfigured()) return res.status(503).json({ error: 'wa_off' });
  res.json(await startCheck(req.user.id, req.user.lang));
}));

api.post('/auth/logout', wrap(async (req, res) => { await destroySession(req, res); res.json({ ok: true }); }));

// Profil complet : obligatoire pour publier ou écrire un message.
// Obligatoire : e-mail (ou téléphone de connexion), prénom, nom, wilaya. Le reste (numéro, adresse…) est facultatif.
export const profileComplete = (u) => !!(u && u.first_name && u.last_name && u.governorate && u.display_name);
const publicMe = (u) => u && ({
  id: u.id, displayName: u.display_name, firstName: u.first_name || '', lastName: u.last_name || '', address: u.address || '', phone: u.phone || '',
  phoneLocked: !!(u.phone && !u.email), profileComplete: profileComplete(u), isNew: !u.first_name && Date.now() - new Date(u.created_at) < 864e5, governorate: u.governorate, lang: u.lang, gender: u.gender || '',
  personalize: u.personalize, notify: u.notify, whatsapp: u.whatsapp, role: u.role, phoneEnd: u.phone ? u.phone.slice(-2) : null, email: u.email ? u.email.replace(/^(.).*?@/, '$1•••@') : null, hasPhone: !!u.phone, phoneVerified: !!(u.phone && u.phone_verified_at),
});

api.get('/me', (req, res) => res.json({ user: publicMe(req.user) }));

api.patch('/me', requireUser, wrap(async (req, res) => {
  const b = req.body;
  let name = b.displayName !== undefined ? str(b.displayName, 40) : req.user.display_name;
  if (b.displayName !== undefined && name.length < 2) return bad(res, 'bad_name');
  // Inscription : prénom, nom, adresse (libre), téléphone mobile tunisien.
  const first = b.firstName !== undefined ? str(b.firstName, 40).replace(/\s+/g, ' ') : req.user.first_name;
  const last = b.lastName !== undefined ? str(b.lastName, 40).replace(/\s+/g, ' ') : req.user.last_name;
  const address = b.address !== undefined ? str(b.address, 200) : req.user.address;
  for (const v of [b.displayName !== undefined && name, b.firstName !== undefined && first, b.lastName !== undefined && last, b.address !== undefined && address]) if (v && rude(res, v)) return;
  if (b.firstName !== undefined && !/^[\p{L}][\p{L}' -]{1,39}$/u.test(first)) return bad(res, 'bad_first_name');
  if (b.lastName !== undefined && !/^[\p{L}][\p{L}' -]{1,39}$/u.test(last)) return bad(res, 'bad_last_name');
  // En public : « Prénom N. » seulement.
  if (b.firstName !== undefined || b.lastName !== undefined) if (first && last) name = `${first} ${last[0].toUpperCase()}.`;
  let phone = req.user.phone;
  if (b.phone !== undefined && !(req.user.phone && !req.user.email)) { // connexion par SMS : le numéro est l'identifiant, on n'y touche pas
    if (!String(b.phone || '').trim()) phone = null; // numéro facultatif
    else {
      const p = normalizeMobile(b.phone);
      if (p.error) return bad(res, p.error);
      if (p.phone !== req.user.phone && await one('SELECT 1 FROM users WHERE phone=$1 AND id<>$2', [p.phone, req.user.id])) return bad(res, 'phone_taken');
      phone = p.phone;
    }
  }
  const gov = b.governorate !== undefined ? (isGovernorate(b.governorate) ? b.governorate : null) : req.user.governorate;
  const lang = ['fr', 'ar', 'en'].includes(b.lang) ? b.lang : req.user.lang;
  const gender = b.gender !== undefined ? (['M', 'F'].includes(b.gender) ? b.gender : null) : req.user.gender || null;
  const personalize = typeof b.personalize === 'boolean' ? b.personalize : req.user.personalize;
  const notify = typeof b.notify === 'boolean' ? b.notify : req.user.notify;
  const whatsapp = (typeof b.whatsapp === 'boolean' ? b.whatsapp : req.user.whatsapp) && !!phone; // WhatsApp seulement avec un numéro
  // Désactiver la personnalisation efface immédiatement l'historique utilisé pour le feed.
  if (!personalize) await q('DELETE FROM interest_events WHERE user_id=$1', [req.user.id]);
  // Nouveau numéro : il n'est plus vérifié.
  const u = await one(`UPDATE users SET display_name=$2, governorate=$3, lang=$4, personalize=$5, notify=$6, whatsapp=$7, first_name=$8, last_name=$9, address=$10, phone=$11, gender=$12,
    phone_verified_at=CASE WHEN phone IS NOT DISTINCT FROM $11 THEN phone_verified_at END WHERE id=$1 RETURNING *`,
    [req.user.id, name, gov, lang, personalize, notify, whatsapp, first || null, last || null, address || null, phone, gender]);
  // Plus de numéro : on ne l'affiche plus sur aucune annonce.
  if (!u.phone) await q('UPDATE listings SET show_phone=false WHERE user_id=$1', [u.id]);
  res.json({ user: publicMe(u) });
}));

// Droit d'accès (loi 2004-63) : l'utilisateur télécharge ses données.
api.get('/me/export', requireUser, wrap(async (req, res) => {
  const id = req.user.id;
  const data = {
    compte: { ...publicMe(req.user), phone: req.user.phone, email: req.user.email, prenom: req.user.first_name, nom: req.user.last_name, adresse: req.user.address, createdAt: req.user.created_at },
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
  l.negotiable, l.exchange, l.delivery, l.is_gift, l.condition, u.whatsapp AS seller_whatsapp, (l.show_phone AND u.phone IS NOT NULL) AS show_phone, l.expires_at,
  l.created_at, l.user_id, l.user_id AS seller_id, u.display_name AS seller_name, u.created_at AS seller_since, u.verified AS seller_verified,
  (SELECT count(*)::int FROM listings x WHERE x.user_id=l.user_id AND x.status='active') AS seller_count,
  (SELECT round(avg(rating)::numeric, 1)::float FROM reviews r WHERE r.seller_id=l.user_id) AS seller_rating,
  (SELECT count(*)::int FROM reviews r WHERE r.seller_id=l.user_id) AS seller_reviews,
  COALESCE((SELECT json_agg(p.id ORDER BY p.position) FROM photos p WHERE p.listing_id=l.id), '[]') AS photos`;
const favCol = (uid) => uid ? `, EXISTS(SELECT 1 FROM favorites f WHERE f.listing_id=l.id AND f.user_id=${Number(uid)}) AS is_fav,
  EXISTS(SELECT 1 FROM follows fo WHERE fo.seller_id=l.user_id AND fo.follower_id=${Number(uid)}) AS is_following` : ', false AS is_fav, false AS is_following';

function validListing(b) {
  const title = str(b.title, 80), description = str(b.description, 3000), city = str(b.city, 60);
  const isGift = b.isGift === true || b.is_gift === true;
  // Don gratuit : pas de prix, pas de négociation (l'objet est offert tel quel).
  const price = isGift ? null : (b.price === '' || b.price == null ? null : Number(b.price));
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
    negotiable: !isGift && b.negotiable === true, exchange: b.exchange === true, delivery: b.delivery === true, isGift,
    showPhone: b.showPhone === true || b.show_phone === true };
}

async function attachPhotos(userId, listingId, ids) {
  const list = (Array.isArray(ids) ? ids : []).map(Number).filter(Number.isSafeInteger).slice(0, 8);
  await q('UPDATE photos SET listing_id=NULL WHERE listing_id=$1 AND user_id=$2 AND NOT (id = ANY($3))', [listingId, userId, list]);
  for (const [i, pid] of list.entries()) {
    await q('UPDATE photos SET listing_id=$1, position=$2 WHERE id=$3 AND user_id=$4', [listingId, i, pid, userId]);
  }
}

api.post('/listings', requireUser, limiter(20, 60), wrap(async (req, res) => {
  if (!profileComplete(req.user)) return bad(res, 'profile_needed');
  const v = validListing(req.body);
  if (v.error) return bad(res, v.error);
  if (rude(res, v.title, v.description, v.city)) return;
  if (!Array.isArray(req.body.photos) || req.body.photos.length === 0) return bad(res, 'photo_needed');
  if (v.description.length < 20) return bad(res, 'desc_short');
  const l = await one(`INSERT INTO listings(user_id,title,description,price,category,governorate,city,condition,negotiable,exchange,delivery,subcategory,attrs,show_phone,is_gift)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
    [req.user.id, v.title, v.description, v.price, v.category, v.governorate, v.city, v.condition, v.negotiable, v.exchange, v.delivery, v.subcategory, JSON.stringify(v.attrs), v.showPhone && !!req.user.phone, v.isGift]);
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
  // Annonce expirée (ou bientôt) : le vendeur la prolonge de 60 jours en un clic.
  if (req.body.extend === true) {
    if (!['active', 'expired'].includes(l.status)) return res.status(403).json({ error: 'moderated' });
    await q(`UPDATE listings SET status='active', expires_at=now()+interval '60 days', expiry_warned=false WHERE id=$1`, [l.id]);
    return res.json({ ok: true, status: 'active' });
  }
  // Afficher ou cacher son numéro sur cette annonce.
  if (typeof req.body.showPhone === 'boolean' && Object.keys(req.body).length === 1) {
    await q('UPDATE listings SET show_phone=$2 WHERE id=$1', [l.id, req.body.showPhone && !!req.user.phone]);
    return res.json({ ok: true });
  }
  if (req.body.status) {
    if (!['active', 'sold'].includes(req.body.status)) return bad(res, 'bad_status');
    if (l.status === 'expired') return res.status(403).json({ error: 'expired' });
    if (l.status === 'hidden' || l.status === 'fix') return res.status(403).json({ error: 'moderated' });
    await q('UPDATE listings SET status=$2 WHERE id=$1', [l.id, req.body.status]);
    return res.json({ ok: true });
  }
  const v = validListing({ ...l, ...req.body });
  if (v.error) return bad(res, v.error);
  if (rude(res, v.title, v.description, v.city)) return;
  const showPhone = (req.body.showPhone !== undefined || req.body.show_phone !== undefined ? v.showPhone : l.show_phone) && !!req.user.phone;
  await q(`UPDATE listings SET title=$2,description=$3,price=$4,category=$5,governorate=$6,city=$7,condition=$8,negotiable=$9,exchange=$10,delivery=$11,subcategory=$12,attrs=$13,show_phone=$14,is_gift=$15 WHERE id=$1`,
    [l.id, v.title, v.description, v.price, v.category, v.governorate, v.city, v.condition, v.negotiable, v.exchange, v.delivery, v.subcategory, JSON.stringify(v.attrs), showPhone, v.isGift]);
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
  const l = await one(`UPDATE listings SET bumped_at=now(), expires_at=greatest(expires_at, now()+interval '60 days'), expiry_warned=false WHERE id=$1 AND user_id=$2 AND status='active'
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
  if (l.is_mine) { const x = await one('SELECT views, bumped_at, phone_clicks, show_phone FROM listings WHERE id=$1', [id]); l.views = x.views; l.phone_clicks = x.phone_clicks; l.show_phone_wanted = x.show_phone; l.can_bump = Date.now() - new Date(x.bumped_at) > 7 * 864e5; }
  delete l.user_id;
  res.json({ listing: l });
}));

function track(userId, kind, l) {
  q('INSERT INTO interest_events(user_id, kind, category, governorate, price) VALUES ($1,$2,$3,$4,$5)',
    [userId, kind, l.category || null, l.governorate || null, l.price ?? null]).catch(() => {});
}

// Recherche + filtres
// Dictionnaire des noms de catégories / sous-catégories (en FR et AR), découpés en mots, avec variantes singulier/pluriel/typo
// et sans accents. Permet à « jouet » de retrouver la sous-catégorie « Jeux & jouets », à « karhba » de retrouver « Véhicules », etc.
const _norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '');
const CAT_WORD = new Map();
const addCatWord = (text, entry) => {
  for (const raw of _norm(text).split(/[^a-z0-9\u0600-\u06ff]+/).filter(Boolean)) {
    if (raw.length < 3) continue;
    for (const stem of stripEdge(raw)) {
      if (stem.length < 3) continue;
      if (!CAT_WORD.has(stem)) CAT_WORD.set(stem, []);
      if (!CAT_WORD.get(stem).some((e) => e.id === entry.id && e.kind === entry.kind)) CAT_WORD.get(stem).push(entry);
    }
  }
};
for (const c of CATEGORIES) { addCatWord(c.fr, { kind: 'category', id: c.id }); addCatWord(c.ar, { kind: 'category', id: c.id }); }
for (const [cat, subs] of Object.entries(SUBCATEGORIES)) for (const s of subs) {
  addCatWord(s.fr, { kind: 'subcategory', id: s.id, category: cat });
  addCatWord(s.ar, { kind: 'subcategory', id: s.id, category: cat });
}

// Dictionnaire des valeurs d'attributs (« diesel », « essence », « bleu », « manuelle »…) en FR, AR et par id.
// Permet à « voiture diesel » de retrouver une annonce dont l'attribut fuel=diesel, même si le mot n'est pas dans le titre.
const ATTR_WORD = new Map();
const addAttrWord = (text, entry) => {
  for (const raw of _norm(text).split(/[^a-z0-9\u0600-\u06ff]+/).filter(Boolean)) {
    if (raw.length < 3) continue;
    for (const stem of stripEdge(raw)) {
      if (stem.length < 3) continue;
      if (!ATTR_WORD.has(stem)) ATTR_WORD.set(stem, []);
      if (!ATTR_WORD.get(stem).some((e) => e.attr === entry.attr && e.value === entry.value)) ATTR_WORD.get(stem).push(entry);
    }
  }
};
for (const subs of Object.values(SUBCATEGORIES)) for (const sub of subs) for (const f of sub.fields || []) {
  if (!f.filter || !Array.isArray(f.options) || !['select', 'multi'].includes(f.type)) continue;
  const kind = f.type;
  for (const opt of f.options) {
    const entry = { attr: f.id, value: opt.id, kind };
    addAttrWord(opt.fr, entry);
    addAttrWord(opt.ar, entry);
    addAttrWord(opt.id, entry);
  }
}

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
  if (req.query.gift === '1') where.push('l.is_gift');
  if (pickConditions(req.query.condition).length) where.push(`l.condition = ANY(${add(pickConditions(req.query.condition))})`);
  if (req.query.min) where.push(`l.price>=${add(Number(req.query.min) || 0)}`);
  if (req.query.max) where.push(`l.price<=${add(Number(req.query.max) || 0)}`);
  if (req.query.mine === '1' && req.user) { where[0] = `l.status IN ('active','sold','hidden','fix','expired')`; where.push(`l.user_id=${add(req.user.id)}`); }
  for (const group of expandQuery(req.query.q)) {
    const ors = group.map((w) => `unaccent(lower(l.title || ' ' || l.description || ' ' || l.city)) LIKE '%' || unaccent(${add(w)}) || '%'`);
    // Le mot tapé peut aussi désigner une catégorie ou une sous-catégorie (« jouet » → sous-cat « toys », « karhba » → cat « vehicles »).
    const cats = new Set(), subs = new Set();
    for (const w of group) for (const e of CAT_WORD.get(w) || []) { if (e.kind === 'category') cats.add(e.id); else subs.add(e.id); }
    for (const id of cats) ors.push(`l.category=${add(id)}`);
    for (const id of subs) ors.push(`l.subcategory=${add(id)}`);
    // Le mot tapé peut aussi désigner une valeur d'attribut (« diesel » → fuel=diesel, « bleu » → color=blue…).
    const attrPairs = new Map();
    for (const w of group) for (const e of ATTR_WORD.get(w) || []) {
      if (!attrPairs.has(e.attr)) attrPairs.set(e.attr, { kind: e.kind, values: new Set() });
      attrPairs.get(e.attr).values.add(e.value);
    }
    for (const [attr, { kind, values }] of attrPairs) {
      const vals = [...values];
      if (kind === 'multi') for (const v of vals) ors.push(`l.attrs->'${attr}' ? ${add(v)}`);
      else ors.push(`l.attrs->>'${attr}' = ANY(${add(vals)})`);
    }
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
    if (!f.category && !f.governorate && !f.min && !f.max && !f.gift) return res.json({});
    return res.json({ q: f.q, category: f.category, sub: f.category ? f.sub : null, attrs: f.category && f.sub ? f.attrs : {}, governorate: f.governorate, min: f.min, max: f.max, delivery: f.delivery, exchange: f.exchange, gift: f.gift });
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
  ['help', /^(aide|aide[- ]moi|help|3awenni|عاوني)[\s!?.]*$|que sais[- ]tu faire|tu sais faire quoi|what can you do|chnowa ta3ref|شنوة تعرف|kifech nesta3mlek|kifech nesta3mel|kifeh nesta3mlek|chnowa tnajem ta3mel|(?:fech|f ?chnowa|f ?chnou|kifech|kifeh|chnowa|chnou|chniya|bech|b ?chnowa) ?(?:tnajem|tnajjem|tajam|tnejem|tnjm) (?:t3awenni|t3awni|t3awini|t3aweni|t3awnni|t3ounni|t3awenna|ta3mel|ta3melli|tsa3edni)|(?:fi|f) ?(?:chnowa|chnou|ach) (?:tnajem|tajam) t3aw|comment (?:tu )?(?:peux|pourrais)[- ]tu m.?aider|tu peux m.?aider (?:a|en) quoi|en quoi (?:tu )?peux[- ]tu m.?aider|how can you help|what can you do for me|كيفاش تنجم تعاوني|في شنوة تنجم تعاوني|شنوة تنجم تعمل|chnowa ta3mel enti|comment (tu marches|ca marche|t utiliser)/],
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
  'bik bikom sahla w marhbe hello hi hey yo cc coucou he hee hey ye yee ya ye7 si w5ayi 5ayi khayi w khouya habibi 7bibi bacha becha sadi9i sdi9i sadiki sdiki sadiqi sdiqi sadi9 sahbi sa7bi sa7bi s7abi sahby m3allem ma3allem m3alem m3alam m3llem 7bib bayi bay baba ta7foun ta7founa t7afen 7ajja 7ajj hajj chiekh cheikh 7aj haj sbe7 sba7 sabah el l lkhir khir elkhir mse msa masa ennour nour enour ya rjab rajab 3am sidi khouya bro chef ' +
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
  ['fr', /fran[cç]ais|fransi|fransawi|francais|french|فرنساوي|بالفرنسي|بالفرنسية/],
  ['en', /anglais|english|ingliz|engliz|inglizi|انقليزي|انجليزي|بالانجليزية/],
  ['msa', /fos7a|fosha|fusha|arabe litt[ée]raire|litt[ée]raire|arabe classique|classical arabic|standard arabic|فصحى|فصحي|الفصحى|بالفصحى|العربية الفصحى|بالعربية/],
  ['tn', /tounsi|tunisien|tunisian|darja|derja|darija|3arbi|arabizi|دارجة|دارجه|تونسي|بالتونسي/],
  ['ar', /arabe|arabic|7rouf 3arbi|lettres arabes|بالحروف العربي|بالعربي|عربي/],
];
// Négocier poliment : « a5er soum ? », « dernier prix », « tna9es chwaya ? »
const NEGOTIATE = /a[5k]h?er soum|akher soum|a5ir soum|dernier prix|prix final|last price|best price|final price|tna9as|tna9es|tna9a?s(li)?|n9as(li)?|nekes|nakkes|baisser (le )?prix|faire un prix|n[eé]goci|negotiat|negociable|t9as chwaya|ykhalli chwaya|آخر سوم|اخر سوم|تنقص|نقّص|ينقص|السعر النهائي|اخر سعر|آخر سعر|تخفيض|تفاوض/;
// Mots qui ne nomment pas d'objet (« nbi3ha » = je la vends) : Rjab reprend alors le sujet d'avant.
const VAGUE = /^((n|t|y)?(bi3|be3|biy3|chri|echri|ichri|7ot|hot|7ott|habet|hbat|habat)(ha|hou|ou|hom|h|li|lha|hali)?|vendre|vends|vendu|acheter|achete|le|la|les|l|it|them|one|this|that|sell|selling|buy|ha|hiya|houwa|hedhi|hedha|ca|cela|celle|celui|ci|aussi|zeda|هي|هو|هاذي|هذا|نبيعها|نبيعو|نبيعهم|نشريها|نشريه|بيعها)$/;
// « Oui » / « non » à une proposition de Rjab.
const YES = /^(ok|okay|okey|oki|oui|ouais|ouai|yes|yep|yeah|sure|ey+h?|iy+eh|ih|eh|behi|bahi|behy|mrigel|mriguel|d accord|daccord|dac|vas y|vas-y|go|yalla|a3mel|a3melha|a3mlou|a3melli|bien sur|avec plaisir|please|اي|ايه|إيه|باهي|بهي|مريقل|نعم|حسنا|يزي|اعمل|موافق)( (ya )?(rjab|3am rjab|merci|barcha|3lik|stp|svp|please|بالطبع|من فضلك|يعيشك|yaychek))?$/;
const NO = /^(non|nan|no|nope|la|le|lela|lala|la merci|non merci|no thanks|pas besoin|mouch lazem|moch lazem|la yaychek|لا|لالا|موش لازم|لا شكرا|لا يعيشك)( (merci|yaychek|barcha|thanks|شكرا|يعيشك))?$/;
export async function rjabAnswer(text, uiLang, user, pref, extra = {}) {
  // convo = mémoire de la conversation (renvoyée par le navigateur) : variantes déjà dites, sujet en cours, ton…
  const convo = new Convo(extra.memo);
  const ctx = { prev: extra.prev ? String(extra.prev).slice(0, 1500) : '', convo };
  const L = chooseLang({ text, uiLang, pref, hist: extra.hist });
  ctx.lang = L.lang;
  // Réponse corrigée à la main par l'admin pour cette phrase : elle passe avant les règles et Groq.
  const fixed = adminAnswer(text, ctx.lang);
  const r = fixed ? { reply: fixed.reply, listings: [], links: [] } : await rjabInner(text, uiLang, user, L.clearPref ? '' : pref, ctx);
  if (fixed) ctx.intent = 'talk'; else livelier(r, text, ctx);
  const missed = !fixed && ['none', 'off'].includes(ctx.intent);
  // Rjab hybride : ses règles n'ont pas suffi → sa mémoire des réponses Groq, puis Groq lui-même (si la clé est posée).
  let ai = null;
  if (missed && !extra.noLog && !r.setLang) {
    ai = await aiFallback(text, ctx.lang, convo.m.last, user?.gender);
    if (ai) { r.reply = ai.reply; r.links = []; r.listings = []; }
  }
  // Homme → « ya sahbi », femme → « ya o5ti », inconnu → sans appel genré (profil du membre).
  if (r.reply) r.reply = applyFixes(paceCalls(genderize(r.reply, r.setLang || ctx.lang, user?.gender), user?.gender, convo));
  if (missed && !extra.noLog && process.env.NODE_ENV !== 'test') logMiss(text, ctx.lang);
  // La personne a reformulé une phrase ratée et cette fois Rjab a compris : il retient le lien (appris après 2 fois).
  let selfLearned = null;
  if (!missed && !extra.noLog && extra.prevMiss && !['talk', 'faq', 'lang', 'negotiate'].includes(ctx.intent) && !ctx.followUp) selfLearned = await learnFromRephrase(extra.prevMiss, ctx.intent, text);
  return { ...r, intent: r.setLang ? 'lang' : ctx.intent, lang: r.setLang || ctx.lang, detected: L.detected, ...(L.clearPref && !r.setLang ? { clearLang: true } : {}),
    ...(ctx.learned ? { learned: ctx.learned.score } : {}), ...(ctx.faq ? { faq: ctx.faq } : {}), ...(ctx.followUp ? { followUp: true } : {}), ...(selfLearned ? { selfLearned } : {}), ...(ai ? { ai: ai.source } : fixed ? { ai: 'admin' } : {}),
    context: !missed && ctx.searchFilters ? JSON.stringify({ t: ctx.searchBase, f: ctx.searchFilters }) : '',
    memo: convo.end({ text, intent: r.setLang ? 'lang' : ctx.intent, reply: r.reply, topic: ctx.topic, what: ctx.topicWhat }) };
}
// Rjab « vivant » : il relance la conversation au bon moment et ne redit jamais exactement la même chose.
const NEXT = { search: 'next.search', price: 'next.price', sell: 'next.sell', title: 'next.title', alertCreate: 'next.alert', faq: 'next.faq' };
function livelier(r, text, ctx) {
  const c = ctx.convo, lang = r.setLang || ctx.lang, intent = ctx.intent;
  const S = (key, vars) => say(key, lang, vars, c);
  if (!r.reply) return;
  // Le sujet de la conversation : ce dont la personne parle (pour « nbi3ha », « a3melli alerte », « merci »…).
  const f = r.filters || ctx.searchFilters;
  if (['search', 'price', 'sell', 'title'].includes(intent) && f && (f.q || f.category)) {
    ctx.topic = ctx.searchBase || ctx.topicText || text;
    ctx.topicWhat = f.q || (f.sub ? subLabel(f.category, f.sub, ['ar', 'msa'].includes(lang)) : catLabel(f.category, ['ar', 'msa'].includes(lang)));
  }
  // Relance (pas à chaque message, jamais si la personne écrit court ; seulement si la réponse a abouti).
  const done = intent === 'search' ? (r.listings || []).length > 0 : intent === 'alertCreate' ? !!r.alertCreated : ['price', 'sell'].includes(intent) ? !!(r.filters && (r.filters.q || r.filters.category)) : !!NEXT[intent];
  if (NEXT[intent] && done && !ctx.alertHinted && c.canNudge() && !(intent === 'search' && ctx.followUp && c.m.it.slice(-2).every((x) => x === 'search'))) {
    // Après une recherche : astuce (moins cher, autre ville) ou proposition d'alerte ; « oui » à une proposition = il la fait.
    const key = intent === 'search' && Math.random() < 0.5 ? 'next.searchAlert' : NEXT[intent];
    if (intent !== 'search' || Math.random() < 0.7) { r.reply += S(key); c.markNudge(); c.pend = { 'next.searchAlert': 'alertCreate', 'next.sell': 'title', 'next.price': 'title' }[key] || ''; }
  }
  // Même phrase envoyée deux fois de suite, ou réponse identique à la précédente : il le montre.
  const sameAsk = c.m.n > 0 && hash(String(text || '').toLowerCase().replace(/\s+/g, ' ').trim()) === c.m.u && !['talk', 'lang'].includes(intent);
  if (sameAsk || (c.m.h && hash(r.reply) === c.m.h)) r.reply = S('again.same') + r.reply;
}
async function rjabInner(text, uiLang, user, pref, ctx) {
  const words = String(text || '').trim().split(/\s+/).length;
  if (words <= 7) {
    const low = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const hit = LANG_ASK.find(([, re]) => re.test(low));
    if (hit && !/annonce|i3lan|cours|prof|livre|book|ktab|درس|كتاب/.test(low)) return { reply: say('lang.' + hit[0], hit[0]), listings: [], links: [], setLang: hit[0] };
  }
  const lang = ctx.lang || chooseLang({ text, uiLang, pref }).lang;
  // Libellés (catégories, villes) : en arabe pour la derja en lettres arabes et l'arabe littéraire.
  const ar = lang === 'ar' || lang === 'msa';
  const convo = ctx.convo;
  const S = (key, vars) => say(key, lang, vars, convo);
  const s = nrm(text).trim().split(/\s+/).map((w) => LEARNED_SYN.get(w) || w).join(' ');
  const uid = user?.id;
  const name = user?.display_name ? ' ' + user.display_name.split(' ')[0] : '';
  // Réponse à la proposition d'avant (« Je te mets une alerte ? » → « ey » / « non merci »).
  const pend = convo?.m.pend;
  if (pend && !ctx.force && !ctx.pendDone) {
    const t = s.replace(/[!?.,;:]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (YES.test(t)) { ctx.force = pend; ctx.pendDone = true; text = ''; } // « oui » : on reprend le sujet, pas le mot « oui »
    else if (NO.test(t)) { ctx.intent = 'talk'; return { reply: S('talk.no'), listings: [], links: [] }; }
  }
  const intent = ctx.force || (isGreet(s) || isGreet(s.replace(/(.)\1+/g, '$1')) ? 'reco' : NEGOTIATE.test(s) ? 'negotiate' : (INTENTS.find(([, re]) => re.test(s)) || [])[0]);
  // Pas compris par les règles : Rjab cherche la phrase connue la plus ressemblante (ce qu'il a appris).
  const learnRetry = () => { if (ctx.force) return null; const g = guessIntent(text); if (!g) return null; ctx.force = g.intent; ctx.learned = g; return rjabInner(text, uiLang, user, pref, ctx); };
  // Grossièretés : Rjab reste poli, ne répète rien et n'apprend rien.
  if (!ctx.force && findBadWord(text)) { ctx.intent = 'talk'; return { reply: insult(lang, convo, name), listings: [], links: [] }; }
  // Pas compris : la 1re fois il donne un exemple, la 2e il simplifie, la 3e il propose des boutons.
  const missReply = (base) => {
    const k = convo?.m.miss || 0;
    if (k >= 2) return { reply: S('miss.3'), listings: [], links: [{ href: '/search', label: S('btnSearch') }, { href: '/sell', label: S('btnPostAd') }, { href: '/aide', label: S('btnHelp') }] };
    if (k === 1 && base === 'notUnderstood') return { reply: S('miss.2'), listings: [], links: [] };
    return { reply: S(base) + S('hint'), listings: [], links: [] };
  };
  // Sujet d'avant (« 9addech golf 7 » puis « nbi3ha ») : utilisé quand la phrase ne dit pas de quel objet on parle.
  const topicText = convo?.m.topic || '';
  const reuse = (f, clean) => {
    // « nbi3ha », « je la vends », « sell it » : pas d'objet nommé, juste un verbe ou un pronom.
    const vague = !f.category && !!f.q && f.q.split(' ').every((w) => VAGUE.test(w));
    if ((f.q && !vague) || f.category || !topicText) return { f, lead: '' };
    const g = parseQuery(clean(topicText));
    if (!g.q && !g.category) return { f, lead: '' };
    ctx.topicText = topicText;
    return { f: g, lead: S('topic.reuse', { what: convo.m.tw || g.q }) };
  };
  // (getter : la phrase n'est choisie que si elle est vraiment dite, pour que la mémoire reste juste)
  const NL = {}; Object.defineProperty(NL, 'v', { get: () => ({ reply: S('needLogin'), links: [{ href: '/login', label: S('btnLogin') }], listings: [] }) });
  ctx.intent = intent || 'search';
  if (!intent && OFFTOPIC.test(s)) {
    ctx.intent = 'off';
    return missReply('offtopic');
  }
  if (intent === 'help') return { reply: S('scope'), listings: [], links: [] };
  if (intent === 'negotiate') {
    const f = parseQuery(String(text).replace(NEGOTIATE, ' '));
    const st = (f.q || f.category) ? await priceStats(f) : null;
    return { reply: S('negotiate', { ex: st ? fmt(st.med * 0.93) : S('negotiateEx') }), listings: [], links: [] };
  }
  // Politesse et petites conversations : Rjab répond comme un Tunisien bien élevé, puis revient à son rôle.
  const talk = ctx.force ? null : smallTalk(text, lang, name, convo);
  if (talk) { ctx.intent = 'talk'; return { reply: talk, listings: [], links: [] }; }
  // Questions sur le fonctionnement de Swikna (gratuit ? supprimer ? arnaque ? livraison ?…)
  if (!ctx.force) {
    const fq = matchFaq(text);
    // Jamais quand la phrase parle d'un objet (« iPhone avec livraison » reste une recherche).
    const asks = /\?|(?<![\p{L}\d])(comment|kifech|kifeh|kifach|how|est[- ]ce|pourquoi|3lech|3leh|why|wach|famma|fama|c'?est quoi|what|can i|puis[- ]je|je peux|nnajjem|nejjem|n9der|كيفاش|علاش|فما|هل|شنوة|كيف|لماذا|ماذا|ach|achno?u?a|chnowa|wayn|wa?yn|win|ki w?a9t|wi9tech|wa9tech|quand|when|anhi|ayna|9addech|9ada?sh|should i|do i need|a quelle heure|quelle heure|what time)(?![\p{L}\d])/iu.test(text);
    const pq = fq ? parseQuery(text) : {};
    // « famma echange iphone » reste une recherche (objet précis) ; « vous livrez à Sfax ? » est une question.
    const product = fq && ((!asks && pq.category) || (['exchange', 'delivery'].includes(fq.topic.id) && pq.sub));
    const weak = !intent || ['help', 'sell', 'mine', 'price'].includes(intent);
    if (fq && !product && ((fq.kw && weak) || fq.score >= 0.78 || (fq.score >= 0.6 && (!intent || intent === 'help')))) {
      ctx.intent = 'faq'; ctx.faq = fq.topic.id;
      const Lk = fq.topic.link;
      return { reply: S('faq.' + fq.topic.id), listings: [], links: Lk ? [{ href: Lk[0], label: S('faq.' + fq.topic.id + '.link') }] : [] };
    }
  }

  if (intent === 'alertCreate') {
    let f = parseQuery(String(text).replace(/(?<![\p{L}\d])(cr[ée]e?r?|fais|mets|ajoute|create|set|add|an?|alerte?s?|tanbih|تنبيه|pr[ée]viens[- ]moi|nabbahni|nabahni|نبهني|notify me|let me know|a3mell?i|اعمل|pour|for|quand|when|une|me)(?![\p{L}\d])/giu, ' '));
    // « Crée une alerte » sans rien d'autre : la recherche en cours, sinon le sujet de la conversation.
    let lead = '';
    if (!f.q && !f.category && !f.governorate && !f.max) {
      let pc = null; try { pc = ctx.prev ? JSON.parse(ctx.prev) : null; } catch { pc = null; }
      if (pc?.f && typeof pc.f === 'object' && (pc.f.q || pc.f.category)) f = { q: '', attrs: {}, ...pc.f, q: String(pc.f.q || '') };
      else ({ f, lead } = reuse(f, (x) => x));
    }
    if (!f.q && !f.category && !f.governorate && !f.max) return { reply: S('alertAsk'), listings: [], links: [] };
    if (!uid) return NL.v;
    const n = await one('SELECT count(*)::int n FROM saved_searches WHERE user_id=$1', [uid]);
    if (n.n >= 20) return { reply: S('alertMax'), listings: [], links: [{ href: '/me', label: S('btnMyAlerts') }] };
    const sub = f.category && f.sub ? f.sub : null;
    await q('INSERT INTO saved_searches(user_id, q, category, governorate, min_price, max_price, subcategory, filters) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [uid, f.q.slice(0, 100), f.category, f.governorate, f.min, f.max, sub, JSON.stringify(sub ? pickFilters(f.category, sub, f.attrs || {}) : {})]);
    const what = [f.q && '« ' + f.q + ' »', f.sub ? subLabel(f.category, f.sub, ar) : catLabel(f.category, ar), ...attrLabels(f, ar), govLabel(f.governorate, ar), f.max && '≤ ' + fmt(f.max), f.min && '≥ ' + fmt(f.min)].filter(Boolean).join(' · ');
    return { reply: lead + S('alertDone', { what }), listings: [], links: [{ href: '/me', label: S('btnMyAlerts') }], alertCreated: true };
  }

  if (intent === 'title') {
    let f = parseQuery(String(text).replace(/(?<![\p{L}\d])(titre|title|nom|annonce|r[ée]dige[rz]?|[ée]cris|description|d[ée]cris|ktebli|اكتبلي|عنوان|write|my|a|the|for|pour|mon|ma|de|du|l|aide[- ]moi|help me|with|3onwen)(?![\p{L}\d])/giu, ' '));
    const tr = reuse(f, (x) => String(x).replace(INTENT_WORDS, ' ')); f = tr.f;
    // Caractéristiques comprises (« diesel », « 2016 », « 128 go ») : elles vont dans le titre et pré-remplissent le formulaire.
    const sub1 = f.category && f.sub ? f.sub.split(',')[0] : null;
    const sub = subOf(f.category, sub1);
    const exact = {};
    for (const [k, v] of Object.entries(f.attrs || {})) { const b = k.replace(/_(min|max)$/, ''); if (exact[b] == null) exact[b] = v; }
    // Rjab relit le texte brut et reconnaît marque, modèle, couleur et carrosserie quand le vendeur les a dits :
    // sans ça il laissait « Peugeot » dans le titre libre au lieu de les pousser dans les champs.
    const rawText = ' ' + String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}+\s]/gu, ' ').replace(/\s+/g, ' ') + ' ';
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (sub) for (const fl of sub.fields) {
      if (exact[fl.id] != null || fl.type !== 'select' || !fl.options?.length) continue;
      for (const opt of fl.options) {
        if (!opt.id || opt.id === 'other') continue;
        const label = opt.fr.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (!label || label.length < 2) continue;
        if (new RegExp('(?<![\\p{L}\\p{N}])' + esc(label) + '(?:e|es|s)?(?![\\p{L}\\p{N}])', 'iu').test(rawText)) { exact[fl.id] = opt.id; break; }
      }
    }
    // Modèle (champ texte) : premier mot ou code juste après la marque (« Peugeot 208 », « Golf 7 »).
    if (sub && exact.brand && !exact.model) {
      const brandLbl = sub.fields.find((x) => x.id === 'brand')?.options.find((o) => o.id === exact.brand)?.fr;
      if (brandLbl) {
        const mm = new RegExp('(?<![\\p{L}\\p{N}])' + esc(brandLbl.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')) + '\\s+([\\p{L}\\p{N}][\\p{L}\\p{N}-]{0,20})', 'iu').exec(rawText);
        if (mm) exact.model = mm[1].slice(0, 30);
      }
    }
    // État (colonne « condition » sur l'annonce, hors attrs) : seulement si le vendeur l'a dit.
    let cond = null;
    if (/(?<![\p{L}\d])(bon(?:ne)? etats?|exc[eé]llent etats?|parfait etats?|tr[eè]s bon etat|7ala behia|mezyen|mli7|mli7a)(?![\p{L}\d])/iu.test(rawText)) cond = 'good';
    else if (/(?<![\p{L}\d])(comme neufs?|like news?|kif (?:el )?jdid|presque neufs?)(?![\p{L}\d])/iu.test(rawText)) cond = 'likenew';
    else if (/(?<![\p{L}\d])(neufs?|brand news?|jdid taza|jdida taza)(?![\p{L}\d])/iu.test(rawText)) cond = 'new';
    else if (/(?<![\p{L}\d])(a reparer|to repair|lel tasli7|a restaurer)(?![\p{L}\d])/iu.test(rawText)) cond = 'repair';
    const specWords = [];
    let brandLabel = '', modelLabel = '';
    for (const x of sub?.fields || []) {
      const v = exact[x.id]; if (v == null) continue;
      if (x.id === 'brand') { brandLabel = x.options.find((o) => o.id === v)?.fr || ''; }
      else if (x.id === 'model') { modelLabel = String(v); }
      else if (['fuel', 'gearbox', 'cpu', 'platform', 'body', 'color'].includes(x.id)) specWords.push(x.options.find((o) => o.id === v)?.fr);
      else if (x.id === 'storage') specWords.push(x.options.find((o) => o.id === v)?.fr);
      else if (x.id === 'ram') specWords.push(x.options.find((o) => o.id === v)?.fr + ' RAM');
      else if (x.id === 'rooms') specWords.push('S+' + v);
      else if (x.id === 'year') specWords.push(String(v));
      else if (x.id === 'km') specWords.push(Number(v).toLocaleString('fr-FR').replace(/\s/g, ' ') + ' km');
      else if (x.id === 'firsthand' && v === 'yes') specWords.push('première main');
    }
    // Avec une marque reconnue, on ignore f.q (mots libres de la consigne, « écris-moi », « pour… ») et on construit le titre avec la marque, le modèle et les caractéristiques seules.
    let base;
    if (brandLabel) {
      base = [brandLabel, modelLabel, ...specWords].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    } else {
      if (!f.q && !specWords.length) return { reply: S('titleAsk'), listings: [], links: [] };
      const BRAND = { iphone: 'iPhone', ipad: 'iPad', ps5: 'PS5', ps4: 'PS4', bmw: 'BMW', tv: 'TV', go: 'Go', gb: 'Go', to: 'To', pc: 'PC' };
      const words = (f.q ? f.q.split(' ') : []).map((w) => BRAND[w] || (/^\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1)));
      base = [...words, ...specWords.filter((w) => w && !words.join(' ').toLowerCase().includes(String(w).toLowerCase()))].join(' ').replace(/\s+/g, ' ').trim();
    }
    // Rjab n'ajoute rien que le vendeur n'a pas dit. Et on coupe sur un espace, jamais au milieu d'un mot.
    let title = base.slice(0, 80);
    if (base.length > 80) { const sp = title.lastIndexOf(' '); if (sp > 40) title = title.slice(0, sp); }
    const st = await priceStats(f);
    const price = st ? S('titlePrice', { price: fmt(st.med * 0.95) }) : '';
    const prefill = sub1 ? Object.fromEntries(Object.entries(cleanAttrs(f.category, sub1, { ...exact, features: exact.features ? String(exact.features).split(',') : undefined })).map(([k, v]) => ['a.' + k, Array.isArray(v) ? v.join(',') : String(v)])) : {};
    // Jamais de prix dans l'URL de pré-remplissage : le vendeur fixe son prix lui-même. L'estimation reste dans le texte du chat, comme une simple suggestion.
    const qs = new URLSearchParams({ title, ...(f.category ? { category: f.category } : {}), ...(sub1 ? { sub: sub1 } : {}), ...prefill, ...(cond ? { cond } : {}) }).toString();
    return { reply: tr.lead + S('titleReply', { title }) + S('titleDesc') + price, filters: f, listings: [], links: [{ href: '/sell?' + qs, label: S('btnPostTitle') }] };
  }

  if (intent === 'favorites') {
    if (!uid) return NL.v;
    const rows = await many(`SELECT ${LISTING_COLS} ${favCol(uid)} FROM favorites fa JOIN listings l ON l.id=fa.listing_id JOIN users u ON u.id=l.user_id
      WHERE fa.user_id=$1 AND l.status='active' ORDER BY fa.created_at DESC LIMIT 6`, [uid]);
    rows.forEach((r) => delete r.user_id);
    return { reply: rows.length ? S('favList', { n: rows.length, name }) : S('favNone'), listings: rows, links: [{ href: '/favorites', label: S('btnFavorites') }] };
  }
  if (intent === 'alerts') {
    if (!uid) return NL.v;
    const rows = await many('SELECT * FROM saved_searches WHERE user_id=$1 ORDER BY created_at DESC LIMIT 10', [uid]);
    const lines = rows.map((r) => [r.q && '« ' + r.q + ' »', catLabel(r.category, ar), govLabel(r.governorate, ar), r.max_price && '≤ ' + fmt(r.max_price)].filter(Boolean).join(' · '));
    return { reply: rows.length ? S('alertsList', { n: rows.length, s: rows.length > 1 ? 's' : '', es: rows.length > 1 ? 'es' : '', lines: lines.join(' | ') }) : S('alertsNone'), listings: [], links: [{ href: '/me', label: S('btnManageAlerts') }] };
  }
  if (intent === 'messages') {
    if (!uid) return NL.v;
    const r = await one(`SELECT count(*)::int n FROM messages m JOIN conversations c ON c.id=m.conversation_id
      WHERE (c.buyer_id=$1 OR c.seller_id=$1) AND m.sender_id<>$1 AND m.read_at IS NULL`, [uid]);
    return { reply: r.n ? S('msgUnread', { n: r.n, s: r.n > 1 ? 's' : '' }) : S('msgNone'), listings: [], links: [{ href: '/messages', label: S('btnMessages') }] };
  }
  if (intent === 'mine') {
    if (!uid) return NL.v;
    const rows = await many(`SELECT l.id, l.title, l.views, l.price, l.status, l.bumped_at, (SELECT count(*)::int FROM photos p WHERE p.listing_id=l.id) np,
      (SELECT count(*)::int FROM favorites f WHERE f.listing_id=l.id) nfav FROM listings l WHERE l.user_id=$1 AND l.status IN ('active','hidden','fix') ORDER BY l.bumped_at DESC LIMIT 10`, [uid]);
    if (!rows.length) return { reply: S('mineNone'), listings: [], links: [{ href: '/sell', label: S('btnPostAd') }] };
    const tips = [];
    for (const l of rows) {
      if (l.np < 3) tips.push(S('tipPhotos', { title: l.title }));
      else if (Date.now() - new Date(l.bumped_at) > 7 * 864e5) tips.push(S('tipBump', { title: l.title }));
    }
    const stats = rows.map((l) => `${l.title} : ${l.views} ${S('views')}, ${l.nfav} ❤️`).join(' | ');
    return { reply: S('mineHead') + stats + (tips.length ? ' — ' + S('mineTips') + tips.slice(0, 3).join(' ') : ''), listings: [], links: [{ href: '/me', label: S('btnMine') }] };
  }
  if (intent === 'sell' || intent === 'price') {
    const clean = (x) => String(x).replace(INTENT_WORDS, ' ').replace(/\b(how|much|is|worth|good|price|of|sell|selling|my|want|to)\b/gi, ' ');
    const { f, lead } = reuse(parseQuery(clean(text)), clean);
    const st = (f.q || f.category) ? await priceStats(f) : null;
    let reply;
    if (!f.q && !f.category) reply = intent === 'sell' ? S('sellAsk') : S('priceAsk');
    else if (!st) reply = S('priceUnknown');
    else {
      const range = st.min < st.max ? S('priceRange', { min: fmt(st.min), max: fmt(st.max) }) : '';
      reply = S('priceStats', { n: st.n, s: st.n > 1 ? 's' : '', med: fmt(st.med), range }) + (intent === 'sell' ? ' ' + S('sellTip', { price: fmt(st.med * 0.95) }) : '');
    }
    reply = lead + reply;
    const links = intent === 'sell' ? [{ href: '/sell' + (f.category ? '?category=' + f.category : ''), label: S('btnSell') }] : (f.q || f.category ? [{ href: '/search?' + toQuery({ q: f.q, category: f.category }), label: S('btnSeeListings') }] : []);
    return { reply, listings: [], links, filters: f };
  }
  if (intent === 'reco') {
    const it = uid && user.personalize ? await topInterests(uid) : { category: null, governorate: null };
    const gov = it.governorate || user?.governorate || null;
    const tries = [{ category: it.category, governorate: gov }, { category: it.category, governorate: '' }, { category: '', governorate: gov }, {}];
    let rows = [];
    for (const t of tries) { rows = (await searchListings({ q: '', category: t.category || '', governorate: t.governorate || '' }, user)).filter((r) => r.seller_id !== uid); if (rows.length) break; }
    const why = it.category ? S('recoWhy', { cat: catLabel(it.category, ar), gov: gov ? S('recoGov', { gov: govLabel(gov, ar) }) : '' }) : S('recoNew');
    const extra = uid ? '' : S('recoLogin');
    const hi = hello(lang, name, convo);
    return { reply: hi + (/\p{Extended_Pictographic}\s*$/u.test(hi) ? '' : ' 😎') + why + extra + flavor(lang, convo), listings: rows.slice(0, 6), links: [{ href: '/', label: S('seeAll') }] };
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
  if (empty) return { filters: f, query: '', ...missReply('notUnderstood') };
  let query = toQuery(f);
  let listings = await searchListings(Object.fromEntries(new URLSearchParams(query)), user);
  let reply = replyFor(f, lang, listings.length, convo);
  // Phrase sans rien de reconnaissable (ni catégorie, ni ville, ni prix) et aucun résultat : sûrement hors sujet.
  if (!listings.length && !f.category && !f.governorate && !f.min && !f.max) {
    const r = await learnRetry(); if (r) return r;
    ctx.intent = 'none';
    return { filters: f, query: '', ...missReply('notUnderstood') };
  }
  if (!listings.length && f.q && f.category) {
    const keep = [];
    for (const w of f.q.split(' ').slice(0, 6).filter((x) => !/^\d+$/.test(x))) if ((await searchListings(Object.fromEntries(new URLSearchParams(toQuery({ ...f, q: w }))), null)).length) keep.push(w);
    const g = { ...f, q: keep.join(' ') };
    const alt = await searchListings(Object.fromEntries(new URLSearchParams(toQuery(g))), user);
    if (alt.length) { f.q = g.q; query = toQuery(f); listings = alt; reply = replyFor(f, lang, alt.length, convo); }
  }
  if (!listings.length && f.attrs && Object.keys(f.attrs).length) { // trop précis (année, km…) : on garde la sous-catégorie, on lâche les détails
    const g = { ...f, attrs: {} };
    const alt = await searchListings(Object.fromEntries(new URLSearchParams(toQuery(g))), user);
    if (alt.length) { reply = S('attrsClose', { n: alt.length, s: alt.length > 1 ? 's' : '' }); listings = alt; query = toQuery(g); ctx.alertHinted = true; }
  }
  if (!listings.length && (f.governorate || f.max || f.min)) {
    const g = { ...f, governorate: null, min: null, max: null };
    const alt = await searchListings(Object.fromEntries(new URLSearchParams(toQuery(g))), user);
    if (alt.length) { reply = S('widened', { n: alt.length }); listings = alt; ctx.alertHinted = true; }
  }
  if (ctx.followUp) reply = S('follow.lead') + reply;
  return { filters: f, query, reply: reply + (listings.length ? flavor(lang, convo) : ''), listings: listings.slice(0, 6), links: [] };
}

api.post('/assistant', limiter(60, 5), wrap(async (req, res) => {
  const hist = Array.isArray(req.body.hist) ? req.body.hist.slice(-5).map((x) => str(x, 4)) : [];
  const out = await rjabAnswer(str(req.body.text, 300), req.body.lang, req.user, str(req.body.pref, 4), { prev: str(req.body.context, 1500), prevMiss: str(req.body.prevMiss, 200), hist, memo: str(req.body.memo, 3000) });
  res.json({ filters: {}, query: '', links: [], ...out });
}));

// 👍 / 👎 sous une réponse de Rjab (anonyme, sans compte).
api.post('/assistant/vote', limiter(40, 10), wrap(async (req, res) => {
  const b = req.body || {};
  const out = await recordVote({ text: str(b.text, 300), reply: str(b.reply, 600), lang: str(b.lang, 4), intent: str(b.intent, 20), source: str(b.source, 10), vote: b.vote });
  if (!out.ok) return bad(res, 'bad_vote');
  res.json(out);
}));

// Comptage anonyme des passages. Pas d'IP, pas de téléphone, pas d'email, pas de user_id :
// juste un cookie random posé pour 30 j (voir public/visit.js), le chemin de la page,
// la langue et mobile/PC. Rien si le chemin n'est pas du visible site (ex. /admin).
const TRACK_SKIP = /^\/(admin|api|bookmarklet|webhooks|healthz|robots\.txt|sitemap\.xml|og\/)/;
const normPath = (p) => {
  let s = String(p || '/').trim();
  if (!s.startsWith('/')) s = '/' + s;
  s = s.split('#')[0].split('?')[0];
  // On remplace les ids numériques pour grouper les fiches : /annonce/42 → /annonce/:id
  s = s.replace(/^\/annonce\/\d+(\/.*)?$/, '/annonce/:id');
  s = s.replace(/^\/admin\/u\/\d+/, '/admin/u/:id');
  return s.slice(0, 200);
};
api.post('/track', limiter(120, 5), wrap(async (req, res) => {
  const b = req.body || {};
  const vid = String(b.vid || '').replace(/[^a-f0-9]/g, '').slice(0, 32);
  if (vid.length < 8) return res.status(204).end();
  const path = normPath(b.path);
  if (TRACK_SKIP.test(path)) return res.status(204).end();
  const lang = ['fr', 'ar', 'en'].includes(String(b.lang)) ? b.lang : null;
  const isMobile = !!b.mobile;
  await q(`INSERT INTO page_views(vid, path, lang, is_mobile) VALUES ($1,$2,$3,$4)`, [vid, path, lang, isMobile]);
  res.status(204).end();
}));

// Tableau de bord Visiteurs : chiffres anonymes sur 1/7/30 jours.
api.get('/admin/visitors', requireUser, requireAdmin, wrap(async (_req, res) => {
  const counts = await one(`SELECT
    (SELECT count(DISTINCT vid)::int FROM page_views WHERE created_at > now() - interval '1 day') v1,
    (SELECT count(DISTINCT vid)::int FROM page_views WHERE created_at > now() - interval '7 days') v7,
    (SELECT count(DISTINCT vid)::int FROM page_views WHERE created_at > now() - interval '30 days') v30,
    (SELECT count(*)::int FROM page_views WHERE created_at > now() - interval '1 day') p1,
    (SELECT count(*)::int FROM page_views WHERE created_at > now() - interval '7 days') p7,
    (SELECT count(*)::int FROM page_views WHERE created_at > now() - interval '30 days') p30,
    (SELECT count(DISTINCT vid) FILTER (WHERE is_mobile)::int FROM page_views WHERE created_at > now() - interval '7 days') mobile7,
    (SELECT count(DISTINCT vid) FILTER (WHERE NOT is_mobile)::int FROM page_views WHERE created_at > now() - interval '7 days') pc7`);
  // Durée moyenne par visite = écart entre le 1er et le dernier passage d'un même vid, dans la journée.
  // Visite courte d'une seule page = 0 s (on ne peut pas deviner).
  const avg = await one(`WITH s AS (
    SELECT vid, date_trunc('day', created_at) d, max(created_at) - min(created_at) dur, count(*) n
    FROM page_views WHERE created_at > now() - interval '7 days' GROUP BY vid, date_trunc('day', created_at))
    SELECT coalesce(avg(extract(epoch FROM dur))::int, 0) secs, coalesce(avg(n)::numeric(6,2), 0) pages FROM s`);
  const top = await many(`SELECT path, count(*)::int n, count(DISTINCT vid)::int v FROM page_views
    WHERE created_at > now() - interval '7 days' GROUP BY path ORDER BY n DESC LIMIT 10`);
  const langs = await many(`SELECT coalesce(lang,'?') lang, count(DISTINCT vid)::int v FROM page_views
    WHERE created_at > now() - interval '7 days' GROUP BY lang ORDER BY v DESC`);
  const days = await many(`SELECT to_char(g.day, 'DD/MM') d,
    (SELECT count(DISTINCT vid)::int FROM page_views WHERE created_at::date = g.day::date) v,
    (SELECT count(*)::int FROM page_views WHERE created_at::date = g.day::date) p
    FROM generate_series(current_date - 13, current_date, interval '1 day') g(day) ORDER BY g.day`);
  res.json({ counts, avg, top, langs, days });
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
// « Afficher le numéro » : seulement pour les membres connectés (les robots ne récupèrent pas les numéros), compté pour le vendeur.
api.get('/listings/:id/phone', requireUser, limiter(40, 60), wrap(async (req, res) => {
  const r = await one(`SELECT u.phone, u.phone_verified_at IS NOT NULL AS verified, l.user_id FROM listings l JOIN users u ON u.id=l.user_id
    WHERE l.id=$1 AND l.status='active' AND l.show_phone AND u.phone IS NOT NULL AND NOT u.banned`, [Number(req.params.id)]);
  if (!r) return res.sendStatus(404);
  if (await blockedBetween(req.user.id, r.user_id)) return res.status(403).json({ error: 'blocked' });
  if (r.user_id !== req.user.id) await q('UPDATE listings SET phone_clicks=phone_clicks+1 WHERE id=$1', [Number(req.params.id)]);
  const nat = r.phone.startsWith('+216') ? r.phone.slice(4) : null;
  res.json({ phone: r.phone, display: nat ? nat.replace(/^(\d{2})(\d{3})(\d{3})$/, '$1 $2 $3') : r.phone, tel: 'tel:' + r.phone, verified: r.verified });
}));

api.get('/listings/:id/whatsapp', requireUser, limiter(30, 60), wrap(async (req, res) => {
  const r = await one(`SELECT u.phone, l.title, l.id FROM listings l JOIN users u ON u.id=l.user_id
    WHERE l.id=$1 AND l.status='active' AND u.whatsapp`, [Number(req.params.id)]);
  if (!r) return res.sendStatus(404);
  const text = `Salam, je suis intéressé(e) par ton annonce « ${r.title} » sur Swikna : ${process.env.PUBLIC_URL || ''}/annonce/${r.id}`;
  if (!r.phone) return res.sendStatus(404);
  res.json({ url: `https://wa.me/${r.phone.replace('+', '')}?text=${encodeURIComponent(text)}` });
}));

// ---------- Annonces qui expirent (60 jours) ----------
// 5 jours avant : rappel au vendeur (« toujours disponible ? »). À la date : l'annonce passe « expirée » (invisible), prolongeable en un clic.
export async function expireListings() {
  const soon = await many(`UPDATE listings l SET expiry_warned=true FROM users u WHERE u.id=l.user_id AND l.status='active' AND NOT l.expiry_warned
    AND l.expires_at < now() + interval '5 days' RETURNING l.id, l.title, l.user_id, u.email, u.notify`);
  for (const r of soon) {
    notifyUser(r.user_id, { title: 'Ton annonce expire bientôt', body: `« ${r.title} » est-elle toujours disponible ? Prolonge-la en un clic.`, url: `/me`, tag: `exp-${r.id}` }).catch(() => {});
    if (r.email && r.notify) sendMail(r.email, `Swikna : « ${r.title} » expire dans 5 jours`, `Ahla !\n\nTon annonce « ${r.title} » sera retirée dans 5 jours.\nElle est toujours disponible ? Ouvre « Moi » sur Swikna et touche « Prolonger » (c'est gratuit) : ${process.env.PUBLIC_URL || ''}/me\n\nDéjà vendue ? Marque-la « Vendue », ça aide les acheteurs.\n\nL'équipe Swikna`).catch(() => {});
  }
  const gone = await q(`UPDATE listings SET status='expired' WHERE status='active' AND expires_at < now()`);
  return { warned: soon.length, expired: gone.rowCount };
}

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
// Un membre peut en bloquer un autre : plus aucun message entre eux, dans un sens comme dans l'autre.
async function blockedBetween(a, b) {
  return !!(await one('SELECT 1 FROM user_blocks WHERE (user_id=$1 AND blocked_id=$2) OR (user_id=$2 AND blocked_id=$1)', [a, b]));
}
api.put('/users/:id/block', requireUser, wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id === req.user.id || !(await one('SELECT 1 FROM users WHERE id=$1', [id]))) return res.sendStatus(404);
  await q('INSERT INTO user_blocks(user_id, blocked_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, id]);
  res.json({ ok: true });
}));
api.delete('/users/:id/block', requireUser, wrap(async (req, res) => {
  await q('DELETE FROM user_blocks WHERE user_id=$1 AND blocked_id=$2', [req.user.id, Number(req.params.id)]);
  res.json({ ok: true });
}));
api.get('/me/blocks', requireUser, wrap(async (req, res) => {
  res.json({ blocks: await many(`SELECT u.id, split_part(coalesce(u.display_name,'?'),' ',1) AS name, b.created_at FROM user_blocks b JOIN users u ON u.id=b.blocked_id WHERE b.user_id=$1 ORDER BY b.created_at DESC`, [req.user.id]) });
}));

api.post('/conversations', requireUser, limiter(30, 60), wrap(async (req, res) => {
  if (!profileComplete(req.user)) return bad(res, 'profile_needed');
  const l = await one(`SELECT id, user_id, category, governorate, price FROM listings WHERE id=$1 AND status='active'`, [Number(req.body.listingId)]);
  if (!l) return res.sendStatus(404);
  if (l.user_id === req.user.id) return bad(res, 'own_listing');
  if (await blockedBetween(req.user.id, l.user_id)) return res.status(403).json({ error: 'blocked' });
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
const RISKY = /\b(rib|iban|virement|d17|e-?dinar|flouci|avance|acompte|arr?h?ou?bou?n|3arbou?n|3rbou?n|payer? (avant|d'abord|en avance)|paiement (avant|d'avance|anticipe)|khal+e?s 9bal|ab3ath (el|l) ?flous|b3athli (el|l) ?flous|western|moneygram|ria money|mandat (minute|cash)|carte (bancaire|bleue)|numero de (ta |la )?carte|cvv|code (de )?(confirmation|verification|validation|sms|recu)|a3tini (el|l) ?code|ab3athli (el|l) ?code|douane|frais de (livraison|transport|dossier) (a|à) payer|transfert d'argent|send (me )?(the )?code|pay (first|in advance)|wire transfer)\b|https?:\/\/|www\.|عربون|ابعثلي الكود|خلّص قبل|خلص قبل|حوالة|فيرمون|رقم البطاقة|ادفع مسبقا|الدفع مسبقا|ارسل المبلغ/i;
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
  const otherId = c.buyer_id === req.user.id ? c.seller_id : c.buyer_id;
  const bl = after ? null : await one('SELECT bool_or(user_id=$1) me, bool_or(user_id=$2) them FROM user_blocks WHERE (user_id=$1 AND blocked_id=$2) OR (user_id=$2 AND blocked_id=$1)', [req.user.id, otherId]);
  res.json({ conversation: { id: c.id, listingId: c.listing_id, title: c.title, price: c.price, otherName: c.other_name, otherId, canReview, blockedByMe: !!bl?.me, blockedMe: !!bl?.them }, messages: msgs });
}));

api.post('/conversations/:id/messages', requireUser, limiter(60, 5), wrap(async (req, res) => {
  const c = await myConversation(req);
  if (!c) return res.sendStatus(404);
  const body = str(req.body.body, 2000);
  if (!body) return bad(res, 'empty');
  if (rude(res, body)) return;
  if (await blockedBetween(c.buyer_id, c.seller_id)) return res.status(403).json({ error: 'blocked' });
  const m = await one('INSERT INTO messages(conversation_id, sender_id, body) VALUES ($1,$2,$3) RETURNING id, body, created_at, true AS mine', [c.id, req.user.id, body]);
  await q('UPDATE conversations SET last_at=now(), hidden_buyer=FALSE, hidden_seller=FALSE WHERE id=$1', [c.id]);
  const other = c.buyer_id === req.user.id ? c.seller_id : c.buyer_id;
  notifyUser(other, { title: `${req.user.display_name} · ${c.title}`, body: body.slice(0, 120), url: `/c/${c.id}`, tag: `conv-${c.id}` }).catch(() => {});
  res.json({ message: m });
}));

// Signaler un message reçu (insulte, arnaque, harcèlement…). Seul ce message est copié pour l'équipe : le reste de la conversation n'est jamais lu.
api.post('/conversations/:id/messages/:mid/report', requireUser, limiter(20, 60), wrap(async (req, res) => {
  const c = await myConversation(req);
  if (!c) return res.sendStatus(404);
  const m = await one(`SELECT id, sender_id, body FROM messages WHERE id=$1 AND conversation_id=$2 AND sender_id<>$3 AND deleted_at IS NULL`, [Number(req.params.mid) || 0, c.id, req.user.id]);
  if (!m) return res.sendStatus(404);
  await q(`INSERT INTO message_reports(message_id, conversation_id, sender_id, reporter_id, body, reason) VALUES ($1,$2,$3,$4,$5,$6)
    ON CONFLICT (message_id, reporter_id) DO NOTHING`, [m.id, c.id, m.sender_id, req.user.id, m.body, str(req.body?.reason, 300) || null]);
  res.json({ ok: true });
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
  if (rude(res, text, value)) return;
  await q(`INSERT INTO rjab_learned(kind, text, value) VALUES ($1,$2,$3)`, [kind, text, value]);
  await q(`UPDATE rjab_misses SET handled=true WHERE lower(text)=lower($1)`, [req.body.miss || text]);
  await loadLearned();
  res.json({ ok: true });
}));
api.post('/admin/rjab/ignore', requireUser, requireAdmin, wrap(async (req, res) => {
  await q(`UPDATE rjab_misses SET handled=true WHERE lower(text)=lower($1)`, [str(req.body.text, 200)]);
  res.json({ ok: true });
}));
// Rjab hybride : réponses retenues de Groq (l'admin peut retirer une mauvaise réponse).
api.get('/admin/rjab/ai', requireUser, requireAdmin, wrap(async (_req, res) => {
  const answers = await many(`SELECT id::int, text, lang, reply, hits, up, down, source, note, created_at FROM rjab_ai_answers WHERE enabled ORDER BY id DESC LIMIT 200`);
  res.json({ status: aiStatus(), answers });
}));
// Corriger en direct : nouvelle réponse (ou blocage) pour une phrase, avec une note ; mots faux → bons mots.
api.post('/admin/rjab/fix', requireUser, requireAdmin, wrap(async (req, res) => {
  const b = req.body || {};
  const out = await fixAnswer({ text: str(b.text, 200), lang: str(b.lang, 4), reply: str(b.reply, 600), note: str(b.note, 200) });
  if (!out) return bad(res, 'bad_text');
  if (b.voteId) await q(`UPDATE rjab_votes SET handled=true WHERE id=$1`, [Number(b.voteId) || 0]);
  await alog(req, out.blocked ? 'rjab_ai_block' : 'rjab_ai_fix', 'rjab', out.id || null, str(b.note, 200));
  res.json({ ok: true, ...out });
}));
api.get('/admin/rjab/fixes', requireUser, requireAdmin, (_req, res) => res.json({ fixes: listFixes() }));
api.post('/admin/rjab/fixes', requireUser, requireAdmin, wrap(async (req, res) => {
  if (!await addFix(req.body.bad, req.body.good, req.body.note)) return bad(res, 'bad_word');
  await alog(req, 'rjab_fix_word', 'rjab', null, str(req.body.bad, 40)); res.json({ fixes: listFixes() });
}));
api.delete('/admin/rjab/fixes/:bad', requireUser, requireAdmin, wrap(async (req, res) => { await delFix(req.params.bad); res.json({ fixes: listFixes() }); }));
api.get('/admin/rjab/votes', requireUser, requireAdmin, wrap(async (_req, res) => res.json(await voteStats())));
api.post('/admin/rjab/votes/:id/seen', requireUser, requireAdmin, wrap(async (req, res) => {
  await q(`UPDATE rjab_votes SET handled=true WHERE id=$1`, [Number(req.params.id) || 0]); res.json({ ok: true });
}));
api.post('/admin/rjab/ai/:id/keep', requireUser, requireAdmin, wrap(async (req, res) => {
  await keepAnswer(req.params.id); await loadAiMemory(); await alog(req, 'rjab_ai_keep', 'rjab', Number(req.params.id) || null, '');
  res.json({ ok: true });
}));
api.delete('/admin/rjab/ai/:id', requireUser, requireAdmin, wrap(async (req, res) => {
  await q(`UPDATE rjab_ai_answers SET enabled=false WHERE id=$1`, [Number(req.params.id) || 0]);
  await loadAiMemory(); await alog(req, 'rjab_ai_del', 'rjab', Number(req.params.id) || null, '');
  res.json({ ok: true });
}));
// Panneau « Rjab × Groq » : interrupteur, compteurs, session d'apprentissage.
async function groqStats() {
  const c = (await many(`SELECT count(*) FILTER (WHERE source='groq')::int live, count(*) FILTER (WHERE source='groq_batch')::int batch,
    coalesce(sum(hits),0)::int hits FROM rjab_ai_answers WHERE enabled`))[0];
  return { ...aiStatus(), learnedLive: c.live, learnedBatch: c.batch, reused: c.hits, pending: (await pendingMisses(BATCH_MAX)).length, batchMax: BATCH_MAX, job: batchState() };
}
api.get('/admin/groq/stats', requireUser, requireAdmin, wrap(async (_req, res) => res.json(await groqStats())));
api.post('/admin/groq/toggle', requireUser, requireAdmin, wrap(async (req, res) => {
  const on = typeof req.body.on === 'boolean' ? req.body.on : !aiStatus().enabled;
  await setGroqEnabled(on); await alog(req, on ? 'groq_on' : 'groq_off', 'rjab', null, '');
  res.json(await groqStats());
}));
api.post('/admin/groq/learn-batch', requireUser, requireAdmin, wrap(async (req, res) => {
  const r = await startBatch();
  if (r.error) return res.status(r.error === 'running' ? 409 : 400).json({ error: r.error });
  await alog(req, 'groq_batch', 'rjab', null, `${r.total} phrase(s)`);
  res.json(await groqStats());
}));
api.delete('/admin/rjab/learned/:id', requireUser, requireAdmin, wrap(async (req, res) => {
  await q(`DELETE FROM rjab_learned WHERE id=$1`, [Number(req.params.id) || 0]);
  await loadLearned();
  res.json({ ok: true });
}));

// ---------- Cerveau de 3am Rjab (/admin) : mots, phrases, réponses, test ----------
const BRAIN_KINDS = ['cat', 'gov', 'syn'];
const nrmW = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'`]/g, ' ').replace(/[^\p{L}\p{N}+\s]/gu, ' ').replace(/\s+/g, ' ').trim();
async function brainWords() {
  const db = await many('SELECT id::int, word, kind, value, lang, enabled, created_at FROM rjab_words ORDER BY id DESC');
  const learned = await many(`SELECT id::int, text AS word, value, source, lang, created_at FROM rjab_learned WHERE kind='word' ORDER BY id DESC`);
  const off = new Set(db.filter((r) => !r.enabled).map((r) => r.kind + '|' + nrmW(r.word)));
  const base = brainBase().filter((b) => !off.has(b.kind + '|' + nrmW(b.word)));
  return [
    ...db.filter((r) => r.enabled).map((r) => ({ ...r, source: 'admin' })),
    ...learned.map((r) => ({ id: r.id, word: r.word, kind: 'syn', value: r.value, lang: r.lang || wordLang(r.word), source: r.source === 'auto' ? 'auto' : 'ecole', created_at: r.created_at })),
    ...base,
  ];
}
api.get('/admin/brain', requireUser, requireAdmin, wrap(async (req, res) => {
  const all = await brainWords();
  const qs = nrmW(req.query.q), lang = str(req.query.lang, 4), kind = str(req.query.kind, 4);
  const rows = all.filter((w) => (!qs || nrmW(w.word).includes(qs) || nrmW(w.value).includes(qs)) && (!lang || w.lang === lang) && (!kind || w.kind === kind));
  const phrases = (await many(`SELECT count(*)::int n FROM rjab_learned WHERE kind='intent'`))[0].n;
  const byLang = {}; for (const w of all) byLang[w.lang || '?'] = (byLang[w.lang || '?'] || 0) + 1;
  res.json({ words: rows.slice(0, 300), total: rows.length, counts: { words: all.length, byLang, phrases: CORPUS.length + phrases, replies: Object.keys(REPLIES).length },
    categories: CATEGORIES.map((c) => ({ id: c.id, fr: c.fr })), governorates: GOVERNORATES.map((g) => ({ id: g.id, fr: g.fr })), langs: LANG_NAMES });
}));
async function addBrainWord(b) {
  const kind = BRAIN_KINDS.includes(b.kind) ? b.kind : null;
  const word = nrmW(str(b.word, 60)), value = kind === 'syn' ? nrmW(str(b.value, 60)) : str(b.value, 30);
  const lang = Object.keys(LANG_NAMES).includes(b.lang) ? b.lang : null;
  if (!kind || word.length < 2 || !value) return 'bad_word';
  if (kind === 'cat' && !isCategory(value)) return 'bad_category';
  if (kind === 'gov' && !isGovernorate(value)) return 'bad_governorate';
  if (findBadWord(word, value)) return 'bad_words';
  await q(`INSERT INTO rjab_words(word, kind, value, lang, enabled) VALUES ($1,$2,$3,$4,true)
    ON CONFLICT (word, kind) DO UPDATE SET value=EXCLUDED.value, lang=EXCLUDED.lang, enabled=true`, [word, kind, value, lang]);
  return null;
}
api.post('/admin/brain/words', requireUser, requireAdmin, wrap(async (req, res) => {
  const err = await addBrainWord(req.body);
  if (err) return bad(res, err);
  await loadLearned(); await alog(req, 'brain_add', 'word', null, `${req.body.word} → ${req.body.value}`);
  res.json({ ok: true });
}));
// Retirer un mot : de base → désactivé (réactivable) ; ajouté par l'admin → effacé ; appris (école, tout seul) → effacé.
api.post('/admin/brain/words/remove', requireUser, requireAdmin, wrap(async (req, res) => {
  const b = req.body; const word = nrmW(str(b.word, 60));
  if (['ecole', 'auto'].includes(b.source)) await q(`DELETE FROM rjab_learned WHERE id=$1 AND kind='word'`, [Number(b.id) || 0]);
  else if (b.source === 'admin') await q('DELETE FROM rjab_words WHERE id=$1', [Number(b.id) || 0]);
  else if (BRAIN_KINDS.includes(b.kind) && word) await q(`INSERT INTO rjab_words(word, kind, value, enabled) VALUES ($1,$2,$3,false) ON CONFLICT (word, kind) DO UPDATE SET enabled=false`, [word, b.kind, str(b.value, 60) || '-']);
  await loadLearned(); await alog(req, 'brain_del', 'word', null, `${b.word} (${b.kind})`);
  res.json({ ok: true });
}));
api.get('/admin/brain/words.csv', requireUser, requireAdmin, wrap(async (_req, res) => {
  const all = await brainWords();
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  res.set('Content-Disposition', 'attachment; filename="cerveau-rjab-mots.csv"').type('text/csv; charset=utf-8')
    .send('\ufeffmot;type;valeur;langue;source\n' + all.map((w) => [w.word, w.kind, w.value, w.lang, w.source].map(cell).join(';')).join('\n'));
}));
// Import : une ligne par mot « mot;type;valeur;langue » (type = cat, gov ou syn).
api.post('/admin/brain/import', requireUser, requireAdmin, wrap(async (req, res) => {
  const lines = String(req.body.csv || '').slice(0, 200_000).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let added = 0; const errors = [];
  for (const [i, line] of lines.entries()) {
    const [word, kind, value, lang] = line.split(/[;,\t]/).map((x) => x.replace(/^"|"$/g, '').trim());
    if (i === 0 && /^(mot|word)$/i.test(word)) continue;
    const err = await addBrainWord({ word, kind, value, lang });
    if (err) errors.push({ line: i + 1, error: err }); else added++;
  }
  await loadLearned(); await alog(req, 'brain_import', 'word', null, `${added} mots`);
  res.json({ added, errors: errors.slice(0, 50) });
}));
api.get('/admin/brain/phrases', requireUser, requireAdmin, wrap(async (req, res) => {
  const qs = nrmW(req.query.q);
  const learned = await many(`SELECT id::int, text, value AS intent, source, created_at FROM rjab_learned WHERE kind='intent' ORDER BY id DESC`);
  const base = CORPUS.filter(([, e]) => e.i).map(([text, e]) => ({ text, intent: e.i, source: 'base' }));
  const rows = [...learned.map((r) => ({ ...r, source: r.source === 'auto' ? 'auto' : 'ecole' })), ...base].filter((r) => !qs || nrmW(r.text).includes(qs));
  res.json({ phrases: rows.slice(0, 300), total: rows.length, intents: TEACHABLE });
}));
api.get('/admin/brain/replies', requireUser, requireAdmin, wrap(async (_req, res) => res.json({ replies: allReplies(), langs: LANG_NAMES })));
api.put('/admin/brain/replies', requireUser, requireAdmin, wrap(async (req, res) => {
  const key = str(req.body.key, 60), lang = str(req.body.lang, 4), text = str(req.body.text, 1500).trim();
  if (!REPLIES[key] || !LANGS.includes(lang)) return bad(res, 'bad_reply');
  if (text) {
    // Mêmes {variables} que la phrase de base, et jamais de grossièreté.
    const ref = [REPLIES[key][lang], REPLIES[key].fr].find((x) => x != null);
    const want = placeholders(Array.isArray(ref) ? ref.join(' ') : ref).filter((v) => !['{s}', '{es}', '{name}'].includes(v));
    const got = placeholders(text);
    const missing = want.filter((v) => !got.includes(v));
    if (missing.length) return bad(res, 'missing_vars', { vars: missing });
    if (rude(res, text)) return;
  }
  await setReply(key, lang, text);
  await alog(req, 'brain_reply', 'reply', null, `${key}.${lang}`);
  res.json({ ok: true });
}));
// Tester une phrase : langue, intention, filtres, réponse — sans rien enregistrer.
api.post('/admin/brain/test', requireUser, requireAdmin, wrap(async (req, res) => {
  const text = str(req.body.text, 300);
  const info = detectLangInfo(text);
  const out = await rjabAnswer(text, str(req.body.uiLang, 2) || 'fr', null, '', { noLog: true });
  res.json({ text, lang: out.lang, sure: info.sure, intent: out.intent, filters: out.filters || {}, reply: out.reply, learned: out.learned || null, bad: findBadWord(text) });
}));

// ---------- Administration (réservée aux comptes admin ; chaque action est journalisée) ----------
const alog = (req, action, type, id, details) => q('INSERT INTO admin_log(admin_id, action, target_type, target_id, details) VALUES ($1,$2,$3,$4,$5)',
  [req.user.id, action, type, id ?? null, details ? String(details).slice(0, 500) : null]);

// Repartir à zéro avant la mise en production.
//  - scope 'demo' : retire seulement les vendeurs et annonces de démonstration (créés par seed.js).
//  - scope 'all'  : retire toutes les annonces, conversations, favoris, alertes, avis, signalements, abonnements,
//                   et tous les comptes sauf les administrateurs. Les réglages, mots et le cerveau de Rjab restent.
// Dans les deux cas, la démo n'est plus jamais recréée au démarrage. Il faut taper EFFACER pour confirmer.
const DEMO_USERS = `phone LIKE '+2162000000_' AND email IS NULL AND role<>'admin'`;
api.get('/admin/reset', requireUser, requireAdmin, wrap(async (_req, res) => {
  const [d, a] = await Promise.all([
    one(`SELECT count(*)::int users, (SELECT count(*)::int FROM listings WHERE user_id IN (SELECT id FROM users WHERE ${DEMO_USERS})) listings FROM users WHERE ${DEMO_USERS}`),
    one(`SELECT (SELECT count(*)::int FROM users WHERE role<>'admin') users, (SELECT count(*)::int FROM listings) listings, (SELECT count(*)::int FROM messages) messages`),
  ]);
  res.json({ demo: d, all: a });
}));
api.post('/admin/reset', requireUser, requireAdmin, limiter(5, 3600), wrap(async (req, res) => {
  const scope = req.body.scope === 'all' ? 'all' : 'demo';
  if (req.body.confirm !== 'EFFACER') return bad(res, 'confirm_needed');
  let users, listings;
  if (scope === 'demo') {
    listings = (await q(`DELETE FROM listings WHERE user_id IN (SELECT id FROM users WHERE ${DEMO_USERS})`)).rowCount;
    users = (await q(`DELETE FROM users WHERE ${DEMO_USERS}`)).rowCount;
  } else {
    listings = (await q('DELETE FROM listings')).rowCount;
    // Une seule requête (et une seule transaction) pour vider les tables liées, y compris les lignes des admins.
    await q(['message_reports', 'messages', 'conversations', 'favorites', 'saved_searches', 'reviews', 'reports', 'follows', 'interest_events', 'user_blocks'].map((t) => `DELETE FROM ${t}`).join(';'));
    users = (await q(`DELETE FROM users WHERE role<>'admin' AND id<>$1`, [req.user.id])).rowCount;
  }
  await q(`INSERT INTO settings(key, value) VALUES ('demo_seed','off') ON CONFLICT (key) DO UPDATE SET value='off'`);
  await alog(req, 'reset', 'site', null, `${scope} : ${listings} annonce(s), ${users} compte(s)`);
  res.json({ ok: true, scope, listings, users });
}));

api.get('/admin/stats', requireUser, requireAdmin, wrap(async (_req, res) => {
  const s = await one(`SELECT
    (SELECT count(*)::int FROM users) users,
    (SELECT count(*)::int FROM users WHERE created_at > now() - interval '7 days') users7,
    (SELECT count(*)::int FROM users WHERE created_at > now() - interval '1 day') users1,
    (SELECT count(DISTINCT user_id)::int FROM sessions WHERE created_at > now() - interval '7 days') active7,
    (SELECT count(*)::int FROM listings WHERE status='active') listings,
    (SELECT count(*)::int FROM listings WHERE created_at > now() - interval '7 days' AND status<>'deleted') listings7,
    (SELECT count(*)::int FROM messages WHERE created_at > now() - interval '7 days') messages7,
    (SELECT count(*)::int FROM reports WHERE status='open') + (SELECT count(*)::int FROM message_reports WHERE status='open') reports,
    (SELECT count(*)::int FROM users WHERE banned OR suspended_until > now()) blocked`);
  const days = await many(`SELECT to_char(g.day, 'DD/MM') d,
      (SELECT count(*)::int FROM users WHERE created_at::date = g.day::date) u,
      (SELECT count(*)::int FROM listings WHERE created_at::date = g.day::date) l
    FROM generate_series(current_date - 13, current_date, interval '1 day') g(day) ORDER BY g.day`);
  res.json({ stats: s, days });
}));

const USER_COLS = `u.id, u.display_name, u.email, u.phone, u.governorate, u.role, u.banned, u.verified, u.suspended_until, u.mod_note, u.created_at, u.phone_verified_at,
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
  const [listings, reports, log, msgReports] = await Promise.all([
    many(`SELECT id, title, price, status, views, created_at FROM listings WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100`, [id]),
    many(`SELECT r.id, r.reason, r.status, r.created_at, l.id listing_id, l.title FROM reports r JOIN listings l ON l.id=r.listing_id WHERE l.user_id=$1 ORDER BY r.created_at DESC LIMIT 50`, [id]),
    many(`SELECT g.action, g.details, g.created_at, a.display_name admin FROM admin_log g LEFT JOIN users a ON a.id=g.admin_id WHERE g.target_type='user' AND g.target_id=$1 ORDER BY g.created_at DESC LIMIT 30`, [id]),
    many(`SELECT id, body, reason, status, created_at FROM message_reports WHERE sender_id=$1 ORDER BY created_at DESC LIMIT 50`, [id]),
  ]);
  res.json({ user, listings, reports, log, msgReports });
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
  } else if (action === 'wa_reset') {
    // Retirer la vérification WhatsApp : le ✅ disparaît, le numéro reste, le membre peut tout refaire depuis son profil.
    // Possible aussi sur un compte admin (utile pour tester le parcours soi-même).
    await q('UPDATE users SET phone_verified_at=NULL WHERE id=$1', [id]);
    await q('DELETE FROM phone_checks WHERE user_id=$1', [id]);
  } else return bad(res, 'bad_action');
  await alog(req, action, 'user', id, [action === 'suspend' ? `${Math.min(365, Math.max(1, Number(req.body.days) || 7))} j` : '', reason].filter(Boolean).join(' · '));
  res.json({ ok: true });
}));

api.get('/admin/reports', requireUser, requireAdmin, wrap(async (_req, res) => {
  res.json({ reports: await many(`SELECT r.id, r.reason, r.created_at, l.id AS listing_id, l.title, l.status, l.user_id, u.display_name AS seller_name,
      (SELECT count(*)::int FROM reports x WHERE x.listing_id=l.id AND x.status='open') n
    FROM reports r JOIN listings l ON l.id=r.listing_id JOIN users u ON u.id=l.user_id WHERE r.status='open' ORDER BY r.created_at DESC LIMIT 200`),
    messages: await many(`SELECT r.id, r.body, r.reason, r.created_at, r.conversation_id, r.sender_id, s.display_name AS sender_name, r.reporter_id, p.display_name AS reporter_name,
        (SELECT count(*)::int FROM message_reports x WHERE x.sender_id=r.sender_id) n, l.title
      FROM message_reports r JOIN users s ON s.id=r.sender_id LEFT JOIN users p ON p.id=r.reporter_id
      LEFT JOIN conversations c ON c.id=r.conversation_id LEFT JOIN listings l ON l.id=c.listing_id
      WHERE r.status='open' ORDER BY r.created_at DESC LIMIT 200`) });
}));
// Signalement de message traité (après avoir, si besoin, suspendu l'auteur depuis sa fiche).
api.post('/admin/message-reports/:id', requireUser, requireAdmin, wrap(async (req, res) => {
  const r = await one(`UPDATE message_reports SET status='done', done_at=now() WHERE id=$1 AND status='open' RETURNING id, sender_id`, [Number(req.params.id) || 0]);
  if (!r) return res.sendStatus(404);
  await alog(req, 'msg_report_done', 'user', r.sender_id, `signalement de message #${r.id}`);
  res.json({ ok: true });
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
api.get('/admin/words', requireUser, requireAdmin, wrap(async (_req, res) => res.json({ words: customWords(), good: goodWords() })));
api.post('/admin/words', requireUser, requireAdmin, wrap(async (req, res) => {
  const w = str(req.body.word, 40).toLowerCase().trim();
  if (w.length < 2) return bad(res, 'bad_word');
  // good = mot autorisé malgré le filtre (faux positif) ; sinon mot interdit.
  if (req.body.good) { if (req.body.remove) await delGoodWord(w); else await addGoodWord(w); }
  else if (req.body.remove) await delBadWord(w); else await addBadWord(w);
  await alog(req, (req.body.good ? 'good_' : 'word_') + (req.body.remove ? 'del' : 'add'), 'word', null, w);
  res.json({ words: customWords(), good: goodWords() });
}));
// Vérifier une phrase avec le filtre (pour l'admin).
api.post('/admin/words/check', requireUser, requireAdmin, wrap(async (req, res) => res.json({ bad: findBadWord(str(req.body.text, 500)) })));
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

// ---------- Double sécurité TOTP + Bureau virtuel (/admin/bureau) ----------
// La page du bureau est protégée en plus par un code à 6 chiffres d'une appli type Google Authenticator.
// L'admin scanne un QR une seule fois ; le jeton de passage (cookie) dure 12 h.
const BUREAU_COOKIE = 'bu_tok';
const bureauCookieOpts = () => ({ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 12 * 3600 * 1000 });

// État TOTP du compte connecté : setup requis, en cours, activé, et nombre de codes de secours restants.
api.get('/admin/totp', requireUser, requireAdmin, wrap(async (req, res) => {
  const row = await getTotp(req.user.id);
  const unlocked = await totpSessionValid(req.user.id, req.cookies?.[BUREAU_COOKIE]);
  res.json({
    hasSecret: !!row?.secret_b32, activatedAt: row?.activated_at || null,
    pending: !!row?.pending_b32, backups: (row?.backup_codes || []).length,
    unlocked,
  });
}));
api.post('/admin/totp/setup', requireUser, requireAdmin, limiter(10, 60), wrap(async (req, res) => {
  const row = await getTotp(req.user.id);
  if (row?.secret_b32) return bad(res, 'already_setup');
  const secret = await startTotpSetup(req.user.id);
  const account = req.user.email || req.user.phone || ('admin#' + req.user.id);
  res.json({ secret, url: otpauthUrl({ account, issuer: 'Swikna Bureau', secretB32: secret }) });
}));
api.post('/admin/totp/confirm', requireUser, requireAdmin, limiter(20, 60), wrap(async (req, res) => {
  const out = await confirmTotpSetup(req.user.id, str(req.body.code, 10));
  if (!out.ok) return bad(res, out.reason || 'bad_code');
  const token = await openTotpSession(req.user.id);
  res.cookie(BUREAU_COOKIE, token, bureauCookieOpts());
  res.json({ ok: true, backups: out.backups });
}));
api.post('/admin/totp/check', requireUser, requireAdmin, limiter(30, 60), wrap(async (req, res) => {
  const out = await checkTotpCode(req.user.id, str(req.body.code, 20));
  if (!out.ok) return bad(res, out.reason || 'bad_code');
  const token = await openTotpSession(req.user.id);
  res.cookie(BUREAU_COOKIE, token, bureauCookieOpts());
  res.json({ ok: true, usedBackup: !!out.usedBackup });
}));
api.post('/admin/totp/lock', requireUser, requireAdmin, wrap(async (req, res) => {
  await closeTotpSession(req.cookies?.[BUREAU_COOKIE]);
  res.clearCookie(BUREAU_COOKIE, { path: '/' });
  res.json({ ok: true });
}));
api.post('/admin/totp/reset', requireUser, requireAdmin, limiter(5, 3600), wrap(async (req, res) => {
  await resetTotp(req.user.id);
  res.clearCookie(BUREAU_COOKIE, { path: '/' });
  await alog(req, 'totp_reset', 'user', req.user.id, '2FA remise à zéro par le titulaire du compte');
  res.json({ ok: true });
}));

// Toutes les routes bureau exigent TOTP en plus d'admin.
async function requireBureau(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'forbidden' });
  const ok = await totpSessionValid(req.user.id, req.cookies?.[BUREAU_COOKIE]);
  if (!ok) return res.status(403).json({ error: 'totp_required' });
  next();
}

api.get('/admin/bureau/state', requireUser, requireAdmin, wrap(async (_req, res) => {
  const [s, personas] = await Promise.all([bureauState(), Promise.resolve(Object.entries(PERSONAS).map(([k, p]) => ({ key: k, name: p.name, title: p.title, role: p.role, tone: p.tone })))]);
  res.json({ ...s, personas });
}));
api.get('/admin/bureau/suggestions', requireUser, requireBureau, wrap(async (_req, res) => {
  res.json(await suggestMissions());
}));
api.post('/admin/bureau/mission', requireUser, requireBureau, limiter(30, 60), wrap(async (req, res) => {
  const persona = str(req.body.persona, 20);
  const instruction = str(req.body.instruction, 2000);
  const out = await runMission({ persona, instruction, trigger: req.body.trigger === 'chip' ? 'chip' : 'free' });
  await alog(req, 'bureau_mission', 'bureau', null, `${persona}: ${out.ok ? '#' + out.draftId : out.reason}`);
  res.json(out);
}));
api.get('/admin/bureau/day', requireUser, requireBureau, wrap(async (req, res) => {
  const day = String(req.query.day || '').match(/^\d{4}-\d{2}-\d{2}$/) ? req.query.day : null;
  res.json(await readDay(day));
}));
api.post('/admin/bureau/run', requireUser, requireBureau, limiter(10, 60), wrap(async (req, res) => {
  const force = req.body?.force === true || req.body?.force === 'true';
  const out = await runBureau({ force, trigger: 'manual' });
  await alog(req, 'bureau_run', 'bureau', null, `résultat ${out.reason || 'ok'}`);
  res.json(out);
}));
api.post('/admin/bureau/toggle', requireUser, requireBureau, wrap(async (req, res) => {
  const on = await setBureauEnabled(!!req.body?.on);
  await alog(req, on ? 'bureau_on' : 'bureau_off', 'bureau', null, null);
  res.json({ enabled: on });
}));
api.post('/admin/bureau/drafts/:id/decide', requireUser, requireBureau, wrap(async (req, res) => {
  const decision = str(req.body.decision, 20);
  if (!['approve', 'reject'].includes(decision)) return bad(res, 'bad_decision');
  const out = await decideDraft(req.params.id, decision, req.user, str(req.body.note, 400));
  if (!out) return res.status(404).json({ error: 'not_found' });
  await alog(req, 'bureau_' + decision, 'draft', Number(req.params.id) || 0, str(req.body.note, 200));
  res.json(out);
}));
api.put('/admin/bureau/drafts/:id', requireUser, requireBureau, wrap(async (req, res) => {
  const out = await editDraft(req.params.id, str(req.body.title, 200), str(req.body.body, 4000));
  if (!out) return res.status(404).json({ error: 'not_found_or_decided' });
  res.json(out);
}));

// ---- Publication Meta (Facebook Page + Instagram pro) depuis un brouillon validé ----
// La config vit dans les variables Render : META_FB_PAGE_ID, META_FB_PAGE_TOKEN, META_IG_USER_ID.
api.get('/admin/bureau/meta/status', requireUser, requireBureau, wrap(async (_req, res) => {
  res.json(await metaStatus());
}));
api.get('/admin/bureau/meta/history', requireUser, requireBureau, wrap(async (req, res) => {
  res.json({ history: await metaHistory(req.query.limit) });
}));

// Lit les commentaires de la Page et prépare des brouillons de réponse (rien n'est envoyé ici).
api.post('/admin/bureau/meta/comments', requireUser, requireBureau, limiter(10, 60), wrap(async (req, res) => {
  if (!(await metaConfiguredAsync())) return res.status(409).json({ error: 'meta_not_configured' });
  const out = await draftCommentReplies();
  await alog(req, 'meta_comments', 'bureau', null, out.ok ? `${out.drafted} brouillon(s)` : String(out.reason || ''));
  res.json(out);
}));

async function approvedDraftOr404(req, res) {
  const id = Number(req.params.id) || 0;
  const row = await one(`SELECT id::int, kind, meta, title, body, status FROM bureau_drafts WHERE id=$1`, [id]);
  if (!row) { res.status(404).json({ error: 'not_found' }); return null; }
  if (row.status !== 'approved') { res.status(409).json({ error: 'not_approved' }); return null; }
  return row;
}

api.post('/admin/bureau/drafts/:id/publish-fb', requireUser, requireBureau, limiter(10, 60), wrap(async (req, res) => {
  if (!(await metaConfiguredAsync())) return res.status(409).json({ error: 'meta_not_configured' });
  const draft = await approvedDraftOr404(req, res); if (!draft) return;
  // Réponse à un commentaire : on envoie exactement le texte validé, sous le commentaire d'origine.
  if (draft.kind === 'reply_fb') {
    const out = await replyToComment({ draftId: draft.id, commentId: draft.meta?.commentId, text: draft.body });
    await alog(req, out.ok ? 'meta_reply_ok' : 'meta_reply_ko', 'draft', draft.id, out.ok ? (out.externalId || '') : (out.error || ''));
    return res.status(out.ok ? 200 : 502).json(out);
  }
  const text = str(req.body?.text, 5000) || `${draft.title}\n\n${draft.body}`.trim();
  const imageUrl = str(req.body?.imageUrl, 500) || null;
  const out = await publishToFacebook({ draftId: draft.id, text, imageUrl });
  await alog(req, out.ok ? 'meta_fb_ok' : 'meta_fb_ko', 'draft', draft.id, out.ok ? (out.externalId || '') : (out.error || ''));
  res.status(out.ok ? 200 : 502).json(out);
}));
api.post('/admin/bureau/drafts/:id/publish-ig', requireUser, requireBureau, limiter(10, 60), wrap(async (req, res) => {
  if (!(await metaInstaReadyAsync())) return res.status(409).json({ error: 'meta_not_configured' });
  const draft = await approvedDraftOr404(req, res); if (!draft) return;
  const caption = str(req.body?.text, 2200) || `${draft.title}\n\n${draft.body}`.trim();
  const imageUrl = str(req.body?.imageUrl, 500);
  if (!imageUrl) return bad(res, 'image_required');
  const out = await publishToInstagram({ draftId: draft.id, caption, imageUrl });
  await alog(req, out.ok ? 'meta_ig_ok' : 'meta_ig_ko', 'draft', draft.id, out.ok ? (out.externalId || '') : (out.error || ''));
  res.status(out.ok ? 200 : 502).json(out);
}));

// ---- OAuth : connecter / déconnecter Facebook depuis le bureau --------------------------------
// 1) Start : l'admin clique "Connecter Facebook". On génère l'URL de Facebook et on la renvoie.
// 2) Callback : Facebook rappelle le navigateur sur /api/admin/bureau/meta/oauth/callback?code=...&state=...
//    On échange le code, on garde le jeton Page longue durée en base, on referme la page vers /admin.
api.get('/admin/bureau/meta/oauth/info', requireUser, requireBureau, wrap(async (_req, res) => {
  res.json({ appConfigured: metaAppConfigured(), redirectUri: metaRedirectUri(), appId: process.env.META_APP_ID || null });
}));
api.post('/admin/bureau/meta/oauth/start', requireUser, requireBureau, limiter(10, 60), wrap(async (req, res) => {
  const out = await metaOauthStartUrl();
  await alog(req, 'meta_oauth_start', 'bureau', null, out.ok ? '' : (out.error || ''));
  res.json(out);
}));
// Le callback n'exige PAS requireBureau (pas de cookie TOTP depuis la redirection Meta) mais exige
// d'être un admin connecté. Le state en base valide l'origine de la requête.
api.get('/admin/bureau/meta/oauth/callback', requireUser, requireAdmin, wrap(async (req, res) => {
  const code = str(req.query.code, 1000);
  const state = str(req.query.state, 200);
  const out = await metaOauthFinish({ code, state });
  await alog(req, out.ok ? 'meta_oauth_ok' : 'meta_oauth_ko', 'bureau', null, out.ok ? (out.pageName || '') : (out.error || ''));
  // On ferme sur une page de résultat qui renvoie vers /admin?t=bureau. En POST pur, un admin peut
  // aussi appeler /meta/oauth/finish ; ici on reste simple : HTML minimal.
  const safe = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const msg = out.ok ? `Facebook connecté ✔ Page : ${safe(out.pageName || '')}${out.igLinked ? ' + Instagram' : ''}` : `Erreur : ${safe(out.error || '')}`;
  res.status(out.ok ? 200 : 400).type('html').send(`<!doctype html><meta charset="utf-8"><title>Swikna · Meta</title><style>body{font-family:system-ui;padding:3em;text-align:center;color:#0B1D3A}a{display:inline-block;background:#E63946;color:#fff;padding:.7em 1.5em;border-radius:999px;text-decoration:none;margin-top:1em}</style><h2>${msg}</h2><a href="/admin?t=bureau">Retour au bureau</a>`);
}));
api.post('/admin/bureau/meta/disconnect', requireUser, requireBureau, wrap(async (req, res) => {
  await clearConnection();
  await alog(req, 'meta_disconnect', 'bureau', null, null);
  res.json({ ok: true });
}));

// ---------- Reprise d'annonces Facebook (/admin/reprises) ----------
// L'admin prépare un brouillon, envoie le message privé lui-même sur Messenger,
// puis publie l'annonce en un tap quand le vendeur dit oui. Rien ne part sans son geste.
const REPOST_DRAFT_COLS = 'id, admin_id, fb_link, fb_profile, fb_text, lang, seller_name, seller_phone, title, price, category, governorate, photo_ids, message, status, listing_id, sent_at, decided_at, published_at, created_at, updated_at';

api.get('/admin/reposts', requireUser, requireAdmin, wrap(async (req, res) => {
  const st = str(req.query.status, 20);
  const where = st && ['draft', 'sent', 'yes', 'no', 'published'].includes(st) ? 'WHERE status=$1' : '';
  const params = where ? [st] : [];
  const rows = await many(`SELECT ${REPOST_DRAFT_COLS} FROM repost_drafts ${where} ORDER BY created_at DESC LIMIT 100`, params);
  const counts = await many(`SELECT status, count(*)::int n FROM repost_drafts GROUP BY status`);
  res.json({ drafts: rows, counts: Object.fromEntries(counts.map((c) => [c.status, c.n])), langs: REPOST_LANG_NAMES, categories: CATEGORIES, governorates: GOVERNORATES });
}));

api.post('/admin/reposts', requireUser, requireAdmin, wrap(async (req, res) => {
  const fbLink = str(req.body.fb_link || req.body.url, 500);
  const fbText = str(req.body.fb_text || req.body.text, 4000);
  // Un brouillon peut naître vide : l'admin ouvre l'éditeur, colle le lien ou le texte dedans,
  // puis clique « Lire depuis Facebook ». La validation des champs se fait au moment de publier.
  const d = repostDetect(fbText);
  const lang = REPOST_LANGS.includes(req.body.lang) ? req.body.lang : d.lang;
  const nameTag = str(req.body.name_tag, 40);
  const message = repostMsg({ kind: 'ask', lang, nameTag });
  // On garde gouvernorat et catégorie seulement s'ils passent la validation du catalogue.
  const detCat = isCategory(d.category) ? d.category : '';
  const detGov = isGovernorate(d.governorate) ? d.governorate : '';
  const row = await one(`INSERT INTO repost_drafts(admin_id, fb_link, fb_text, lang, seller_phone, title, price, category, governorate, message)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING ${REPOST_DRAFT_COLS}`,
    [req.user.id, fbLink, fbText, lang, d.phone, d.title, d.price, detCat, detGov, message]);
  await alog(req, 'repost_new', 'repost', row.id, fbLink || '');
  res.json({ draft: row });
}));

api.get('/admin/reposts/:id', requireUser, requireAdmin, wrap(async (req, res) => {
  const row = await one(`SELECT ${REPOST_DRAFT_COLS} FROM repost_drafts WHERE id=$1`, [Number(req.params.id) || 0]);
  if (!row) return res.sendStatus(404);
  res.json({ draft: row, langs: REPOST_LANG_NAMES, categories: CATEGORIES, governorates: GOVERNORATES });
}));

api.put('/admin/reposts/:id', requireUser, requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const row = await one('SELECT * FROM repost_drafts WHERE id=$1', [id]);
  if (!row) return res.sendStatus(404);
  if (row.status === 'published') return bad(res, 'already_published');
  const b = req.body || {};
  const fbLink = b.fb_link !== undefined ? str(b.fb_link, 500) : row.fb_link;
  const fbProfile = b.fb_profile !== undefined ? str(b.fb_profile, 500) : row.fb_profile;
  const fbText = b.fb_text !== undefined ? str(b.fb_text, 4000) : row.fb_text;
  const lang = REPOST_LANGS.includes(b.lang) ? b.lang : row.lang;
  const sellerName = b.seller_name !== undefined ? str(b.seller_name, 100) : row.seller_name;
  const sellerPhone = b.seller_phone !== undefined ? str(b.seller_phone, 20) : row.seller_phone;
  const title = b.title !== undefined ? str(b.title, 60) : row.title;
  const price = b.price === null || b.price === '' ? null : (b.price !== undefined ? Number(b.price) || null : row.price);
  const category = b.category !== undefined ? (isCategory(b.category) ? b.category : '') : row.category;
  const governorate = b.governorate !== undefined ? (isGovernorate(b.governorate) ? b.governorate : '') : row.governorate;
  const photoIds = Array.isArray(b.photo_ids) ? b.photo_ids.map((x) => Number(x)).filter((n) => Number.isSafeInteger(n) && n > 0).slice(0, 10) : row.photo_ids;
  const nameTag = str(b.name_tag, 40);
  const message = b.message !== undefined && String(b.message).trim()
    ? str(b.message, 2000)
    : repostMsg({ kind: 'ask', lang, nameTag });
  const out = await one(`UPDATE repost_drafts SET fb_link=$2, fb_profile=$3, fb_text=$4, lang=$5, seller_name=$6, seller_phone=$7, title=$8, price=$9, category=$10, governorate=$11, photo_ids=$12, message=$13, updated_at=now() WHERE id=$1 RETURNING ${REPOST_DRAFT_COLS}`,
    [id, fbLink, fbProfile, fbText, lang, sellerName, sellerPhone, title, price, category, governorate, photoIds, message]);
  res.json({ draft: out });
}));

api.post('/admin/reposts/:id/mark-sent', requireUser, requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const out = await one(`UPDATE repost_drafts SET status='sent', sent_at=now(), updated_at=now() WHERE id=$1 AND status IN ('draft','sent') RETURNING ${REPOST_DRAFT_COLS}`, [id]);
  if (!out) return res.sendStatus(404);
  await alog(req, 'repost_sent', 'repost', id, '');
  res.json({ draft: out });
}));

api.post('/admin/reposts/:id/decide', requireUser, requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const choice = String(req.body.choice || '');
  if (!['yes', 'no'].includes(choice)) return bad(res, 'bad_choice');
  const out = await one(`UPDATE repost_drafts SET status=$2, decided_at=now(), updated_at=now() WHERE id=$1 AND status IN ('draft','sent','yes','no') RETURNING ${REPOST_DRAFT_COLS}`, [id, choice]);
  if (!out) return res.sendStatus(404);
  await alog(req, 'repost_' + choice, 'repost', id, '');
  res.json({ draft: out });
}));

api.post('/admin/reposts/:id/publish', requireUser, requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const row = await one('SELECT * FROM repost_drafts WHERE id=$1', [id]);
  if (!row) return res.sendStatus(404);
  if (row.status === 'published') return bad(res, 'already_published');
  if (row.status !== 'yes') return bad(res, 'need_yes');
  if (!row.title || row.title.length < 3) return bad(res, 'title_short');
  if (!isCategory(row.category)) return bad(res, 'bad_category');
  if (!isGovernorate(row.governorate)) return bad(res, 'bad_governorate');
  if (!Array.isArray(row.photo_ids) || row.photo_ids.length === 0) return bad(res, 'photo_needed');
  if (rude(res, row.title, row.fb_text)) return;
  const description = repostDesc({
    text: row.fb_text, phone: row.seller_phone, fbLink: row.fb_profile || row.fb_link,
    sellerName: row.seller_name, rental: repostDetect(row.fb_text).rental,
  });
  const price = row.price == null ? null : Number(row.price);
  const l = await one(`INSERT INTO listings(user_id,title,description,price,category,governorate,city,condition)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [req.user.id, row.title, description, price, row.category, row.governorate, '', 'good']);
  await attachPhotos(req.user.id, l.id, row.photo_ids);
  const thanks = repostMsg({ kind: 'thanks', lang: row.lang, listingUrl: `https://${process.env.PUBLIC_URL?.replace(/^https?:\/\//, '') || 'swikna.tn'}/annonce/${l.id}` });
  const out = await one(`UPDATE repost_drafts SET status='published', listing_id=$2, message=$3, published_at=now(), updated_at=now() WHERE id=$1 RETURNING ${REPOST_DRAFT_COLS}`, [id, l.id, thanks]);
  await alog(req, 'repost_publish', 'listing', l.id, `brouillon #${id}`);
  res.json({ draft: out, listing_id: l.id });
}));

// Récupère le texte et les photos d'un post Facebook public à partir de son URL.
// On lit seulement ce qu'un visiteur non connecté verrait (mbasic + OpenGraph).
// Les photos téléchargées entrent dans /photos comme n'importe quelle photo de l'admin
// et peuvent ensuite être attachées au brouillon.
// Rate limit serré (10 / 5 min) pour ne jamais ressembler à du crawling automatique.
api.post('/admin/reprises/scrape', requireUser, requireAdmin, limiter(10, 5), wrap(async (req, res) => {
  const url = normalizeFbUrl(req.body.url);
  if (!url) return bad(res, 'bad_url');
  const scraped = await scrapeFacebook(url);
  if (!scraped.ok) return bad(res, scraped.reason || 'scrape_failed');

  // On télécharge chaque image, on la nettoie via sharp (mêmes dimensions que /photos)
  // et on l'insère sous le compte de l'admin. On n'arrête pas tout si une photo échoue.
  const photoIds = [];
  for (const src of scraped.images.slice(0, 10)) {
    const buf = await downloadImage(src);
    if (!buf) continue;
    let out; try { out = await processPhoto(buf); } catch { continue; }
    try {
      if (r2On()) {
        const key = `p/${crypto.randomUUID()}`;
        await Promise.all([putPhoto(key + '/full.webp', out.full), putPhoto(key + '/thumb.webp', out.thumb)]);
        const p = await one('INSERT INTO photos(user_id, storage_key) VALUES ($1,$2) RETURNING id', [req.user.id, key]);
        photoIds.push(p.id);
      } else {
        const p = await one('INSERT INTO photos(user_id, full_data, thumb_data) VALUES ($1,$2,$3) RETURNING id', [req.user.id, out.full, out.thumb]);
        photoIds.push(p.id);
      }
    } catch { /* on continue avec les photos suivantes */ }
  }

  await alog(req, 'repost_scrape', 'repost', null, `${scraped.source || ''} · ${photoIds.length} photo(s)`);
  res.json({ text: scraped.text || '', photo_ids: photoIds, source: scraped.source || '' });
}));

api.delete('/admin/reposts/:id', requireUser, requireAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const row = await one('SELECT * FROM repost_drafts WHERE id=$1', [id]);
  if (!row) return res.sendStatus(404);
  if (row.status === 'published') return bad(res, 'already_published');
  await q('UPDATE photos SET listing_id=NULL WHERE user_id=$1 AND listing_id IS NULL AND id = ANY($2)', [req.user.id, row.photo_ids || []]);
  await q('DELETE FROM repost_drafts WHERE id=$1', [id]);
  await alog(req, 'repost_delete', 'repost', id, '');
  res.json({ ok: true });
}));

// ─── Bouton Facebook (bookmarklet), côté admin ──────────────────────────────
// Un petit lien à glisser dans la barre des favoris de Chrome. Depuis un post
// Facebook où l'admin est connecté, un clic envoie URL + texte + photos vers
// /bookmarklet/reprises (monté hors de /api dans server.js, à cause de
// sameOrigin et de la limite de corps). Ici on gère seulement le jeton.
api.get('/admin/reprises/bookmarklet-token', requireUser, requireAdmin, wrap(async (req, res) => {
  let row = await one('SELECT token, created_at, last_used_at FROM admin_bookmarklet_tokens WHERE admin_id=$1', [req.user.id]);
  if (!row) {
    const token = crypto.randomBytes(24).toString('base64url');
    row = await one('INSERT INTO admin_bookmarklet_tokens(admin_id, token) VALUES ($1,$2) RETURNING token, created_at, last_used_at', [req.user.id, token]);
  }
  res.json({ token: row.token, created_at: row.created_at, last_used_at: row.last_used_at });
}));

api.post('/admin/reprises/bookmarklet-token/rotate', requireUser, requireAdmin, wrap(async (req, res) => {
  const token = crypto.randomBytes(24).toString('base64url');
  const row = await one(`INSERT INTO admin_bookmarklet_tokens(admin_id, token) VALUES ($1,$2)
    ON CONFLICT (admin_id) DO UPDATE SET token=EXCLUDED.token, created_at=now(), last_used_at=NULL
    RETURNING token, created_at, last_used_at`, [req.user.id, token]);
  await alog(req, 'bookmarklet_rotate', 'bookmarklet', null, '');
  res.json({ token: row.token, created_at: row.created_at, last_used_at: row.last_used_at });
}));

// ─── Extension Chrome Swikna, côté admin ────────────────────────────────────
// L'extension reçoit un jeton admin identique en esprit à celui du bookmarklet.
// Table séparée admin_extension_tokens : une rotation d'un jeton ne tue pas l'autre.
api.get('/admin/reprises/extension-token', requireUser, requireAdmin, wrap(async (req, res) => {
  let row = await one('SELECT token, created_at, last_used_at FROM admin_extension_tokens WHERE admin_id=$1', [req.user.id]);
  if (!row) {
    const token = crypto.randomBytes(24).toString('base64url');
    row = await one('INSERT INTO admin_extension_tokens(admin_id, token) VALUES ($1,$2) RETURNING token, created_at, last_used_at', [req.user.id, token]);
  }
  res.json({ token: row.token, created_at: row.created_at, last_used_at: row.last_used_at });
}));

api.post('/admin/reprises/extension-token/rotate', requireUser, requireAdmin, wrap(async (req, res) => {
  const token = crypto.randomBytes(24).toString('base64url');
  const row = await one(`INSERT INTO admin_extension_tokens(admin_id, token) VALUES ($1,$2)
    ON CONFLICT (admin_id) DO UPDATE SET token=EXCLUDED.token, created_at=now(), last_used_at=NULL
    RETURNING token, created_at, last_used_at`, [req.user.id, token]);
  await alog(req, 'extension_rotate', 'extension', null, '');
  res.json({ token: row.token, created_at: row.created_at, last_used_at: row.last_used_at });
}));

// Récap pour l'onglet /admin/reprises/extension : les 20 derniers rapports de
// surveillance + les 20 dernières reprises créées par l'extension.
api.get('/admin/reprises/extension-activity', requireUser, requireAdmin, wrap(async (req, res) => {
  const reports = await many(
    `SELECT id, report, created_at FROM extension_watch_reports
     WHERE admin_id=$1 ORDER BY created_at DESC LIMIT 20`,
    [req.user.id]
  );
  const events = await many(
    `SELECT id, kind, fb_url, draft_id, photo_count, source, created_at
       FROM extension_events
      WHERE admin_id=$1 ORDER BY created_at DESC LIMIT 20`,
    [req.user.id]
  );
  res.json({ reports, events });
}));
