// Sous-catégories et caractéristiques des annonces (façon Leboncoin, adapté à la Tunisie).
import { addEnglish } from './labels-en.js';
// Partagé avec le site (/api/meta) : le formulaire « Vendre », les filtres de recherche et la fiche annonce
// sont construits à partir de cette seule liste. Ajouter un champ ici suffit pour qu'il apparaisse partout.
//
// Champ : { id, fr, ar, type: 'select' | 'number' | 'multi' | 'text', options, unit, min, max,
//           filter: visible dans les filtres, card: affiché sur la vignette, required }
const o = (list) => list.map((x) => (Array.isArray(x) ? { id: x[0], fr: x[1], ar: x[2] || x[1] } : { id: String(x), fr: String(x), ar: String(x) }));
const brandOpts = (list) => o([...list.map((b) => [b.toLowerCase().replace(/[^a-z0-9]/g, ''), b, b]), ['other', 'Autre', 'أخرى']]);
const YEAR_NOW = new Date().getFullYear() + 1;

const CAR_BRANDS = ['Peugeot', 'Renault', 'Volkswagen', 'Citroën', 'Kia', 'Hyundai', 'Toyota', 'Fiat', 'Dacia', 'Ford', 'Opel', 'Seat', 'Skoda',
  'Mercedes', 'BMW', 'Audi', 'Nissan', 'Suzuki', 'Mitsubishi', 'Isuzu', 'Chery', 'Geely', 'MG', 'Mazda', 'Honda', 'Chevrolet', 'Jeep', 'Land Rover', 'Porsche', 'Mahindra', 'Haval', 'BYD'];
const MOTO_BRANDS = ['Peugeot', 'Yamaha', 'Honda', 'Suzuki', 'Kawasaki', 'Kymco', 'SYM', 'Piaggio', 'Vespa', 'BMW', 'KTM', 'Forza', 'Zimota', 'Benelli'];
const PHONE_BRANDS = ['Apple', 'Samsung', 'Xiaomi', 'Oppo', 'Huawei', 'Honor', 'Realme', 'Infinix', 'Tecno', 'Vivo', 'Nokia', 'Google', 'OnePlus', 'Itel'];
const PC_BRANDS = ['HP', 'Dell', 'Lenovo', 'Asus', 'Acer', 'Apple', 'MSI', 'Toshiba', 'Samsung', 'Huawei', 'Microsoft'];

const yesNo = () => o([['yes', 'Oui', 'إيه'], ['no', 'Non', 'لا']]);
const COLORS = [['black', 'Noir', 'كحل'], ['white', 'Blanc', 'أبيض'], ['grey', 'Gris', 'رمادي'], ['silver', 'Argent', 'فضي'], ['blue', 'Bleu', 'أزرق'], ['red', 'Rouge', 'أحمر'],
  ['green', 'Vert', 'أخضر'], ['yellow', 'Jaune', 'أصفر'], ['orange', 'Orange', 'برتقالي'], ['pink', 'Rose', 'وردي'], ['purple', 'Violet', 'بنفسجي'], ['beige', 'Beige', 'بيج'],
  ['brown', 'Marron', 'قهوي'], ['gold', 'Doré', 'ذهبي'], ['multi', 'Multicolore', 'ألوان']];
const APPLIANCE_BRANDS = ['Samsung', 'LG', 'Condor', 'Biolux', 'Brandt', 'Beko', 'Bosch', 'Whirlpool', 'Hisense', 'Midea', 'Arçelik', 'Candy', 'Electrolux', 'Sharp', 'Haier', 'Gree', 'TCL', 'Coala', 'Unionaire', 'Moulinex', 'Tefal', 'Philips'];
const TV_BRANDS = ['Samsung', 'LG', 'Sony', 'TCL', 'Hisense', 'Philips', 'Toshiba', 'Telefunken', 'Condor', 'Starsat', 'Echolink', 'JBL', 'Bose', 'Xiaomi'];
const PHOTO_BRANDS = ['Canon', 'Nikon', 'Sony', 'Fujifilm', 'Panasonic', 'Olympus', 'GoPro', 'DJI', 'Leica'];

const F = {
  color: { id: 'color', fr: 'Couleur', ar: 'اللون', type: 'select', filter: true, options: o(COLORS) },
  warranty: { id: 'warranty', fr: 'Sous garantie', ar: 'فيه ضمان', type: 'select', filter: true, options: yesNo() },
  brandCar: { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'select', options: brandOpts(CAR_BRANDS), filter: true, card: true },
  // Filtre texte : on choisit dans la liste des modèles de la marque choisie, ou on tape (recherche « contient »).
  model: { id: 'model', fr: 'Modèle', ar: 'الموديل', type: 'text', filter: true, models: true, placeholder: 'Ex : 208, Clio 4, Golf 7' },
  year: { id: 'year', fr: 'Année', ar: 'السنة', type: 'number', min: 1970, max: YEAR_NOW, filter: true, card: true, presets: [...Array.from({ length: YEAR_NOW - 2009 }, (_, i) => YEAR_NOW - 1 - i), 2005, 2000, 1995, 1990, 1980] },
  km: { id: 'km', fr: 'Kilométrage', ar: 'الكيلومتراج', type: 'number', unit: 'km', min: 0, max: 2_000_000, filter: true, card: true, presets: [10000, 25000, 50000, 75000, 100000, 125000, 150000, 200000, 250000, 300000] },
  fuel: { id: 'fuel', fr: 'Carburant', ar: 'الوقود', type: 'select', filter: true, card: true,
    options: o([['essence', 'Essence', 'بنزين'], ['diesel', 'Diesel', 'مازوط'], ['hybrid', 'Hybride', 'هجين'], ['phev', 'Hybride rechargeable', 'هجين قابل للشحن'], ['electric', 'Électrique', 'كهربائي'], ['gpl', 'GPL', 'غاز']]) },
  gearbox: { id: 'gearbox', fr: 'Boîte de vitesses', ar: 'علبة السرعة', type: 'select', filter: true, card: true,
    options: o([['manual', 'Manuelle', 'يدوية'], ['auto', 'Automatique', 'أوتوماتيك']]) },
  cv: { id: 'cv', fr: 'Puissance fiscale', ar: 'القوة الجبائية', type: 'number', unit: 'CV', min: 1, max: 60, filter: true, presets: [4, 5, 6, 7, 8, 9, 10, 12, 15, 20] },
  body: { id: 'body', fr: 'Type de véhicule', ar: 'نوع السيارة', type: 'select', filter: true,
    options: o([['city', 'Citadine', 'صغيرة'], ['sedan', 'Berline', 'برلين'], ['suv', 'SUV / 4x4', 'SUV / 4x4'], ['break', 'Break', 'بريك'], ['van', 'Monospace', 'مونوسباص'], ['coupe', 'Coupé / Cabriolet', 'كوبيه'], ['pickup', 'Pick-up', 'بيك آب']]) },
  plate: { id: 'plate', fr: 'Immatriculation', ar: 'الترقيم', type: 'select', filter: true,
    options: o([['tu', 'Tunisienne (TU)', 'تونسية (تونس)'], ['rs', 'Régime suspensif (RS)', 'نظام توقيفي (RS)'], ['foreign', 'Étrangère', 'أجنبية']]) },
  firstHand: { id: 'firsthand', fr: 'Première main', ar: 'يد أولى', type: 'select', filter: true, options: yesNo() },
  doors: { id: 'doors', fr: 'Portes', ar: 'عدد الأبواب', type: 'select', filter: true, options: o([['2', '2 / 3 portes', '2 / 3 أبواب'], ['4', '4 / 5 portes', '4 / 5 أبواب']]) },
  seats: { id: 'seats', fr: 'Places', ar: 'عدد البلايص', type: 'select', filter: true, options: o([['2', '2'], ['4', '4'], ['5', '5'], ['7', '7 et plus', '7 وأكثر']]) },
  ram: { id: 'ram', fr: 'Mémoire (RAM)', ar: 'الذاكرة (RAM)', type: 'select', filter: true, card: true, options: o([['2', '2 Go'], ['3', '3 Go'], ['4', '4 Go'], ['6', '6 Go'], ['8', '8 Go'], ['12', '12 Go'], ['16', '16 Go'], ['32', '32 Go'], ['64', '64 Go']]) },
  storage: { id: 'storage', fr: 'Stockage', ar: 'التخزين', type: 'select', filter: true, card: true, options: o([['16', '16 Go'], ['32', '32 Go'], ['64', '64 Go'], ['128', '128 Go'], ['256', '256 Go'], ['512', '512 Go'], ['1000', '1 To'], ['2000', '2 To']]) },
  screen: { id: 'screen', fr: 'Taille d\'écran', ar: 'حجم الشاشة', type: 'number', unit: '"', min: 1, max: 120, filter: true, presets: [6, 10, 13, 14, 15, 17, 24, 27, 32, 43, 50, 55, 65, 75] },
};

