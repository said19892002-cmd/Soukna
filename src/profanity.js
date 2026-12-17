// Filtre anti-grossièretés (annonces, messages, noms, adresses, avis, ce qu'on apprend à Rjab) :
// derja latine avec chiffres, derja et arabe en lettres arabes, français, anglais.
// Pas d'IA : on « nettoie » l'écriture (9a7ba → kahba, z.e.b.i → zebi, z e b i → zebi, ق ح ب ة → قحبه, k@hba → kahba)
// puis on cherche des racines connues. L'admin ajoute ses mots interdits (bad_words) et ses mots autorisés (good_words) dans /admin.
import { many, q } from './db.js';

const LATIN_DIGITS = { 0: 'o', 1: 'i', 2: 'a', 3: 'a', 4: 'a', 5: 'kh', 7: 'h', 8: 'gh', 9: 'k', '@': 'a', $: 's', '€': 'e', '!': 'i', '|': 'i' };

export function normLatin(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/(?<=[a-z])[0-9@$€!|]|[0-9@$€!|](?=[a-z])/g, (c) => LATIN_DIGITS[c] ?? c) // chiffres collés à des lettres (9a7ba, n1k)
    .replace(/(?<=\p{L})[^\p{L}\p{N}\s]+(?=\p{L})/gu, '')                               // k🤬a.h*ba → kahba
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')                                                  // autres émojis et symboles = espace
    .replace(/qu(?=[ei])/g, 'k').replace(/q/g, 'k').replace(/ck/g, 'k').replace(/ou/g, 'o').replace(/[ée]+/g, 'e')
    .replace(/([a-z])[.*_\-~+'"`^°•·]+(?=[a-z])/g, '$1')                              // n.i.k, z*b, k-a-h-b-a
    .replace(/(?<![a-z])((?:[a-z][\s,]+){2,}[a-z])(?![a-z])/g, (m) => m.replace(/[\s,]+/g, '')) // z e b i → zebi
    .replace(/([a-z])\1+/g, '$1');                                                     // zebbbi → zebi
}
export function normArabic(s) {
  return String(s || '').replace(/[ً-ٰٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[^\u0600-\u06ff\s]/g, ' ')                                             // émojis, points, chiffres entre les lettres
    .replace(/([ء-ي])\s+(?=[ء-ي](?:\s|$))/g, '$1')                                     // ق ح ب ة écrit lettre par lettre
    .replace(/([ء-ي])\1{2,}/g, '$1');
}

// Racines (déjà « nettoyées »). \b = début de mot ; les faux positifs connus sont dans GOOD.
const LATIN = [
  // derja
  /\bkahb/, /\bkhahb/, /\bmibo?n/, /\bmabon/, /\bmiboun/, /\btahan/, /\btahena/, /\btahn\b/, /\bzamel/, /\bzamla/, /\bzebi/, /\bzabi\b/, /\bzab\b/, /\bzabor/, /\bzok\b/, /\bzokom/, /\bzoka?mek/, /\bzkom/,
  /\bnik\b/, /\bnike?mek/, /\bnikom/, /\bnikek/, /\bniktek/, /\bnayek/, /\bnayka/, /\bmnayek/, /\bmnik/, /\bmanyok/, /\bnakomek/, /\bsorm/, /\bkos\b/, /\bkosom/, /\bkosomek/, /\bkosek/, /\bkosoktek/,
  /\bya ?kalb\b/, /\bya ?hmar\b/, /\bya ?bhim\b/, /\bmsatek\b/, /\bwled ?el ?kahba/, /\bbent ?el ?kahba/, /\bwled ?el ?haram/, /\bterma\b/, /\btermtek/, /\bkhra\b/, /\bkhara\b/, /\bkharya\b/,
  /\basba\b/, /\bchar?mota/, /\bcharmot/, /\byal?3?an ?(bo|om|din|rab)/, /\bna?al ?(bo|om|din|rab)/, /\bmnaylek/, /\btiz\b/, /\btizek/,
  // français
  /\bput(e|ain)s?\b/, /\bsalope/, /\bsalaud/, /\bconar/, /\bconase/, /\bencul/, /\benfoir/, /\bfdp\b/, /\bntm\b/, /\bnike?r\b/, /\bnike? (ta|sa|ton|vot)\b/, /\bnike?z?\b (ta|sa) mere/, /\bbatar/,
  /\bbordel de merde/, /\bmerde\b/, /\bpd\b/, /\bpede\b/, /\bbite\b/, /\bcoui?le/, /\bta gu?eule/, /\bbranl/, /\btrou du cul/, /\bfils de pute/, /\bsuce ma/, /\bgros con\b/, /\bpetasse/, /\bpouf+iasse/,
  // anglais
  /\bfuk/, /\bfuck/, /\bfck\b/, /\bfk\b/, /\bfk ?u\b/, /\bshit\b/, /\bbitch/, /\basshole/, /\bmotherfuk/, /\bdick\b/, /\bdickhead/, /\bpus+y\b/, /\bcunt/, /\bbastard/, /\bslut/, /\bwhore/, /\bnig+[ae]/, /\bwtf\b/, /\bstfu\b/,
];
const ARABIC = [/قحب/, /ميبون/, /مبون/, /مابون/, /طحان/, /طحانه/, /زامل/, /زامله/, /(^|\s)زب(ي|ور|ك|ه)?(\s|$)/, /زبور/, /نيك/, /نايك/, /منيك/, /منيوك/, /متناك/, /(^|\s)كس(ك|م|مك|ختك|ها)?(\s|$)/, /كسمك/, /كسختك/,
  /شرموط/, /عاهر/, /(^|\s)سرم/, /ولد القحبه/, /بنت القحبه/, /ولد الحرام/, /(^|\s)عرص/, /معرص/, /(^|\s)طيز/, /(^|\s)خرا(ء)?(\s|$)/, /يلعن (بو|ام|دين|رب)/, /نعل (بو|ام|دين|رب)/, /(^|\s)ترمه/, /زك(م|مك|ك)(\s|$)/, /لوطي/];

// Mots normaux qui ressemblent à une grossièreté (marques, prénoms, objets) : jamais bloqués.
const GOOD = new Set(['nike', 'nikes', 'nikon', 'kosta', 'kostas', 'kosovo', 'zabadi', 'zabadis', 'kosa', 'pedestal', 'pedalo', 'bitey', 'asbab', 'termal', 'dickens', 'scunthorpe', 'cocker', 'kahraba', 'ka7raba', 'khra9', 'zabour']);

let custom = [], good = [];
export async function loadBadWords() {
  try { custom = (await many('SELECT word FROM bad_words')).map((r) => r.word); } catch { custom = []; }
  try { good = (await many('SELECT word FROM good_words')).map((r) => r.word); } catch { good = []; }
}
export async function addBadWord(w) { await q('INSERT INTO bad_words(word) VALUES ($1) ON CONFLICT DO NOTHING', [w]); await q('DELETE FROM good_words WHERE word=$1', [w]); await loadBadWords(); }
export async function delBadWord(w) { await q('DELETE FROM bad_words WHERE word=$1', [w]); await loadBadWords(); }
export async function addGoodWord(w) { await q('INSERT INTO good_words(word) VALUES ($1) ON CONFLICT DO NOTHING', [w]); await loadBadWords(); }
export async function delGoodWord(w) { await q('DELETE FROM good_words WHERE word=$1', [w]); await loadBadWords(); }
export const customWords = () => [...custom];
export const goodWords = () => [...good];

const isGood = (w) => { const x = w.toLowerCase(); return GOOD.has(x) || good.includes(x); };

// Renvoie le mot fautif trouvé (tel qu'écrit par la personne), ou null.
export function findBadWord(...texts) {
  for (const raw0 of texts) {
    if (!raw0) continue;
    // Les mots autorisés sont retirés avant le contrôle.
    const words = String(raw0).split(/\s+/).filter(Boolean);
    const raw = words.filter((w) => !isGood(w.replace(/[^\p{L}\p{N}]/gu, ''))).join(' ');
    const lat = ' ' + normLatin(raw).replace(/[^a-z؀-ۿ]+/g, ' ') + ' ';
    const ar = ' ' + normArabic(raw).replace(/\s+/g, ' ') + ' ';
    const hit = LATIN.find((re) => re.test(lat)) || ARABIC.find((re) => re.test(ar))
      || custom.map((w) => /[؀-ۿ]/.test(w) ? normArabic(w).trim() : normLatin(w).trim()).find((w) => w && (lat.includes(' ' + w + ' ') || (w.length > 3 && lat.includes(' ' + w)) || ar.includes(w)));
    if (hit) {
      // On retrouve le mot d'origine pour le montrer à la personne.
      const bad = words.find((w) => { const l = ' ' + normLatin(w).replace(/[^a-z؀-ۿ]+/g, ' ') + ' '; const a = ' ' + normArabic(w) + ' ';
        return typeof hit === 'string' ? l.includes(' ' + hit) || a.includes(hit) : hit.test(l) || hit.test(a); });
      return bad || '…';
    }
  }
  return null;
}
