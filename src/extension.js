// Extension Chrome Swikna : routes serveur.
//
// Trois entrées utilisées par l'extension (cross-origin chrome-extension://...) :
//
// - POST /extension/repost       : texte + photos (base64) → brouillon dans repost_drafts.
// - POST /extension/repost-urls  : texte + URLs fbcdn (serveur les tire lui-même).
// - POST /extension/known-urls   : liste d'URLs FB → renvoie celles déjà reprises.
// - POST /extension/watch-report : rapport de la surveillance 12h de l'extension.
// - OPTIONS /*                   : préflight CORS.
//
// Authentification : jeton dans le corps JSON (admin_extension_tokens), comme
// pour le bookmarklet. On NE peut PAS utiliser le cookie de session : l'origine
// chrome-extension:// n'envoie pas les cookies swikna.com.
//
// CORS : on autorise chrome-extension://* (origine de l'extension). Facebook
// n'apparaît plus ici parce que c'est l'extension qui relaie, pas la page FB
// elle-même.
//
// Monté HORS de /api dans server.js pour :
//   - éviter sameOrigin (refuserait une origine chrome-extension://) ;
//   - pouvoir accepter un corps de 60 MB (photos base64).

import express from 'express';
import crypto from 'node:crypto';
import { q, one, many } from './db.js';
import { processPhoto } from './images.js';
import { r2On, putPhoto } from './storage.js';
import { CATEGORIES, GOVERNORATES, isCategory, isGovernorate } from './catalog.js';
import { detect as repostDetect, buildMessage as repostMsg } from './reposts.js';

export const extension = express.Router();

const jsonBody = express.json({ limit: '60mb' });