export const SUBCATEGORIES = {
  vehicles: [
    { id: 'cars', fr: 'Voitures', ar: 'سيارات', fields: [F.brandCar, F.model, { id: 'version', fr: 'Motorisation / version', ar: 'الموتور / النسخة', type: 'text', placeholder: 'Ex : 1.6 HDi 92 ch' }, F.year, F.km, F.fuel, F.gearbox, F.cv, F.body, F.plate, F.firstHand, { ...F.color, card: false }, F.doors, F.seats] },
    { id: 'motos', fr: 'Motos & scooters', ar: 'موتورات وسكوترات', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['scooter', 'Scooter', 'سكوتر'], ['moto', 'Moto', 'موتور'], ['cyclo', 'Cyclomoteur (103…)', 'موبيلات'], ['quad', 'Quad', 'كواد']]) },
      { ...F.brandCar, options: brandOpts(MOTO_BRANDS) }, F.year, F.km,
      { id: 'cc', fr: 'Cylindrée', ar: 'السيلندري', type: 'number', unit: 'cm³', min: 25, max: 2500, filter: true, card: true, presets: [50, 110, 125, 150, 250, 400, 600, 750, 1000] },
      { ...F.gearbox, card: false }] },
    { id: 'trucks', fr: 'Camions & utilitaires', ar: 'شاحنات وأوتيليتار', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['van', 'Fourgon / camionnette', 'فورقون'], ['pickup', 'Pick-up', 'بيك آب'], ['truck', 'Camion', 'كميون'], ['bus', 'Bus / minibus', 'كار / لواج'], ['tractor', 'Tracteur / engin agricole', 'تراكتور'], ['machine', 'Engin de chantier', 'آلة أشغال']]) },
      F.brandCar, F.year, F.km, F.fuel, { ...F.gearbox, card: false },
      { id: 'payload', fr: 'Charge utile', ar: 'الحمولة', type: 'number', unit: 't', min: 0.1, max: 60, filter: true, presets: [0.5, 1, 1.5, 2, 3.5, 5, 10, 20] }] },
    { id: 'parts', fr: 'Pièces & accessoires', ar: 'قطع غيار وأكسسوارات', fields: [
      { id: 'forvehicle', fr: 'Pour', ar: 'لـ', type: 'select', filter: true, options: o([['car', 'Voiture', 'كرهبة'], ['moto', 'Moto / scooter', 'موتور / سكوتر'], ['truck', 'Camion / utilitaire', 'كميون / أوتيليتار']]) },
      { id: 'type', fr: 'Type de pièce', ar: 'نوع القطعة', type: 'select', filter: true, card: true, options: o([['engine', 'Moteur & mécanique', 'موتور وميكانيك'], ['gearbox', 'Boîte & embrayage', 'بواط وأمبرياج'],
        ['brakes', 'Freinage', 'فرانات'], ['suspension', 'Suspension & direction', 'أمورتيسور وديركسيون'], ['electric', 'Électricité & batterie', 'تريسيتي وباتري'], ['lights', 'Phares & éclairage', 'فنارات وضو'],
        ['body', 'Carrosserie', 'كاروسري'], ['glass', 'Vitres & rétroviseurs', 'بلار وريتروفيزور'], ['tyres', 'Pneus', 'عجلات'], ['rims', 'Jantes', 'جانطات'], ['interior', 'Intérieur & sièges', 'داخلية وكراسي'],
        ['audio', 'Audio & GPS', 'راديو وجي بي اس'], ['service', 'Entretien (filtres, huile)', 'فيدونج (فيلتر، زيت)'], ['ac', 'Climatisation', 'كليماتيزور'], ['exhaust', 'Échappement', 'شكمون'], ['other', 'Autre', 'أخرى']]) },
      { id: 'forbrand', fr: 'Marque du véhicule', ar: 'ماركة الكرهبة', type: 'select', filter: true, card: true, options: brandOpts([...new Set([...CAR_BRANDS, ...MOTO_BRANDS])]) },
      { id: 'formodel', fr: 'Modèle du véhicule', ar: 'موديل الكرهبة', type: 'text', filter: true, models: 'forbrand', placeholder: 'Ex : 208, Clio 4, Golf 7' },
      { id: 'foryear', fr: 'Année du véhicule', ar: 'سنة الكرهبة', type: 'number', min: 1970, max: YEAR_NOW, filter: true, presets: F.year.presets },
      { id: 'ref', fr: 'Référence OEM', ar: 'المرجع (OEM)', type: 'text', filter: true, compact: true, placeholder: 'Ex : 9678209380' },
      { id: 'origin', fr: 'Origine', ar: 'الأصل', type: 'select', filter: true, options: o([['oem', 'Pièce d\'origine', 'أصلية'], ['aftermarket', 'Adaptable', 'أدابتابل']]) }] },
    { id: 'boats', fr: 'Bateaux & jet-skis', ar: 'فلايك وجات سكي', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['flouka', 'Barque / flouka', 'فلوكة'], ['motor', 'Bateau à moteur', 'بابور بموتور'], ['sail', 'Voilier', 'مركب شراعي'], ['jetski', 'Jet-ski', 'جات سكي'], ['rib', 'Pneumatique / zodiac', 'زودياك'], ['engine', 'Moteur & équipement', 'موتور ومعدات']]) },
      F.year,
      { id: 'length', fr: 'Longueur', ar: 'الطول', type: 'number', unit: 'm', min: 1, max: 60, filter: true, card: true, presets: [3, 4, 5, 6, 7, 8, 10, 12, 15] },
      { id: 'hp', fr: 'Puissance moteur', ar: 'قوة الموتور', type: 'number', unit: 'CV', min: 1, max: 2000, filter: true, presets: [5, 15, 25, 40, 60, 90, 115, 150, 200, 300] }] },
  ],
  realestate: [
    ...[['apartments', 'Appartements', 'شقق'], ['houses', 'Maisons & villas', 'ديار وفيلات']].map(([id, fr, ar]) => ({ id, fr, ar, fields: [
      { id: 'deal', fr: 'Vente ou location', ar: 'بيع ولا كراء', type: 'select', filter: true, card: true, required: true, options: o([['sale', 'À vendre', 'للبيع'], ['rent', 'À louer', 'للكراء'], ['holiday', 'Location vacances', 'كراء صيفي']]) },
      { id: 'rooms', fr: 'Pièces', ar: 'عدد البيوت', type: 'select', filter: true, card: true, options: o([['0', 'S+0 (studio)', 'S+0'], ['1', 'S+1'], ['2', 'S+2'], ['3', 'S+3'], ['4', 'S+4'], ['5', 'S+5 et plus', 'S+5 وأكثر']]) },
      { id: 'surface', fr: 'Surface', ar: 'المساحة', type: 'number', unit: 'm²', min: 5, max: 100000, filter: true, card: true, presets: [30, 50, 70, 90, 110, 130, 150, 200, 250, 300, 400, 500] },
      ...(id === 'apartments' ? [{ id: 'floor', fr: 'Étage', ar: 'الطابق', type: 'number', min: 0, max: 60, filter: true, presets: [0, 1, 2, 3, 4, 5, 8, 10] }]
        : [{ id: 'land', fr: 'Surface du terrain', ar: 'مساحة الأرض', type: 'number', unit: 'm²', min: 10, max: 1_000_000, filter: true, presets: [100, 200, 300, 500, 1000, 2000, 5000] }]),
      { id: 'furnished', fr: 'Meublé', ar: 'مفروش', type: 'select', filter: true, options: yesNo() },
      { id: 'baths', fr: 'Salles de bain', ar: 'بيوت بانو', type: 'select', filter: true, options: o([['1', '1'], ['2', '2'], ['3', '3 et plus', '3 وأكثر']]) },
      { id: 'state', fr: 'État du bien', ar: 'حالة العقار', type: 'select', filter: true, options: o([['new', 'Neuf', 'جديد'], ['good', 'Bon état', 'حالة باهية'], ['renovate', 'À rénover', 'يحب ترميم']]) },
      { id: 'features', fr: 'Équipements', ar: 'التجهيزات', type: 'multi', filter: true, options: o([['parking', 'Parking / garage', 'باركينغ'], ['elevator', 'Ascenseur', 'أسانسور'], ['garden', 'Jardin', 'جنينة'], ['pool', 'Piscine', 'بيسين'], ['ac', 'Climatisation', 'كليماتيزور'], ['heating', 'Chauffage central', 'شوفاج'], ['sea', 'Vue mer', 'على البحر'], ['terrace', 'Terrasse', 'ستاح']]) },
    ] })),
    { id: 'land', fr: 'Terrains & fermes', ar: 'أراضي وسواني', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['building', 'Terrain constructible', 'أرض صالحة للبناء'], ['farm', 'Terrain agricole / ferme', 'أرض فلاحية / سانية'], ['industrial', 'Terrain industriel', 'أرض صناعية']]) },
      { id: 'surface', fr: 'Surface', ar: 'المساحة', type: 'number', unit: 'm²', min: 10, max: 10_000_000, filter: true, card: true, presets: [100, 200, 300, 500, 1000, 2000, 5000, 10000, 50000, 100000] },
      { id: 'title', fr: 'Titre foncier', ar: 'الرسم العقاري', type: 'select', filter: true, card: true, options: o([['blue', 'Titre bleu (immatriculé)', 'رسم عقاري (تيتر أزرق)'], ['arabic', 'Acte arabe / contrat', 'عقد عربي'], ['none', 'Sans titre', 'بلا رسم']]) },
      { id: 'water', fr: 'Accès à l\'eau', ar: 'فيها ماء', type: 'select', filter: true, options: yesNo() },
      { id: 'power', fr: 'Électricité', ar: 'فيها ضو', type: 'select', filter: true, options: yesNo() }] },
    { id: 'commercial', fr: 'Locaux & bureaux', ar: 'محلات ومكاتب', fields: [
      { id: 'deal', fr: 'Vente ou location', ar: 'بيع ولا كراء', type: 'select', filter: true, card: true, options: o([['sale', 'À vendre', 'للبيع'], ['rent', 'À louer', 'للكراء']]) },
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['shop', 'Local commercial', 'محل تجاري'], ['office', 'Bureau', 'مكتب'], ['warehouse', 'Dépôt / entrepôt', 'مخزن'], ['factory', 'Usine', 'معمل']]) },
      { id: 'surface', fr: 'Surface', ar: 'المساحة', type: 'number', unit: 'm²', min: 5, max: 100000, filter: true, card: true }] },
    { id: 'rooms', fr: 'Colocation & chambres', ar: 'بيوت وكولوكاسيون', fields: [
      { id: 'furnished', fr: 'Meublé', ar: 'مفروش', type: 'select', filter: true, options: yesNo() },
      { id: 'for', fr: 'Pour', ar: 'لـ', type: 'select', filter: true, card: true, options: o([['students', 'Étudiants', 'طلبة'], ['girls', 'Filles', 'بنات'], ['boys', 'Garçons', 'أولاد'], ['all', 'Tout le monde', 'الكل']]) }] },
  ],
  phones: [
    { id: 'smartphones', fr: 'Téléphones', ar: 'تليفونات', fields: [
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'select', options: brandOpts(PHONE_BRANDS), filter: true, card: true },
      { ...F.model, placeholder: 'Ex : iPhone 13, Galaxy A54' }, F.storage, { ...F.ram, card: false }, F.color,
      { id: 'battery', fr: 'Santé batterie', ar: 'حالة البطارية', type: 'number', unit: '%', min: 1, max: 100, filter: true, presets: [70, 80, 85, 90, 95, 100] }, F.warranty] },
    { id: 'computers', fr: 'Ordinateurs', ar: 'حواسيب', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['laptop', 'Portable', 'لابتوب'], ['desktop', 'PC de bureau', 'بيسي مكتب'], ['gamer', 'PC gamer', 'بيسي قايمر'], ['allinone', 'Tout-en-un', 'الكل في واحد']]) },
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'select', options: brandOpts(PC_BRANDS), filter: true, card: true },
      { ...F.model, placeholder: 'Ex : ThinkPad T480, MacBook Air' },
      { id: 'cpu', fr: 'Processeur', ar: 'المعالج', type: 'select', filter: true, card: true, options: o([['i3', 'Intel Core i3'], ['i5', 'Intel Core i5'], ['i7', 'Intel Core i7'], ['i9', 'Intel Core i9'], ['ultra', 'Intel Core Ultra'], ['celeron', 'Celeron / Pentium'], ['r3', 'AMD Ryzen 3'], ['r5', 'AMD Ryzen 5'], ['r7', 'AMD Ryzen 7'], ['r9', 'AMD Ryzen 9'], ['m1', 'Apple M1'], ['m2', 'Apple M2'], ['m3', 'Apple M3 / M4'], ['other', 'Autre', 'أخرى']]) },
      { ...F.ram, card: true }, F.storage,
      { id: 'disk', fr: 'Type de disque', ar: 'نوع الديسك', type: 'select', filter: true, options: o([['ssd', 'SSD'], ['hdd', 'HDD'], ['both', 'SSD + HDD']]) },
      { id: 'gpu', fr: 'Carte graphique', ar: 'كارت قرافيك', type: 'text', placeholder: 'Ex : RTX 3060, intégrée' }, { ...F.screen, unit: '"' }] },
    { id: 'tablets', fr: 'Tablettes', ar: 'تابليت', fields: [{ id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'select', options: brandOpts(PHONE_BRANDS), filter: true, card: true }, F.storage,
      { id: 'sim', fr: 'Puce SIM (4G)', ar: 'بشيب (4G)', type: 'select', filter: true, options: yesNo() }, F.screen] },
    { id: 'tv', fr: 'TV, son & vidéo', ar: 'تلفزة وصوت', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['tv', 'Télévision', 'تلفزة'], ['soundbar', 'Barre de son / home cinéma', 'ساوند بار'], ['speaker', 'Enceinte / casque', 'بافل / كاسك'], ['receiver', 'Récepteur / démo', 'ديمو'], ['projector', 'Projecteur', 'بروجكتور']]) },
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'select', filter: true, card: true, options: brandOpts(TV_BRANDS) }, F.screen,
      { id: 'resolution', fr: 'Résolution', ar: 'الدقة', type: 'select', filter: true, options: o([['hd', 'HD'], ['fhd', 'Full HD'], ['4k', '4K UHD'], ['8k', '8K']]) },
      { id: 'smart', fr: 'Smart TV', ar: 'سمارت', type: 'select', filter: true, options: yesNo() }] },
    { id: 'consoles', fr: 'Consoles & jeux vidéo', ar: 'كونسول وألعاب فيديو', fields: [
      { id: 'platform', fr: 'Plateforme', ar: 'المنصة', type: 'select', filter: true, card: true, options: o([['ps5', 'PlayStation 5'], ['ps4', 'PlayStation 4'], ['xboxs', 'Xbox Series'], ['xboxone', 'Xbox One'], ['switch', 'Nintendo Switch'], ['pc', 'PC'], ['other', 'Autre', 'أخرى']]) },
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['console', 'Console', 'كونسول'], ['game', 'Jeu', 'لعبة'], ['accessory', 'Manette / accessoire', 'مانات / أكسسوار']]) }] },
    { id: 'photo', fr: 'Photo & caméras', ar: 'كاميرات وتصوير', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['reflex', 'Reflex', 'ريفلاكس'], ['mirrorless', 'Hybride', 'هيبريد'], ['compact', 'Compact', 'كومباكت'], ['lens', 'Objectif', 'أوبجكتيف'], ['drone', 'Drone', 'درون'], ['action', 'Caméra / GoPro', 'كاميرا / غوبرو'], ['accessory', 'Accessoire', 'أكسسوار']]) },
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'select', filter: true, card: true, options: brandOpts(PHOTO_BRANDS) }] },
    { id: 'accessories', fr: 'Accessoires & pièces', ar: 'أكسسوارات وقطع', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['charger', 'Chargeur / câble', 'شارجور'], ['audio', 'Écouteurs / casque', 'كيتمان / كاسك'], ['case', 'Coque / protection', 'كوك'], ['watch', 'Montre connectée', 'ساعة ذكية'], ['parts', 'Pièces / écrans', 'قطع / شاشات'], ['network', 'Réseau (modem, routeur)', 'مودام'], ['printer', 'Imprimante', 'طابعة'], ['other', 'Autre', 'أخرى']]) }] },
  ],
  home: [
    { id: 'appliances', fr: 'Électroménager', ar: 'كهرومنزلي', fields: [
      { id: 'type', fr: 'Appareil', ar: 'الجهاز', type: 'select', filter: true, card: true, options: o([['fridge', 'Réfrigérateur / congélateur', 'ثلاجة / كونجيلاتور'], ['washer', 'Machine à laver', 'ماكينة صابون'], ['dishwasher', 'Lave-vaisselle', 'ماكينة ماعون'], ['oven', 'Cuisinière / four', 'كوجينة / فور'], ['microwave', 'Micro-ondes', 'ميكرو أوند'], ['ac', 'Climatiseur', 'كليماتيزور'], ['heater', 'Chauffage / chauffe-eau', 'شوفاج / شوفو'], ['vacuum', 'Aspirateur', 'أسبيراتور'], ['small', 'Petit électroménager', 'كهرومنزلي صغير']]) },
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'select', filter: true, card: true, options: brandOpts(APPLIANCE_BRANDS) }, F.warranty] },
    { id: 'furniture', fr: 'Meubles', ar: 'أثاث', fields: [
      { id: 'type', fr: 'Meuble', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['salon', 'Salon / canapé', 'صالون'], ['bedroom', 'Chambre à coucher', 'بيت نوم'], ['dining', 'Salle à manger', 'سالة ماكلة'], ['wardrobe', 'Armoire / rangement', 'خزانة'], ['table', 'Table & chaises', 'طاولة وكراسي'], ['bed', 'Lit & matelas', 'فرش وماطلة'], ['kids', 'Chambre enfant', 'بيت صغار'], ['office', 'Bureau', 'بيرو'], ['other', 'Autre', 'أخرى']]) },
      { id: 'material', fr: 'Matière', ar: 'المادة', type: 'select', filter: true, card: true, options: o([['wood', 'Bois massif', 'عود'], ['mdf', 'MDF / aggloméré', 'MDF'], ['metal', 'Métal', 'حديد'], ['glass', 'Verre', 'بلار'], ['fabric', 'Tissu', 'قماش'], ['leather', 'Cuir / simili', 'جلد'], ['rattan', 'Rotin / osier', 'سمار'], ['plastic', 'Plastique', 'بلاستيك']]) },
      F.color] },
    { id: 'decoration', fr: 'Décoration & linge', ar: 'ديكور', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['rug', 'Tapis & mergoum', 'زربية ومرقوم'], ['curtains', 'Rideaux', 'ستاير'], ['lights', 'Luminaires & lustres', 'تريات وضو'], ['linen', 'Linge de maison', 'فرش وكاتالوغ'], ['frames', 'Cadres & miroirs', 'كادرات ومرايات'], ['craft', 'Artisanat', 'صناعة تقليدية'], ['other', 'Autre', 'أخرى']]) }] },
    { id: 'kitchen', fr: 'Cuisine & vaisselle', ar: 'ماعون', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['dishes', 'Vaisselle', 'ماعون'], ['utensils', 'Ustensiles & casseroles', 'طناجر وأدوات'], ['appliance', 'Petit appareil (robot, mixeur…)', 'روبو، ميكسور…'], ['pottery', 'Poterie (Nabeul…)', 'فخار (نابل…)'], ['other', 'Autre', 'أخرى']]) }] },
    { id: 'garden', fr: 'Jardin & bricolage', ar: 'جنينة وبريكولاج', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['powertools', 'Outillage électrique', 'آلات كهربائية'], ['handtools', 'Outillage à main', 'آلات يدوية'], ['garden', 'Jardin & plantes', 'جنينة ونبات'], ['materials', 'Matériaux de construction', 'مواد بناء'], ['plumbing', 'Sanitaire & plomberie', 'سانيتار وبلومبري'], ['other', 'Autre', 'أخرى']]) }] },
  ],
  fashion: [
    ...[['women', 'Vêtements femme', 'لبسة نساء'], ['men', 'Vêtements homme', 'لبسة رجال'], ['kids', 'Enfants & bébés', 'صغار وبيبيات']].map(([id, fr, ar]) => ({ id, fr, ar, fields: [
      ...(id === 'kids' ? [{ id: 'gender', fr: 'Fille ou garçon', ar: 'بنت ولا ولد', type: 'select', filter: true, card: true, options: o([['girl', 'Fille', 'بنت'], ['boy', 'Garçon', 'ولد'], ['unisex', 'Mixte', 'الزوز']]) }] : []),
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([
        ...(id === 'women' ? [['dress', 'Robe & jupe', 'روبة وجيب']] : id === 'men' ? [['suit', 'Costume', 'كستيم']] : [['bodysuit', 'Body & pyjama bébé', 'بودي وبيجامة']]),
        ['jeans', 'Jean & pantalon', 'سروال وجين'], ['top', 'Haut, t-shirt & chemise', 'مريول وقميجة'], ['knit', 'Pull & gilet', 'تريكو'], ['coat', 'Veste & manteau', 'جاكيطة وبالطو'],
        ['sport', 'Sport', 'سبور'], ['night', 'Nuit & intérieur', 'بيجامة'], ...(id === 'women' ? [['hijab', 'Hijab & foulard', 'حجاب وفولار']] : []), ['other', 'Autre', 'أخرى']]) },
      { id: 'size', fr: 'Taille', ar: 'القيس', type: 'select', filter: true, card: true, options: o(id === 'kids' ? ['0-3 mois', '3-12 mois', '1-2 ans', '3-4 ans', '5-6 ans', '7-8 ans', '9-10 ans', '11-12 ans', '13-14 ans'] : ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']) },
      F.color,
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'text', filter: true }] })),
    { id: 'shoes', fr: 'Chaussures', ar: 'سبابط', fields: [
      { id: 'size', fr: 'Pointure', ar: 'القيس', type: 'number', min: 15, max: 50, filter: true, card: true, presets: [20, 25, 30, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46] },
      { id: 'for', fr: 'Pour', ar: 'لـ', type: 'select', filter: true, options: o([['women', 'Femme', 'نساء'], ['men', 'Homme', 'رجال'], ['kids', 'Enfant', 'صغار']]) },
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['sneakers', 'Baskets', 'سبادري'], ['city', 'Ville', 'صباط كلاسيك'], ['sandals', 'Sandales & claquettes', 'صندالة وشلاكة'], ['boots', 'Bottes & bottines', 'بوط'], ['heels', 'Talons', 'كعب'], ['other', 'Autre', 'أخرى']]) },
      F.color,
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'text', filter: true, placeholder: 'Ex : Nike, Adidas' }] },
    { id: 'traditional', fr: 'Tenues traditionnelles', ar: 'لبسة تقليدية', fields: [
      { id: 'type', fr: 'Tenue', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['jebba', 'Jebba', 'جبة'], ['kachabia', 'Kachabia / burnous', 'كشابية / برنوس'], ['keswa', 'Keswa / tenue de mariée', 'كسوة'], ['sefsari', 'Sefsari', 'سفساري'], ['chechia', 'Chéchia', 'شاشية'], ['other', 'Autre', 'أخرى']]) },
      { id: 'for', fr: 'Pour', ar: 'لـ', type: 'select', filter: true, card: true, options: o([['women', 'Femme', 'نساء'], ['men', 'Homme', 'رجال'], ['kids', 'Enfant', 'صغار']]) },
      { id: 'size', fr: 'Taille', ar: 'القيس', type: 'select', filter: true, options: o(['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', ['kids', 'Enfant', 'صغار']]) }] },
    { id: 'watches', fr: 'Montres & bijoux', ar: 'مونطرات وذهب', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['watch', 'Montre', 'مونطرة'], ['ring', 'Bague', 'خاتم'], ['necklace', 'Collier & chaîne', 'سلسلة'], ['bracelet', 'Bracelet', 'سوار'], ['earrings', 'Boucles d\'oreilles', 'منقوشة'], ['set', 'Parure', 'طقم'], ['other', 'Autre', 'أخرى']]) },
      { id: 'material', fr: 'Matière', ar: 'المادة', type: 'select', filter: true, card: true, options: o([['gold18', 'Or 18 carats', 'ذهب 18'], ['gold', 'Autre or', 'ذهب آخر'], ['silver', 'Argent', 'فضة'], ['plated', 'Plaqué / fantaisie', 'بلاكي'], ['steel', 'Acier', 'ستانلس'], ['other', 'Autre', 'أخرى']]) },
      { id: 'for', fr: 'Pour', ar: 'لـ', type: 'select', filter: true, options: o([['women', 'Femme', 'نساء'], ['men', 'Homme', 'رجال'], ['kids', 'Enfant', 'صغار']]) },
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'text', filter: true, placeholder: 'Ex : Casio, Rolex' }] },
    { id: 'bags', fr: 'Sacs & accessoires', ar: 'صاكات وأكسسوارات', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['handbag', 'Sac à main', 'صاك'], ['backpack', 'Sac à dos', 'كرطابة'], ['luggage', 'Valise', 'فاليجة'], ['wallet', 'Portefeuille', 'بزطام'], ['belt', 'Ceinture', 'سمطة'], ['glasses', 'Lunettes', 'مناظر'], ['other', 'Autre', 'أخرى']]) },
      F.color, { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'text', filter: true }] },
    { id: 'beauty', fr: 'Beauté & parfums', ar: 'تجميل وعطور', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['perfume', 'Parfum', 'عطر'], ['makeup', 'Maquillage', 'ماكياج'], ['skincare', 'Soins visage & corps', 'كريمات'], ['hair', 'Cheveux', 'شعر'], ['devices', 'Appareils (lisseur, épilateur…)', 'آلات (بلوار، إبيلاتور…)'], ['other', 'Autre', 'أخرى']]) },
      { id: 'for', fr: 'Pour', ar: 'لـ', type: 'select', filter: true, options: o([['women', 'Femme', 'نساء'], ['men', 'Homme', 'رجال'], ['all', 'Mixte', 'الزوز']]) }] },
  ],
  jobs: [
    { id: 'offers', fr: 'Offres d\'emploi', ar: 'عروض شغل', fields: [
      { id: 'contract', fr: 'Contrat', ar: 'نوع العقد', type: 'select', filter: true, card: true, options: o([['cdi', 'CDI'], ['cdd', 'CDD'], ['sivp', 'SIVP / Karama', 'SIVP / كرامة'], ['intern', 'Stage', 'تربص'], ['parttime', 'Temps partiel', 'نص وقت'], ['freelance', 'Freelance', 'فريلانس'], ['seasonal', 'Saisonnier', 'موسمي']]) },
      { id: 'sector', fr: 'Secteur', ar: 'القطاع', type: 'select', filter: true, card: true, options: o([['commerce', 'Commerce / vente', 'تجارة'], ['hotel', 'Hôtellerie / restauration', 'نزل ومطاعم'], ['it', 'Informatique', 'إعلامية'], ['callcenter', 'Centre d\'appels', 'كول سنتر'], ['industry', 'Industrie / usine', 'صناعة'], ['building', 'BTP / chantier', 'بناء'], ['health', 'Santé', 'صحة'], ['education', 'Enseignement', 'تعليم'], ['transport', 'Transport / livraison', 'نقل'], ['admin', 'Administration / compta', 'إدارة'], ['other', 'Autre', 'أخرى']]) },
      { id: 'time', fr: 'Temps de travail', ar: 'الوقت', type: 'select', filter: true, card: true, options: o([['full', 'Temps plein', 'وقت كامل'], ['part', 'Temps partiel', 'نص وقت']]) },
      { id: 'experience', fr: 'Expérience', ar: 'الخبرة', type: 'select', filter: true, options: o([['none', 'Débutant accepté', 'بلا خبرة'], ['1', '1 à 3 ans', 'من 1 لـ 3 سنين'], ['3', '3 à 5 ans', 'من 3 لـ 5 سنين'], ['5', '5 ans et plus', '5 سنين وأكثر']]) },
      { id: 'education', fr: 'Niveau d\'études', ar: 'المستوى الدراسي', type: 'select', filter: true, options: o([['none', 'Sans diplôme', 'بلا شهادة'], ['bac', 'Bac', 'باك'], ['bac3', 'Bac+2 / Bac+3', 'باك+2 / باك+3'], ['bac5', 'Bac+5 et plus', 'باك+5 وأكثر']]) },
      { id: 'remote', fr: 'Télétravail', ar: 'خدمة عن بعد', type: 'select', filter: true, options: o([['no', 'Sur place', 'في البلاصة'], ['hybrid', 'Hybride', 'شوية وشوية'], ['full', '100 % à distance', 'عن بعد كامل']]) },
      { id: 'salary', fr: 'Salaire', ar: 'الشهرية', type: 'number', unit: 'DT/mois', min: 100, max: 100000, filter: true, card: true, presets: [500, 800, 1000, 1200, 1500, 2000, 3000, 4000, 5000] }] },
    { id: 'services', fr: 'Services & artisans', ar: 'خدمات وصنايعية', fields: [
      { id: 'type', fr: 'Service', ar: 'الخدمة', type: 'select', filter: true, card: true, options: o([['plumber', 'Plomberie', 'بلومبي'], ['electrician', 'Électricité', 'تريسيان'], ['painter', 'Peinture', 'دهان'], ['carpenter', 'Menuiserie', 'نجار'], ['mason', 'Maçonnerie', 'بناي'], ['ac', 'Climatisation / froid', 'كليماتيزور'], ['repair', 'Réparation électroménager / téléphone', 'تصليح'], ['cleaning', 'Ménage', 'تنظيف'], ['garden', 'Jardinage', 'جنان'], ['mechanic', 'Mécanique auto', 'ميكانيك'], ['other', 'Autre', 'أخرى']]) },
      { id: 'allweek', fr: 'Disponible 7j/7', ar: 'متوفر 7/7', type: 'select', filter: true, options: yesNo() },
      { id: 'quote', fr: 'Devis gratuit', ar: 'دوفي بلاش', type: 'select', filter: true, options: yesNo() }] },
    { id: 'lessons', fr: 'Cours particuliers', ar: 'دروس خصوصية', fields: [
      { id: 'subject', fr: 'Matière', ar: 'المادة', type: 'select', filter: true, card: true, options: o([['math', 'Maths', 'رياضيات'], ['physics', 'Physique', 'فيزياء'], ['sciences', 'Sciences', 'علوم'], ['french', 'Français', 'فرنسية'], ['english', 'Anglais', 'إنقليزية'], ['arabic', 'Arabe', 'عربية'], ['info', 'Informatique', 'إعلامية'], ['music', 'Musique', 'موسيقى'], ['quran', 'Coran', 'قرآن'], ['other', 'Autre', 'أخرى']]) },
      { id: 'level', fr: 'Niveau', ar: 'المستوى', type: 'select', filter: true, card: true, options: o([['primary', 'Primaire', 'ابتدائي'], ['college', 'Collège', 'إعدادي'], ['lycee', 'Lycée', 'ثانوي'], ['bac', 'Bac', 'باك'], ['uni', 'Université', 'جامعة'], ['adult', 'Adultes', 'كبار']]) },
      { id: 'format', fr: 'Format', ar: 'كيفاش', type: 'select', filter: true, options: o([['home', 'À domicile', 'في الدار'], ['online', 'En ligne', 'أونلاين'], ['group', 'En groupe', 'في مجموعة']]) }] },
    { id: 'moving', fr: 'Déménagement & transport', ar: 'نقل وتبديل دار', fields: [
      { id: 'type', fr: 'Service', ar: 'الخدمة', type: 'select', filter: true, card: true, options: o([['moving', 'Déménagement', 'تبديل دار'], ['goods', 'Transport de marchandises', 'نقل سلع'], ['truck', 'Camion avec chauffeur', 'كميون بالشوفور'], ['people', 'Transport de personnes', 'نقل أشخاص']]) }] },
    { id: 'events', fr: 'Fêtes & événements', ar: 'أفراح ومناسبات', fields: [
      { id: 'type', fr: 'Prestation', ar: 'الخدمة', type: 'select', filter: true, card: true, options: o([['catering', 'Traiteur', 'تريتور'], ['photo', 'Photographe / vidéo', 'مصور'], ['music', 'DJ / troupe', 'دي جي / فرقة'], ['hall', 'Salle des fêtes', 'قاعة أفراح'], ['decor', 'Décoration', 'ديكور'], ['hairdresser', 'Coiffure / maquillage', 'حجامة / ماكياج'], ['other', 'Autre', 'أخرى']]) }] },
  ],
  leisure: [
    { id: 'bikes', fr: 'Vélos & trottinettes', ar: 'بسكلاتات وتروتينات', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['road', 'Vélo de route', 'بسكلات طريق'], ['vtt', 'VTT', 'VTT'], ['kids', 'Vélo enfant', 'بسكلات صغار'], ['electric', 'Vélo électrique', 'بسكلات كهربائية'], ['scooter', 'Trottinette', 'تروتينات']]) },
      { id: 'wheel', fr: 'Taille de roue', ar: 'قيس العجلة', type: 'select', filter: true, card: true, options: o([['12', '12" à 16"'], ['20', '20" à 24"'], ['26', '26"'], ['27', '27,5"'], ['29', '29"'], ['700', '700c (route)']]) }] },
    { id: 'sport', fr: 'Sport & fitness', ar: 'رياضة', fields: [
      { id: 'type', fr: 'Sport', ar: 'الرياضة', type: 'select', filter: true, card: true, options: o([['football', 'Football', 'كورة'], ['fitness', 'Musculation & fitness', 'سبور وماشينات'], ['swim', 'Natation & plage', 'عوم وبحر'], ['racket', 'Tennis & padel', 'تنس وبادل'], ['martial', 'Arts martiaux & boxe', 'فنون قتالية وبوكس'], ['outdoor', 'Randonnée & montagne', 'رندوني'], ['other', 'Autre', 'أخرى']]) }] },
    { id: 'music', fr: 'Instruments de musique', ar: 'آلات موسيقية', fields: [
      { id: 'type', fr: 'Instrument', ar: 'الآلة', type: 'select', filter: true, card: true, options: o([['guitar', 'Guitare', 'قيتارة'], ['keys', 'Piano & clavier', 'بيانو وأورغ'], ['oud', 'Oud', 'عود'], ['darbouka', 'Darbouka & percussions', 'دربوكة وبندير'], ['violin', 'Violon', 'كمنجة'], ['drums', 'Batterie', 'باتري'], ['sound', 'Sono & DJ', 'صونو ودي جي'], ['other', 'Autre', 'أخرى']]) }] },
    { id: 'books', fr: 'Livres & BD', ar: 'كتب', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['school', 'Scolaire (parascolaire)', 'مدرسي'], ['uni', 'Universitaire', 'جامعي'], ['novel', 'Roman', 'رواية'], ['religion', 'Religion', 'دين'], ['kids', 'Enfants', 'صغار'], ['comics', 'BD & mangas', 'BD ومانغا'], ['other', 'Autre', 'أخرى']]) },
      { id: 'language', fr: 'Langue', ar: 'اللغة', type: 'select', filter: true, card: true, options: o([['ar', 'Arabe', 'عربية'], ['fr', 'Français', 'فرنسية'], ['en', 'Anglais', 'إنقليزية'], ['other', 'Autre', 'أخرى']]) }] },
    { id: 'toys', fr: 'Jeux & jouets', ar: 'لعب صغار', fields: [
      { id: 'age', fr: 'Âge', ar: 'العمر', type: 'select', filter: true, card: true, options: o([['0', '0 – 2 ans', '0 – 2 سنين'], ['3', '3 – 5 ans', '3 – 5 سنين'], ['6', '6 – 9 ans', '6 – 9 سنين'], ['10', '10 ans et plus', '10 سنين وأكثر']]) }] },
    { id: 'camping', fr: 'Camping & pêche', ar: 'كمبينغ وحوت', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['tent', 'Tente & couchage', 'تانت'], ['fishing', 'Pêche', 'حوت'], ['diving', 'Plongée', 'غطس'], ['cooler', 'Glacière & matériel', 'فريجيدار ومعدات'], ['hunting', 'Chasse', 'صيد'], ['other', 'Autre', 'أخرى']]) }] },
    { id: 'animals', fr: 'Animaux & accessoires', ar: 'حيوانات وأكسسوارات', fields: [
      { id: 'type', fr: 'Animal', ar: 'الحيوان', type: 'select', filter: true, card: true, options: o([['dog', 'Chien', 'كلب'], ['cat', 'Chat', 'قطوس'], ['bird', 'Oiseau', 'عصفور'], ['fish', 'Poisson', 'حوت'], ['horse', 'Cheval', 'حصان'], ['sheep', 'Mouton / chèvre', 'علوش / معزة'], ['accessory', 'Accessoire', 'أكسسوار'], ['other', 'Autre', 'أخرى']]) },
      { id: 'breed', fr: 'Race', ar: 'السلالة', type: 'text', filter: true, placeholder: 'Ex : Berger allemand, Persan' },
      { id: 'sex', fr: 'Sexe', ar: 'ذكر ولا أنثى', type: 'select', filter: true, card: true, options: o([['m', 'Mâle', 'ذكر'], ['f', 'Femelle', 'أنثى']]) },
      { id: 'age', fr: 'Âge', ar: 'العمر', type: 'select', filter: true, card: true, options: o([['baby', 'Moins de 6 mois', 'أقل من 6 أشهر'], ['young', '6 mois à 2 ans', 'من 6 أشهر لعامين'], ['adult', 'Plus de 2 ans', 'أكثر من عامين']]) },
      { id: 'vaccinated', fr: 'Vacciné', ar: 'ملقح', type: 'select', filter: true, options: yesNo() }] },
  ],
  other: [],
};

