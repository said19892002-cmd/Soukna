// Vérification gratuite du numéro par WhatsApp (WhatsApp Business Cloud API, Meta).
// Le membre appuie sur « Vérifier avec WhatsApp » : WhatsApp s'ouvre avec un message pré-rempli « … SWK-123456 »
// vers le numéro de Swikna. Meta nous transmet le message (webhook) avec le numéro de l'expéditeur :
// ce numéro devient celui du compte, marqué vérifié. Les messages reçus sont gratuits, et la réponse
// « ✅ vérifié » aussi (fenêtre de service de 24 h). Aucun SMS, aucun coût, marche dans tous les pays.
//
// Variables Render : WA_NUMBER (numéro Swikna, chiffres avec indicatif, ex. 21650123456),
// WA_VERIFY_TOKEN (mot choisi, recopié dans Meta), WA_APP_SECRET (clé secrète de l'app Meta),
// WA_TOKEN + WA_PHONE_ID (facultatifs : pour répondre « ✅ vérifié » dans WhatsApp).
import crypto from 'node:crypto';
import express from 'express';
import { one, q } from './db.js';

export const waConfigured = () => !!(process.env.WA_NUMBER && process.env.WA_VERIFY_TOKEN && process.env.WA_APP_SECRET);
const waNumber = () => String(process.env.WA_NUMBER || '').replace(/\D/g, '');

// Nouveau code pour un membre (les anciens sont effacés). Valable 30 minutes.
export async function startCheck(userId, lang) {
  await q('DELETE FROM phone_checks WHERE user_id=$1 OR created_at < now() - interval \'1 day\'', [userId]);
  const code = 'SWK-' + String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  await q('INSERT INTO phone_checks(code, user_id) VALUES ($1,$2)', [code, userId]);
  const text = { ar: `سويقنا: نحب نأكّد النومرو متاعي. الكود ${code}`, en: `Swikna: I want to verify my number. Code ${code}` }[lang]
    || `Swikna : je vérifie mon numéro. Code ${code}`;
  return { code, link: `https://wa.me/${waNumber()}?text=${encodeURIComponent(text)}` };
}

async function reply(to, body) {
  const { WA_TOKEN, WA_PHONE_ID } = process.env;
  if (!WA_TOKEN || !WA_PHONE_ID || process.env.NODE_ENV === 'test') return;
  try {
    await fetch(`https://graph.facebook.com/${process.env.WA_GRAPH_VERSION || 'v21.0'}/${WA_PHONE_ID}/messages`, {
      method: 'POST', headers: { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
    });
  } catch (e) { console.error('whatsapp reply', e.message); }
}

// Traite un message reçu : renvoie 'verified', 'taken', 'unknown' ou null (pas de code dedans).
export async function handleIncoming(from, body) {
  const m = /SWK-(\d{6})/i.exec(String(body || ''));
  const digits = String(from || '').replace(/\D/g, '');
  if (!m || digits.length < 8 || digits.length > 15) return null;
  const chk = await one(`SELECT * FROM phone_checks WHERE code=$1 AND created_at > now() - interval '30 minutes'`, ['SWK-' + m[1]]);
  if (!chk) { await reply(digits, 'Swikna : ce code a expiré ou n\'existe pas. Recommence depuis ton profil sur le site.'); return 'unknown'; }
  const phone = '+' + digits;
  const other = await one('SELECT id FROM users WHERE phone=$1 AND id<>$2', [phone, chk.user_id]);
  if (other) { await reply(digits, 'Swikna : ce numéro est déjà lié à un autre compte.'); return 'taken'; }
  await q('UPDATE users SET phone=$2, phone_verified_at=now() WHERE id=$1', [chk.user_id, phone]);
  await q('DELETE FROM phone_checks WHERE user_id=$1', [chk.user_id]);
  await reply(digits, '✅ Swikna : ton numéro est vérifié. Tu peux revenir sur le site. Yaatik saha !');
  return 'verified';
}

export const whatsappHook = express.Router();
// Meta vérifie l'adresse du webhook une fois (GET avec hub.challenge).
whatsappHook.get('/', (req, res) => {
  if (waConfigured() && req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === process.env.WA_VERIFY_TOKEN) {
    console.log('whatsapp hook: webhook validé par Meta');
    return res.send(String(req.query['hub.challenge'] || ''));
  }
  console.warn('whatsapp hook: validation refusée', waConfigured() ? '(verify token différent de WA_VERIFY_TOKEN)' : '(variables WA_* manquantes)');
  res.sendStatus(403);
});
// Messages reçus : signature HMAC de Meta obligatoire (personne d'autre ne peut fabriquer une vérification).
whatsappHook.post('/', async (req, res) => {
  // Journaux sans contenu de message : juste assez pour savoir si Meta nous parle et si la clé est bonne.
  if (!waConfigured() || !req.rawBody) { console.warn('whatsapp hook: refusé', waConfigured() ? '(corps vide)' : '(variables WA_* manquantes)'); return res.sendStatus(403); }
  const sig = String(req.get('x-hub-signature-256') || '');
  const want = 'sha256=' + crypto.createHmac('sha256', process.env.WA_APP_SECRET).update(req.rawBody).digest('hex');
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) {
    console.warn('whatsapp hook: signature refusée', sig ? '(WA_APP_SECRET ne correspond pas à la clé secrète de l\'app Meta)' : '(pas de signature)');
    return res.sendStatus(403);
  }
  res.sendStatus(200); // Meta veut une réponse rapide
  try {
    for (const e of req.body.entry || []) for (const c of e.changes || []) for (const msg of c.value?.messages || []) {
      const r = msg.type === 'text' ? await handleIncoming(msg.from, msg.text?.body) : null;
      console.log(`whatsapp hook: message ${msg.type} de …${String(msg.from || '').slice(-2)} → ${r || 'sans code'}`);
    }
  } catch (e) { console.error('whatsapp hook', e.message); }
});
