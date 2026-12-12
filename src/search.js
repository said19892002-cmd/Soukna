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

// Renvoie une liste de groupes : chaque mot tapé doit correspondre (ET), via un de ses équivalents (OU).
export function expandQuery(raw) {
  const text = norm(String(raw || '')).slice(0, 100);
  if (!text) return [];
  const words = text.split(/\s+/).filter((w) => w.length >= 2).slice(0, 6);
  return words.map((w) => (INDEX.get(w) || [w]).map((x) => x.replace(/[%_\\]/g, '')));
}