// Filtres « essentiels » affichés d'emblée ; les autres sont repliés dans « Plus de critères ».
// Tris supplémentaires proposés selon la sous-catégorie.
const MAIN = {
  cars: ['brand', 'model', 'year', 'km', 'fuel', 'gearbox'], motos: ['type', 'brand', 'cc', 'year'], trucks: ['type', 'brand', 'year', 'km'], parts: ['forvehicle', 'type', 'forbrand', 'formodel'],
  boats: ['type', 'year', 'length'],
  apartments: ['deal', 'rooms', 'surface', 'furnished'], houses: ['deal', 'rooms', 'surface'], land: ['type', 'surface'], commercial: ['deal', 'type', 'surface'], rooms: ['for', 'furnished'],
  smartphones: ['brand', 'model', 'storage'], computers: ['type', 'brand', 'cpu', 'ram'], tablets: ['brand', 'storage', 'sim'], tv: ['type', 'brand', 'screen'], consoles: ['platform', 'type'],
  photo: ['type', 'brand'], accessories: ['type'],
  appliances: ['type', 'brand'], furniture: ['type', 'material'], decoration: ['type'], kitchen: ['type'], garden: ['type'],
  women: ['type', 'size', 'color'], men: ['type', 'size', 'color'], kids: ['gender', 'size', 'type'], shoes: ['size', 'for', 'type'], traditional: ['type', 'for', 'size'],
  watches: ['type', 'material', 'for'], bags: ['type'], beauty: ['type'],
  offers: ['contract', 'sector', 'time', 'experience'], services: ['type'], lessons: ['subject', 'level', 'format'], moving: ['type'], events: ['type'],
  bikes: ['type', 'wheel'], sport: ['type'], music: ['type'], books: ['type', 'language'], toys: ['age'], camping: ['type'], animals: ['type', 'breed', 'sex', 'age'],
};
const SORTS = { cars: ['year_desc', 'km_asc'], motos: ['year_desc', 'km_asc'], trucks: ['year_desc', 'km_asc'], apartments: ['surface_desc'], houses: ['surface_desc'], land: ['surface_desc'], commercial: ['surface_desc'] };
for (const subs of Object.values(SUBCATEGORIES)) for (const s of subs) { s.main = MAIN[s.id] || s.fields.filter((f) => f.filter).slice(0, 3).map((f) => f.id); s.sorts = SORTS[s.id] || []; }
addEnglish(SUBCATEGORIES);

