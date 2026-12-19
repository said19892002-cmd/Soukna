// Rjab hybride : quand ses propres règles ne suffisent pas, il demande à Groq (Llama, gratuit) puis RETIENT la réponse.
// La prochaine fois qu'on lui pose la même question (ou presque), il répond seul, sans rappeler Groq.
// Sans GROQ_API_KEY : rien ne change, Rjab garde son comportement habituel (aucune erreur).
import { q, many } from './db.js';
import { features, cosine } from './rjab-learn.js';
import { findBadWord } from './profanity.js';
import { CATEGORIES } from './catalog.js';

const URL = () => process.env.GROQ_URL || 'https://api.groq.com/openai/v1/chat/completions';
// llama-3.1-8b-instant a été retiré par Groq le 16/08/2026 (erreur 404) : son remplaçant officiel est openai/gpt-oss-20b.
const MODEL = () => process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
let LAST_ERROR = null; // dernière erreur de Groq, montrée dans le panneau admin
const DAILY_MAX = () => Number(process.env.GROQ_DAILY_MAX) || 2000; // bien en dessous du quota gratuit de Groq
export const groqKey = () => !!process.env.GROQ_API_KEY;
// Interrupteur de l'admin (table settings, clé groq_enabled '1'/'0') : OFF = Rjab répond seul, avec ses règles et sa mémoire.
let ENABLED = true;
export const groqOn = () => groqKey() && ENABLED;
export async function setGroqEnabled(on) {
  ENABLED = !!on;
  await q(`INSERT INTO settings(key, value) VALUES ('groq_enabled',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [ENABLED ? '1' : '0']);
}
// Compteurs gardés en base (survivent aux redémarrages) : tokens et appels depuis le début, et ceux du jour.
const USAGE = { tokens: 0, calls: 0, day: '', dayCalls: 0, dayTokens: 0 };
async function loadSettings() {
  const rows = await many(`SELECT key, value FROM settings WHERE key IN ('groq_enabled','groq_tokens_used','groq_calls','groq_day')`);
  const v = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  ENABLED = v.groq_enabled !== '0';
  USAGE.tokens = Number(v.groq_tokens_used) || 0; USAGE.calls = Number(v.groq_calls) || 0;
  try { const d = JSON.parse(v.groq_day || '{}'); Object.assign(USAGE, { day: d.d || '', dayCalls: d.c || 0, dayTokens: d.t || 0 }); } catch { /* ignoré */ }
}
const today = () => new Date().toISOString().slice(0, 10);
function rollDay() { const d = today(); if (USAGE.day !== d) Object.assign(USAGE, { day: d, dayCalls: 0, dayTokens: 0 }); }
async function countUsage(tokens) {
  rollDay();
  USAGE.calls++; USAGE.dayCalls++; USAGE.tokens += tokens; USAGE.dayTokens += tokens;
  const set = (k, v) => q(`INSERT INTO settings(key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [k, String(v)]);
  try {
    await set('groq_tokens_used', USAGE.tokens); await set('groq_calls', USAGE.calls);
    await set('groq_day', JSON.stringify({ d: USAGE.day, c: USAGE.dayCalls, t: USAGE.dayTokens }));
  } catch (e) { console.error('groq usage', e.message); }
}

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
  try { await loadSettings(); } catch (e) { console.error('groq settings', e.message); }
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

function budgetOk() { rollDay(); return USAGE.dayCalls < DAILY_MAX(); }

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
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Number(process.env.GROQ_TIMEOUT_MS) || 6000);
  try {
    const res = await fetch(URL(), {
      method: 'POST', signal: ctrl.signal,
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL(), temperature: 0.4,
        // Les modèles gpt-oss « réfléchissent » avant de répondre : réflexion courte, cachée, et assez de place pour la réponse.
        ...(/gpt-oss/.test(MODEL()) ? { reasoning_effort: 'low', include_reasoning: false, max_completion_tokens: 700 } : { max_tokens: 160 }),
        messages: [{ role: 'system', content: systemPrompt(lang, await siteContext()) }, { role: 'user', content: String(text).slice(0, 300) }] }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      LAST_ERROR = { status: res.status, message: String(err?.error?.message || '').slice(0, 200), at: new Date().toISOString() };
      console.error('groq', res.status, LAST_ERROR.message); await countUsage(0); return null;
    }
    const data = await res.json();
    LAST_ERROR = null;
    await countUsage(Number(data?.usage?.total_tokens) || 0);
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
  await remember(t, lang, reply, 'groq');
  return { reply, source: 'groq' };
}