function cors(req, res) {
  const origin = String(req.headers.origin || '');
  if (/^chrome-extension:\/\//.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');
}

extension.options('/*splat', (req, res) => { cors(req, res); res.sendStatus(204); });

// Rate limit mémoire : 60 requêtes / heure / jeton. Plus permissif que le
// bookmarklet parce que Mode 2 peut envoyer ~20 brouillons d'un coup.
const hits = new Map();
function allow(token) {
  const now = Date.now();
  const list = (hits.get(token) || []).filter((t) => now - t < 3600e3);
  if (list.length >= 60) { hits.set(token, list); return false; }
  list.push(now); hits.set(token, list); return true;
}

const str = (v, max) => String(v ?? '').trim().slice(0, max);

async function authToken(token) {
  if (!token) return null;
  const row = await one('SELECT admin_id FROM admin_extension_tokens WHERE token=$1', [token]);
  if (!row) return null;
  await q('UPDATE admin_extension_tokens SET last_used_at=now() WHERE token=$1', [token]);
  return row.admin_id;
}

async function savePhotoBuf(adminId, buf) {
  let out; try { out = await processPhoto(buf); } catch { return null; }
  try {
    if (r2On()) {
      const key = `p/${crypto.randomUUID()}`;
      await Promise.all([putPhoto(key + '/full.webp', out.full), putPhoto(key + '/thumb.webp', out.thumb)]);
      const p = await one('INSERT INTO photos(user_id, storage_key) VALUES ($1,$2) RETURNING id', [adminId, key]);
      return p.id;
    }
    const p = await one('INSERT INTO photos(user_id, full_data, thumb_data) VALUES ($1,$2,$3) RETURNING id', [adminId, out.full, out.thumb]);
    return p.id;
  } catch { return null; }
}

function decodeDataUrl(s) {
  const m = /^data:image\/[a-z0-9+.-]+;base64,/i.exec(String(s || ''));
  if (!m) return null;
  const b64 = String(s).slice(m[0].length);
  if (!b64 || b64.length > 15_000_000) return null;
  let buf; try { buf = Buffer.from(b64, 'base64'); } catch { return null; }
  if (!buf.length || buf.length > 11_000_000) return null;
  return buf;
}

async function makeDraft({ adminId, url, text, images, source }) {
  const d = repostDetect(text);
  const detCat = isCategory(d.category) ? d.category : '';
  const detGov = isGovernorate(d.governorate) ? d.governorate : '';
  const message = repostMsg({ kind: 'ask', lang: d.lang, nameTag: '' });
  const draft = await one(`INSERT INTO repost_drafts(admin_id, fb_link, fb_text, lang, seller_phone, title, price, category, governorate, message)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [adminId, url, text, d.lang, d.phone, d.title, d.price, detCat, detGov, message]);

  const photoIds = [];
  for (const raw of images) {
    const buf = decodeDataUrl(raw);
    if (!buf) continue;
    const id = await savePhotoBuf(adminId, buf);
    if (id) photoIds.push(id);
    if (photoIds.length >= 6) break;
  }
  if (photoIds.length) {
    await q('UPDATE repost_drafts SET photo_ids=$2, updated_at=now() WHERE id=$1', [draft.id, photoIds]);
  }
  await q(`INSERT INTO extension_events(admin_id, kind, fb_url, draft_id, photo_count, source)
    VALUES ($1,'repost',$2,$3,$4,$5)`,
    [adminId, url, draft.id, photoIds.length, source]);
  return { draft_id: draft.id, photo_count: photoIds.length };
}

function pickInputs(src) {
  return {
    token: str(src.token, 200),
    url: str(src.url, 500),
    text: str(src.text, 4000),
    images: Array.isArray(src.images) ? src.images.slice(0, 6) : [],
    source: ['button', 'scan', 'watch'].includes(src.source) ? src.source : 'button',
  };
}

// Mode 1 et Mode 2 : l'extension a déjà filtré les photos (doublon, noire, titre)
// et les a encodées en JPEG 900 px. On les stocke telles quelles.
extension.post('/repost', jsonBody, async (req, res, next) => {
  try {
    cors(req, res);
    const inp = pickInputs(req.body || {});
    const adminId = await authToken(inp.token);
    if (!adminId) return res.status(401).json({ error: 'bad_token' });
    if (!allow(inp.token)) return res.status(429).json({ error: 'rate_limited' });
    if (!inp.text) return res.status(400).json({ error: 'empty_text' });
    const out = await makeDraft({ adminId, url: inp.url, text: inp.text, images: inp.images, source: inp.source });
    res.json({ ok: true, ...out, redirect: '/admin?t=reposts&id=' + out.draft_id });
  } catch (err) { next(err); }
});

// Mode 3 repli : l'extension n'a pas pu tirer les photos dans la page du post
// (onglet fermé avant la fin). On renvoie un brouillon sans photos, à compléter
// à la main. On n'essaie PAS de tirer les photos côté serveur depuis fbcdn :
// facebook bloque les fetch anonymes.
extension.post('/repost-urls', jsonBody, async (req, res, next) => {
  try {
    cors(req, res);
    const inp = { ...pickInputs(req.body || {}), image_urls: Array.isArray(req.body?.image_urls) ? req.body.image_urls.slice(0, 16) : [] };
    const adminId = await authToken(inp.token);
    if (!adminId) return res.status(401).json({ error: 'bad_token' });
    if (!allow(inp.token)) return res.status(429).json({ error: 'rate_limited' });
    if (!inp.text) return res.status(400).json({ error: 'empty_text' });
    const out = await makeDraft({ adminId, url: inp.url, text: inp.text, images: [], source: inp.source });
    res.json({ ok: true, ...out, redirect: '/admin?t=reposts&id=' + out.draft_id, note: 'photos_manquantes' });
  } catch (err) { next(err); }
});

// Dedup côté serveur : l'extension envoie la liste des URLs FB qu'elle voit
// sur une page vendeur, on renvoie celles déjà présentes dans repost_drafts.
// Utilise un index sur fb_link (partiel, fb_link != '').
extension.post('/known-urls', jsonBody, async (req, res, next) => {
  try {
    cors(req, res);
    const token = str(req.body?.token, 200);
    const urls = Array.isArray(req.body?.urls) ? req.body.urls.filter((u) => typeof u === 'string' && u.length < 500).slice(0, 80) : [];
    const adminId = await authToken(token);
    if (!adminId) return res.status(401).json({ error: 'bad_token' });
    if (!urls.length) return res.json({ known: [] });
    const rows = await many(
      'SELECT fb_link FROM repost_drafts WHERE admin_id=$1 AND fb_link = ANY($2)',
      [adminId, urls]
    );
    res.json({ known: rows.map((r) => r.fb_link) });
  } catch (err) { next(err); }
});

// Mode 3 récap : l'extension envoie le résultat de son cycle de surveillance.
// On stocke le rapport en JSON pour l'afficher dans /admin/reprises/extension.
extension.post('/watch-report', jsonBody, async (req, res, next) => {
  try {
    cors(req, res);
    const token = str(req.body?.token, 200);
    const adminId = await authToken(token);
    if (!adminId) return res.status(401).json({ error: 'bad_token' });
    const report = req.body?.report || {};
    // Coupe la taille du rapport pour éviter le stockage d'un objet géant.
    const safe = JSON.stringify(report).slice(0, 50_000);
    await q(`INSERT INTO extension_watch_reports(admin_id, report) VALUES ($1, $2::jsonb)`,
      [adminId, safe]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// Petit GET utilitaire pour vérifier qu'un jeton marche, depuis les options
// de l'extension (optionnel, non utilisé par le popup pour l'instant).
extension.get('/ping', async (req, res) => {
  cors(req, res);
  const token = String(req.query.token || '');
  const adminId = await authToken(token);
  res.json({ ok: !!adminId });
});