// Tri par caractéristique (« year_desc », « km_asc »…) : seulement les champs numériques de la sous-catégorie.
export function attrSort(cat, sub, sort) {
  const m = /^([a-z]+)_(asc|desc)$/.exec(String(sort || '')); if (!m) return null;
  const f = subList(cat, sub).flatMap((x) => subOf(cat, x).fields).find((x) => x.id === m[1] && x.type === 'number');
  return f ? `(l.attrs->>'${f.id}')::numeric ${m[2] === 'asc' ? 'ASC' : 'DESC'} NULLS LAST, l.bumped_at DESC` : null;
}

export const subOf = (cat, sub) => (SUBCATEGORIES[cat] || []).find((s) => s.id === sub) || null;
// « apartments,houses » : plusieurs sous-catégories (Rjab hésite) → union de leurs champs.
export const subList = (cat, sub) => String(sub || '').split(',').filter((x) => subOf(cat, x)).slice(0, 4);
function fieldsOf(cat, sub) {
  const seen = new Map();
  for (const x of subList(cat, sub)) for (const f of subOf(cat, x).fields) if (!seen.has(f.id)) seen.set(f.id, f);
  return [...seen.values()];
}

// Nettoie les caractéristiques envoyées par le formulaire : seuls les champs connus, valeurs valides.
export function cleanAttrs(cat, sub, input) {
  const s = subOf(cat, sub); if (!s || !input || typeof input !== 'object') return {};
  const out = {};
  for (const f of s.fields) {
    const v = input[f.id];
    if (v == null || v === '') continue;
    if (f.type === 'select') { if (f.options.some((x) => x.id === String(v))) out[f.id] = String(v); }
    else if (f.type === 'multi') { const a = (Array.isArray(v) ? v : [v]).map(String).filter((x) => f.options.some((y) => y.id === x)); if (a.length) out[f.id] = [...new Set(a)]; }
    else if (f.type === 'number') { const n = Number(v); if (Number.isFinite(n) && n >= (f.min ?? 0) && n <= (f.max ?? 1e9)) out[f.id] = Math.round(n * 10) / 10; }
    else if (f.type === 'text') { const t = String(v).trim().slice(0, 60); if (t) out[f.id] = t; }
  }
  return out;
}

