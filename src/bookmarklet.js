// Bouton Facebook (bookmarklet).
//
// Reçoit un POST cross-origin depuis www.facebook.com (ou m.facebook.com) :
// { token, url, text, images: [data:URLs] }. Authentifie par jeton
// (impossible de passer un cookie Swikna depuis facebook.com), crée un
// brouillon de reprise, décode et stocke chaque photo via sharp.
//
// Deux chemins :
// - POST /reprises : XHR avec corps JSON. Ancien chemin, bloqué par le CSP
//   connect-src de facebook.com (toute requête fetch cross-origin vers
//   swikna est refusée AVANT même d'atteindre le réseau). Gardé pour les
//   installations plus anciennes, ou si Facebook assouplit son CSP un jour.
// - POST /reprises-form : soumission de formulaire (urlencoded) avec le
//   même payload emballé dans un champ `payload`. La directive form-action
//   de Facebook est absente et ne redescend pas sur default-src en CSP3,
//   donc une soumission de formulaire vers swikna passe. Répond par un 303
//   vers la page du brouillon dans l'onglet ouvert par le bookmarklet.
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
const jsonBody = express.json({ limit: '60mb' });
// Form parser dédié pour le chemin de repli en formulaire : un seul champ
// `payload` qui porte tout le JSON, donc parameterLimit volontairement bas.
const formBody = express.urlencoded({ limit: '60mb', extended: false, parameterLimit: 10 });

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

