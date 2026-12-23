// Recherche : comprend le français, l'arabe et la darija (y compris écrite en chiffres : 3, 7, 9...).
// Chaque groupe = des mots équivalents. Si l'utilisateur tape l'un, on cherche tous les autres.
const SYNONYMS = [
  ['voiture', 'karhba', 'karehba', 'kar7ba', 'كرهبة', 'سيارة', 'auto', 'car'],
  ['moto', 'motor', 'موتور', 'دراجة', 'scooter'],
  ['telephone', 'téléphone', 'portable', 'tel', 'tilifoun', 'تليفون', 'هاتف', 'smartphone', 'phone'],
  ['iphone', 'ايفون', 'آيفون'],
  ['samsung', 'سامسونغ', 'سامسونج'],
  ['ordinateur', 'pc', 'laptop', 'portable pc', 'حاسوب', 'كمبيوتر', 'ordi'],
  ['appartement', 'appart', 'dar', 'دار', 'شقة', 'flat', 's+1', 's+2', 's+3'],
  ['maison', 'villa', 'dar', 'دار', 'منزل', 'فيلا'],
  ['location', 'kra', 'kira', 'كراء', 'louer', 'a louer', 'للكراء'],
  ['vente', 'bi3', 'bey3', 'بيع', 'للبيع', 'vendre', 'a vendre'],
  ['meuble', 'meubles', 'ghorfa', 'أثاث', 'salon', 'صالون'],
  ['frigo', 'frigidaire', 'refrigerateur', 'thalaja', 'تلاجة', 'ثلاجة'],
  ['climatiseur', 'clim', 'klimatizour', 'مكيف', 'كليماتيزور'],
  ['velo', 'vélo', 'bicyclette', 'بسكلات', 'دراجة هوائية'],
  ['travail', 'emploi', 'job', 'khedma', '5edma', 'خدمة', 'شغل'],
  ['vetement', 'vêtement', 'habits', 'hwayej', '7wayej', 'حوايج', 'ملابس'],
  ['chaussure', 'sabbat', 'صباط', 'حذاء', 'basket'],
  ['neuf', 'jdid', 'جديد', 'new'],
  ['occasion', 'mosta3mel', 'مستعمل', 'used'],
  ['pas cher', 'rkhis', 'r5is', 'رخيص'],
];

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const INDEX = new Map();
for (const group of SYNONYMS) for (const w of group) {
  const k = norm(w);
  INDEX.set(k, [...new Set([...(INDEX.get(k) || []), ...group.map(norm)])]);
}

// Tolère les fautes courantes (« jouer » → « jouet », « voitures » → « voiture »,
// « telfone » → « telefone »). On compare au mot tapé un « squelette » du mot
// (consonnes, sans doublons, sans voyelles) : si le préfixe ou la fin varie
// d'une lettre, l'annonce sort quand même. On ne touche pas aux vrais mots-clés
// (synonymes reconnus), ni aux mots courts (moins de 5 lettres).
export const stripEdge = (w) => {
  const out = new Set([w]);                                           // on garde toujours le mot tapé
  if (w.length >= 5) out.add(w.slice(0, -1));                        // « jouet » → « joue », « voitures » → « voiture », « jouer » → « joue »
  if (w.length >= 6) out.add(w.slice(0, -2));                        // « jouets » → « joue »
  if (/s$/.test(w) && w.length >= 4) out.add(w.slice(0, -1));        // pluriel → singulier
  else if (w.length >= 4) out.add(w + 's');                           // singulier → pluriel
  return [...out];
};

// Renvoie une liste de groupes : chaque mot tapé doit correspondre (ET), via un de ses équivalents (OU).
export function expandQuery(raw) {
  const text = norm(String(raw || '')).slice(0, 100);
  if (!text) return [];
  const words = text.split(/\s+/).filter((w) => w.length >= 2).slice(0, 6);
  return words.map((w) => {
    const hits = INDEX.get(w);
    if (hits) return hits.map((x) => x.replace(/[%_\\]/g, ''));
    return [...new Set(stripEdge(w))].map((x) => x.replace(/[%_\\]/g, ''));
  });
}