const textKey = (f, v) => {
  const t = String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().slice(0, 60);
  return f.compact ? t.replace(/[^a-z0-9]/g, '') : t.replace(/[%_\\]/g, '');
};

// Filtres de recherche : ?sub=cars&fuel=diesel&year_min=2015&km_max=150000&features=pool
// Retourne des morceaux SQL (avec paramètres via add) sur la colonne JSONB l.attrs.
export function attrFilters(cat, sub, query, add) {
  const where = [];
  for (const f of fieldsOf(cat, sub)) {
    if (!f.filter) continue;
    if (f.type === 'select') {
      const vals = String(query[f.id] || '').split(',').filter((v) => f.options.some((x) => x.id === v));
      if (vals.length) where.push(`l.attrs->>'${f.id}' = ANY(${add(vals)})`);
    } else if (f.type === 'multi') {
      for (const v of String(query[f.id] || '').split(',').filter((x) => f.options.some((y) => y.id === x))) where.push(`l.attrs->'${f.id}' ? ${add(v)}`);
    } else if (f.type === 'number') {
      const lo = Number(query[f.id + '_min']), hi = Number(query[f.id + '_max']);
      if (query[f.id + '_min'] && Number.isFinite(lo)) where.push(`(l.attrs->>'${f.id}')::numeric >= ${add(lo)}`);
      if (query[f.id + '_max'] && Number.isFinite(hi)) where.push(`(l.attrs->>'${f.id}')::numeric <= ${add(hi)}`);
    } else if (f.type === 'text') {
      // « contient », sans accents ni majuscules ; la référence OEM ignore aussi espaces, points et tirets.
      const v = textKey(f, query[f.id]);
      if (v) where.push(f.compact ? `regexp_replace(lower(l.attrs->>'${f.id}'), '[^a-z0-9]', '', 'g') LIKE '%' || ${add(v)} || '%'`
        : `unaccent(lower(l.attrs->>'${f.id}')) LIKE '%' || ${add(v)} || '%'`);
    }
  }
  return where;
}

