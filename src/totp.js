// Double sécurité pour /admin/bureau : code TOTP (RFC 6238) à 6 chiffres qui change toutes les 30 secondes,
// comme Google Authenticator, FreeOTP, Authy. Gratuit à vie, zéro SMS, zéro API externe.
// Implémentation pure Node (crypto), sans dépendance nouvelle.
import { createHmac, randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { q, one, many } from './db.js';

// Base32 (RFC 4648 sans padding), le format des secrets TOTP.
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function toBase32(buf) {
  let bits = 0, acc = 0, out = '';
  for (const b of buf) { acc = (acc << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; out += B32[(acc >> bits) & 31]; } }
  if (bits) out += B32[(acc << (5 - bits)) & 31];
  return out;
}
export function fromBase32(s) {
  const clean = String(s || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  const out = []; let bits = 0, acc = 0;
  for (const c of clean) { const v = B32.indexOf(c); if (v < 0) continue; acc = (acc << 5) | v; bits += 5; if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 255); } }
  return Buffer.from(out);
}

// Code à 6 chiffres pour un pas de 30 s. tolerance : accepte le pas précédent / suivant (décalage d'horloge).
export function totp(secretB32, { t = Date.now(), step = 30, digits = 6, offset = 0 } = {}) {
  const counter = Math.floor(t / 1000 / step) + offset;
  const key = fromBase32(secretB32);
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', key).update(buf).digest();
  const o = hmac[hmac.length - 1] & 0x0f;
  const bin = ((hmac[o] & 0x7f) << 24) | ((hmac[o + 1] & 0xff) << 16) | ((hmac[o + 2] & 0xff) << 8) | (hmac[o + 3] & 0xff);
  return String(bin % 10 ** digits).padStart(digits, '0');
}
export function verifyTotp(secretB32, code, { window = 1 } = {}) {
  const c = String(code || '').replace(/\D/g, '');
  if (c.length !== 6) return false;
  const want = Buffer.from(c);
  for (let off = -window; off <= window; off++) {
    const g = Buffer.from(totp(secretB32, { offset: off }));
    if (g.length === want.length && timingSafeEqual(g, want)) return true;
  }
  return false;
}

export const newSecretB32 = () => toBase32(randomBytes(20));
export function otpauthUrl({ account, issuer, secretB32 }) {
  const q = new URLSearchParams({ secret: secretB32, issuer, algorithm: 'SHA1', digits: '6', period: '30' });
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?${q}`;
}

// Codes de secours : 8 codes de 10 caractères A-Z/2-9, à imprimer, un seul usage. On ne garde que leur SHA-256.
const BC_ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newBackupCodes(n = 8) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = randomBytes(10); let s = '';
    for (const b of r) s += BC_ALPH[b % BC_ALPH.length];
    out.push(s.slice(0, 5) + '-' + s.slice(5));
  }
  return out;
}
export const hashBackup = (s) => createHash('sha256').update(String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');

// --- Base de données : table admin_totp (une ligne par compte admin) ---
export async function getTotp(userId) {
  return (await many(`SELECT user_id, secret_b32, pending_b32, backup_codes, activated_at FROM admin_totp WHERE user_id=$1`, [userId]))[0] || null;
}
export async function startTotpSetup(userId) {
  const secret = newSecretB32();
  await q(`INSERT INTO admin_totp(user_id, pending_b32) VALUES ($1,$2)
    ON CONFLICT (user_id) DO UPDATE SET pending_b32=EXCLUDED.pending_b32`, [userId, secret]);
  return secret;
}
// L'admin tape un code juste après avoir scanné le QR : si le code est bon, le secret devient actif et 8 codes de secours sont posés.
export async function confirmTotpSetup(userId, code) {
  const row = await getTotp(userId);
  if (!row?.pending_b32) return { ok: false, reason: 'no_pending' };
  if (!verifyTotp(row.pending_b32, code)) return { ok: false, reason: 'bad_code' };
  const backups = newBackupCodes(8);
  const hashes = backups.map(hashBackup);
  await q(`UPDATE admin_totp SET secret_b32=pending_b32, pending_b32=NULL, backup_codes=$1, activated_at=now() WHERE user_id=$2`, [hashes, userId]);
  return { ok: true, backups };
}
export async function checkTotpCode(userId, code) {
  const row = await getTotp(userId);
  if (!row?.secret_b32) return { ok: false, reason: 'not_setup' };
  if (verifyTotp(row.secret_b32, code)) return { ok: true };
  // Sinon on regarde si c'est un code de secours (format XXXXX-XXXXX).
  const h = hashBackup(code);
  if ((row.backup_codes || []).includes(h)) {
    await q(`UPDATE admin_totp SET backup_codes = array_remove(backup_codes, $1) WHERE user_id=$2`, [h, userId]);
    return { ok: true, usedBackup: true };
  }
  return { ok: false, reason: 'bad_code' };
}
export async function resetTotp(userId) {
  await q(`DELETE FROM admin_totp WHERE user_id=$1`, [userId]);
  await q(`DELETE FROM admin_totp_sessions WHERE user_id=$1`, [userId]);
}

// --- Jeton de passage TOTP : court (12 h), prouve que l'admin a validé un code 2FA dans sa session. ---
const sha = (s) => createHash('sha256').update(String(s || '')).digest('hex');
export async function openTotpSession(userId) {
  const token = randomBytes(32).toString('base64url');
  await q(`INSERT INTO admin_totp_sessions(token_hash, user_id, expires_at) VALUES ($1,$2, now() + interval '12 hours')`, [sha(token), userId]);
  return token;
}
export async function totpSessionValid(userId, token) {
  if (!userId || !token) return false;
  const row = await one(`SELECT 1 FROM admin_totp_sessions WHERE token_hash=$1 AND user_id=$2 AND expires_at > now()`, [sha(token), userId]);
  return !!row;
}
export async function closeTotpSession(token) {
  if (!token) return;
  await q(`DELETE FROM admin_totp_sessions WHERE token_hash=$1`, [sha(token)]);
}
export const cleanupTotpSessions = () => q(`DELETE FROM admin_totp_sessions WHERE expires_at < now()`);
