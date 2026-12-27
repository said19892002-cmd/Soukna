// Rjab comprend les caractéristiques : « golf diesel 2016 automatique », « dar s+2 lel kra », « pc i7 16 go ram ».
// Entrée : texte déjà normalisé (minuscules, sans accents, entouré d'espaces) et la catégorie trouvée.
// Sortie : { sub, attrs, used } — sub peut être une liste « apartments,houses » quand on hésite.
import { SPECS, ENGINE_HINTS, ENGINE_BRAND_HINTS, GENERIC_TRIMS } from './specs.js';
const YEAR_NOW = new Date().getFullYear() + 1;
const has = (s, re) => re.test(s);
const W = (words) => new RegExp(`(?<![\\p{L}\\d])(${words})(?![\\p{L}\\d])`, 'u');
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Sous-catégorie selon les mots (le premier qui correspond gagne, dans l'ordre).
const SUB_RULES = {
  vehicles: [
    ['parts', W('pieces?|piece de rechange|pneus?|jantes?|3ajlet|3ajla|batterie auto|autoradio|retroviseur|phare|par choc|pare choc|moteur seul')],
    ['motos', W('motos?|motor|moutour|scooters?|vespa|103|cyclo|mobylette|quad|forza|kymco|yamaha|dirt|موتور|سكوتر')],
    ['trucks', W('camions?|kamion|fourgon|fourgonnette|camionnette|isuzu|tracteur|traktour|pick ?up|bache|minibus|louage|bus|engin|tractopelle|كميون|تراكتور')],
    ['boats', W('bateau|flouka|felouka|jet ?ski|zodiac|فلوكة')],
    ['cars', W('karhba|karhbet|voiture|voitures|car|cars|auto|berline|citadine|suv|4x4|golf|polo|clio|picanto|208|308|i10|i20|symbol|logan|sandero|كرهبة|سيارة')],
  ],
  realestate: [
    ['land', W('terrain|terrains|ard|ardh|ferme|sania|senia|lot|lotissement|أرض|ارض|سانية')],
    ['commercial', W('local|locaux|bureau|bureaux|depot|magasin|7anout|hanout|entrepot|usine|commerce|محل|حانوت|مكتب')],
    ['rooms', W('chambre|chambres|colocation|coloc|foyer|bit lel kra|بيت')],
    ['houses', W('villa|villas|maison|maisons|duplex|دار|فيلا|منزل')],
    ['apartments', W('appartement|appartements|appart|appt|studio|شقة')],
  ],
  phones: [
    ['consoles', W('ps5|ps4|ps3|playstation|xbox|switch|nintendo|manette|console|fifa|jeux video|بلايستيشن')],
    ['computers', W('pc|laptop|ordinateur|ordi|macbook|gamer|desktop|unite centrale|حاسوب|كمبيوتر')],
    ['tablets', W('tablette|tablettes|ipad|tab|تابليت')],
    ['tv', W('tv|tele|television|smart tv|ecran tv|barre de son|home cinema|demo|recepteur|projecteur|enceinte|baffle|تلفزة')],
    ['photo', W('camera|appareil photo|canon|nikon|gopro|drone')],
    ['accessories', W('chargeur|cable|ecouteurs?|airpods|casque|coque|montre connectee|smartwatch|imprimante|modem|routeur|clavier|souris|kitman')],
    ['smartphones', W('telephone|tilifoun|portable|smartphone|iphone|samsung|galaxy|redmi|xiaomi|oppo|huawei|realme|infinix|tecno|honor|gsm|تليفون|هاتف|جوال')],
  ],
  home: [
    ['appliances', W('frigo|refrigerateur|congelateur|machine a laver|machine|lave vaisselle|cuisiniere|four|micro ondes?|microonde|climatiseur|clim|chauffage|chauffe eau|aspirateur|mixeur|ثلاجة|كليماتيزور')],
    ['furniture', W('salon|canape|bit nom|chambre a coucher|salle a manger|armoire|placard|table|tables|chaise|chaises|lit|matelas|commode|meuble|meubles|bureau|صالون|خزانة')],
    ['kitchen', W('vaisselle|casseroles?|marmite|couscoussier|tajine')],
    ['garden', W('jardin|perceuse|outils|bricolage|tondeuse')],
    ['decoration', W('tapis|zarbia|rideaux?|lustre|lampe|deco|decoration|miroir')],
  ],
  fashion: [
    ['traditional', W('jebba|kachabia|burnous|keswa|sefsari|chechia|chachia|kabbous|blouza|جبة|كشابية|شاشية')],
    ['shoes', W('chaussures?|basket|baskets|sabbat|sbabet|espadrilles?|sandales?|bottes?|talons?|صباط')],
    ['watches', W('montre|montres|bijoux|bague|collier|khatem|bracelet|ذهب')],
    ['bags', W('sac|sacs|valise|portefeuille|ceinture|lunettes')],
    ['beauty', W('parfum|parfums|maquillage|creme|soin|عطر')],
    ['kids', W('bebe|bebes|enfant|enfants|sghar|poussette|couches')],
    ['women', W('femme|femmes|robe|robes|jupe|mra|nsa|نساء')],
    ['men', W('homme|hommes|rajel|rjel|rjal|رجال')],
  ],
  jobs: [
    ['lessons', W('cours|prof|professeur|soutien|etude|qraya|قراية|دروس')],
    ['events', W('traiteur|photographe|dj|salle des fetes|salle de fete|3ers|mariage|troupe|tabbal|ziyana|coiffeuse|maquilleuse')],
    ['moving', W('demenagement|transport|camion de demenagement|nakl')],
    ['services', W('plombier|blombi|electricien|trisian|peintre|dahhan|menuisier|njar|macon|bannay|reparation|tasli7|menage|femme de menage|mecanicien|jardinier|climatisation|frigoriste')],
    ['offers', W('khedma|emploi|travail|job|stage|cdi|cdd|sivp|recrute|recrutement|serveur|vendeur|vendeuse|chauffeur|livreur|خدمة|شغل')],
  ],
  leisure: [
    ['bikes', W('velo|velos|vtt|bicyclette|trottinette|بسكلات')],
    ['animals', W('chien|kelb|chat|qattous|gattous|chiot|oiseau|3asfour|perroquet|canari|cheval|7san|mouton|3allouch|chevre|poisson|aquarium|كلب|قطوس|علوش')],
    ['music', W('guitare|piano|oud|3oud|darbouka|violon|batterie|clavier musical|synthetiseur')],
    ['books', W('livre|livres|roman|bd|manga|ktab|كتاب')],
    ['toys', W('jouet|jouets|lego|poupee|peluche|lo3ba')],
    ['camping', W('camping|tente|peche|canne a peche|kayak')],
    ['sport', W('sport|fitness|musculation|tapis de course|halteres|ballon|velo d appartement')],
  ],
};

// Valeurs de caractéristiques reconnues (champ, valeur, regex).
const VALUE_RULES = [
  ['fuel', 'diesel', W('diesel|mazout|gasoil|gazoil|مازوط')],
  ['fuel', 'essence', W('essence|benzine|bensin|بنزين')],
  ['fuel', 'phev', W('hybride rechargeable|hybrid rechargeable|hybrida rechargeable|plug in hybrid|plug in hybride|hybride plug in|phev|hybride phev|hybride char7|char7 hybride|هجين قابل للشحن|قابل للشحن|قابلة للشحن')],
  ['fuel', 'hybrid', W('hybride|hybrid|hybrida|هجين')],
  ['fuel', 'electric', W('electrique|electric|tesla|rechargeable|char7 kahraba|char7 trisiti|char7 kahrouba|kahraba sa3a|7arou9 kahraba|b lech kahraba|belech kahraba|kahraba|trisiti|كهرباء|كهربائي|كهربائية|قابل للشحن فقط')],
  ['fuel', 'gpl', W('gpl|lpg|غاز')],
  ['gearbox', 'auto', W('automatique|boite auto|auto boite|automatic|otomatik|اوتوماتيك')],
  ['gearbox', 'manual', W('manuelle|boite manuelle|manual')],
  ['body', 'suv', W('suv|4x4|tout terrain')],
  ['body', 'city', W('citadine')],
  ['body', 'sedan', W('berline')],
  ['plate', 'rs', W('rs|regime suspensif')],
  ['firsthand', 'yes', W('premiere main|1ere main|1 ere main|yed loula|yed lewla|yad loula|يد أولى|يد اولى')],
  ['deal', 'holiday', W('vacances|saifi|estival|lel saif|sifi|صيفي')],
  ['deal', 'rent', W('kra|kira|location|louer|a louer|lel kra|rent|for rent|nekri|nekriw|كراء|للكراء')],
  ['deal', 'sale', W('a vendre|lel bi3|for sale|vente|nechri|nchri|acheter|achat|للبيع')],
  ['furnished', 'yes', W('meuble|mfarech|mferech|مفروش')],
  ['features', 'pool', W('piscine|pool|بيسين')],
  ['features', 'garden', W('jardin|jnina|جنينة')],
  ['features', 'sea', W('vue mer|vue sur mer|3al b7ar|ala bhar|bord de mer|pieds dans l eau')],
  ['features', 'parking', W('parking|garage')],
  ['features', 'elevator', W('ascenseur|asansour')],
  ['platform', 'ps5', W('ps5|playstation 5')], ['platform', 'ps4', W('ps4|playstation 4')],
  ['platform', 'xboxs', W('xbox series')], ['platform', 'switch', W('switch|nintendo')],
  ['cpu', 'i3', W('i3')], ['cpu', 'i5', W('i5')], ['cpu', 'i7', W('i7')], ['cpu', 'i9', W('i9')],
  ['cpu', 'r5', W('ryzen 5|r5')], ['cpu', 'r7', W('ryzen 7|r7')], ['cpu', 'm1', W('m1')], ['cpu', 'm2', W('m2')],
  ['type', 'laptop', W('laptop|portable|pc portable|ordinateur portable')], ['type', 'gamer', W('gamer|gaming')], ['type', 'desktop', W('pc de bureau|unite centrale|desktop')],
  ['type', 'fridge', W('frigo|refrigerateur|congelateur|ثلاجة')], ['type', 'washer', W('machine a laver|machine laver|machinet sabboun')],
  ['type', 'ac', W('climatiseur|clim|كليماتيزور')], ['type', 'oven', W('cuisiniere|four')], ['type', 'microwave', W('micro ondes?|microonde')],
  ['type', 'salon', W('salon|canape')], ['type', 'bedroom', W('bit nom|chambre a coucher')], ['type', 'dining', W('salle a manger')], ['type', 'wardrobe', W('armoire|placard')],
  ['type', 'bed', W('lit|matelas')],
  ['type', 'scooter', W('scooter|vespa')], ['type', 'cyclo', W('103|cyclo|mobylette')], ['type', 'quad', W('quad')],
  ['type', 'van', W('fourgon|camionnette|fourgonnette')], ['type', 'truck', W('camion|kamion')], ['type', 'tractor', W('tracteur|traktour')],
  ['type', 'tyres', W('pneus?|jantes?|3ajlet')],
  ['type', 'building', W('constructible|lel bni')], ['type', 'farm', W('agricole|ferme|sania|senia|fla7i')],
  ['type', 'shop', W('local commercial|magasin|7anout|hanout|boutique')], ['type', 'office', W('bureau|bureaux')], ['type', 'warehouse', W('depot|entrepot')],
  ['type', 'plumber', W('plombier|blombi|plomberie')], ['type', 'electrician', W('electricien|trisian|electricite')], ['type', 'painter', W('peintre|dahhan|peinture')],
  ['type', 'carpenter', W('menuisier|njar')], ['type', 'cleaning', W('menage|femme de menage|nettoyage')], ['type', 'mechanic', W('mecanicien|mecanique')],
  ['type', 'catering', W('traiteur')], ['type', 'photo', W('photographe')], ['type', 'music', W('dj|troupe|tabbal')], ['type', 'hall', W('salle des fetes|salle de fete')],
  ['type', 'dog', W('chien|kelb|chiot|كلب')], ['type', 'cat', W('chat|qattous|gattous|قطوس')], ['type', 'bird', W('oiseau|3asfour|perroquet|canari')], ['type', 'sheep', W('mouton|3allouch|chevre|علوش')],
  ['type', 'vtt', W('vtt')], ['type', 'electric', W('velo electrique')], ['type', 'kids', W('velo enfant')],
  ['type', 'jebba', W('jebba|جبة')], ['type', 'kachabia', W('kachabia|burnous')], ['type', 'keswa', W('keswa')], ['type', 'chechia', W('chechia|chachia|kabbous|شاشية')],
  ['subject', 'math', W('math|maths|mathematiques|riadhiet')], ['subject', 'physics', W('physique')], ['subject', 'french', W('francais|fransi')],
  ['subject', 'english', W('anglais|english')], ['subject', 'info', W('informatique')],
  ['level', 'bac', W('bac')], ['level', 'lycee', W('lycee')], ['level', 'college', W('college')], ['level', 'primary', W('primaire')], ['level', 'uni', W('universite|fac')],
  ['contract', 'intern', W('stage|stagiaire')], ['contract', 'cdi', W('cdi')], ['contract', 'cdd', W('cdd')], ['contract', 'sivp', W('sivp|karama')], ['contract', 'parttime', W('temps partiel|mi temps')],
  ['for', 'students', W('etudiant|etudiants|etudiante|etudiantes|talaba')], ['for', 'girls', W('filles|fille|bnet')], ['for', 'boys', W('garcons|garcon')],
];

// Quels champs existent dans quelles sous-catégories (on ne garde une valeur que si le champ existe).
let FIELD_SUBS = null;
function fieldSubs(SUBCATEGORIES) {
  if (FIELD_SUBS) return FIELD_SUBS;
  FIELD_SUBS = {};
  for (const [cat, subs] of Object.entries(SUBCATEGORIES)) for (const s of subs) for (const f of s.fields) {
    (FIELD_SUBS[cat + ':' + f.id] ||= new Set()).add(s.id);
    for (const op of f.options || []) (FIELD_SUBS[cat + ':' + f.id + '=' + op.id] ||= new Set()).add(s.id);
  }
  return FIELD_SUBS;
}

export function extractAttrs(s, category, SUBCATEGORIES, forceSub = null) {
  const out = { sub: null, attrs: {}, used: [] };
  if (!category || !SUB_RULES[category]) return out;
  const FS = fieldSubs(SUBCATEGORIES);
  if (forceSub) out.sub = forceSub;
  else for (const [sub, re] of SUB_RULES[category]) if (has(s, re)) { out.sub = sub; break; }
  // L'immobilier sans précision (« dar », « s+2 ») : appartement ou maison.
  if (category === 'realestate' && !forceSub && (!out.sub || out.sub === 'houses') && has(s, W('dar|s\\+\\d|s \\d|studio'))) out.sub = has(s, W('villa|maison|duplex')) ? 'houses' : 'apartments,houses';
  const subs = () => (out.sub ? out.sub.split(',') : []);
  const okField = (id, val) => {
    const set = FS[category + ':' + id + (val != null ? '=' + val : '')]; if (!set) return false;
    if (!out.sub) { // on choisit la sous-catégorie grâce à la caractéristique (ex : « diesel » → voitures)
      const first = [...set][0]; out.sub = first; return true;
    }
    return subs().some((x) => set.has(x));
  };
  const setA = (id, val, word) => { if (out.attrs[id] == null && okField(id, val)) { out.attrs[id] = val; if (word) out.used.push(...word.trim().split(' ')); } };

  for (const [id, val, re] of VALUE_RULES) {
    const m = s.match(re); if (!m) continue;
    if (id === 'features') { if (okField('features', val)) { out.attrs.features = [...new Set([...(out.attrs.features || []), val])].join(','); out.used.push(...m[1].split(' ')); } continue; }
    if (id === 'type' && out.attrs.type) continue;
    if (id === 'deal' && out.attrs.deal) continue;
    setA(id, val, ['deal', 'type', 'features', 'platform'].includes(id) ? null : m[1]);
  }
  // Pièces : « s+2 », « s 3 »
  const rooms = s.match(/(?<![\p{L}\d])s ?\+? ?(\d)(?![\d])/u);
  if (rooms && category === 'realestate') setA('rooms', String(Math.min(5, Number(rooms[1]))), rooms[0]);
  // Année : « 2016 », « men 2015 », « ba3d 2015 », « a partir de 2015 », « avant 2010 »
  const ym = s.match(/(?<![\p{L}\d])(avant|9bal|qbal|before|apres|ba3d|men|depuis|a partir de|from)? ?((19[89]\d|20[0-3]\d))(?![\d])(?! ?(dt|dinars?|alf|mille|melyoun|mlayen|km|m2|go|gb|cm3|cc))/u);
  if (ym && Number(ym[2]) <= YEAR_NOW) {
    const y = Number(ym[2]), before = /avant|9bal|qbal|before/.test(ym[1] || '');
    if (okField('year')) { out.attrs[before ? 'year_max' : 'year_min'] = y; out.used.push(...ym[0].trim().split(' ')); }
  }
  // Kilométrage : « moins de 150000 km », « 100 alf km », « 120 000 km »
  const km = s.match(/(?<![\d])(\d{1,3}(?: \d{3})+|\d+) ?(alf|mille|k)? ?km(?![\p{L}])/u);
  if (km && okField('km')) { let n = Number(km[1].replace(/ /g, '')); if (km[2]) n *= 1000; if (n > 0) { out.attrs.km_max = n; out.used.push(...km[0].trim().split(' ')); } }
  // RAM / stockage : « 8 go ram », « ram 16 », « 256 go », « 1 to »
  const ram = s.match(/(\d{1,2}) ?(go|gb|g)? ?(de )?ram(?![\p{L}])|ram ?(\d{1,2})(?![\d])/u);
  if (ram && okField('ram')) { const v = ram[1] || ram[4]; if (['2', '3', '4', '6', '8', '12', '16', '32', '64'].includes(v)) { out.attrs.ram = v; out.used.push(...ram[0].trim().split(' ')); } }
  const sto = [...s.matchAll(/(?<![\d])(\d{1,4}) ?(go|gb|to|tb)(?! ?(de )?ram)(?![\p{L}])/gu)].find((m) => !ram || !m[0].includes(ram[1] + ''));
  if (sto && okField('storage')) { let v = Number(sto[1]); if (/to|tb/.test(sto[2])) v *= 1000; if ([16, 32, 64, 128, 256, 512, 1000, 2000].includes(v)) { out.attrs.storage = String(v); out.used.push(...sto[0].trim().split(' ')); } }
  // Taille de vêtement : « taille L », « taille xl »
  const tl = s.match(/taille (xs|s|m|l|xl|xxl|3xl)(?![\p{L}])/u);
  if (tl && okField('size', tl[1].toUpperCase())) { out.attrs.size = tl[1].toUpperCase(); out.used.push('taille', tl[1]); }
  // Cylindrée : « 50cc », « 125 cm3 »
  const cc = s.match(/(\d{2,4}) ?(cc|cm3)(?![\p{L}])/u);
  if (cc && okField('cc')) { out.attrs.cc_min = Number(cc[1]); out.attrs.cc_max = Number(cc[1]); out.used.push(...cc[0].split(' ')); }
  // Pointure : « pointure 42 »
  const pt = s.match(/pointure ?(\d{2})/);
  if (pt && okField('size')) { out.attrs.size_min = Number(pt[1]); out.attrs.size_max = Number(pt[1]); out.used.push(...pt[0].split(' ')); }
  // Surface : « 120 m2 »
  const sf = s.match(/(\d{2,6}) ?(m2|m²|metres? carres?|mitre)/);
  if (sf && okField('surface')) { out.attrs.surface_min = Math.round(Number(sf[1]) * 0.85); out.used.push(...sf[0].split(' ')); }
  return out;
}

// Détection fine à partir d'un texte de motorisation / version (champ libre du formulaire Vendre, ou titre),
// quand la marque et/ou le modèle sont connus. Déduit carburant, boîte et finition,
// sans jamais écraser un choix explicite déjà fait par le vendeur.
// Entrée :
//   - versionText : texte libre (« 1.6 HDi 92 ch Allure », « Golf 7 2.0 TDI DSG GTD »...)
//   - opts : { brand, model, category } ; category est le nom de la rubrique dans SPECS (cars, motos...). Défaut : cars.
// Sortie : { fuel?, gearbox?, trim?, engineLabel? } — chaque champ reste absent s'il est incertain.
export function detectFromVersion(versionText, { brand, model, category = 'cars' } = {}) {
  const out = {};
  const raw = String(versionText || '').trim();
  if (!raw) return out;
  const t = ' ' + norm(raw) + ' ';
  // 1) Carburant / boîte via motifs génériques (ordre : les plus précis d'abord)
  for (const hint of ENGINE_HINTS) {
    if (!hint.re.test(raw) && !hint.re.test(t)) continue;
    if (hint.fuel && !out.fuel) out.fuel = hint.fuel;
    if (hint.gearbox && !out.gearbox) out.gearbox = hint.gearbox;
  }
  // 2) Indices spécifiques à la marque (ex : BMW Série 3 moderne => auto par défaut)
  if (brand && ENGINE_BRAND_HINTS[brand]) {
    for (const hint of ENGINE_BRAND_HINTS[brand]) {
      if (!hint.re.test(raw)) continue;
      if (hint.gearbox && !out.gearbox) out.gearbox = hint.gearbox;
      if (hint.fuel && !out.fuel) out.fuel = hint.fuel;
    }
  }
  // 3) Finition (trim) : compare au trim list du modèle, puis à la liste générique.
  const trims = [];
  const modelSpec = brand && model && SPECS[category]?.[brand]?.[model];
  if (modelSpec?.trims?.length) trims.push(...modelSpec.trims);
  // Toujours tenter les trims du modèle d'abord (plus précis), puis les génériques.
  trims.push(...GENERIC_TRIMS);
  // Tri par longueur décroissante pour préférer « GT Line » à « GT », « AMG Line » à « AMG ».
  const seen = new Set();
  const sorted = trims.filter((x) => { const k = norm(x); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => b.length - a.length);
  for (const tr of sorted) {
    const nr = norm(tr); if (nr.length < 2) continue;
    const re = new RegExp(`(?<![\\p{L}\\d])${esc(nr)}(?![\\p{L}\\d])`, 'iu');
    if (re.test(t)) { out.trim = tr; break; }
  }
  // 4) Si la boîte est l'unique possible pour ce modèle, la prendre (ex : Classe E = auto).
  if (!out.gearbox && modelSpec?.gearbox?.length === 1) out.gearbox = modelSpec.gearbox[0];
  // 5) Label de moteur : essaie de retrouver un label exact dans la liste du modèle.
  if (modelSpec?.engines?.length) {
    // D'abord : correspondance stricte (contient le label normalisé).
    for (const e of modelSpec.engines) {
      const el = norm(e.label);
      if (!el) continue;
      if (t.includes(' ' + el + ' ') || t.includes(el)) { out.engineLabel = e.label; if (!out.fuel) out.fuel = e.fuel; break; }
    }
    // Sinon : correspondance partielle sur la cylindrée (« 1.6 HDi »...).
    if (!out.engineLabel) {
      const displ = raw.match(/\b(\d\.\d)\b/);
      if (displ) {
        const d = displ[1];
        const close = modelSpec.engines.filter((e) => e.label.includes(d))
          .filter((e) => !out.fuel || e.fuel === out.fuel);
        if (close.length === 1) { out.engineLabel = close[0].label; if (!out.fuel) out.fuel = close[0].fuel; }
      }
    }
  }
  return out;
}

// Suggère la marque et le modèle à partir d'un titre libre ; renvoie { brand, model } ou {}
// quand rien ne colle. Priorité : correspondance exacte du modèle dans la liste de la marque reconnue.
export function detectBrandModel(text, category = 'cars') {
  const t = ' ' + norm(text) + ' ';
  const list = SPECS[category] || {};
  let best = {};
  for (const [brand, models] of Object.entries(list)) {
    const brandLbl = norm(brand);
    const brandHit = t.includes(' ' + brandLbl + ' ');
    for (const model of Object.keys(models)) {
      const m = norm(model);
      if (m.length < 2) continue;
      const re = new RegExp(`(?<![\\p{L}\\d])${esc(m)}(?![\\p{L}\\d])`, 'iu');
      if (re.test(t)) {
        const score = (brandHit ? 10 : 0) + m.length;
        if (!best.score || score > best.score) best = { brand, model, score };
      }
    }
  }
  return best.brand ? { brand: best.brand, model: best.model } : {};
}
