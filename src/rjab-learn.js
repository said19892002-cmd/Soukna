// 3am Rjab apprend, gratuitement et sans IA externe :
// 1) il compare une phrase qu'il ne comprend pas aux phrases qu'il connaît déjà (son « examen » + ce qu'on lui a appris)
//    et prend l'intention de la plus ressemblante si elle est assez proche (mots, orthographe libre, morceaux de mots) ;
// 2) il note, sans nom ni compte, les phrases qu'il n'a pas comprises, pour que l'admin lui apprenne la bonne réponse ;
// 3) l'admin peut lui apprendre un mot (« nhabit » = « vendre ») ou une phrase entière avec son intention.
import { q, many } from './db.js';
import { CORPUS } from './rjab-corpus.js';
import { LEARNED_SYN, applyBrain } from './assistant.js';
import { findBadWord } from './profanity.js';
import { KNOWLEDGE } from './rjab-knowledge.js';

export const TEACHABLE = ['sell', 'price', 'alertCreate', 'favorites', 'alerts', 'messages', 'mine', 'reco', 'help', 'title'];
const clean = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ًͯ-ٰٟ]/g, '')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const skel = (w) => w.replace(/ph/g, 'f').replace(/ou/g, 'u').replace(/q/g, 'k').replace(/(.)\1+/g, '$1').replace(/[aeiouy]/g, '');
// Mots trop courants pour aider à reconnaître une intention.
const FILLER = new Set('ya rjab 3am sidi khouya n7eb nheb nhib bghit je veux tu peux svp stp please merci barcha chwaya ena enti inti le la les un une des de du el l w wel f fi a et ou'.split(' '));

export function features(text) {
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
export const cosine = (a, b) => { let d = 0; for (const [k, x] of a.v) { const y = b.v.get(k); if (y) d += x * y; } return d / (a.n * b.n); };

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
    applyBrain(await many('SELECT word, kind, value, lang, enabled FROM rjab_words ORDER BY id'));
  } catch (e) { console.error('rjab learn', e.message); }
}

// Phrase non comprise : on garde seulement le texte (ni compte, ni adresse), 90 jours au plus.
export async function logMiss(text, lang) {
  const t = String(text || '').trim().slice(0, 200);
  if (t.length < 2 || findBadWord(t)) return;
  try {
    await q(`INSERT INTO rjab_misses(text, lang) VALUES ($1,$2)`, [t, lang || null]);
    if (Math.random() < 0.05) await q(`DELETE FROM rjab_misses WHERE created_at < now() - interval '90 days'`);
  } catch { /* jamais bloquant */ }
}

// Questions sur Swikna : le sujet dont un exemple ressemble le plus à la question.
const FAQ = KNOWLEDGE.flatMap((k) => k.q.map((t) => ({ k, f: features(t) })));
const noShadda = (x) => String(x).replace(/\u0651/g, '');
// Même nettoyage pour la question et pour les mots-clés : accents latins et signes arabes (hamza, voyelles) enlevés, « إعلان » = « اعلان ».
const flat = (x) => noShadda(String(x).normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, ''));
const KW = KNOWLEDGE.filter((k) => k.kw).map((k) => ({ k, re: new RegExp(flat(k.kw.source), k.kw.flags.replace('g', '') + (k.kw.flags.includes('i') ? '' : 'i')) }));
export function matchFaq(text) {
  const low = flat(String(text || '').toLowerCase());
  const kw = KW.find((x) => x.re.test(low));
  if (kw) return { topic: kw.k, score: 0.85, kw: true };
  const f = features(text);
  if (f.v.size === 0) return null;
  let best = null, score = 0;
  for (const ex of FAQ) { const c = cosine(f, ex.f); if (c > score) { score = c; best = ex.k; } }
  return best ? { topic: best, score } : null;
}

// Apprentissage tout seul : quand quelqu'un reformule une phrase que Rjab n'a pas comprise et que la reformulation
// est comprise, on note le lien (phrase ratée → intention). Après 2 fois (personnes ou moments différents), Rjab l'apprend.
// Pour un mot seul reformulé par un mot seul (« chlaka » puis « sandale »), il apprend le mot. Tout reste annulable dans l'admin.
export async function learnFromRephrase(missText, intent, newText) {
  const t = String(missText || '').trim().slice(0, 200), nt = String(newText || '').trim().slice(0, 200);
  if (t.length < 3 || !intent || clean(t) === clean(nt)) return null;
  if (findBadWord(t, nt)) return null; // Rjab n'apprend jamais un gros mot
  const single = (x) => /^[\p{L}\d]{3,30}$/u.test(clean(x));
  let kind, value;
  if (TEACHABLE.includes(intent)) { kind = 'intent'; value = intent; }
  else if (intent === 'search' && single(t) && single(nt)) { kind = 'word'; value = clean(nt); }
  else return null;
  try {
    const known = await many(`SELECT 1 FROM rjab_learned WHERE kind=$1 AND lower(text)=lower($2)`, [kind, t]);
    if (known.length) return null;
    const r = await many(`INSERT INTO rjab_auto(text, kind, value) VALUES ($1,$2,$3) ON CONFLICT (text, kind, value) DO UPDATE SET n=rjab_auto.n+1, updated_at=now() RETURNING n`, [t, kind, value]);
    if (r[0].n >= 2) {
      await q(`INSERT INTO rjab_learned(kind, text, value, source) VALUES ($1,$2,$3,'auto')`, [kind, kind === 'word' ? clean(t) : t, value]);
      await q(`UPDATE rjab_misses SET handled=true WHERE lower(text)=lower($1)`, [t]);
      await loadLearned();
      return { kind, value };
    }
  } catch (e) { console.error('rjab auto', e.message); }
  return null;
}
