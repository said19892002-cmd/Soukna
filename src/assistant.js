// Rjab eSamsar : comprend une phrase en darija, arabe ou français et la transforme en recherche.
// Version sans IA externe (gratuite, instantanée). Une IA générative pourra être branchée plus tard.
import { GOVERNORATES } from './catalog.js';
import { SUBCATEGORIES } from './taxonomy.js';
import { extractAttrs } from './attrs-nlp.js';
import { say } from './rjab-replies.js';
import { LEXICON, SYN_EXTRA } from './rjab-lexicon.js';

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
  const out = { q: '', category: null, sub: null, attrs: {}, governorate: null, min: null, max: null, delivery: false, exchange: false, gift: false };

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
  // Dons gratuits : « b'lech / blech / belech », « nahdi / nehdi », « t3atih / na3tih », « gratuit », « mahabba / bel mahabba », « free », « cadeau », « hdiyya / هدية », « بالاش / مجاناً ».
  const GIFT = /\b(b ?lech|belech|bellech|bleche|bel ?lech|gratuit|gratos|gratis|free|cadeau|cadeaux|hdiyya|hediya|hdiya|mahabba|bel mahabba|nahdi|nehdi|t3atih|na3tih|m3a jlali|بالاش|مجانا|مجاناً|هدية|هدايا|محبة|نهدي|نعطيه)\b/;
  if (GIFT.test(s)) { out.gift = true; s = s.replace(new RegExp(GIFT.source, 'g'), ' '); }

  const kept = s.split(' ').filter((w) => w && !STOP.has(w) && !(out.category && GENERIC.has(w)));
  // Un nombre seul n'a pas de sens, mais à côté d'un modèle il compte (« golf 7 », « iphone 13 », « ps 5 »).
  const hasWord = kept.some((w) => !/^\d+$/.test(w));
  out.q = kept.filter((w) => !/^\d+$/.test(w) || (hasWord && w.length <= 4)).join(' ').trim().slice(0, 80);
  return out;
}

export function replyFor(f, lang, count, convo = null) {
  if (!f.q && !f.category && !f.governorate && !f.max && !f.min) return say('searchEmpty', lang, {}, convo);
  if (count === 0) return say('searchNone', lang, {}, convo);
  return say('searchFound', lang, { n: count, s: count > 1 ? 's' : '' }, convo);
}

