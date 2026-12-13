// Filtre anti-grossièretés (annonces, messages, noms) : darija latine avec chiffres, arabe, français, anglais.
// Pas d'IA : on « nettoie » l'écriture (9a7ba → kahba, z.e.b.i → zebi, ق ح ب ة → قحبه) puis on cherche des racines connues.
// L'admin peut ajouter ses propres mots (table bad_words) depuis /admin.
import { many, q } from './db.js';

const LATIN_DIGITS = { 0: 'o', 1: 'i', 2: 'a', 3: 'a', 4: 'a', 5: 'kh', 7: 'h', 8: 'gh', 9: 'k', '@': 'a', $: 's' };

export function normLatin(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[0-9@$]/g, (c) => LATIN_DIGITS[c] ?? c)
    .replace(/q/g, 'k').replace(/ck/g, 'k').replace(/ou/g, 'o').replace(/[ée]+/g, 'e')
    .replace(/([a-z])[.*_\-~]+(?=[a-z])/g, '$1') // n.i.k, z*b, k-a-h-b-a
    .replace(/([a-z])\1+/g, '$1');              // zebbbi → zebi
}
export function normArabic(s) {
  return String(s || '').replace(/[ً-ٰٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/([ء-ي])[\s.*_\-]+(?=[ء-ي](?:[\s.*_\-]|$))/g, '$1'); // ق ح ب ة écrit lettre par lettre
}

// Racines (déjà « nettoyées »). \b = début de mot ; on évite les faux positifs (nike, zabadi, kosta…).
const LATIN = [
  // darija
  /\bkahb/, /\bkhahb/, /\bmibo?n/, /\bmabon/, /\btahan/, /\btahena/, /\bzamel/, /\bzamla/, /\bzebi/, /\bzab\b/, /\bzabor/, /\bzok\b/, /\bzokom/, /\bzoka?mek/,
  /\bnik\b/, /\bnike?mek/, /\bnikom/, /\bnayek/, /\bnayka/, /\bmnayek/, /\bnakomek/, /\bsorm/, /\bkos\b/, /\bkosom/, /\bkosomek/, /\bkosek/, /\bya ?kalb\b/, /\bya ?hmar\b/,
  /\bmsatek\b/, /\bwled ?el ?kahba/, /\bbent ?el ?kahba/, /\bterma/, /\btermtek/,
  // français
  /\bput(e|ain)s?\b/, /\bsalope/, /\bsalaud/, /\bconar/, /\bconase/, /\bencul/, /\bfdp\b/, /\bntm\b/, /\bnike?r\b/, /\bnike? ta\b/, /\bbatar/, /\bbordel de merde/, /\bmerde\b/, /\bpd\b/, /\bpede\b/,
  // anglais
  /\bfuk/, /\bfuck/, /\bshit\b/, /\bbitch/, /\basshole/, /\bmotherfuk/,
];
const ARABIC = [/قحب/, /ميبون/, /مبون/, /طحان/, /زامل/, /(^|\s)زب(ي|ور)?(\s|$)/, /نيك/, /نايك/, /منيك/, /(^|\s)كس(ك|م|مك|ختك)?(\s|$)/, /كسمك/, /شرموط/, /عاهر/, /سرم/, /ولد القحبه/];

let custom = [];
export async function loadBadWords() {
  try { custom = (await many('SELECT word FROM bad_words')).map((r) => r.word); } catch { custom = []; }
}
export async function addBadWord(w) { await q('INSERT INTO bad_words(word) VALUES ($1) ON CONFLICT DO NOTHING', [w]); await loadBadWords(); }
export async function delBadWord(w) { await q('DELETE FROM bad_words WHERE word=$1', [w]); await loadBadWords(); }
export const customWords = () => [...custom];

// Renvoie le mot fautif trouvé (tel qu'écrit par la personne), ou null.
export function findBadWord(...texts) {
  for (const raw of texts) {
    if (!raw) continue;
    const words = String(raw).split(/\s+/);
    const lat = ' ' + normLatin(raw).replace(/[^a-z؀-ۿ]+/g, ' ') + ' ';
    const ar = normArabic(raw);
    const hit = LATIN.find((re) => re.test(lat)) || ARABIC.find((re) => re.test(ar))
      || custom.map((w) => /[؀-ۿ]/.test(w) ? normArabic(w) : normLatin(w)).find((w) => w && (lat.includes(' ' + w + ' ') || (w.length > 3 && lat.includes(' ' + w)) || ar.includes(w)));
    if (hit) {
      // On retrouve le mot d'origine pour le montrer à la personne.
      const bad = words.find((w) => { const l = ' ' + normLatin(w).replace(/[^a-z؀-ۿ]+/g, ' ') + ' '; const a = normArabic(w);
        return typeof hit === 'string' ? l.includes(' ' + hit) || a.includes(hit) : hit.test(l) || hit.test(a); });
      return bad || '…';
    }
  }
  return null;
}
