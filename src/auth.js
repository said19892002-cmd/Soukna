import crypto from 'node:crypto';
import { one, q } from './db.js';

const SESSION_DAYS = 60;
export const COOKIE = 'sk_session';
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const pepper = () => process.env.APP_SECRET || 'dev-secret-change-me';

export const hashCode = (phone, code) => crypto.createHmac('sha256', pepper()).update(phone + ':' + code).digest('hex');

// Pays acceptés (Tunisie + principaux pays de la diaspora). national = numéro sans le 0 initial.
export const COUNTRIES = {
  '216': /^[234579]\d{7}$/,        // Tunisie : 8 chiffres
  '33': /^[67]\d{8}$/,             // France : mobiles 06 / 07
  '32': /^4\d{8}$/,                // Belgique
  '41': /^7\d{8}$/,                // Suisse
  '49': /^1\d{9,10}$/,             // Allemagne
  '39': /^3\d{8,9}$/,              // Italie
  '1': /^[2-9]\d{9}$/,             // Canada / États-Unis
  '44': /^7\d{9}$/,                // Royaume-Uni
};

// Accepte « 22 123 456 » (Tunisie par défaut), « +33 6 12 34 56 78 », « 0033… » ou (country, numéro local).
export function normalizePhone(input, country) {
  let d = String(input || '').trim();
  const intl = d.startsWith('+') || d.startsWith('00');
  d = d.replace(/[^\d]/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  let cc = null, nat = d;
  if (intl) {
    cc = Object.keys(COUNTRIES).sort((a, b) => b.length - a.length).find((c) => d.startsWith(c));
    if (!cc) return null;
    nat = d.slice(cc.length);
  } else {
    cc = COUNTRIES[String(country)] ? String(country) : '216';
    if (cc === '216' && d.startsWith('216') && d.length === 11) nat = d.slice(3);
  }
  nat = nat.replace(/^0/, '');
  if (!COUNTRIES[cc].test(nat)) return null;
  return '+' + cc + nat;
}

// Numéro mobile tunisien (inscription, affichage sur l'annonce) : 8 chiffres après +216.
// Mobiles : 2x Ooredoo, 4x Tunisie Telecom (Elissa) et Nessma (46), 5x Orange, 9x Tunisie Telecom. Les fixes (3x, 7x) sont refusés.
export function normalizeTnMobile(input) {
  let d = String(input || '').trim().replace(/[\s.\-()\/]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (d.startsWith('00')) d = d.slice(2);
  if (!/^\d+$/.test(d)) return { error: 'bad_phone' };
  if (d.startsWith('216') && d.length === 11) d = d.slice(3);
  if (d.length !== 8) return { error: 'phone_length' };
  if (/^[37]/.test(d)) return { error: 'phone_landline' };
  if (!/^[2459]/.test(d)) return { error: 'phone_prefix' };
  // Faux numéros évidents : 22222222, 20000000, 12345678, 98765432, 20202020…
  const rest = d.slice(1);
  if (/^(\d)\1{6}$/.test(rest) || '0123456789'.includes(d) || '9876543210'.includes(d) || /^(\d\d)\1{3}$/.test(d)) return { error: 'phone_fake' };
  return { phone: '+216' + d };
}

// Numéro de profil : mobile tunisien (8 chiffres, règles ci-dessus) ou numéro étranger avec indicatif (+33…, 0033…).
export function normalizeMobile(input) {
  let d = String(input || '').trim().replace(/[\s.\-()\/]/g, '');
  const intl = d.startsWith('+') || d.startsWith('00');
  if (d.startsWith('+')) d = d.slice(1); else if (d.startsWith('00')) d = d.slice(2);
  if (!/^\d+$/.test(d)) return { error: 'bad_phone' };
  if (!intl || d.startsWith('216')) {
    if (!intl && d.length !== 8) return { error: d.length > 8 ? 'phone_intl_plus' : 'phone_length' };
    return normalizeTnMobile(d);
  }
  // Étranger : indicatif + numéro, 8 à 15 chiffres au total (norme E.164).
  if (d[0] === '0' || d.length < 8 || d.length > 15) return { error: 'phone_intl_length' };
  if (/^(\d)\1+$/.test(d.slice(2))) return { error: 'phone_fake' };
  return { phone: '+' + d };
}

export async function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await q('INSERT INTO sessions(token_hash, user_id, expires_at) VALUES ($1,$2,$3)', [sha(token), userId, expires]);
  res.cookie(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', expires, path: '/',
  });
}

export async function destroySession(req, res) {
  const t = req.cookies?.[COOKIE];
  if (t) await q('DELETE FROM sessions WHERE token_hash=$1', [sha(t)]);
  res.clearCookie(COOKIE, { path: '/' });
}

export async function loadUser(req, _res, next) {
  try {
    const t = req.cookies?.[COOKIE];
    req.user = null;
    if (t) {
      req.user = await one(
        `SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
         WHERE s.token_hash=$1 AND s.expires_at>now() AND NOT u.banned AND (u.suspended_until IS NULL OR u.suspended_until<now())`, [sha(t)]);
    }
    next();
  } catch (e) { next(e); }
}

export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'login_required' });
  next();
}
export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'forbidden' });
  next();
}

// Protection CSRF : toute requête qui modifie quelque chose doit venir de notre propre site.
export function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');
  if (origin && new URL(origin).host !== host) return res.status(403).json({ error: 'bad_origin' });
  if (!origin && req.get('sec-fetch-site') === 'cross-site') return res.status(403).json({ error: 'bad_origin' });
  next();
}
