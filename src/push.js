// Notifications push (Web Push). Les clés sont créées une seule fois et gardées en base.
import * as webpush from 'web-push';
import { one, many, q } from './db.js';

let ready = null;
export function pushKey() { return ready; }

export async function initPush() {
  let pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) {
    const row = await one(`SELECT value FROM settings WHERE key='vapid'`);
    if (row) ({ pub, priv } = JSON.parse(row.value));
    else {
      const k = webpush.generateVAPIDKeys(); pub = k.publicKey; priv = k.privateKey;
      await q(`INSERT INTO settings(key, value) VALUES ('vapid', $1) ON CONFLICT (key) DO NOTHING`, [JSON.stringify({ pub, priv })]);
      ({ pub, priv } = JSON.parse((await one(`SELECT value FROM settings WHERE key='vapid'`)).value));
    }
  }
  webpush.setVapidDetails(process.env.PUSH_CONTACT || 'mailto:contact@swikna.com', pub, priv);
  ready = pub;
}

// Envoie à tous les appareils d'un utilisateur (s'il n'a pas coupé les notifications).
export async function notifyUser(userId, payload) {
  if (!ready || process.env.NODE_ENV === 'test') return;
  const subs = await many(`SELECT s.* FROM push_subs s JOIN users u ON u.id=s.user_id WHERE s.user_id=$1 AND u.notify`, [userId]);
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600 * 12 });
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await q('DELETE FROM push_subs WHERE id=$1', [s.id]);
    }
  }));
}