// Paramètres de filtre connus (pour les alertes et les liens de recherche).
export function attrQueryKeys(cat, sub) {
  return fieldsOf(cat, sub).filter((f) => f.filter).flatMap((f) => (f.type === 'number' ? [f.id + '_min', f.id + '_max'] : [f.id]));
}

// Garde seulement les filtres connus d'une requête (pour enregistrer une alerte).
export function pickFilters(cat, sub, query) {
  const out = {};
  for (const k of attrQueryKeys(cat, sub)) if (query[k] != null && query[k] !== '') out[k] = String(query[k]).slice(0, 60);
  return out;
}

// Une annonce correspond-elle aux filtres d'une alerte ? (même logique que attrFilters, côté JS)
export function matchFilters(cat, sub, filters, attrs) {
  for (const f of fieldsOf(cat, sub)) {
    if (!f.filter) continue;
    const a = attrs?.[f.id];
    if (f.type === 'select' && filters[f.id] && !String(filters[f.id]).split(',').includes(String(a))) return false;
    if (f.type === 'multi' && filters[f.id] && !String(filters[f.id]).split(',').every((v) => (a || []).includes(v))) return false;
    if (f.type === 'number') {
      if (filters[f.id + '_min'] && !(Number(a) >= Number(filters[f.id + '_min']))) return false;
      if (filters[f.id + '_max'] && !(Number(a) <= Number(filters[f.id + '_max']))) return false;
    }
    if (f.type === 'text' && textKey(f, filters[f.id]) && !textKey(f, a).includes(textKey(f, filters[f.id]))) return false;
  }
  return true;
}

