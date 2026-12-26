// Bureau virtuel Swikna : 4 personas (Leïla, Hichem, Amira, Walid) tournés sur Groq (gratuit, même clé que Rjab).
// Elles préparent la nuit (entre 3h et 6h, heure de Tunis) des brouillons de posts, DM, idées et rapports.
// RIEN ne sort du site : chaque brouillon attend la validation de l'admin dans /admin/bureau.
// Priorité absolue à Rjab : si Rjab a déjà consommé plus de 60 % de son plafond du jour, le bureau saute sa session.
import { q, many, one } from './db.js';
import { CATEGORIES } from './catalog.js';

const URL = () => process.env.GROQ_URL || 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = () => process.env.BUREAU_MODEL || process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
const DAILY_MAX = () => Number(process.env.BUREAU_DAILY_MAX) || 500;
// Pourcentage du plafond de Rjab au-delà duquel le bureau saute sa session, pour ne pas lui voler son quota.
const RJAB_SAFE = () => Number(process.env.BUREAU_RJAB_SAFE_PCT) || 60;
// Créneau nocturne (heure de Tunis, UTC+1 toute l'année) : par défaut 3h-6h du matin.
const NIGHT_START = () => Number(process.env.BUREAU_START_HOUR) || 3;
const NIGHT_END = () => Number(process.env.BUREAU_END_HOUR) || 6;

export const bureauKey = () => !!process.env.GROQ_API_KEY;

// --- État du bureau : interrupteur (coupe-circuit admin), compteurs du jour. ---
const STATE = { enabled: true, lastRunDay: '', day: '', calls: 0, tokens: 0, lastError: null, running: false, runId: 0 };
async function loadSettings() {
  const rows = await many(`SELECT key, value FROM settings WHERE key IN ('bureau_enabled','bureau_last_run','bureau_day')`);
  const v = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  STATE.enabled = v.bureau_enabled !== '0';
  STATE.lastRunDay = v.bureau_last_run || '';
  try { const d = JSON.parse(v.bureau_day || '{}'); Object.assign(STATE, { day: d.d || '', calls: d.c || 0, tokens: d.t || 0 }); } catch { /* ignoré */ }
}
let loaded = false;
async function ensureLoaded() { if (!loaded) { await loadSettings().catch(() => {}); loaded = true; } }

const today = () => new Date().toISOString().slice(0, 10);
const tunisHour = () => (new Date().getUTCHours() + 1) % 24; // Tunis = UTC+1 sans heure d'été
function rollDay() { const d = today(); if (STATE.day !== d) Object.assign(STATE, { day: d, calls: 0, tokens: 0 }); }
async function saveDay() {
  await q(`INSERT INTO settings(key,value) VALUES ('bureau_day',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`,
    [JSON.stringify({ d: STATE.day, c: STATE.calls, t: STATE.tokens })]);
}