async function remember(t, lang, reply, source) {
  const key = aiKey(t);
  try {
    const row = (await many(`INSERT INTO rjab_ai_answers(key, text, lang, reply, source) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (key, lang) DO UPDATE SET reply=EXCLUDED.reply, enabled=true, source=EXCLUDED.source RETURNING id::int`, [key, t.slice(0, 200), lang, reply, source]))[0];
    MEMORY = MEMORY.filter((m) => !(m.key === key && m.lang === lang));
    MEMORY.unshift({ id: row.id, key, lang, reply, f: features(key) });
    return true;
  } catch (e) { console.error('rjab ia save', e.message); return false; }
}

// Session d'apprentissage (bouton de l'admin) : les phrases ratées pas encore apprises partent une par une chez Groq,
// les réponses sont retenues. 50 au plus par session, une pause entre deux appels pour rester dans le quota gratuit.
export const BATCH_MAX = 50;
const JOB = { running: false, total: 0, done: 0, learned: 0, failed: 0, started: null, finished: null };
export const batchState = () => ({ ...JOB });
export async function pendingMisses(limit = BATCH_MAX) {
  const rows = await many(`SELECT lower(text) AS text, mode() WITHIN GROUP (ORDER BY lang) AS lang, count(*)::int n FROM rjab_misses
    WHERE NOT handled GROUP BY lower(text) ORDER BY count(*) DESC, max(created_at) DESC LIMIT 500`);
  const known = new Set(MEMORY.map((m) => m.key + '|' + m.lang));
  return rows.map((r) => ({ ...r, lang: r.lang || 'fr' }))
    .filter((r) => aiKey(r.text).length >= 3 && !known.has(aiKey(r.text) + '|' + r.lang) && !findBadWord(r.text)).slice(0, limit);
}
export async function startBatch() {
  if (JOB.running) return { error: 'running' };
  if (!groqKey()) return { error: 'no_key' };
  const list = await pendingMisses();
  Object.assign(JOB, { stopped: null, running: true, total: list.length, done: 0, learned: 0, failed: 0, started: new Date().toISOString(), finished: null });
  const pause = Number(process.env.GROQ_BATCH_PAUSE_MS ?? 2500);
  (async () => {
    let fails = 0;
    for (const m of list) {
      if (!budgetOk()) { JOB.failed += list.length - JOB.done; JOB.stopped = 'budget'; break; }
      // Groq refuse (clé, modèle, quota) 3 fois de suite : on arrête au lieu de gaspiller les 50 phrases.
      if (fails >= 3 && LAST_ERROR) { JOB.failed += list.length - JOB.done; JOB.stopped = 'groq_error'; break; }
      const reply = await callGroq(m.text, m.lang);
      fails = reply ? 0 : fails + 1;
      if (reply && await remember(m.text, m.lang, reply, 'groq_batch')) {
        JOB.learned++;
        await q(`UPDATE rjab_misses SET handled=true WHERE lower(text)=$1`, [m.text]).catch(() => {});
      } else JOB.failed++;
      JOB.done++;
      if (pause && JOB.done < list.length) await new Promise((r) => setTimeout(r, pause));
    }
  })().catch((e) => console.error('groq batch', e.message)).finally(() => { JOB.running = false; JOB.finished = new Date().toISOString(); });
  return { ok: true, total: list.length };
}

export const aiStatus = () => {
  rollDay();
  return { on: groqOn(), hasKey: groqKey(), enabled: ENABLED, model: MODEL(), usedToday: USAGE.dayCalls, tokensToday: USAGE.dayTokens,
    dailyMax: DAILY_MAX(), tokens: USAGE.tokens, calls: USAGE.calls, remembered: MEMORY.length, lastError: LAST_ERROR };
};
