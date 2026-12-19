// Mémoire de conversation de 3am Rjab (sans IA externe).
// Le navigateur garde un petit carnet de la discussion (sessionStorage, 30 min) et le renvoie à chaque message.
// Grâce à lui, Rjab :
//   - ne répète jamais la même formule deux fois de suite (il tourne entre les variantes de chaque phrase) ;
//   - se souvient du sujet en cours (« 9addech golf 7 » puis « nbi3ha » = il parle toujours de la Golf) ;
//   - ne dit pas « Bonjour » à chaque message, ne répète pas ton prénom partout ;
//   - change de ton : plus court si tu écris court, plus sérieux après une insulte, autre réponse s'il ne comprend pas deux fois ;
//   - relance la conversation (alerte, prix, titre, photos…) sans le faire à chaque message.
// Rien de personnel n'est stocké côté serveur : le carnet vit dans le navigateur.

const MAX_USED = 40;
export const hash = (s) => { let h = 7; for (const c of String(s)) h = (Math.imul(h, 31) + c.codePointAt(0)) | 0; return (h >>> 0).toString(36); };
const num = (x) => (Number.isFinite(+x) ? Math.max(0, Math.min(9999, Math.floor(+x))) : 0);
const arr = (x, n, len) => (Array.isArray(x) ? x.slice(-n).map((v) => String(v).slice(0, len)) : []);

export function readMemo(raw) {
  let m = {};
  try { m = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch { m = {}; }
  if (!m || typeof m !== 'object' || Array.isArray(m)) m = {};
  return {
    n: num(m.n), // nombre de messages échangés
    used: arr(m.used, MAX_USED, 40), // variantes déjà dites (« clé#numéro »), de la plus ancienne à la plus récente
    it: arr(m.it, 8, 12), // intentions des derniers messages
    miss: num(m.miss), // messages pas compris d'affilée
    rude: num(m.rude), ru: num(m.ru), // insultes (nombre, dernier tour)
    greet: !!m.greet, bye: !!m.bye, how: num(m.how),
    nm: num(m.nm), nudge: num(m.nudge), fl: num(m.fl), short: num(m.short),
    ca: num(m.ca), cw: String(m.cw || '').slice(0, 12), // dernier appel affectueux (tour, mot) : « ya sahbi » pas à chaque réponse
    h: String(m.h || '').slice(0, 12), u: String(m.u || '').slice(0, 12),
    topic: String(m.topic || '').slice(0, 200), // la dernière chose dont la personne a parlé (sa phrase)
    tw: String(m.tw || '').slice(0, 60), // … et son nom court (« golf 7 »)
    pend: ['alertCreate', 'title'].includes(m.pend) ? m.pend : '', // ce que Rjab vient de proposer (« oui » = il le fait)
    // Les 2 derniers échanges [question, réponse], pour que Groq suive la conversation (« Lkhas ? », « 3lech ? »).
    last: Array.isArray(m.last) ? m.last.slice(-2).filter((x) => Array.isArray(x) && x.length === 2).map(([u, r]) => [String(u).slice(0, 150), String(r).slice(0, 220)]) : [],
  };
}

export class Convo {
  constructor(memo) {
    this.m = readMemo(memo);
    this.turn = this.m.n + 1;
    this.flavored = false;
    this.pend = ''; // proposition faite dans CETTE réponse
  }
  // Choisit une variante pas encore dite (au hasard), sinon la plus ancienne.
  pick(key, len) {
    if (len <= 1) return 0;
    const used = this.m.used;
    const last = Array.from({ length: len }, (_, i) => used.lastIndexOf(key + '#' + i));
    const fresh = last.map((v, i) => (v < 0 ? i : -1)).filter((i) => i >= 0);
    const i = fresh.length ? fresh[Math.floor(Math.random() * fresh.length)] : last.indexOf(Math.min(...last));
    used.push(key + '#' + i);
    if (used.length > MAX_USED) used.splice(0, used.length - MAX_USED);
    return i;
  }
  allUsed(key, len) { return len > 0 && Array.from({ length: len }, (_, i) => this.m.used.includes(key + '#' + i)).every(Boolean); }
  // Le prénom : au premier message, puis seulement de temps en temps (pas à chaque phrase).
  takeName(name) {
    if (!name) return '';
    if (this.m.nm && this.turn - this.m.nm < 5) return '';
    this.m.nm = this.turn; return name;
  }
  get terse() { return this.m.short >= 2; } // la personne écrit court : Rjab aussi
  get cold() { return this.m.ru > 0 && this.turn - this.m.ru <= 3; } // juste après une insulte : pas de blagues
  canFlavor() { return !this.terse && !this.cold && !this.flavored && (!this.m.fl || this.turn - this.m.fl >= 3); }
  markFlavor() { this.flavored = true; this.m.fl = this.turn; }
  canNudge() { return !this.terse && !this.cold && !this.flavored && (!this.m.nudge || this.turn - this.m.nudge >= 2); }
  markNudge() { this.m.nudge = this.turn; }
  lastIntent() { return this.m.it[this.m.it.length - 1] || ''; }
  // Fin du tour : on met le carnet à jour.
  end({ text, intent, reply, topic, what }) {
    const m = this.m;
    m.n = this.turn;
    m.it = [...m.it, intent || ''].slice(-8);
    m.miss = ['none', 'off'].includes(intent) ? m.miss + 1 : 0;
    m.short = String(text || '').trim().split(/\s+/).length <= 3 ? m.short + 1 : 0;
    m.u = hash(String(text || '').toLowerCase().replace(/\s+/g, ' ').trim());
    m.h = hash(reply);
    m.pend = this.pend;
    m.last = [...m.last, [String(text || '').slice(0, 150), String(reply || '').slice(0, 220)]].slice(-2);
    if (topic) { m.topic = String(topic).slice(0, 200); m.tw = String(what || '').slice(0, 60); }
    return JSON.stringify(m);
  }
}
