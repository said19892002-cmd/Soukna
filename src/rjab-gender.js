// Rjab parle à un homme comme à un homme, à une femme comme à une femme.
// Le genre vient du profil du membre (users.gender = 'M' | 'F'). Inconnu (visiteur, profil sans genre) : Rjab reste neutre,
// il enlève les petits appels genrés (« ya sahbi », « ya bacha »…) au lieu de deviner.
// Appliqué à TOUTES ses réponses (règles, mémoire Groq, Groq en direct) : une réponse retenue pour un homme
// est remise au féminin pour une femme, et l'inverse.
export const normGender = (g) => (g === 'M' || g === 'F' ? g : null);

// Appels affectueux : [masculin, féminin]. Lettres latines (arabizi tunisien) puis lettres arabes.
const CALLS_LAT = [
  ['sahbi', 'o5ti'], ['sa7bi', 'o5ti'], ['khouya', 'o5ti'], ['5ouya', 'o5ti'], ['bacha', 'lella'], ['becha', 'lella'],
  ['m3allem', 'm3allma'], ['sid ennes', 'bent ennes'], ['sid iness', 'bent ennes'], ['sidi', 'lella'], ['7bibi', '7biba'], ['habibi', 'habiba'], ['sadi9i', 'sadi9ti'], ['7aj', '7ajja'], ['ta7foun', 'ta7founa'], ['bro', 'o5ti'],
];
const CALLS_AR = [
  ['صاحبي', 'أختي'], ['خويا', 'أختي'], ['باشا', 'لالة'], ['معلم', 'معلمة'], ['حبيبي', 'حبيبتي'], ['صديقي', 'صديقتي'], ['حاج', 'حاجة'], ['سيد الناس', 'بنت الناس'], ['سيدي', 'لالة'],
];
// Formes féminines déjà en sortie de Groq, pour les remettre au masculin (ou les enlever si neutre).
const FEM_EXTRA_LAT = [['o5ti', 'khouya'], ['okhti', 'khouya'], ['5ti', 'khouya'], ['bent', 'sahbi'], ['benti', 'sahbi'], ['lalla', 'bacha']];
const FEM_EXTRA_AR = [['اختي', 'خويا'], ['لالة', 'باشا'], ['بنتي', 'صاحبي']];

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const L = '[\\p{L}\\d]'; // une « lettre » d'un mot arabizi (les chiffres 3, 7, 9 en font partie)
const latRe = (w) => new RegExp(`(?<!${L})(ya|yé|ye) ${esc(w)}(?!${L})`, 'giu');
const arRe = (w) => new RegExp(`(?<![\\p{L}])يا ${esc(w)}(?![\\p{L}])`, 'gu');
const bareRe = (w) => new RegExp(`(?<!${L})${esc(w)}(?!${L})`, 'giu');
const keepCase = (src, out) => (src[0] && src[0] === src[0].toUpperCase() && src[0] !== src[0].toLowerCase() ? out[0].toUpperCase() + out.slice(1) : out);