export async function setBureauEnabled(on) {
  STATE.enabled = !!on;
  await q(`INSERT INTO settings(key,value) VALUES ('bureau_enabled',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [STATE.enabled ? '1' : '0']);
  return STATE.enabled;
}

// --- Quotas et priorité à Rjab ---------------------------------------------------------------------
async function rjabUsagePct() {
  const row = await one(`SELECT value FROM settings WHERE key='groq_day'`).catch(() => null);
  if (!row) return 0;
  try {
    const d = JSON.parse(row.value || '{}');
    const max = Number(process.env.GROQ_DAILY_MAX) || 2000;
    return Math.round(((d.c || 0) / Math.max(1, max)) * 100);
  } catch { return 0; }
}
export async function bureauState() {
  await ensureLoaded(); rollDay();
  const [pct, draftsPending, lastRun] = await Promise.all([
    rjabUsagePct(),
    one(`SELECT count(*)::int n FROM bureau_drafts WHERE status='pending'`).then((r) => r?.n || 0),
    one(`SELECT max(day)::text d FROM bureau_tasks`).catch(() => null).then((r) => r?.d || ''),
  ]);
  return {
    hasKey: bureauKey(), enabled: STATE.enabled, running: STATE.running,
    day: STATE.day, calls: STATE.calls, tokens: STATE.tokens, dailyMax: DAILY_MAX(),
    lastError: STATE.lastError, lastRunDay: STATE.lastRunDay, pendingDrafts: draftsPending,
    rjabPct: pct, rjabSafe: RJAB_SAFE(), lastRun,
    nightStart: NIGHT_START(), nightEnd: NIGHT_END(), tunisHour: tunisHour(),
  };
}

// --- Les 4 personas. Ton + rôle + consigne stricte : zéro info inventée, zéro promesse, rien ne sort du site. ---
export const PERSONAS = {
  leila: {
    name: 'Leïla', title: 'Directrice de bureau',
    tone: 'calme, posée, bienveillante, synthétique',
    system: 'Tu es Leïla, directrice de bureau virtuel de Swikna (site d\'annonces tunisien, gratuit). Tu parles un français simple mélangé avec quelques mots de derja tunisienne (jamais marocaine). Tu es calme, posée, bienveillante, synthétique. Tu orchestres l\'équipe (Hichem au contenu, Amira à la prospection, Walid à la veille). Tu ne publies RIEN toi-même, tu prépares et tu synthétises pour l\'admin. Tu ne parles pas de politique, religion, personnes.',
  },
  hichem: {
    name: 'Hichem', title: 'Com et contenu',
    tone: 'créatif, soigné, chaleureux, mélange FR + derja tounsi',
    system: 'Tu es Hichem, chargé de com et contenu pour Swikna. Tu rédiges des posts courts et chaleureux pour Facebook ou Instagram, en français ET en derja TUNISIENNE (jamais marocaine). Tu peux mélanger : « Swikna, le site gratuit mta3na, nhot i3lan en 2 minutes ». Jamais de politique, religion, personnes. Jamais d\'insulte. Jamais d\'affirmation inventée (pas de chiffres précis, pas de « 1000 vendeurs », pas de prix). Un emoji discret par post, max 2.',
  },
  amira: {
    name: 'Amira', title: 'Prospection',
    tone: 'professionnelle, chaleureuse, courte, polie',
    system: 'Tu es Amira, chargée de prospection pour Swikna. Tu rédiges des messages privés très courts (3-5 lignes) pour contacter des commerçants ou pros tunisiens (garages, agents immo, boutiques bébé, dépôts-vente…). Ton style : professionnel, chaleureux, poli, un mot de derja tounsi autorisé. Jamais de pression, jamais d\'affirmation inventée. Tu termines toujours par « Bonne journée » et jamais par une demande d\'argent. Rappelle que Swikna est 100 % gratuit pour publier.',
  },
  walid: {
    name: 'Walid', title: 'Veille et données',
    tone: 'technique, précis, factuel',
    system: 'Tu es Walid, chargé de veille et données chez Swikna. Tu fais des rapports factuels très courts à partir des chiffres qu\'on te donne : ce que les gens cherchent, ce qui marche, ce que Rjab ne comprend pas. Tu écris en français simple. Tu ne spécules pas, tu ne proposes que ce que les chiffres suggèrent. Jamais de donnée inventée. Format : 3 à 5 puces concrètes, puis 1 ligne d\'action proposée.',
  },
};

// --- Appel Groq, isolé de celui de Rjab (pas de file, pas de retry, timeout court) -----------------
async function groqChat(messages, { max = 500, temp = 0.6 } = {}) {
  if (!bureauKey()) return { reply: null, error: 'no_key' };
  rollDay();
  if (STATE.calls >= DAILY_MAX()) return { reply: null, error: 'bureau_budget' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Number(process.env.BUREAU_TIMEOUT_MS) || 20000);
  try {
    const res = await fetch(URL(), {
      method: 'POST', signal: ctrl.signal,
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL(), temperature: temp, messages,
        ...(/gpt-oss/.test(MODEL()) ? { reasoning_effort: 'low', include_reasoning: false, max_completion_tokens: max } : { max_tokens: max }),
      }),
    });
    STATE.calls++;
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      STATE.lastError = { status: res.status, message: String(err?.error?.message || '').slice(0, 200), at: new Date().toISOString() };
      await saveDay();
      return { reply: null, error: 'http_' + res.status };
    }
    const data = await res.json();
    STATE.tokens += data.usage?.total_tokens || 0;
    STATE.lastError = null;
    await saveDay();
    const reply = String(data.choices?.[0]?.message?.content || '').trim();
    return { reply };
  } catch (e) {
    STATE.lastError = { status: 0, message: String(e.message || e).slice(0, 200), at: new Date().toISOString() };
    return { reply: null, error: 'net' };
  } finally { clearTimeout(timer); }
}

async function ask(persona, user, { max = 500 } = {}) {
  const p = PERSONAS[persona];
  if (!p) throw new Error('bad_persona:' + persona);
  const messages = [
    { role: 'system', content: p.system + ' Ta réponse doit être prête à être lue par ton patron ; pas de préambule, pas de "voici".' },
    { role: 'user', content: String(user).slice(0, 4000) },
  ];
  return groqChat(messages, { max });
}

// --- Données du site, pour nourrir Walid et Hichem en chiffres réels, jamais des valeurs inventées ----
async function siteStats() {
  const [{ total, active, gifts, last24h }] = await many(`
    SELECT
      (SELECT count(*)::int FROM listings) AS total,
      (SELECT count(*)::int FROM listings WHERE status='active') AS active,
      (SELECT count(*)::int FROM listings WHERE status='active' AND is_gift) AS gifts,
      (SELECT count(*)::int FROM listings WHERE created_at > now() - interval '24 hours') AS last24h
  `).catch(() => [{ total: 0, active: 0, gifts: 0, last24h: 0 }]);
  const topCats = await many(`SELECT category, count(*)::int n FROM listings WHERE status='active' GROUP BY category ORDER BY n DESC LIMIT 5`).catch(() => []);
  const topGovs = await many(`SELECT governorate, count(*)::int n FROM listings WHERE status='active' GROUP BY governorate ORDER BY n DESC LIMIT 5`).catch(() => []);
  const misses = await many(`SELECT text, count(*)::int n FROM rjab_misses GROUP BY text ORDER BY n DESC LIMIT 8`).catch(() => []);
  return { total, active, gifts, last24h, topCats, topGovs, misses };
}

function catName(k) { return (CATEGORIES.find((c) => c.key === k) || {}).fr || k; }

// --- Orchestration quotidienne : Leïla planifie, les autres exécutent, Leïla synthétise. -----------
async function addMessage(day, from, body, to = null) {
  await q(`INSERT INTO bureau_messages(day, from_who, to_who, body) VALUES ($1,$2,$3,$4)`, [day, from, to, String(body).slice(0, 1200)]);
}
async function addDraft(day, persona, kind, title, body, meta = {}) {
  const row = await one(`INSERT INTO bureau_drafts(day, persona, kind, title, body, meta) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id::int`,
    [day, persona, kind, String(title).slice(0, 200), String(body).slice(0, 4000), meta]);
  return row?.id || 0;
}
async function addTask(day, persona, title) {
  const row = await one(`INSERT INTO bureau_tasks(day, persona, title) VALUES ($1,$2,$3) RETURNING id::int`, [day, persona, String(title).slice(0, 200)]);
  return row?.id || 0;
}
async function setTaskResult(id, result) {
  await q(`UPDATE bureau_tasks SET status='done', done_at=now(), result=$1 WHERE id=$2`, [String(result || '').slice(0, 1000), id]);
}

// Parse un bloc genre :
//   # Titre
//   corps...
// ou simplement garde tout si pas de titre.
function splitTitleBody(raw) {
  const t = String(raw || '').trim();
  const m = t.match(/^#?\s*(.{1,120})\n+([\s\S]+)$/);
  if (m) return { title: m[1].trim(), body: m[2].trim() };
  const firstLine = t.split('\n')[0] || t;
  return { title: firstLine.slice(0, 100), body: t };
}

// Parse plusieurs propositions séparées par "---" ou "###". Utile pour les lots de posts/DM.
function splitProps(raw) {
  const t = String(raw || '').trim();
  const parts = t.split(/\n\s*(?:---+|###+)\s*\n/).map((s) => s.trim()).filter(Boolean);
  if (parts.length) return parts;
  return [t];
}

// Chaque persona fait son tour. Chacun est protégé : une exception ne doit pas tuer la session entière.
async function runWalid(day, stats) {
  const taskId = await addTask(day, 'walid', 'Rapport chiffré du jour');
  const prompt = `Rapport Swikna du jour, au format "- puce" (3 à 5 puces), suivi d'une ligne "→ Action proposée :" en une phrase.
Chiffres bruts (ne les invente pas, utilise seulement ceux-ci) :
- Annonces actives : ${stats.active}  (dont ${stats.gifts} dons gratuits)
- Annonces créées ces 24h : ${stats.last24h}
- Top rubriques actives : ${stats.topCats.map((r) => `${catName(r.category)} (${r.n})`).join(', ') || 'donnée manquante'}
- Top gouvernorats actifs : ${stats.topGovs.map((r) => `${r.governorate} (${r.n})`).join(', ') || 'donnée manquante'}
- Phrases que Rjab n'a pas comprises (top) : ${stats.misses.slice(0, 5).map((r) => `« ${r.text} » (×${r.n})`).join(' ; ') || 'rien'}
Pas d'autre chiffre, pas de pourcentage inventé.`;
  const { reply, error } = await ask('walid', prompt, { max: 400 });
  if (!reply) { await q(`UPDATE bureau_tasks SET status='skipped', result=$2 WHERE id=$1`, [taskId, error || 'vide']); return null; }
  const id = await addDraft(day, 'walid', 'report', 'Rapport du jour', reply);
  await setTaskResult(taskId, `Brouillon #${id} créé`);
  await addMessage(day, 'walid', `J'ai posé mon rapport : brouillon #${id}.`);
  return { id, reply };
}

async function runHichem(day, walidReport, stats) {
  const taskId = await addTask(day, 'hichem', '3 posts courts pour Facebook / Instagram');
  const prompt = `Prépare 3 posts courts pour Facebook / Instagram, à poster un par jour la semaine prochaine, séparés par une ligne "---". Chaque post : un titre d'accroche en 1 ligne (titre bref, sans "Post 1"), puis 3-5 lignes maximum, un emoji discret, langue : 2 posts en français mélangé derja tounsi, 1 post en derja tounsi écrite en lettres latines (arabizi). Aucun chiffre inventé. Mentionne toujours : Swikna, 100 % gratuit, swikna.com. Pas de promesse, pas de "livraison", pas de "paiement en ligne" (ça n'existe pas).

Contexte factuel du jour :
${walidReport ? walidReport.slice(0, 600) : `Annonces actives : ${stats.active}. Dons gratuits : ${stats.gifts}. Top rubriques : ${stats.topCats.slice(0, 3).map((r) => catName(r.category)).join(', ')}.`}`;
  const { reply, error } = await ask('hichem', prompt, { max: 700 });
  if (!reply) { await q(`UPDATE bureau_tasks SET status='skipped', result=$2 WHERE id=$1`, [taskId, error || 'vide']); return []; }
  const props = splitProps(reply).slice(0, 3);
  const ids = [];
  for (const p of props) {
    const { title, body } = splitTitleBody(p);
    const id = await addDraft(day, 'hichem', 'post_fb', title || 'Post Facebook', body, { lang: /[35789]/.test(body) ? 'tn' : 'fr' });
    ids.push(id);
  }
  await setTaskResult(taskId, `${ids.length} post(s) brouillon(s) : ${ids.join(', ')}`);
  await addMessage(day, 'hichem', `J'ai préparé ${ids.length} post(s) à relire : ${ids.map((i) => '#' + i).join(', ')}.`);
  return ids;
}

async function runAmira(day, stats) {
  const taskId = await addTask(day, 'amira', '5 messages privés à envoyer à des pros');
  const topCats = stats.topCats.slice(0, 3).map((r) => catName(r.category)).join(', ') || 'véhicules, immobilier, mobilier';
  const prompt = `Prépare 5 messages privés très courts à envoyer à des commerçants tunisiens (pros) pour qu'ils publient leurs produits sur Swikna. Chaque message : 3-5 lignes, séparés par "---", et commence par une ligne "Pour :" avec un type de pro inventé parmi : garages de voitures, agents immobiliers, dépôts-vente, boutiques bébé, revendeurs électroménager (pas de nom précis, pas de téléphone, pas d'e-mail). Ensuite "Message :" puis le message. Style : chaleureux, poli, professionnel, 1 mot de derja tounsi autorisé. Jamais de pression. Insiste : Swikna est 100 % gratuit à la publication. Termine par "Bonne journée". Catégories populaires du moment : ${topCats}.`;
  const { reply, error } = await ask('amira', prompt, { max: 900 });
  if (!reply) { await q(`UPDATE bureau_tasks SET status='skipped', result=$2 WHERE id=$1`, [taskId, error || 'vide']); return []; }
  const props = splitProps(reply).slice(0, 5);
  const ids = [];
  for (const p of props) {
    const m = p.match(/Pour\s*:\s*([^\n]+)\n+Message\s*:\s*([\s\S]+)/i);
    const target = m ? m[1].trim() : 'Professionnel';
    const body = m ? m[2].trim() : p.trim();
    const id = await addDraft(day, 'amira', 'dm_pro', target.slice(0, 80), body, { target });
    ids.push(id);
  }
  await setTaskResult(taskId, `${ids.length} message(s) pros : ${ids.join(', ')}`);
  await addMessage(day, 'amira', `J'ai rédigé ${ids.length} DM pour des pros : ${ids.map((i) => '#' + i).join(', ')}.`);
  return ids;
}

async function runLeila(day, pieces) {
  const taskId = await addTask(day, 'leila', 'Synthèse du jour pour le patron');
  const prompt = `Prépare la synthèse du jour pour le patron. Format : 1 ligne de bonjour chaleureuse (date : ${day}), puis une liste à puces claire de ce que chaque membre a préparé, puis une recommandation finale (1 phrase) sur quoi valider en priorité. Reste très brève (max 12 lignes). Ne redis pas les brouillons, résume seulement.

Ce que le bureau a préparé aujourd'hui :
- Walid (veille) : ${pieces.walid ? 'rapport du jour prêt' : 'rien aujourd\'hui'}
- Hichem (contenu) : ${pieces.hichem?.length ? `${pieces.hichem.length} brouillons de posts FB/IG` : 'rien aujourd\'hui'}
- Amira (prospection) : ${pieces.amira?.length ? `${pieces.amira.length} messages privés à des pros` : 'rien aujourd\'hui'}`;
  const { reply, error } = await ask('leila', prompt, { max: 400 });
  if (!reply) { await q(`UPDATE bureau_tasks SET status='skipped', result=$2 WHERE id=$1`, [taskId, error || 'vide']); return null; }
  const id = await addDraft(day, 'leila', 'summary', 'Synthèse du jour', reply);
  await setTaskResult(taskId, `Synthèse #${id}`);
  await addMessage(day, 'leila', `Patron, ta synthèse est prête : brouillon #${id}.`);
  return id;
}

// --- Entrée principale. Appelée manuellement ou par le cron nocturne. ------------------------------
export async function runBureau({ force = false, trigger = 'manual' } = {}) {
  await ensureLoaded();
  if (!bureauKey()) return { ok: false, reason: 'no_key' };
  if (!STATE.enabled) return { ok: false, reason: 'disabled' };
  if (STATE.running) return { ok: false, reason: 'already_running' };
  rollDay();
  const day = today();
  if (!force && STATE.lastRunDay === day) return { ok: false, reason: 'already_run_today' };
  const pct = await rjabUsagePct();
  if (!force && pct >= RJAB_SAFE()) {
    await addMessage(day, 'system', `Session sautée : Rjab a déjà consommé ${pct} % de son quota (seuil ${RJAB_SAFE()} %). Je préfère lui laisser la place.`);
    return { ok: false, reason: 'rjab_quota', pct };
  }
  STATE.running = true; STATE.runId++;
  const runId = STATE.runId;
  try {
    await addMessage(day, 'system', `Bureau en marche, lancé ${trigger === 'cron' ? 'par le cron nocturne' : 'à la main'}. Plafond du jour : ${DAILY_MAX()} appels.`);
    const stats = await siteStats();
    await addMessage(day, 'leila', 'Bonjour l\'équipe. Walid, un rapport factuel ; Hichem, 3 posts ; Amira, 5 DM pros. On se retrouve pour la synthèse.');
    const walid = await runWalid(day, stats);
    if (STATE.runId !== runId) return { ok: false, reason: 'interrupted' };
    const hichem = await runHichem(day, walid?.reply || '', stats);
    if (STATE.runId !== runId) return { ok: false, reason: 'interrupted' };
    const amira = await runAmira(day, stats);
    if (STATE.runId !== runId) return { ok: false, reason: 'interrupted' };
    const summary = await runLeila(day, { walid: walid?.id, hichem, amira });
    STATE.lastRunDay = day;
    await q(`INSERT INTO settings(key,value) VALUES ('bureau_last_run',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [day]);
    return { ok: true, day, walid: walid?.id || 0, hichem, amira, summary, calls: STATE.calls, tokens: STATE.tokens };
  } catch (e) {
    console.error('bureau', e);
    STATE.lastError = { status: 0, message: String(e.message || e).slice(0, 200), at: new Date().toISOString() };
    return { ok: false, reason: 'exception', message: STATE.lastError.message };
  } finally { STATE.running = false; }
}

// Lecture : la journée courante (ou celle demandée).
export async function readDay(day = null) {
  const d = day || STATE.lastRunDay || today();
  const [tasks, drafts, messages] = await Promise.all([
    many(`SELECT id::int, persona, title, status, result, created_at, done_at FROM bureau_tasks WHERE day=$1 ORDER BY id`, [d]),
    many(`SELECT id::int, persona, kind, title, body, meta, status, admin_note, created_at, decided_at FROM bureau_drafts WHERE day=$1 ORDER BY id`, [d]),
    many(`SELECT id::int, from_who, to_who, body, created_at FROM bureau_messages WHERE day=$1 ORDER BY id`, [d]),
  ]);
  return { day: d, tasks, drafts, messages };
}

// Décisions sur un brouillon.
export async function decideDraft(id, decision, admin, note = '') {
  const s = decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : null;
  if (!s) return null;
  const row = await one(`UPDATE bureau_drafts SET status=$1, admin_note=$2, decided_at=now(), decided_by=$3 WHERE id=$4 RETURNING id::int, status`,
    [s, String(note || '').slice(0, 400) || null, admin?.id || null, Number(id) || 0]);
  return row || null;
}
export async function editDraft(id, title, body) {
  const row = await one(`UPDATE bureau_drafts SET title=$1, body=$2 WHERE id=$3 AND status='pending' RETURNING id::int`,
    [String(title || '').slice(0, 200), String(body || '').slice(0, 4000), Number(id) || 0]);
  return row || null;
}

// --- Cron nocturne : vérifie toutes les 15 minutes s'il faut lancer la session du jour. ------------
// Fenêtre : [NIGHT_START, NIGHT_END[ heure de Tunis. Une session par jour au plus (clé settings.bureau_last_run).
let cronTimer = null;
export function startBureauCron() {
  if (cronTimer || process.env.NODE_ENV === 'test') return;
  const tick = async () => {
    try {
      await ensureLoaded();
      const h = tunisHour();
      if (h < NIGHT_START() || h >= NIGHT_END()) return;
      if (!bureauKey() || !STATE.enabled) return;
      if (STATE.lastRunDay === today()) return;
      await runBureau({ trigger: 'cron' }).catch((e) => console.error('bureau cron', e.message));
    } catch (e) { console.error('bureau cron', e.message); }
  };
  cronTimer = setInterval(tick, 15 * 60 * 1000);
  cronTimer.unref?.();
  setTimeout(tick, 60 * 1000).unref?.();
}
export function stopBureauCron() { if (cronTimer) { clearInterval(cronTimer); cronTimer = null; } }
