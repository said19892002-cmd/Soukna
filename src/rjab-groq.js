// Rjab hybride : quand ses propres règles ne suffisent pas, il demande à Groq (Llama, gratuit) puis RETIENT la réponse.
// La prochaine fois qu'on lui pose la même question (ou presque), il répond seul, sans rappeler Groq.
// Sans GROQ_API_KEY : rien ne change, Rjab garde son comportement habituel (aucune erreur).
import { q, many } from './db.js';
import { features, cosine } from './rjab-learn.js';
import { findBadWord } from './profanity.js';
import { CATEGORIES } from './catalog.js';

const URL = () => process.env.GROQ_URL || 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = () => process.env.GROQ_MODEL || 'llama-3.1-8b-instant';
const DAILY_MAX = () => Number(process.env.GROQ_DAILY_MAX) || 2000; // bien en dessous du quota gratuit de Groq
export const groqOn = () => !!process.env.GROQ_API_KEY;

const LANG_TXT = {
  tn: 'derja tunisienne écrite en lettres latines (arabizi, avec 3, 7, 9…)',
  ar: 'derja tunisienne écrite en lettres arabes',
  msa: 'arabe littéraire',
  fr: 'français',
  en: 'anglais',
};
// Clé de mémoire : la phrase nettoyée (minuscules, sans accents ni ponctuation).
export const aiKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);

// Réponses déjà retenues, gardées en mémoire pour reconnaître aussi les phrases presque pareilles.
let MEMORY = [];
export async function loadAiMemory() {
  try {
    const rows = await many(`SELECT id::int, key, lang, reply FROM rjab_ai_answers WHERE enabled ORDER BY id DESC LIMIT 5000`);
    MEMORY = rows.map((r) => ({ ...r, f: features(r.key) }));
  } catch (e) { console.error('rjab ia', e.message); }
}

function recall(text, lang) {
  const key = aiKey(text);
  if (!key) return null;
  const same = MEMORY.find((m) => m.key === key && m.lang === lang);
  if (same) return same;
  const f = features(key);
  let best = null, score = 0;
  for (const m of MEMORY) { if (m.lang !== lang) continue; const c = cosine(f, m.f); if (c > score) { score = c; best = m; } }
  return score >= 0.9 ? best : null;
}

let day = '', used = 0;
function budgetOk() {
  const d = new Date().toISOString().slice(0, 10);
  if (d !== day) { day = d; used = 0; }
  return used < DAILY_MAX();
}

async function siteContext() {
  const cats = CATEGORIES.map((c) => c.fr).join(', ');
  let recent = '';
  try {
    const rows = await many(`SELECT title, price, category FROM listings WHERE status='active' ORDER BY created_at DESC LIMIT 8`);
    recent = rows.map((r) => `${r.title}${r.price ? ` (${r.price} DT)` : ''}`).join(' ; ');
  } catch { /* contexte facultatif */ }
  return `Catégories du site : ${cats}.` + (recent ? ` Annonces récentes : ${recent}.` : '') +
    ' Sur Swikna : publier et modifier une annonce est gratuit, connexion par code e-mail, alertes de recherche, favoris, messagerie entre membres, prix en dinars (DT).';
}

export function systemPrompt(lang, ctx) {
  return `Tu es Rjab eSamsar, assistant du site Swikna en Tunisie. Tu réponds UNIQUEMENT aux questions sur les annonces, les achats/ventes, les prix, les catégories du site. ` +
    `Si la question est hors sujet, réponds poliment que tu ne peux pas aider avec ça. Réponds en ${LANG_TXT[lang] || LANG_TXT.fr}. Réponse courte, max 2 phrases. ` +
    `N'invente pas d'annonce, de prix précis, de numéro de téléphone ni de lien. Ne donne jamais d'adresse e-mail ou de site externe.\n${ctx}`;
}

// Nettoie la réponse : pas de lien, pas de numéro, pas de grossièreté, 2 phrases au plus.
export function tidy(s) {
  const parts = String(s || '').replace(/\s+/g, ' ').match(/[^.!?؟]+(?:\.(?=\S)[^.!?؟]*)*[.!?؟]*/g) || [];
  let t = parts.slice(0, 2).join(' ')
    .replace(/https?:\/\/\S+|www\.\S+/gi, '').replace(/\S+@\S+\.\S+/g, '').replace(/\+?216[\s.-]?\d{2}[\s.-]?\d{3}[\s.-]?\d{3}|\b\d{8}\b/g, '')
    .replace(/[*_#`]+/g, '').replace(/\s+([.,!?؟])/g, '$1').replace(/\s+/g, ' ').trim();
  if (t.length > 320) t = t.slice(0, 317).replace(/\s+\S*$/, '') + '…';
  if (t.length < 2 || findBadWord(t)) return null;
  return t;
}

async function callGroq(text, lang) {
  if (!budgetOk()) return null;
  used++;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Number(process.env.GROQ_TIMEOUT_MS) || 6000);
  try {
    const res = await fetch(URL(), {
      method: 'POST', signal: ctrl.signal,
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL(), temperature: 0.4, max_tokens: 160,
        messages: [{ role: 'system', content: systemPrompt(lang, await siteContext()) }, { role: 'user', content: String(text).slice(0, 300) }] }),
    });
    if (!res.ok) { console.error('groq', res.status); return null; }
    const data = await res.json();
    return tidy(data?.choices?.[0]?.message?.content);
  } catch (e) { console.error('groq', e.name === 'AbortError' ? 'timeout' : e.message); return null; }
  finally { clearTimeout(timer); }
}

// Réponse « de secours » : d'abord la mémoire, puis Groq (si la clé est posée). null = Rjab garde sa réponse habituelle.
export async function aiFallback(text, lang) {
  const t = String(text || '').trim();
  if (t.length < 3 || findBadWord(t)) return null;
  const known = recall(t, lang);
  if (known) {
    q(`UPDATE rjab_ai_answers SET hits=hits+1, last_used=now() WHERE id=$1`, [known.id]).catch(() => {});
    return { reply: known.reply, source: 'memory' };
  }
  if (!groqOn()) return null;
  const reply = await callGroq(t, lang);
  if (!reply) return null;
  const key = aiKey(t);
  try {
    const row = (await many(`INSERT INTO rjab_ai_answers(key, text, lang, reply) VALUES ($1,$2,$3,$4)
      ON CONFLICT (key, lang) DO UPDATE SET reply=EXCLUDED.reply RETURNING id::int`, [key, t.slice(0, 200), lang, reply]))[0];
    MEMORY.unshift({ id: row.id, key, lang, reply, f: features(key) });
  } catch (e) { console.error('rjab ia save', e.message); }
  return { reply, source: 'groq' };
}

export const aiStatus = () => ({ on: groqOn(), model: MODEL(), usedToday: day === new Date().toISOString().slice(0, 10) ? used : 0, dailyMax: DAILY_MAX(), remembered: MEMORY.length });