// ---------- Langue de Rjab ----------
// 5 langues : tn = derja en lettres latines avec chiffres (« n7eb karhba »), ar = derja en lettres arabes (« نحب كرهبة »),
// msa = arabe littéraire (« أريد سيارة »), fr, en. detectLangInfo dit la langue d'UN message et si on en est sûr ;
// chooseLang décide la langue de la réponse (message clair → sa langue ; message ambigu → langue habituelle de la personne → derja).
const TN_WORDS = /(?<![\p{L}\d])(rkhis|rkhisa|ghali|ghalia|jdid|jdida|9dim|lel|bel|fel|nchri|nechri|salem|aslema|asslema|3aslema|ahla|marhba|mar7ba|ena|enti|inti|nheb|n7eb|t7eb|nbi3|tbi3|chnowa|chnoua|chniya|chnia|chnou|9addech|qaddech|9adech|3andi|3andek|famma|fama|mte3|mta3|mte3i|taw|tawa|barcha|behi|mli7|mezyen|mizyena|lawjli|nlawej|choufli|jibli|karhba|karhbet|dar|fi|3la|3al|ta7t|taht|fou9|kif|ki|ken|walla|wala|bech|besh|yesser|yessir|labes|yaychek|ya3tik|bislema|mouch|moch|chkoun|win|wen|3lech|l9it|nabbahni|melyoun|mlayen|alf|khouya|okhti|sa7bi|inchallah|hani|rani|nesta7a9|lezmni|9oli|qolli|3aychek|zeda|zada|chwaya|kifech|3la5ater|5ater|khater|mta|sbe7|mse|nhabit|nhabet|nhabbat|n7ot|nhot|i3lan|i3lanet|nte3|nta3|karhbti|telifouni|habatli|mrigel|bahi|ey|iyeh|brabi|sahbi|bled|9rib|b3id|soum|chay|7aja|7ajet|nlawjou|tawwa|ya3ni|kifeh|9adeh|bkadech|b9addech|bleche|blech|mafamech|mafamma|chbik|ahla|bark|zouz|thletha|yezzi|haya|yalla)(?![\p{L}\d])/giu;
const FR_WORDS = /(?<![\p{L}\d])(je|j|tu|il|elle|nous|vous|le|la|les|des|une|un|pour|avec|est|suis|moi|cherche|recherche|veux|voudrais|aimerais|combien|mon|ma|mes|ton|ta|dans|sur|pas|et|du|de|à|au|aux|vends|vendre|bonjour|bonsoir|salut|coucou|merci|quoi|aide|titre|annonces?|propose|voiture|appartement|maison|téléphone|telephone|vélo|velo|ordinateur|chaussures|vêtements|prix|cher|chère|moins|plus|neuf|occasion|louer|acheter|achète|trouve|trouver|oui|non|svp|stp|comment|pourquoi|ça|ca|où|quel|quelle|quand|très|tres|bien|beaucoup|parle|français|francais|cette|ce|cet|mais|ou)(?![\p{L}\d])/giu;
const EN_WORDS = /(?<![\p{L}\d])(i|i'm|im|want|need|looking|for|find|show|me|my|how|much|sell|car|cars|phone|house|apartment|flat|rent|cheap|under|with|the|please|hello|hi|hey|what|can|you|create|alert|title|help|delivery|thanks|thank|bye|yes|is|are|any|buy|price|where|good|new|used|near|do|have|there|english|in|of|a|an|and|it|this|that|sale)(?![\p{L}\d])/giu;
const EN_STRONG = /(?<![\p{L}\d])(hello|hi|hey|thanks|thank you|bye|please|what|how|want|need|looking|cheap|the|english|where|sell|buy)(?![\p{L}\d])/iu;
const FR_STRONG = /(?<![\p{L}\d])(bonjour|bonsoir|salut|coucou|merci|je|tu|vous|cherche|voudrais|combien|pourquoi|comment|français|francais|voiture|appartement|maison)(?![\p{L}\d])/iu;
// Arabe : derja écrite en lettres arabes, ou arabe littéraire (mots qu'un Tunisien n'emploie pas en derja).
const normAr = (t) => t.replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي');
const AR_B = '(?<![\\u0600-\\u06ff])', AR_E = '(?![\\u0600-\\u06ff])';
const DERJA_AR = new RegExp(AR_B + '(شنوة|شنوه|شنية|شنيه|شنو|شني|نحب|تحب|يحب|نحبو|باهي|بهي|برشا|برشة|برشه|توة|توا|توه|فما|فماش|ماهوش|موش|مش|كيفاش|قداش|بقداش|علاش|وين|نلوج|نلوّج|لوجلي|نلوجو|كرهبة|كرهبه|كراهب|نبيع|تبيع|نشري|نشريو|عسلامة|عسلامه|يعيشك|بش|باش|هاذا|هاذي|هاذم|هذاكا|ياسر|شبيك|لاباس|متاع|متاعي|متاعك|متاعو|نجم|تنجم|زادا|زادة|خويا|برك|ريت|قلي|قلّي|عندكش|ماعنديش|نعمل|اعملي|فيسع|حويجة|شوية|تلفون|بلاش|مليون|ملاين|مريقل|ايه|ياخي|كان|بالسيف|نحكي|نحكيو|توصل|نجيب|جيبلي|شوفلي|عطيني|نلقى|لقيت|نخلص|نسيب|حاجتي|دبرني|دبّرني|نهبط|ديما|برا|ساهل|غالي|رخيص|رخيصة|السوم|سوم|بالدارجة|تونسي|بالتونسي)' + AR_E, 'g');
const MSA_AR = new RegExp(AR_B + '(اريد|ارغب|ابحث|نبحث|تبحث|ماذا|لماذا|هل|اين|متي|هذا|هذه|ذلك|تلك|التي|الذي|الذين|سياره|سيارة|سيارات|شقه|شقة|شقق|منزل|منازل|هاتف|هواتف|لدي|لديك|لديكم|اود|نود|بكم|كم|ثمن|اقل|اكثر|يوجد|توجد|ليس|لست|نعم|حسنا|لكن|ايضا|جدا|استطيع|يمكنني|يمكنك|يمكن|ان|الي|انا|انت|نحن|للبيع|للايجار|ايجار|شراء|اشتري|اشتري|ابيع|بيع|رخيص|ارخص|الفصحي|فصحي|بالعربية|العربية|من فضلك|رجاء|اشكرك|عفوا|اهلا بك|كيف حالك|غرفة|غرف|مستعمل|جديدة|دراجة|حاسوب|ملابس|حذاء|وظيفة|عمل|ما هي|ما هو|طريقة|كيف|احذف|حذف|ازالة|اغلاق|الموقع|اعلاني|حسابي)' + AR_E, 'g');

export function detectLangInfo(text) {
  const t = ' ' + String(text || '').toLowerCase() + ' ';
  if (/[\u0600-\u06ff]/.test(t)) {
    const a = normAr(t);
    const d = (a.match(DERJA_AR) || []).length, m = (a.match(MSA_AR) || []).length;
    if (d > m) return { lang: 'ar', sure: true, family: 'arabic' };
    if (m > d) return { lang: 'msa', sure: true, family: 'arabic' };
    return { lang: 'ar', sure: false, family: 'arabic' };
  }
  // Chiffres-lettres de la derja : 3ala, 7aja, 9addech, l9it, ba7bou7… (mais pas « 3g », « 128go », « golf 7 »).
  const arabizi = /[a-z][2379][a-z]|(?<![a-z\d])[379][a-z]{2,}|(?<![a-z\d])[a-z]{2,}[379](?![a-z\d])/.test(t.replace(/\b(4g|3g|5g|ps[2-5]|mp[34]|\d+(go|gb|tb|mo|km|cv|ch|l))\b/g, ' '));
  // Lettres allongées (« behii », « barchaaa », « ahlaaa ») : on compte aussi la version raccourcie pour la derja.
  const short = t.replace(/([a-z])\1+/g, '$1');
  const tn = Math.max((t.match(TN_WORDS) || []).length, (short.match(TN_WORDS) || []).length), fr = (t.match(FR_WORDS) || []).length, en = (t.match(EN_WORDS) || []).length;
  if (arabizi && fr < 3 && en < 3) return { lang: 'tn', sure: true };
  if (en >= 2 && en > tn && en > fr) return { lang: 'en', sure: true };
  if (en >= 1 && !tn && !fr && EN_STRONG.test(t)) return { lang: 'en', sure: true };
  if (tn >= 1 && tn >= fr && tn >= en) return { lang: 'tn', sure: true };
  if (fr >= 2 && fr > tn) return { lang: 'fr', sure: true };
  if (fr >= 1 && !tn && (FR_STRONG.test(t) || !en)) return { lang: 'fr', sure: true };
  if (en >= 1 && !tn && !fr) return { lang: 'en', sure: true };
  return { lang: null, sure: false };
}

// Langue de la réponse. pref = langue demandée (« parle-moi en français »), hist = langues sûres des derniers messages.
export function chooseLang({ text, uiLang, pref, hist } = {}) {
  const info = detectLangInfo(text);
  const H = (Array.isArray(hist) ? hist : []).filter((x) => ['fr', 'en', 'tn', 'ar', 'msa'].includes(x)).slice(-5);
  const P = ['fr', 'en', 'tn', 'ar', 'msa'].includes(pref) ? pref : null;
  let lang;
  if (info.sure) lang = info.lang;
  else if (info.family === 'arabic') lang = (P === 'ar' || P === 'msa') ? P : ([...H].reverse().find((x) => x === 'ar' || x === 'msa') || 'ar');
  else {
    let best = null; const cnt = {};
    for (const x of H) { cnt[x] = (cnt[x] || 0) + 1; if (!best || cnt[x] >= cnt[best]) best = x; }
    lang = P || best || (uiLang === 'en' ? 'en' : uiLang === 'ar' ? 'ar' : 'tn');
  }
  // La personne a demandé une langue mais écrit clairement dans une autre deux fois de suite : on oublie sa demande.
  const clearPref = !!(P && info.sure && info.lang !== P && H.length && H[H.length - 1] === info.lang);
  return { lang, detected: info.sure ? info.lang : null, clearPref };
}
export function detectLang(text, uiLang) { return chooseLang({ text, uiLang }).lang; }

const KNOWN = new Set([...Object.values(CAT_WORDS).flat().map(norm), ...Object.values(GOV_WORDS).flat()]);
for (const w of [...Object.values(CAT_WORDS).flat(), ...Object.values(GOV_WORDS).flat()]) addVocab(w);

// ---------- Cerveau de Rjab : vocabulaire de base + ajouts de l'admin ----------
// Le vocabulaire enrichi (rjab-lexicon.js) s'ajoute aux mots ci-dessus ; les expressions de plusieurs mots passent en priorité
// (« غرفة نوم » = meubles, pas un logement ; « camping car » = véhicule). L'admin ajoute ou retire des mots (table rjab_words).
const LANG_OF = new Map();
const arVariant = (w) => w.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي');
const NOT_PRIORITY = new Set(['for rent', 'a louer', 'lel kra', 'rez de chaussee']);
for (const [cat, langs] of Object.entries(LEXICON)) {
  for (const [lang, list] of Object.entries(langs)) {
    for (const w0 of list) {
      for (const w of new Set([w0, arVariant(w0)])) {
        const n = norm(w); if (!n) continue;
        if (!LANG_OF.has(n)) LANG_OF.set(n, lang);
        if (n.includes(' ') && !NOT_PRIORITY.has(n)) { if (!PHRASES.some(([p]) => p === n)) PHRASES.push([n, cat]); }
        else if (!CAT_WORDS[cat].some((x) => norm(x) === n)) CAT_WORDS[cat].push(w);
      }
    }
  }
}
for (const [w, v] of Object.entries(SYN_EXTRA)) if (!SYN[w]) SYN[w] = v;
for (const ws of Object.values(GOV_WORDS)) for (const w of ws) if (!LANG_OF.has(norm(w))) LANG_OF.set(norm(w), /[\u0600-\u06ff]/.test(w) ? 'ar' : 'fr');
const BASE = { cat: JSON.parse(JSON.stringify(CAT_WORDS)), gov: JSON.parse(JSON.stringify(GOV_WORDS)), phrases: PHRASES.map((x) => [...x]), syn: { ...SYN } };
function rebuildKnown() {
  KNOWN.clear(); VOCAB.clear();
  for (const w of [...Object.values(CAT_WORDS).flat(), ...Object.values(GOV_WORDS).flat()]) { KNOWN.add(norm(w)); addVocab(w); }
}
rebuildKnown();
export const wordLang = (w) => LANG_OF.get(norm(w)) || (/[\u0600-\u06ff]/.test(w) ? 'ar' : /[a-z][2379]|[2379][a-z]/.test(w) ? 'tn' : '');
// Tout ce que Rjab connaît de base (pour l'afficher dans /admin).
export function brainBase() {
  const out = [];
  for (const [cat, ws] of Object.entries(BASE.cat)) for (const w of ws) out.push({ word: norm(w) === w ? w : w, kind: 'cat', value: cat });
  for (const [p, cat] of BASE.phrases) out.push({ word: p, kind: 'cat', value: cat });
  for (const [gov, ws] of Object.entries(BASE.gov)) for (const w of ws) out.push({ word: w, kind: 'gov', value: gov });
  for (const [w, v] of Object.entries(BASE.syn)) out.push({ word: w, kind: 'syn', value: v });
  const seen = new Set();
  return out.filter((x) => { const k = x.kind + '|' + norm(x.word); if (seen.has(k)) return false; seen.add(k); return true; }).map((x) => ({ ...x, lang: wordLang(x.word), source: 'base' }));
}
// Applique les mots de l'admin (ajouts et retraits) par-dessus la base.
export function applyBrain(rows) {
  for (const k of Object.keys(CAT_WORDS)) CAT_WORDS[k] = BASE.cat[k].slice();
  for (const k of Object.keys(GOV_WORDS)) GOV_WORDS[k] = BASE.gov[k].slice();
  PHRASES.length = 0; PHRASES.push(...BASE.phrases.map((x) => [...x]));
  for (const k of Object.keys(SYN)) delete SYN[k];
  Object.assign(SYN, BASE.syn);
  for (const r of rows || []) {
    const n = norm(r.word); if (!n) continue;
    if (!r.enabled) {
      if (r.kind === 'cat') { for (const k of Object.keys(CAT_WORDS)) CAT_WORDS[k] = CAT_WORDS[k].filter((x) => norm(x) !== n); for (let i = PHRASES.length - 1; i >= 0; i--) if (PHRASES[i][0] === n) PHRASES.splice(i, 1); }
      if (r.kind === 'gov') for (const k of Object.keys(GOV_WORDS)) GOV_WORDS[k] = GOV_WORDS[k].filter((x) => norm(x) !== n);
      if (r.kind === 'syn') delete SYN[n];
      continue;
    }
    if (r.kind === 'cat' && CAT_WORDS[r.value]) { if (n.includes(' ')) PHRASES.unshift([n, r.value]); else CAT_WORDS[r.value].push(n); }
    if (r.kind === 'gov' && GOV_WORDS[r.value]) GOV_WORDS[r.value].push(n);
    if (r.kind === 'syn') SYN[n] = norm(r.value);
    if (r.lang) LANG_OF.set(n, r.lang);
  }
  rebuildKnown();
}
