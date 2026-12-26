// Bouton Facebook (bookmarklet).
//
// Reçoit un POST cross-origin depuis www.facebook.com (ou m.facebook.com) :
// { token, url, text, images: [data:URLs] }. Authentifie par jeton
// (impossible de passer un cookie Swikna depuis facebook.com), crée un
// brouillon de reprise, décode et stocke chaque photo via sharp.
//
// Monté dans server.js HORS de /api, avec un limiteur de corps à 60 MB,
// parce que 8 photos en base64 pèsent facilement 30-40 MB.

import express from 'express';
import crypto from 'node:crypto';
import { q, one } from './db.js';
import { processPhoto } from './images.js';
import { r2On, putPhoto } from './storage.js';
import { CATEGORIES, GOVERNORATES, isCategory, isGovernorate } from './catalog.js';
import { detect as repostDetect, buildMessage as repostMsg } from './reposts.js';

export const bookmarklet = express.Router();

// JSON parser dédié (60 MB) pour les photos en base64.
bookmarklet.use(express.json({ limit: '60mb' }));

const FB_ORIGINS = new Set([
  'https://www.facebook.com',
  'https://m.facebook.com',
  'https://mbasic.facebook.com',
]);

function cors(req, res) {
  const origin = String(req.headers.origin || '');
  if (FB_ORIGINS.has(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');
}

bookmarklet.options('/reprises', (req, res) => { cors(req, res); res.sendStatus(204); });

// Rate limit mémoire : 30 requêtes / heure / jeton. Protège contre un jeton
// qui aurait fuité (admin qui recopie le lien sur un canal public, etc.).
const hits = new Map();
function allow(token) {
  const now = Date.now();
  const list = (hits.get(token) || []).filter((t) => now - t < 3600e3);
  if (list.length >= 30) { hits.set(token, list); return false; }
  list.push(now); hits.set(token, list); return true;
}

const str = (v, max) => String(v ?? '').trim().slice(0, max);

async function savePhoto(adminId, buf) {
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

bookmarklet.post('/reprises', async (req, res, next) => {
  try {
    cors(req, res);
    const token = str(req.body.token, 64);
    if (!token) return res.status(400).json({ error: 'bad_token' });
    const row = await one('SELECT admin_id FROM admin_bookmarklet_tokens WHERE token=$1', [token]);
    if (!row) return res.status(401).json({ error: 'bad_token' });
    if (!allow(token)) return res.status(429).json({ error: 'rate_limited' });

    const url = str(req.body.url, 500);
    const text = str(req.body.text, 4000);
    const images = Array.isArray(req.body.images) ? req.body.images.slice(0, 8) : [];

    // Brouillon à partir du texte (détection phone/titre/catégorie/gouvernorat/langue).
    const d = repostDetect(text);
    const detCat = isCategory(d.category) ? d.category : '';
    const detGov = isGovernorate(d.governorate) ? d.governorate : '';
    const message = repostMsg({ kind: 'ask', lang: d.lang, nameTag: '' });
    const draft = await one(`INSERT INTO repost_drafts(admin_id, fb_link, fb_text, lang, seller_phone, title, price, category, governorate, message)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [row.admin_id, url, text, d.lang, d.phone, d.title, d.price, detCat, detGov, message]);

    const photoIds = [];
    for (const raw of images) {
      const s = typeof raw === 'string' ? raw : '';
      const b64 = s.replace(/^data:image\/[a-z0-9+.-]+;base64,/i, '');
      if (!b64 || b64.length > 15_000_000) continue;
      let buf;
      try { buf = Buffer.from(b64, 'base64'); } catch { continue; }
      if (!buf.length || buf.length > 11_000_000) continue;
      const id = await savePhoto(row.admin_id, buf);
      if (id) photoIds.push(id);
    }
    if (photoIds.length) {
      await q('UPDATE repost_drafts SET photo_ids=$2, updated_at=now() WHERE id=$1', [draft.id, photoIds]);
    }
    await q('UPDATE admin_bookmarklet_tokens SET last_used_at=now() WHERE admin_id=$1', [row.admin_id]);
    res.json({ draft_id: draft.id, photo_count: photoIds.length, redirect: '/admin?t=reposts&id=' + draft.id });
  } catch (err) { next(err); }
});

// Petit utilitaire : renvoie le JS prêt à poser dans la barre des favoris,
// avec le jeton de l'admin déjà incorporé. GET sans jeton = erreur.
export function bookmarkletCode({ token, origin }) {
  const safeOrigin = String(origin || 'https://swikna.com').replace(/[^a-zA-Z0-9:/.-]/g, '');
  const safeToken = String(token || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return `(async()=>{try{const u=document.querySelector('meta[property="og:url"]')?.content||location.href;const x=document.querySelector('meta[property="og:description"]')?.content||document.querySelector('meta[name="description"]')?.content||'';const ii=[...document.querySelectorAll('img')].filter(i=>i.naturalWidth>400&&/scontent|fbcdn/.test(i.src)).slice(0,8);const bs=await Promise.all(ii.map(i=>fetch(i.src).then(r=>r.blob()).catch(()=>null)));const ds=(await Promise.all(bs.filter(Boolean).map(b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.onerror=()=>r('');f.readAsDataURL(b);})))).filter(Boolean);const r=await fetch('${safeOrigin}/bookmarklet/reprises',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:'${safeToken}',url:u,text:x,images:ds})});const j=await r.json();if(j.draft_id)window.open('${safeOrigin}'+j.redirect,'_blank');else alert('Swikna : '+(j.error||'erreur'));}catch(e){alert('Swikna : '+e.message);}})();`;
}
