// Stockage des photos : Cloudflare R2 (gratuit jusqu'à 10 Go) si configuré, sinon dans la base (tests, démo).
// R2 parle le protocole S3 : on signe les requêtes nous-mêmes (AWS Signature V4), sans dépendance en plus.
// Variables : R2_ACCOUNT_ID (ou S3_ENDPOINT + S3_REGION pour un autre fournisseur S3, ex. Backblaze B2), R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET.
import { createHash, createHmac } from 'node:crypto';

const env = () => ({ host: process.env.S3_ENDPOINT ? process.env.S3_ENDPOINT.replace(/^https?:\/\//, '').replace(/\/$/, '') : process.env.R2_ACCOUNT_ID && `${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, region: process.env.S3_REGION || 'auto', key: process.env.R2_ACCESS_KEY_ID, secret: process.env.R2_SECRET_ACCESS_KEY, bucket: process.env.R2_BUCKET });
export const r2On = () => { const e = env(); return Boolean(e.host && e.key && e.secret && e.bucket); };

const sha = (d) => createHash('sha256').update(d).digest('hex');
const hmac = (k, d) => createHmac('sha256', k).update(d).digest();

async function r2(method, key, body, type = 'image/webp', query = '') {
  const e = env();
  const host = e.host;
  const path = key ? `/${e.bucket}/${key.split("/").map(encodeURIComponent).join("/")}` : `/${e.bucket}`;
  const now = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = now.slice(0, 8);
  const payload = sha(body || '');
  const headers = { host, 'x-amz-content-sha256': payload, 'x-amz-date': now };
  if (body) headers['content-type'] = type;
  const names = Object.keys(headers).sort();
  const canon = [method, path, query, ...names.map((n) => `${n}:${headers[n]}`), '', names.join(';'), payload].join('\n');
  const scope = `${day}/${e.region}/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', now, scope, sha(canon)].join('\n');
  const kSign = hmac(hmac(hmac(hmac('AWS4' + e.secret, day), e.region), 's3'), 'aws4_request');
  const sig = createHmac('sha256', kSign).update(toSign).digest('hex');
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${e.key}/${scope}, SignedHeaders=${names.join(';')}, Signature=${sig}`;
  delete headers.host;
  const res = await fetch(`https://${host}${path}${query ? '?' + query : ''}`, { method, headers, body });
  if (!res.ok && !(method === 'DELETE' && res.status === 404)) throw new Error(`R2 ${method} ${res.status}`);
  return res;
}

export async function putPhoto(key, buf) { await r2('PUT', key, buf); }
export async function getPhoto(key) { return Buffer.from(await (await r2('GET', key)).arrayBuffer()); }
export async function delPhoto(key) { await r2('DELETE', key); }
export async function putObject(key, buf, type) { await r2('PUT', key, buf, type); }
export async function delObject(key) { await r2('DELETE', key); }
// Liste les fichiers d'un dossier (jusqu'à 1000, suffisant pour 14 sauvegardes).
export async function listObjects(prefix) {
  const query = `list-type=2&prefix=${encodeURIComponent(prefix)}`;
  const xml = await (await r2('GET', '', null, undefined, query)).text();
  return [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]);
}

// Efface de R2 les fichiers des photos choisies (avant de supprimer les lignes en base). Sans R2 : rien à faire.
export async function dropPhotoFiles(rows) {
  if (!r2On()) return;
  for (const p of rows) if (p.storage_key) {
    await delObject(`${p.storage_key}/full.webp`).catch(() => {});
    await delObject(`${p.storage_key}/thumb.webp`).catch(() => {});
  }
}