// Modèles courants en Tunisie, proposés quand on tape le modèle (liste de suggestions, saisie libre possible).
const split = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.split('|')]));
export const MODELS = {
  cars: split({
    peugeot: '208|2008|301|308|3008|508|206|207|307|Partner|Expert|Bipper|Rifter|Boxer', renault: 'Clio|Symbol|Mégane|Captur|Kangoo|Fluence|Talisman|Kadjar|Express|Master|Trafic',
    volkswagen: 'Polo|Golf|Passat|Jetta|Tiguan|T-Roc|Touareg|Caddy|Amarok|Transporter', citroen: 'C3|C4|C-Elysée|C5|Berlingo|Jumpy|Nemo|Saxo|C3 Aircross',
    kia: 'Picanto|Rio|Cerato|Sportage|Sorento|Soul|Seltos|Stonic|K2700', hyundai: 'Grand i10|i10|i20|Accent|Elantra|Tucson|Creta|Santa Fe|H100|Kona',
    toyota: 'Yaris|Corolla|Hilux|RAV4|Land Cruiser|Prado|Auris|C-HR', fiat: 'Punto|Panda|Tipo|Palio|Siena|500|Doblo|Fiorino|Uno|Ducato', dacia: 'Logan|Sandero|Duster|Dokker|Lodgy',
    ford: 'Fiesta|Focus|Fusion|Kuga|EcoSport|Ranger|Transit', opel: 'Corsa|Astra|Insignia|Combo|Mokka|Crossland', seat: 'Ibiza|Leon|Arona|Ateca|Toledo',
    skoda: 'Fabia|Octavia|Superb|Rapid|Kodiaq|Kamiq', mercedes: 'Classe A|Classe C|Classe E|Classe S|CLA|GLA|GLC|Vito|Sprinter', bmw: 'Série 1|Série 3|Série 5|X1|X3|X5',
    audi: 'A3|A4|A6|Q2|Q3|Q5|Q7', nissan: 'Micra|Sunny|Qashqai|Juke|X-Trail|Navara', suzuki: 'Swift|Celerio|Alto|Dzire|Vitara|Jimny|S-Presso',
    mitsubishi: 'L200|Pajero|ASX|Lancer|Space Star|Attrage', isuzu: 'D-Max|NPR|NKR', chery: 'Tiggo 2|Tiggo 4|Tiggo 7|Tiggo 8|Arrizo 5', geely: 'Coolray|Emgrand|GX3|Okavango',
    mg: 'MG3|MG5|ZS|HS|RX5', mazda: '2|3|6|CX-3|CX-5|BT-50', honda: 'Civic|Jazz|City|CR-V|HR-V', chevrolet: 'Spark|Aveo|Cruze|Captiva|Optra|Sail',
    mahindra: 'Scorpio|Pik-up|XUV500|KUV100', haval: 'Jolion|H6|H2', byd: 'Atto 3|Dolphin|Seal|F3', jeep: 'Renegade|Compass|Wrangler|Grand Cherokee', landrover: 'Range Rover|Evoque|Discovery|Defender',
  }),
  smartphones: split({
    apple: 'iPhone 16 Pro Max|iPhone 16 Pro|iPhone 16|iPhone 15 Pro Max|iPhone 15 Pro|iPhone 15|iPhone 14 Pro Max|iPhone 14 Pro|iPhone 14|iPhone 13 Pro Max|iPhone 13 Pro|iPhone 13|iPhone 12 Pro|iPhone 12|iPhone 11 Pro|iPhone 11|iPhone XR|iPhone SE',
    samsung: 'Galaxy S24 Ultra|Galaxy S24|Galaxy S23 Ultra|Galaxy S23|Galaxy S22|Galaxy A55|Galaxy A54|Galaxy A35|Galaxy A34|Galaxy A25|Galaxy A15|Galaxy A05|Galaxy Z Flip|Galaxy Z Fold|Galaxy Note 20',
    xiaomi: 'Redmi Note 13 Pro|Redmi Note 13|Redmi Note 12|Redmi 13C|Redmi 12|Redmi A3|Poco X6|Poco F5|Xiaomi 14|Xiaomi 13T', oppo: 'Reno 11|Reno 10|A98|A78|A58|A38|A18',
    huawei: 'P30|P40|P60|Nova 11|Nova 10|Y9', honor: 'Magic 6|90|X9b|X8b|X7b|X6', realme: '12 Pro|11|C67|C55|C53|C51', infinix: 'Zero 30|Note 40|Note 30|Hot 40|Hot 30|Smart 8',
    tecno: 'Camon 30|Camon 20|Spark 20|Spark 10|Pova 6|Pop 8', vivo: 'V30|Y36|Y27|Y17s', google: 'Pixel 8|Pixel 7|Pixel 6', oneplus: '12|11|Nord 3', nokia: 'G21|C32|105',
  }),
  computers: split({
    hp: 'Pavilion|ProBook|EliteBook|Victus|Omen|Envy|250 G9|15s', dell: 'Inspiron|Latitude|Vostro|XPS|Precision|G15|Alienware', lenovo: 'IdeaPad|ThinkPad|ThinkBook|Legion|Yoga|V15|LOQ',
    asus: 'VivoBook|ZenBook|TUF Gaming|ROG Strix|ExpertBook', acer: 'Aspire|Extensa|Nitro|Swift|Predator', apple: 'MacBook Air|MacBook Pro|iMac|Mac mini',
    msi: 'Katana|GF63|Thin|Modern|Raider|Cyborg', toshiba: 'Satellite|Tecra|Dynabook', microsoft: 'Surface Pro|Surface Laptop',
  }),
};
