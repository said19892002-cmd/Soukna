import crypto from 'node:crypto';
import { one, q } from './db.js';

const SESSION_DAYS = 60;
export const COOKIE = 'sk_session';
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const pepper = () => process.env.APP_SECRET || 'dev-secret-change-me';

export const hashCode = (phone, code) => crypto.createHmac('sha256', pepper()).update(phone + ':' + code).digest('hex');

// Numéro tunisien : 8 chiffres commençant par 2, 3, 4, 5, 7 ou 9.
export function normalizePhone(input) {
  let d = String(input || '').replace(/[^\d]/g, '');
  if (d.startsWith('00216')) d = d.slice(5);
  else if (d.startsWith('216') && d.length === 11) d = d.slice(3);
  if (!/^[234579]\d{7}$/.test(d)) return null;
  return '+216' + d;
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
         WHERE s.token_hash=$1 AND s.expires_at>now() AND NOT u.banned`, [sha(t)]);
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