// Français : quelques accords qui visent la personne (Rjab parle de lui au masculin, ça ne change pas).
const FR_F = [
  [/\btu es le premier\b/g, 'tu es la première'], [/\bsois prêt\b/g, 'sois prête'], [/\btoi seul\b/gi, (m) => m + 'e'], [/\btu es trouvé\b/g, 'tu es trouvée'],
  [/\b(tu es|t'es|tu seras) (content|prêt|sûr|perdu|déçu|pressé|inscrit|connecté|seul)\b/g, (_m, a, b) => `${a} ${b === 'content' ? 'contente' : b + 'e'}`],
  [/\bcher ami\b/g, 'chère amie'], [/\bmon ami\b/g, 'mon amie'], [/\bmon frère\b/g, 'ma sœur'], [/\bBienvenu\b(?!e)/g, 'Bienvenue'], [/\bbienvenu\b(?!e)/g, 'bienvenue'],
];
const FR_M = [[/\bchère amie\b/g, 'cher ami'], [/\bmon amie\b/g, 'mon ami'], [/\bma sœur\b/g, 'mon frère']];
const EN_F = [[/\b(bro|buddy|man|mate)\b(?=[\s!,.?])/gi, 'dear'], [/\bmy brother\b/gi, 'my friend']];

// Nettoie ce qui reste quand on enlève un appel : « Sa77a ya bacha! » → « Sa77a! », « 3la rassi ya m3allem 😊 » → « 3la rassi 😊 ».
// (\u0001 marque l'endroit où un appel a été enlevé : on ne touche qu'à ces endroits-là.)
const tidy = (s) => s.replace(/(^|[.!?؟] )\u0001+[ ,،]*(\p{L})?/gu, (_m, a, c) => a + (c ? c.toUpperCase() : ''))
  .replace(/\u0001+(?=[!?.,;:،؟])/g, '').replace(/\u0001+/g, '').trim();

export function genderize(text, lang, gender) {
  let s = String(text || '');
  if (!s) return s;
  const g = normGender(gender);
  const pairsLat = g === 'M' ? [...CALLS_LAT.map(([m, f]) => [f, m]), ...FEM_EXTRA_LAT] : CALLS_LAT;
  const pairsAr = g === 'M' ? [...CALLS_AR.map(([m, f]) => [f, m]), ...FEM_EXTRA_AR] : CALLS_AR;
  if (g === 'F') {
    for (const [m, f] of pairsLat) s = s.replace(latRe(m), (x, ya) => `${ya} ${keepCase(x.slice(ya.length + 1), f)}`);
    for (const [m, f] of pairsAr) s = s.replace(arRe(m), `يا ${f}`);
    // « 7bibi » ou « Sadi9i » tout seul (sans « ya »), en début de phrase ou après une virgule.
    for (const w of ['7bibi', 'habibi', 'sadi9i']) s = s.replace(bareRe(w), (x) => keepCase(x, CALLS_LAT.find(([m]) => m === w)[1]));
    s = s.replace(/(?<![\p{L}])(حبيبي|صديقي)(?![\p{L}])/gu, (x) => (x === 'حبيبي' ? 'حبيبتي' : 'صديقتي'));
    if (lang === 'fr') for (const [re, to] of FR_F) s = s.replace(re, to);
    if (lang === 'en') for (const [re, to] of EN_F) s = s.replace(re, to);
    return s;
  }
  if (g === 'M') {
    for (const [f, m] of pairsLat) s = s.replace(latRe(f), (x, ya) => `${ya} ${keepCase(x.slice(ya.length + 1), m)}`);
    for (const [f, m] of pairsAr) s = s.replace(arRe(f), `يا ${m}`);
    if (lang === 'fr') for (const [re, to] of FR_M) s = s.replace(re, to);
    return s;
  }
  // Neutre : on enlève l'appel (masculin ou féminin) plutôt que de deviner.
  const all = [...CALLS_LAT.flat(), ...FEM_EXTRA_LAT.map(([f]) => f)];
  for (const w of all) s = s.replace(new RegExp(`[ ,]*${latRe(w).source}`, 'giu'), '\u0001');
  for (const w of [...CALLS_AR.flat(), ...FEM_EXTRA_AR.map(([f]) => f)]) s = s.replace(new RegExp(`[ ,،]*${arRe(w).source}`, 'gu'), '\u0001');
  // « 7bibi, … » / « حبيبي، … » tout seul au début.
  s = s.replace(/^(7bibi|7biba|habibi|habiba|sadi9i|sadi9ti|حبيبي|حبيبتي)[ ,،]+/iu, '\u0001');
  if (lang === 'en') s = s.replace(/[ ,]*\b(bro|buddy|mate)\b(?=[\s!,.?]|$)/gi, '\u0001');
  return tidy(s);
}

// Consigne envoyée à Groq selon le genre du membre.
export function genderPrompt(gender, lang) {
  const g = normGender(gender);
  if (g === 'F') return 'LA PERSONNE EST UNE FEMME : parle-lui au féminin. Appels affectueux possibles : « ya o5ti », « ya lella » (respect, une dame plus âgée), « ya bent ennes », « ya sadi9ti », « 7biba », « ya m3allma », « ya benti » ; JAMAIS « ya sahbi », « ya 5ouya », « ya sidi », « ya bacha », « ya m3allem », « 7bibi ». ' +
    (lang === 'fr' ? 'Accorde au féminin ce qui la concerne (contente, prête, la première). ' : lang === 'en' ? 'Use "dear", never "bro" or "buddy". ' : lang === 'msa' || lang === 'ar' ? 'خاطبها بصيغة المؤنث (أنتِ، تحبّي، اختي). ' : '');
  if (g === 'M') return 'LA PERSONNE EST UN HOMME : parle-lui au masculin. Appels possibles selon le ton : un aîné ou un ton respectueux → « ya sidi », « ya sid ennes », « ya m3allem », « ya 7aj » ; un ton proche → « ya 5ouya », « 7bibi » ; amical simple → « ya sadi9i », « ya bacha », « ya sahbi » (rarement). ';
  return 'Tu NE CONNAIS PAS le genre de la personne : n\'utilise AUCUN appel genré (ni « ya sahbi », « ya bacha », ni « ya o5ti ») et reste neutre. ';
}

// « ya sahbi » pas à chaque réponse : au plus un appel par réponse, pas deux réponses de suite, et jamais le même deux fois de suite.
const VARY = {
  M: { lat: ['5ouya', 'sadi9i', 'sidi', 'sid ennes', 'm3allem', 'bacha', 'sahbi'], ar: ['خويا', 'صديقي', 'سيدي', 'سيد الناس', 'معلم', 'باشا', 'صاحبي'] },
  F: { lat: ['o5ti', 'sadi9ti', 'lella', 'bent ennes', 'm3allma', 'benti'], ar: ['أختي', 'صديقتي', 'لالة', 'بنت الناس', 'معلمة', 'بنتي'] },
};
const ALL_LAT = [...new Set([...CALLS_LAT.flat(), ...FEM_EXTRA_LAT.map(([f]) => f), 'benti'])].sort((a, b) => b.length - a.length);
const ALL_AR = [...new Set([...CALLS_AR.flat(), ...FEM_EXTRA_AR.map(([f]) => f), 'بنتي'])].sort((a, b) => b.length - a.length);
const callRe = new RegExp(`(?<!${L})(ya|yé|ye) (${ALL_LAT.map(esc).join('|')})(?!${L})|(?<![\\p{L}])يا (${ALL_AR.map(esc).join('|')})(?![\\p{L}])`, 'giu');
export function paceCalls(text, gender, convo) {
  const g = normGender(gender);
  if (!g || !convo?.m) return text;
  const m = convo.m, turn = convo.turn;
  const recent = m.ca && turn - m.ca < 2;
  let kept = false;
  const out = String(text || '').replace(new RegExp(`[ ,،]*(?:${callRe.source})`, 'giu'), (all, ya, lat, ar) => {
    if (recent || kept) return '\u0001';
    kept = true;
    // On garde le mot choisi (il dépend du ton : « ya sidi » pour un aîné, « 7bibi » entre proches) sauf s'il vient d'être dit.
    const said = String(lat || ar).toLowerCase();
    const pool = (ar ? VARY[g].ar : VARY[g].lat).filter((w) => w !== m.cw);
    const w = said !== m.cw ? said : pool[Math.floor(Math.random() * pool.length)];
    m.ca = turn; m.cw = w;
    const lead = all.match(/^[ ,،]*/)[0];
    return ar ? `${lead}يا ${w}` : `${lead}${ya} ${w}`;
  });
  return tidy(out);
}