// Construit le brouillon à partir du texte et des photos, puis renvoie
// l'id du brouillon (ou lève une Error avec un code dans .code).
async function makeDraft({ adminId, url, text, images }) {
  const d = repostDetect(text);
  const detCat = isCategory(d.category) ? d.category : '';
  const detGov = isGovernorate(d.governorate) ? d.governorate : '';
  const message = repostMsg({ kind: 'ask', lang: d.lang, nameTag: '' });
  const draft = await one(`INSERT INTO repost_drafts(admin_id, fb_link, fb_text, lang, seller_phone, title, price, category, governorate, message)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [adminId, url, text, d.lang, d.phone, d.title, d.price, detCat, detGov, message]);

  const photoIds = [];
  for (const raw of images) {
    const s = typeof raw === 'string' ? raw : '';
    const b64 = s.replace(/^data:image\/[a-z0-9+.-]+;base64,/i, '');
    if (!b64 || b64.length > 15_000_000) continue;
    let buf;
    try { buf = Buffer.from(b64, 'base64'); } catch { continue; }
    if (!buf.length || buf.length > 11_000_000) continue;
    const id = await savePhoto(adminId, buf);
    if (id) photoIds.push(id);
  }
  if (photoIds.length) {
    await q('UPDATE repost_drafts SET photo_ids=$2, updated_at=now() WHERE id=$1', [draft.id, photoIds]);
  }
  await q('UPDATE admin_bookmarklet_tokens SET last_used_at=now() WHERE admin_id=$1', [adminId]);
  return { draft_id: draft.id, photo_count: photoIds.length };
}

function pickInputs(src) {
  return {
    token: str(src.token, 64),
    url: str(src.url, 500),
    text: str(src.text, 4000),
    images: Array.isArray(src.images) ? src.images.slice(0, 8) : [],
  };
}

bookmarklet.post('/reprises', jsonBody, async (req, res, next) => {
  try {
    cors(req, res);
    const inp = pickInputs(req.body || {});
    if (!inp.token) return res.status(400).json({ error: 'bad_token' });
    const row = await one('SELECT admin_id FROM admin_bookmarklet_tokens WHERE token=$1', [inp.token]);
    if (!row) return res.status(401).json({ error: 'bad_token' });
    if (!allow(inp.token)) return res.status(429).json({ error: 'rate_limited' });
    const out = await makeDraft({ adminId: row.admin_id, url: inp.url, text: inp.text, images: inp.images });
    res.json({ ...out, redirect: '/admin?t=reposts&id=' + out.draft_id });
  } catch (err) { next(err); }
});

// Chemin de repli : le bookmarklet soumet un formulaire plutôt qu'un fetch,
// pour contourner le CSP connect-src de facebook.com. Le corps est `payload=<JSON>`.
// On répond par un 303 See Other pour que le navigateur affiche la page du
// brouillon dans l'onglet déjà ouvert par le bookmarklet.
bookmarklet.post('/reprises-form', formBody, async (req, res, next) => {
  try {
    let data = {};
    try { data = JSON.parse(String((req.body && req.body.payload) || '{}')); } catch {}
    const inp = pickInputs(data);
    if (!inp.token) return res.redirect(303, '/admin/reprises/bouton?err=bad_token');
    const row = await one('SELECT admin_id FROM admin_bookmarklet_tokens WHERE token=$1', [inp.token]);
    if (!row) return res.redirect(303, '/admin/reprises/bouton?err=bad_token');
    if (!allow(inp.token)) return res.redirect(303, '/admin/reprises/bouton?err=rate_limited');
    const out = await makeDraft({ adminId: row.admin_id, url: inp.url, text: inp.text, images: inp.images });
    res.redirect(303, '/admin?t=reposts&id=' + out.draft_id);
  } catch (err) { next(err); }
});

// Petit utilitaire : renvoie le JS prêt à poser dans la barre des favoris,
// avec le jeton de l'admin déjà incorporé. GET sans jeton = erreur.
//
// Comment ça marche sur facebook.com :
// 1. Le bookmarklet ouvre un onglet d'attente (sous le clic, donc pas bloqué
//    par l'anti-popup) ; son nom sert de cible au formulaire.
// 2. Il repère le post : les permalinks `permalink.php?story_fbid=...` et
//    les cartes du feed/profil ouvrent le post dans un modal `[role="dialog"]`
//    au lieu d'une vraie page dédiée (og:description reste vide dans ce cas).
//    Donc : si un `[role="dialog"]` contient un `[data-ad-preview="message"]`
//    (le bloc texte du post Facebook), on prend ce dialog comme périmètre.
//    Sinon, on retombe sur le document entier.
// 3. Il lit le texte : d'abord le `[data-ad-preview="message"]` du périmètre,
//    puis og:description / meta description en dernier recours.
// 4. Il prend les images > 400 px de fbcdn dans le périmètre, les récupère
//    en blob (fetch vers *.fbcdn.net est autorisé par le CSP de Facebook,
//    connect-src inclut *.fbcdn.net) et encode en base64 au FileReader.
// 5. Il POST le tout via un formulaire urlencoded vers /bookmarklet/reprises-form.
//    En CSP3, l'absence de form-action veut dire "pas de restriction", donc
//    la soumission passe, contrairement à fetch qui tombe sur connect-src.
// 6. Le serveur crée le brouillon et répond 303 vers /admin?t=reposts&id=N ;
//    le navigateur affiche la page du brouillon dans l'onglet d'attente.
export function bookmarkletCode({ token, origin }) {
  const safeOrigin = String(origin || 'https://swikna.com').replace(/[^a-zA-Z0-9:/.-]/g, '');
  const safeToken = String(token || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return `(async()=>{const n='swikna_fb_'+Date.now();const w=window.open('about:blank',n);if(w){try{w.document.write('<title>Swikna</title><p style=font:14px/1.4 system-ui;padding:20px>Reprise en cours...</p>');}catch(e){}}try{const T='[data-ad-preview="message"],[data-ad-comet-preview="message"]';const dlg=[...document.querySelectorAll('[role="dialog"]')].find(d=>d.querySelector(T));const sc=dlg||document;const te=sc.querySelector(T);const u=document.querySelector('meta[property="og:url"]')?.content||location.href;const x=(te&&te.innerText.trim())||document.querySelector('meta[property="og:description"]')?.content||document.querySelector('meta[name="description"]')?.content||'';const ii=[...sc.querySelectorAll('img')].filter(i=>i.naturalWidth>400&&/scontent|fbcdn/.test(i.src)).slice(0,8);const bs=await Promise.all(ii.map(i=>fetch(i.src).then(r=>r.blob()).catch(()=>null)));const ds=(await Promise.all(bs.filter(Boolean).map(b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.onerror=()=>r('');f.readAsDataURL(b);})))).filter(Boolean);const p=JSON.stringify({token:'${safeToken}',url:u,text:x,images:ds});const f=document.createElement('form');f.method='POST';f.action='${safeOrigin}/bookmarklet/reprises-form';f.target=w?n:'_blank';f.style.display='none';const i=document.createElement('input');i.type='hidden';i.name='payload';i.value=p;f.appendChild(i);document.body.appendChild(f);f.submit();setTimeout(()=>f.remove(),2000);}catch(e){if(w){try{w.close();}catch(e2){}}alert('Swikna : '+e.message);}})();`;
}
