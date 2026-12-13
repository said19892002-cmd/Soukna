// 3am Rjab apprend, gratuitement et sans IA externe :
// 1) il compare une phrase qu'il ne comprend pas aux phrases qu'il connaît déjà (son « examen » + ce qu'on lui a appris)
//    et prend l'intention de la plus ressemblante si elle est assez proche (mots, orthographe libre, morceaux de mots) ;
// 2) il note, sans nom ni compte, les phrases qu'il n'a pas comprises, pour que l'admin lui apprenne la bonne réponse ;
// 3) l'admin peut lui apprendre un mot (« nhabit » = « vendre ») ou une phrase entière avec son intention.
import { q, many } from './db.js';
import { CORPUS } from './rjab-corpus.js';
import { LEARNED_SYN } from './assistant.js';

export const TEACHABLE = ['sell', 'price', 'alertCreate', 'favorites', 'alerts', 'messages', 'mine', 'reco', 'help', 'title'];
const clean = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ًͯ-ٰٟ]/g, '')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const skel = (w) => w.replace(/ph/g, 'f').replace(/ou/g, 'u').replace(/q/g, 'k').replace(/(.)\1+/g, '$1').replace(/[aeiouy]/g, '');
// Mots trop courants pour aider à reconnaître une intention.
const FILLER = new Set('ya rjab 3am sidi khouya n7eb nheb nhib bghit je veux tu peux svp stp please merci barcha chwaya ena enti inti le la les un une des de du el l w wel f fi a et ou'.split(' '));

function features(text) {
  const v = new Map();
  const add = (k, w) => v.set(k, (v.get(k) || 0) + w);
  const words = clean(text).split(' ').filter(Boolean);
  for (const w0 of words) {
    const w = w0.replace(/(.)\1+/g, '$1');
    const weight = FILLER.has(w) ? 0.3 : 1;
    add('w:' + w, 1.2 * weight);
    const k = skel(w); if (k.length >= 2) add('s:' + k, 0.8 * weight);
    const p = `<${w}>`;
    for (let i = 0; i + 3 <= p.length; i++) add('c:' + p.slice(i, i + 3), 0.35 * weight);
  }
  let n = 0; for (const x of v.values()) n += x * x;
  return { v, n: Math.sqrt(n) || 1 };
}
const cosine = (a, b) => { let d = 0; for (const [k, x] of a.v) { const y = b.v.get(k); if (y) d += x * y; } return d / (a.n * b.n); };

let EXAMPLES = [];
const base = CORPUS.filter(([, e]) => TEACHABLE.includes(e.i)).map(([t, e]) => ({ text: t, intent: e.i, f: features(t) }));
EXAMPLES = base;

// L'intention de la phrase connue la plus proche, si elle ressemble vraiment (sinon null : Rjab dit qu'il n'a pas compris).
export function guessIntent(text, min = 0.55) {
  const f = features(text);
  if (f.v.size === 0) return null;
  let best = null, score = 0;
  for (const ex of EXAMPLES) { const c = cosine(f, ex.f); if (c > score) { score = c; best = ex; } }
  return best && score >= min ? { intent: best.intent, score: Math.round(score * 100) / 100, like: best.text } : null;
}

export async function loadLearned() {
  try {
    const rows = await many(`SELECT kind, text, value FROM rjab_learned ORDER BY id`);
    EXAMPLES = [...base, ...rows.filter((r) => r.kind === 'intent' && TEACHABLE.includes(r.value)).map((r) => ({ text: r.text, intent: r.value, f: features(r.text) }))];
    LEARNED_SYN.clear();
    for (const r of rows) if (r.kind === 'word') LEARNED_SYN.set(clean(r.text), clean(r.value));
  } catch (e) { console.error('rjab learn', e.message); }
}

// Phrase non comprise : on garde seulement le texte (ni compte, ni adresse), 90 jours au plus.
export async function logMiss(text, lang) {
  const t = String(text || '').trim().slice(0, 200);
  if (t.length < 2) return;
  try {
    await q(`INSERT INTO rjab_misses(text, lang) VALUES ($1,$2)`, [t, lang || null]);
    if (Math.random() < 0.05) await q(`DELETE FROM rjab_misses WHERE created_at < now() - interval '90 days'`);
  } catch { /* jamais bloquant */ }
}
