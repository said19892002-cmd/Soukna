// Rjab eSamsar : comprend une phrase en darija, arabe ou français et la transforme en recherche.
// Version sans IA externe (gratuite, instantanée). Une IA générative pourra être branchée plus tard.
import { GOVERNORATES } from './catalog.js';
import { SUBCATEGORIES } from './taxonomy.js';
import { extractAttrs } from './attrs-nlp.js';

export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[’'`]/g, ' ').replace(/[^\p{L}\p{N}+\s]/gu, ' ').replace(/\s+/g, ' ').trim();

const CAT_WORDS = {
  vehicles: ['karahba', 'karhabet', 'partner', 'kangoo', 'berlingo', 'isuzu', 'hilux', '4x4', 'pick up', 'pickup', 'fourgon', 'ibiza', 'seat', 'toyota', 'hyundai', 'i10', 'i20', 'fiat', 'citroen', 'dacia', 'logan', 'sandero', 'symbol', 'skoda', 'chery', 'geely', 'audi', 'volkswagen', 'mazda', 'nissan', 'suzuki', 'swift', 'celerio', 'ford', 'opel', 'chevrolet', 'mitsubishi', 'jeep', 'velo moteur', 'vespa', 'kymco', 'سيارات', 'موتو', 'car', 'cars', 'motorbike', 'motorcycle', 'truck', 'karhba', 'karehba', 'kar7ba', 'كرهبة', 'سيارة', 'voiture', 'auto', 'moto', 'motor', 'موتور', 'scooter', 'camion', 'polo', 'golf', 'clio', 'picanto', 'kia', 'peugeot', 'renault', 'bmw', 'mercedes'],
  phones: ['ayfoun', 'aifon', 'ayfon', 'aifoun', 'ifoun', 'ifon', 'telvza', 'talvza', 'televizion', 'television', 'ecouteurs', 'ecouteur', 'airpods', 'casque', 'chargeur', 'smartwatch', 'camera', 'imprimante', 'ecran', 'clavier', 'souris', 'console', 'manette', 'xbox', 'nintendo', 'routeur', 'modem', 'decodeur', 'demo', 'جوال', 'موبايل', 'سماعات', 'تلفزة', 'كمبيوتر', 'بيسي', 'نقال', 'phone', 'smartphone', 'mobile', 'computer', 'tablet', 'telephone', 'tilifoun', 'telifoun', 'tilifoune', 'teliphone', 'hatif', 'tel', 'portable', 'gsm', 'تليفون', 'هاتف', 'iphone', 'ايفون', 'samsung', 'xiaomi', 'redmi', 'oppo', 'huawei', 'pc', 'laptop', 'ordinateur', 'ordi', 'tablette', 'ipad', 'playstation', 'ps5', 'ps4', 'tv', 'tele'],
  realestate: ['chambre', 'foyer', 'colocation', 'coloc', 'etage', 'duplex', 'depot', 'garage', 'ferme', 'bit', 'منزل', 'بيت', 'محل', 'house', 'apartment', 'flat', 'rent', 'rental', 'land', 'office', 'dar', 'دار', 'appartement', 'appart', 'شقة', 'maison', 'villa', 'studio', 'terrain', 'ard', 'ارض', 'kra', 'kira', 'كراء', 'location', 's+1', 's+2', 's+3', 's+4', 'local', 'bureau'],
  home: ['klimatizeur', 'klimatizor', 'klima', 'tawla', 'tawlet', 'kraser', 'korsi', 'kanape', 'canape', 'farch', 'matelas', 'cuisiniere', 'microonde', 'micro onde', 'plaque', 'aspirateur', 'tapis', 'zarbia', 'rideaux', 'armoire', 'placard', 'commode', 'lampe', 'ventilateur', 'chauffage', 'chauffe', 'vaisselle', 'mixeur', 'cafetiere', 'tabouna', 'kouzina', 'machinet', 'sabboun', 'كوجينة', 'مكينة', 'فرش', 'طاولة', 'كراسي', 'furniture', 'fridge', 'sofa', 'bed', 'washing', 'oven', 'meuble', 'meubles', 'salon', 'صالون', 'frigo', 'thalaja', 'ثلاجة', 'تلاجة', 'clim', 'climatiseur', 'machine', 'lit', 'table', 'chaise', 'cuisine', 'four'],
  fashion: ['sbabet', 'sebbat', 'basket', 'baskets', 'espadrille', 'kabbous', 'chechia', 'chachia', 'kachabia', 'blouza', 'sefsari', 'serwel', 'pantalon', 'jean', 'chemise', 'tricot', 'manteau', 'lunettes', 'bijoux', 'khatem', 'bague', 'collier', 'mdhalla', 'nike', 'adidas', 'ملابس', 'سباط', 'شاشية', 'clothes', 'shoes', 'dress', 'jacket', 'bag', 'watch', 'vetement', 'habits', 'hwayej', '7wayej', 'حوايج', 'robe', 'veste', 'chaussure', 'sabbat', 'صباط', 'sac', 'montre', 'parfum', 'jebba', 'جبة'],
  jobs: ['blombi', 'plombi', 'trisian', 'etrisien', 'menuisier', 'njar', 'dahhan', 'peintre', 'bennay', 'ma3allem', 'chauffeur', 'livreur', 'baby sitter', 'nounou', 'femme de menage', 'demenagement', 'transport', 'reparation', 'tasli7', 'formation', 'stage', 'cours particuliers', 'etude', 'خدمة', 'قراية', 'work', 'plumber', 'electrician', 'cleaning', 'tutor', 'travail', 'emploi', 'job', 'khedma', '5edma', 'خدمة', 'شغل', 'cours', 'prof', 'plombier', 'electricien', 'menage', 'service'],
  leisure: ['chiot', 'chien', 'kelb', 'qattous', 'gattous', 'chaton', 'oiseau', 'perroquet', 'canari', 'cheval', 'mouton', '3allouch', 'aquarium', 'كلب', 'قطوس', 'علوش', 'vtt', 'trottinette', 'piano', 'oud', 'darbouka', 'bechklita', 'beskleta', 'bisklet', 'bisklette', 'bicyclette', 'ballon', 'kora', 'kteb', 'ktab', 'kotob', 'roman', 'halteres', 'trottinette', 'tente', 'kitab', 'كتاب', 'كورة', 'بيسكلات', 'bike', 'bicycle', 'guitar', 'book', 'game', 'fishing', 'velo', 'بسكلات', 'sport', 'football', 'guitare', 'livre', 'jeu', 'camping', 'peche'],
};
// Expressions de plusieurs mots, prioritaires (« bit nom » = chambre à coucher, pas un logement).
const BRANDS = new Set(['samsung', 'xiaomi', 'redmi', 'oppo', 'huawei', 'kia', 'peugeot', 'renault', 'bmw', 'mercedes', 'nike', 'adidas', 'toyota', 'hyundai', 'fiat', 'ford', 'opel', 'lg', 'hp', 'dell']);
const PHRASES = [['bit nom', 'home'], ['chambre a coucher', 'home'], ['machine a laver', 'home'], ['machinet sabboun', 'home'], ['salle a manger', 'home'],
  ['pc portable', 'phones'], ['ordinateur portable', 'phones'], ['appareil photo', 'phones'], ['velo moteur', 'vehicles'], ['bit lel kra', 'realestate'],
  ['cours particuliers', 'jobs'], ['femme de menage', 'jobs'], ['sac a main', 'fashion'], ['robe de mariage', 'fashion'], ['materiel de peche', 'leisure']];
const GOV_WORDS = Object.fromEntries(GOVERNORATES.map((g) => [g.id, [norm(g.fr), g.ar, g.id]]));
Object.assign(GOV_WORDS.sfax, GOV_WORDS.sfax.push('sfakes', 'صفاقس') && GOV_WORDS.sfax);
GOV_WORDS.sousse.push('soussa', 'sousa'); GOV_WORDS.tunis.push('tounes', 'el 3asma', 'lac', 'marsa', 'la marsa');
GOV_WORDS.nabeul.push('hammamet', 'kelibia'); GOV_WORDS.medenine.push('djerba', 'jerba', 'zarzis'); GOV_WORDS.ariana.push('ennasr', 'soukra');
GOV_WORDS.benarous.push('ben arous', 'mourouj', 'megrine', 'rades'); GOV_WORDS.monastir.push('mestir');

// Mots génériques : une fois la catégorie trouvée, inutile de les exiger dans le texte de l'annonce.
const GENERIC = new Set(['pc', 'laptop', 'ordinateur', 'ordi', 'ssd', 'hdd', 'villa', 'studio', 'appartement', 'appart', 'scooter', 'smartphone', 'car', 'cars', 'phone', 'smartphone', 'house', 'apartment', 'flat', 'rent', 'rental', 'furniture', 'clothes', 'work', 'karhba', 'karehba', 'kar7ba', 'كرهبة', 'سيارة', 'voiture', 'auto', 'telephone', 'tilifoun', 'tel', 'portable', 'تليفون', 'هاتف',
  'dar', 'دار', 'kra', 'kira', 'كراء', 'location', 'louer', 'maison', 'appartement', 'appart', 'شقة', 'meuble', 'meubles', 'vetement', 'habits', 'hwayej', '7wayej', 'حوايج',
  'travail', 'emploi', 'job', 'khedma', '5edma', 'خدمة', 'شغل', 'sport']);
const STOP = new Set(('swikna soukna souikna swi9na sou9na سويقنا سوقنا est ce qu il ils y existe exist there any qui ma ba3d men avant apres 9bal qbal depuis vendre vente avec lel walla wala ou or rkhis rkhisa ghali ghalia mouch moch t3adech t3addech tfoutech yfoutech portes porte nbi3 nebi3 nbe3 tbi3 nbiw deposer poster publier mettre nhabit nhabet nhabbat nhabtou habatli hbat hbatli n7ot nhot n7ott nensher nenchor npubli npubliy annonce annonces i3lan i3lanet nte3 mte3 nta3 mta3 voiture jdida jdid nouvelle non mezyena mezyen mizyena zarga nheb n7eb nhab je cherche cherche veux voudrais un une des de du le la les l fi f b bi a à au aux dans pour avec sans ' +
  'men mta3 mte3 3la ala w et ou chay haja 7aja خاطر نحب في ب من على و ال انا ena ani nlawej nlawjou 3andek 3andkom svp stp ' +
  'pas cher moins plus max maximum minimum min taht fouk akther a9al akal budget prix dt dinars dinar د ت alf alef ألف الف mille melyoun million k ' +
  'livraison twassel توصيل echange tbadel troc تبديل neuf jdid جديد occasion تحت فوق مليون اقل اكثر ' +
  'lawjli lawejli lawajli lawejli lawjelna lawej nlawej nlawjou lawwejli chercher trouve trouver trouvez cherchez montre montre-moi montrez ' +
  'rjab rajab rejeb رجب 3am عم ya يا sidi si choufli chouf chouflna شوفلي لوجلي لوّجلي نلوج jibli جيبلي hat hatli 3tini أعطيني عطيني ' +
  'rani راني bghit 7ajti hajti 7aja حاجة fama famma فما chnowa chnoua شنوة chay عندك aandek 3andkom svp stp merci barcha yaychek يعيشك ' +
  'delivery deliver swap exchange trade rent rental for of to is are i im want need looking for find me show get the an any some cheap my please hello hi hey in with near around moi me m mi ni tu toi stp please plz ki kif ywalli yji yjini tji yousel ywsel nechri nechriw nchri chri nchouf 3andi andi lel bel taw tawa tawwa fissa3 barcha chwaya behi bahi mezyen mliha mli7a mli7 yesser yasser kifeh mta3ha mte3ha mta3ou elli illi li w nabbahni nabahni 3ala 3al el bech bach ken win wein kifech على').split(' '));

// Orthographe libre de la darija : « teliphounet », « behii », « karhbet », « tilifounet »…
// On compare le « squelette » des mots (consonnes, lettres doublées fusionnées, ph=f, ou=u, pluriel -et/-at retiré).
const skel = (w) => w.replace(/ph/g, 'f').replace(/ou/g, 'u').replace(/q/g, 'k').replace(/(.)\1+/g, '$1').replace(/[aeiouy]/g, '');
const VOCAB = new Map();
function addVocab(w) {
  w = norm(w); if (w.length < 5 || /[^a-z0-9]/.test(w)) return;
  const k = skel(w); if (k.length >= 3 && !VOCAB.has(k)) VOCAB.set(k, w);
}
// Façons tunisiennes d'écrire un même mot → le mot que les vendeurs mettent dans leurs annonces.
const SYN = { ayfoun: 'iphone', aifon: 'iphone', ayfon: 'iphone', aifoun: 'iphone', ifoun: 'iphone', ifon: 'iphone', ayphone: 'iphone', 'ايفون': 'iphone', 'آيفون': 'iphone',
  'سامسونج': 'samsung', 'سامسونغ': 'samsung', samsong: 'samsung', talvza: 'tv', telvza: 'tv', televizion: 'tv', television: 'tv', 'تلفزة': 'tv',
  kanape: 'canape', klimatizeur: 'climatiseur', klimatizor: 'climatiseur', klima: 'climatiseur', blombi: 'plombier', plombi: 'plombier',
  bechklita: 'velo', beskleta: 'velo', bisklet: 'velo', bisklette: 'velo', bicyclette: 'velo', thalaja: 'frigo', frigidaire: 'frigo', 'ثلاجة': 'frigo', 'تلاجة': 'frigo',
  sbabet: 'basket', sebbat: 'basket', sabbat: 'basket', kteb: 'livre', ktab: 'livre', kitab: 'livre', kotob: 'livre', trisian: 'electricien', etrisien: 'electricien',
  pleystation: 'playstation', 'بلايستيشن': 'playstation', machinet: 'machine', kouzina: 'cuisine', tawla: 'table', tawlet: 'table', kraser: 'chaise', korsi: 'chaise' };
// Mots appris par l'admin (« nhabit » → « vendre »…), chargés depuis la base par rjab-learn.js.
export const LEARNED_SYN = new Map();
export function fixSpelling(text) {
  return norm(text).split(' ').map((w) => {
    if (SYN[w]) return SYN[w];
    if (LEARNED_SYN.has(w)) return LEARNED_SYN.get(w);
    if (!w || /^\d/.test(w) || /[^a-z0-9]/.test(w)) return w;
    if (STOP.has(w) || KNOWN.has(w)) return w;
    const d = w.replace(/(.)\1+/g, '$1'); // behii → behi, karhbaa → karhba
    if (STOP.has(d) || KNOWN.has(d)) return d;
    if (w.length < 5) return w;
    for (const c of [w, w.replace(/(et|at|ett|s)$/, ''), w.replace(/(ouet|wet|wat|ouat)$/, '')]) { const hit = VOCAB.get(skel(c)); if (hit) return hit; }
    return w;
  }).join(' ');
}

export function parseQuery(text) {
  const raw = fixSpelling(String(text || '').slice(0, 300));
  let s = ' ' + norm(raw) + ' ';
  const out = { q: '', category: null, sub: null, attrs: {}, governorate: null, min: null, max: null, delivery: false, exchange: false };

  // Prix : « 30 melyoun » (= 30 000 DT), « 20 alf », « 30k », « 30 000 dt », « moins de / taht / max » ou « plus de / fouk ».
  const priceRe = /(?<![\p{L}\d])(less than|under|below|cheaper than|ma t3adech|ma t3addech|ma tfoutech|ma yfoutech|ma ta3dich|ma tfoutch|pas plus de|lehna|more than|over|above|moins de|max|maximum|taht|ta7t|a9al men|akal men|اقل من|تحت|budget|jusqu a|plus de|fouk|akther men|aktar men|اكثر من|فوق|min|minimum|b|bi|a|à|ب)?\s*(\d[\d\s.,]*?)\s*(melyoun|mlyn|mlayen|mlayn|mlyoun|malyoun|malayen|million|millions|مليون|ملاين|alf|alef|ألف|الف|mille|k|dt|dinars?|د ت)?(?=\s|$)(?! ?km)/gu;
  let m; const prices = [];
  while ((m = priceRe.exec(s))) {
    const n = Number(m[2].replace(/[\s.,]/g, '')); if (!n) continue;
    if (/^ ?(alf|alef|mille|k)? ?km/.test(s.slice(m.index + m[0].length))) continue; // « 150 alf km » = kilométrage, pas un prix
    const unit = m[3] || ''; const pre = (m[1] || '').trim();
    if (!unit && !pre) continue; // un nombre seul (ex : « s+2 », « iphone 13 ») n'est pas un prix
    let v = n;
    if (/melyoun|mlyn|mlay|mlyoun|malyoun|million|malayen|مليون|ملاين/.test(unit)) v = n * 1000;
    else if (/mille|^k$/.test(unit)) v = n * 1000;
    else if (/alf|alef|ألف|الف/.test(unit)) v = n; // en Tunisie « 20 alf » = 20 dinars
    prices.push({ v, kind: /more than|over|above|plus|fouk|akther|aktar|اكثر|فوق|^min/.test(pre) ? 'min' : 'max', span: m[0] });
  }
  for (const p of prices) { out[p.kind] = p.v; s = s.replace(p.span, ' '); }

  for (const [ph, cat] of PHRASES) if (s.includes(' ' + ph + ' ')) { out.category = cat; break; }
  // Plusieurs catégories possibles (« frigo samsung ») : le type d'objet compte plus que la marque.
  if (!out.category) {
    let best = 0;
    for (const [cat, words] of Object.entries(CAT_WORDS)) {
      let sc = 0;
      for (const w of words) if (s.includes(' ' + norm(w) + ' ') || (w.length > 3 && s.includes(' ' + norm(w)))) sc = Math.max(sc, BRANDS.has(w) ? 1 : 2);
      if (sc > best) { best = sc; out.category = cat; }
    }
  }
  // Si l'utilisateur dit « 30 alf » pour une voiture ou un logement, il parle sûrement de milliers.
  for (const k of ['min', 'max']) if (out[k] && out[k] < 500 && ['vehicles', 'realestate'].includes(out.category) && !/kra|kira|كراء|location|louer|rent/.test(s)) out[k] *= 1000;

  // Plusieurs villes citées (« fi sfax walla mahdia ») : on garde la première.
  let govAt = Infinity;
  for (const [gov, words] of Object.entries(GOV_WORDS)) {
    for (const w of words) { const i = s.indexOf(' ' + norm(w) + ' '); if (i >= 0 && i < govAt) { govAt = i; out.governorate = gov; } }
  }
  if (out.governorate) for (const words of Object.values(GOV_WORDS)) for (const w of words) s = s.split(' ' + norm(w) + ' ').join(' ');
  // Sous-catégorie et caractéristiques (carburant, année, km, pièces, RAM…)
  const ex = extractAttrs(s, out.category, SUBCATEGORIES);
  out.sub = ex.sub; out.attrs = ex.attrs;
  for (const w of ex.used) s = s.replace(' ' + w + ' ', ' ');
  if (/livraison|twassel|توصيل|livr|delivery|deliver/.test(s)) out.delivery = true;
  if (/echange|tbadel|troc|تبديل|swap|exchange|trade/.test(s)) out.exchange = true;

  const kept = s.split(' ').filter((w) => w && !STOP.has(w) && !(out.category && GENERIC.has(w)));
  // Un nombre seul n'a pas de sens, mais à côté d'un modèle il compte (« golf 7 », « iphone 13 », « ps 5 »).
  const hasWord = kept.some((w) => !/^\d+$/.test(w));
  out.q = kept.filter((w) => !/^\d+$/.test(w) || (hasWord && w.length <= 4)).join(' ').trim().slice(0, 80);
  return out;
}

export function replyFor(f, lang, count) {
  if (lang === 'en') {
    if (!f.q && !f.category && !f.governorate && !f.max && !f.min) return 'Tell me what you are looking for, e.g. "car in Sfax under 30000 DT" 😎';
    if (count === 0) return 'Nothing yet 😕 Create an alert and I\'ll let you know as soon as it shows up!';
    return `Found ${count} listing${count > 1 ? 's' : ''} for you 👌`;
  }
  if (lang === 'tn') {
    if (!f.q && !f.category && !f.governorate && !f.max && !f.min) return '9olli chnowa tlawej, mathalan « karhba fi Sfax ta7t 30 melyoun » 😎';
    if (count === 0) return 'Ma l9itech 7atta 7aja tawa 😕 A3mel alerte w nkhabrek awel ma tji !';
    return `Hani l9itlek ${count} i3lan 👌`;
  }
  const fr = lang !== 'ar';
  if (!f.q && !f.category && !f.governorate && !f.max && !f.min) {
    return fr ? 'Dis-moi ce que tu cherches, par exemple « karhba fi Sfax taht 30 melyoun » 😎' : 'قلّي شنوة تلوّج، مثلا «كرهبة في صفاقس تحت 30 مليون» 😎';
  }
  if (count === 0) return fr ? 'Ma l9itech 7atta 7aja pour l\'instant 😕 Crée une alerte et je te préviens dès que ça arrive !' : 'ما لقيت شي توة 😕 اعمل تنبيه ونعلمك أول ما يجي!';
  return fr ? `Hani l9itlek ${count} annonce${count > 1 ? 's' : ''} 👌` : `لقيتلك ${count} إعلان 👌`;
}

// Langue de la question : arabe (lettres arabes), darija en lettres latines (« tn », ex : « n7eb karhba »),
// anglais si plusieurs mots anglais typiques, sinon français (Rjab y glisse quand même de la darija).
const TN_WORDS = /(?<![\p{L}\d])(rkhis|rkhisa|ghali|ghalia|jdid|jdida|9dim|lel|bel|fel|nchri|nechri|salem|aslema|asslema|3aslema|ahla|marhba|mar7ba|ena|enti|inti|nheb|n7eb|t7eb|nechri|nchri|nbi3|tbi3|chnowa|chnoua|chniya|chnia|chnou|9addech|qaddech|9adech|3andi|3andek|famma|fama|mte3|mta3|mte3i|taw|tawa|barcha|behi|mli7|mezyen|mizyena|lawjli|nlawej|choufli|jibli|karhba|dar|fi|3la|3al|ta7t|taht|fou9|kif|ki|ken|walla|wala|bech|besh|ya|yesser|yessir|aslema|asslema|labes|yaychek|ya3tik|bislema|mouch|moch|chkoun|win|wen|3lech|l9it|nabbahni|melyoun|alf|khouya|okhti|sa7bi|inchallah|hani|rani|nesta7a9|lezmni|9oli|qolli|3aychek|zeda|zada|chwaya|kifech|3la5ater|5ater|khater|mta|sbe7|mse|nhabit|nhabet|nhabbat|n7ot|nhot|i3lan|i3lanet|nte3|nta3|karhbti|telifouni|habatli)(?![\p{L}\d])/giu;
const FR_WORDS = /(?<![\p{L}\d])(je|j|tu|il|le|la|les|des|une|un|pour|avec|est|suis|moi|cherche|veux|voudrais|combien|mon|ma|mes|dans|sur|pas|et|du|de|à|vends|vendre|bonjour|bonsoir|merci|quoi|aide|titre|annonces?|propose)(?![\p{L}\d])/giu;
const EN_WORDS = /\b(i|i'm|want|need|looking|for|find|show|me|my|how|much|sell|car|phone|house|apartment|rent|cheap|under|with|the|please|hello|hi|what|can|you|create|alert|title|help|delivery)\b/g;
export function detectLang(text, uiLang) {
  const t = ' ' + String(text || '').toLowerCase() + ' ';
  if (/[\u0600-\u06ff]/.test(t)) return 'ar';
  // Chiffres-lettres de la darija : 3ala, 7aja, 9addech, l9it, ba7bou7… (mais pas « 3g », « 128go »).
  const arabizi = /[a-z][2379][a-z]|(?<![a-z\d])[379][a-z]{2,}/.test(t);
  const tn = (t.match(TN_WORDS) || []).length, fr = (t.match(FR_WORDS) || []).length, en = (t.match(EN_WORDS) || []).length;
  const words = t.trim().split(/\s+/).length;
  if (arabizi && fr < 3) return 'tn';
  if (en >= 2 && en > tn) return 'en';
  if ((tn >= 2 && tn > fr) || (tn >= 1 && !fr && !en && words <= 3)) return 'tn';
  return 'fr';
}

const KNOWN = new Set([...Object.values(CAT_WORDS).flat().map(norm), ...Object.values(GOV_WORDS).flat()]);
for (const w of [...Object.values(CAT_WORDS).flat(), ...Object.values(GOV_WORDS).flat()]) addVocab(w);
