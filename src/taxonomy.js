// Sous-catégories et caractéristiques des annonces (façon Leboncoin, adapté à la Tunisie).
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

const F = {
  brandCar: { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'select', options: brandOpts(CAR_BRANDS), filter: true, card: true },
  model: { id: 'model', fr: 'Modèle', ar: 'الموديل', type: 'text', placeholder: 'Ex : 208, Clio 4, Golf 7' },
  year: { id: 'year', fr: 'Année', ar: 'السنة', type: 'number', min: 1970, max: YEAR_NOW, filter: true, card: true },
  km: { id: 'km', fr: 'Kilométrage', ar: 'الكيلومتراج', type: 'number', unit: 'km', min: 0, max: 2_000_000, filter: true, card: true, step: 10000 },
  fuel: { id: 'fuel', fr: 'Carburant', ar: 'الوقود', type: 'select', filter: true, card: true,
    options: o([['essence', 'Essence', 'بنزين'], ['diesel', 'Diesel', 'مازوط'], ['hybrid', 'Hybride', 'هجين'], ['electric', 'Électrique', 'كهربائي'], ['gpl', 'GPL', 'غاز']]) },
  gearbox: { id: 'gearbox', fr: 'Boîte de vitesses', ar: 'علبة السرعة', type: 'select', filter: true, card: true,
    options: o([['manual', 'Manuelle', 'يدوية'], ['auto', 'Automatique', 'أوتوماتيك']]) },
  cv: { id: 'cv', fr: 'Puissance fiscale', ar: 'القوة الجبائية', type: 'number', unit: 'CV', min: 1, max: 60, filter: true },
  body: { id: 'body', fr: 'Type de véhicule', ar: 'نوع السيارة', type: 'select', filter: true,
    options: o([['city', 'Citadine', 'صغيرة'], ['sedan', 'Berline', 'برلين'], ['suv', 'SUV / 4x4', 'SUV / 4x4'], ['break', 'Break', 'بريك'], ['van', 'Monospace', 'مونوسباص'], ['coupe', 'Coupé / Cabriolet', 'كوبيه'], ['pickup', 'Pick-up', 'بيك آب']]) },
  plate: { id: 'plate', fr: 'Immatriculation', ar: 'الترقيم', type: 'select', filter: true,
    options: o([['tu', 'Tunisienne (TU)', 'تونسية (تونس)'], ['rs', 'Régime suspensif (RS)', 'نظام توقيفي (RS)'], ['foreign', 'Étrangère', 'أجنبية']]) },
  firstHand: { id: 'firsthand', fr: 'Première main', ar: 'يد أولى', type: 'select', filter: true, options: o([['yes', 'Oui', 'إيه'], ['no', 'Non', 'لا']]) },
  ram: { id: 'ram', fr: 'Mémoire (RAM)', ar: 'الذاكرة (RAM)', type: 'select', filter: true, card: true, options: o([['2', '2 Go'], ['3', '3 Go'], ['4', '4 Go'], ['6', '6 Go'], ['8', '8 Go'], ['12', '12 Go'], ['16', '16 Go'], ['32', '32 Go'], ['64', '64 Go']]) },
  storage: { id: 'storage', fr: 'Stockage', ar: 'التخزين', type: 'select', filter: true, card: true, options: o([['16', '16 Go'], ['32', '32 Go'], ['64', '64 Go'], ['128', '128 Go'], ['256', '256 Go'], ['512', '512 Go'], ['1000', '1 To'], ['2000', '2 To']]) },
  screen: { id: 'screen', fr: 'Taille d\'écran', ar: 'حجم الشاشة', type: 'number', unit: '"', min: 1, max: 120, filter: true },
};

export const SUBCATEGORIES = {
  vehicles: [
    { id: 'cars', fr: 'Voitures', ar: 'سيارات', fields: [F.brandCar, F.model, F.year, F.km, F.fuel, F.gearbox, F.cv, F.body, F.plate, F.firstHand] },
    { id: 'motos', fr: 'Motos & scooters', ar: 'موتورات وسكوترات', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['scooter', 'Scooter', 'سكوتر'], ['moto', 'Moto', 'موتور'], ['cyclo', 'Cyclomoteur (103…)', 'موبيلات'], ['quad', 'Quad', 'كواد']]) },
      { ...F.brandCar, options: brandOpts(MOTO_BRANDS) }, F.year, F.km,
      { id: 'cc', fr: 'Cylindrée', ar: 'السيلندري', type: 'number', unit: 'cm³', min: 25, max: 2500, filter: true, card: true }] },
    { id: 'trucks', fr: 'Camions & utilitaires', ar: 'شاحنات وأوتيليتار', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['van', 'Fourgon / camionnette', 'فورقون'], ['pickup', 'Pick-up', 'بيك آب'], ['truck', 'Camion', 'كميون'], ['bus', 'Bus / minibus', 'كار / لواج'], ['tractor', 'Tracteur / engin agricole', 'تراكتور'], ['machine', 'Engin de chantier', 'آلة أشغال']]) },
      F.brandCar, F.year, F.km, F.fuel] },
    { id: 'parts', fr: 'Pièces & accessoires', ar: 'قطع غيار وأكسسوارات', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['engine', 'Moteur & mécanique', 'موتور وميكانيك'], ['body', 'Carrosserie', 'كاروسري'], ['tyres', 'Pneus & jantes', 'عجلات وجانطات'], ['audio', 'Audio & GPS', 'راديو وجي بي اس'], ['interior', 'Intérieur', 'داخلية'], ['other', 'Autre', 'أخرى']]) },
      { id: 'forbrand', fr: 'Pour la marque', ar: 'للماركة', type: 'select', filter: true, options: brandOpts(CAR_BRANDS) }] },
    { id: 'boats', fr: 'Bateaux & jet-skis', ar: 'فلايك وجات سكي', fields: [F.year] },
  ],
  realestate: [
    ...[['apartments', 'Appartements', 'شقق'], ['houses', 'Maisons & villas', 'ديار وفيلات']].map(([id, fr, ar]) => ({ id, fr, ar, fields: [
      { id: 'deal', fr: 'Vente ou location', ar: 'بيع ولا كراء', type: 'select', filter: true, card: true, required: true, options: o([['sale', 'À vendre', 'للبيع'], ['rent', 'À louer', 'للكراء'], ['holiday', 'Location vacances', 'كراء صيفي']]) },
      { id: 'rooms', fr: 'Pièces', ar: 'عدد البيوت', type: 'select', filter: true, card: true, options: o([['0', 'S+0 (studio)', 'S+0'], ['1', 'S+1'], ['2', 'S+2'], ['3', 'S+3'], ['4', 'S+4'], ['5', 'S+5 et plus', 'S+5 وأكثر']]) },
      { id: 'surface', fr: 'Surface', ar: 'المساحة', type: 'number', unit: 'm²', min: 5, max: 100000, filter: true, card: true },
      ...(id === 'apartments' ? [{ id: 'floor', fr: 'Étage', ar: 'الطابق', type: 'number', min: 0, max: 60 }] : []),
      { id: 'furnished', fr: 'Meublé', ar: 'مفروش', type: 'select', filter: true, options: o([['yes', 'Oui', 'إيه'], ['no', 'Non', 'لا']]) },
      { id: 'features', fr: 'Équipements', ar: 'التجهيزات', type: 'multi', filter: true, options: o([['parking', 'Parking / garage', 'باركينغ'], ['elevator', 'Ascenseur', 'أسانسور'], ['garden', 'Jardin', 'جنينة'], ['pool', 'Piscine', 'بيسين'], ['ac', 'Climatisation', 'كليماتيزور'], ['heating', 'Chauffage central', 'شوفاج'], ['sea', 'Vue mer', 'على البحر'], ['terrace', 'Terrasse', 'ستاح']]) },
    ] })),
    { id: 'land', fr: 'Terrains & fermes', ar: 'أراضي وسواني', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['building', 'Terrain constructible', 'أرض صالحة للبناء'], ['farm', 'Terrain agricole / ferme', 'أرض فلاحية / سانية'], ['industrial', 'Terrain industriel', 'أرض صناعية']]) },
      { id: 'surface', fr: 'Surface', ar: 'المساحة', type: 'number', unit: 'm²', min: 10, max: 10_000_000, filter: true, card: true }] },
    { id: 'commercial', fr: 'Locaux & bureaux', ar: 'محلات ومكاتب', fields: [
      { id: 'deal', fr: 'Vente ou location', ar: 'بيع ولا كراء', type: 'select', filter: true, card: true, options: o([['sale', 'À vendre', 'للبيع'], ['rent', 'À louer', 'للكراء']]) },
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['shop', 'Local commercial', 'محل تجاري'], ['office', 'Bureau', 'مكتب'], ['warehouse', 'Dépôt / entrepôt', 'مخزن'], ['factory', 'Usine', 'معمل']]) },
      { id: 'surface', fr: 'Surface', ar: 'المساحة', type: 'number', unit: 'm²', min: 5, max: 100000, filter: true, card: true }] },
    { id: 'rooms', fr: 'Colocation & chambres', ar: 'بيوت وكولوكاسيون', fields: [
      { id: 'furnished', fr: 'Meublé', ar: 'مفروش', type: 'select', filter: true, options: o([['yes', 'Oui', 'إيه'], ['no', 'Non', 'لا']]) },
      { id: 'for', fr: 'Pour', ar: 'لـ', type: 'select', filter: true, card: true, options: o([['students', 'Étudiants', 'طلبة'], ['girls', 'Filles', 'بنات'], ['boys', 'Garçons', 'أولاد'], ['all', 'Tout le monde', 'الكل']]) }] },
  ],
  phones: [
    { id: 'smartphones', fr: 'Téléphones', ar: 'تليفونات', fields: [
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'select', options: brandOpts(PHONE_BRANDS), filter: true, card: true },
      { ...F.model, placeholder: 'Ex : iPhone 13, Galaxy A54' }, F.storage, { ...F.ram, card: false },
      { id: 'battery', fr: 'Santé batterie', ar: 'حالة البطارية', type: 'number', unit: '%', min: 1, max: 100 }] },
    { id: 'computers', fr: 'Ordinateurs', ar: 'حواسيب', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['laptop', 'Portable', 'لابتوب'], ['desktop', 'PC de bureau', 'بيسي مكتب'], ['gamer', 'PC gamer', 'بيسي قايمر'], ['allinone', 'Tout-en-un', 'الكل في واحد']]) },
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'select', options: brandOpts(PC_BRANDS), filter: true, card: true },
      { id: 'cpu', fr: 'Processeur', ar: 'المعالج', type: 'select', filter: true, card: true, options: o([['i3', 'Intel Core i3'], ['i5', 'Intel Core i5'], ['i7', 'Intel Core i7'], ['i9', 'Intel Core i9'], ['ultra', 'Intel Core Ultra'], ['celeron', 'Celeron / Pentium'], ['r3', 'AMD Ryzen 3'], ['r5', 'AMD Ryzen 5'], ['r7', 'AMD Ryzen 7'], ['r9', 'AMD Ryzen 9'], ['m1', 'Apple M1'], ['m2', 'Apple M2'], ['m3', 'Apple M3 / M4'], ['other', 'Autre', 'أخرى']]) },
      { ...F.ram, card: true }, F.storage,
      { id: 'disk', fr: 'Type de disque', ar: 'نوع الديسك', type: 'select', filter: true, options: o([['ssd', 'SSD'], ['hdd', 'HDD'], ['both', 'SSD + HDD']]) },
      { id: 'gpu', fr: 'Carte graphique', ar: 'كارت قرافيك', type: 'text', placeholder: 'Ex : RTX 3060, intégrée' }, { ...F.screen, unit: '"' }] },
    { id: 'tablets', fr: 'Tablettes', ar: 'تابليت', fields: [{ id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'select', options: brandOpts(PHONE_BRANDS), filter: true, card: true }, F.storage, F.screen] },
    { id: 'tv', fr: 'TV, son & vidéo', ar: 'تلفزة وصوت', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['tv', 'Télévision', 'تلفزة'], ['soundbar', 'Barre de son / home cinéma', 'ساوند بار'], ['speaker', 'Enceinte / casque', 'بافل / كاسك'], ['receiver', 'Récepteur / démo', 'ديمو'], ['projector', 'Projecteur', 'بروجكتور']]) },
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'text' }, F.screen] },
    { id: 'consoles', fr: 'Consoles & jeux vidéo', ar: 'كونسول وألعاب فيديو', fields: [
      { id: 'platform', fr: 'Plateforme', ar: 'المنصة', type: 'select', filter: true, card: true, options: o([['ps5', 'PlayStation 5'], ['ps4', 'PlayStation 4'], ['xboxs', 'Xbox Series'], ['xboxone', 'Xbox One'], ['switch', 'Nintendo Switch'], ['pc', 'PC'], ['other', 'Autre', 'أخرى']]) },
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['console', 'Console', 'كونسول'], ['game', 'Jeu', 'لعبة'], ['accessory', 'Manette / accessoire', 'مانات / أكسسوار']]) }] },
    { id: 'photo', fr: 'Photo & caméras', ar: 'كاميرات وتصوير', fields: [{ id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'text' }] },
    { id: 'accessories', fr: 'Accessoires & pièces', ar: 'أكسسوارات وقطع', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['charger', 'Chargeur / câble', 'شارجور'], ['audio', 'Écouteurs / casque', 'كيتمان / كاسك'], ['case', 'Coque / protection', 'كوك'], ['watch', 'Montre connectée', 'ساعة ذكية'], ['parts', 'Pièces / écrans', 'قطع / شاشات'], ['network', 'Réseau (modem, routeur)', 'مودام'], ['printer', 'Imprimante', 'طابعة'], ['other', 'Autre', 'أخرى']]) }] },
  ],
  home: [
    { id: 'appliances', fr: 'Électroménager', ar: 'كهرومنزلي', fields: [
      { id: 'type', fr: 'Appareil', ar: 'الجهاز', type: 'select', filter: true, card: true, options: o([['fridge', 'Réfrigérateur / congélateur', 'ثلاجة / كونجيلاتور'], ['washer', 'Machine à laver', 'ماكينة صابون'], ['dishwasher', 'Lave-vaisselle', 'ماكينة ماعون'], ['oven', 'Cuisinière / four', 'كوجينة / فور'], ['microwave', 'Micro-ondes', 'ميكرو أوند'], ['ac', 'Climatiseur', 'كليماتيزور'], ['heater', 'Chauffage / chauffe-eau', 'شوفاج / شوفو'], ['vacuum', 'Aspirateur', 'أسبيراتور'], ['small', 'Petit électroménager', 'كهرومنزلي صغير']]) },
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'text', placeholder: 'Ex : Samsung, LG, Condor, Biolux' }] },
    { id: 'furniture', fr: 'Meubles', ar: 'أثاث', fields: [
      { id: 'type', fr: 'Meuble', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['salon', 'Salon / canapé', 'صالون'], ['bedroom', 'Chambre à coucher', 'بيت نوم'], ['dining', 'Salle à manger', 'سالة ماكلة'], ['wardrobe', 'Armoire / rangement', 'خزانة'], ['table', 'Table & chaises', 'طاولة وكراسي'], ['bed', 'Lit & matelas', 'فرش وماطلة'], ['kids', 'Chambre enfant', 'بيت صغار'], ['office', 'Bureau', 'بيرو'], ['other', 'Autre', 'أخرى']]) }] },
    { id: 'decoration', fr: 'Décoration & linge', ar: 'ديكور', fields: [] },
    { id: 'kitchen', fr: 'Cuisine & vaisselle', ar: 'ماعون', fields: [] },
    { id: 'garden', fr: 'Jardin & bricolage', ar: 'جنينة وبريكولاج', fields: [] },
  ],
  fashion: [
    ...[['women', 'Vêtements femme', 'لبسة نساء'], ['men', 'Vêtements homme', 'لبسة رجال'], ['kids', 'Enfants & bébés', 'صغار وبيبيات']].map(([id, fr, ar]) => ({ id, fr, ar, fields: [
      { id: 'size', fr: 'Taille', ar: 'القيس', type: 'select', filter: true, card: true, options: o(id === 'kids' ? ['0-3 mois', '3-12 mois', '1-2 ans', '3-4 ans', '5-6 ans', '7-8 ans', '9-10 ans', '11-12 ans', '13-14 ans'] : ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']) },
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'text' }] })),
    { id: 'shoes', fr: 'Chaussures', ar: 'سبابط', fields: [
      { id: 'size', fr: 'Pointure', ar: 'القيس', type: 'number', min: 15, max: 50, filter: true, card: true },
      { id: 'for', fr: 'Pour', ar: 'لـ', type: 'select', filter: true, options: o([['women', 'Femme', 'نساء'], ['men', 'Homme', 'رجال'], ['kids', 'Enfant', 'صغار']]) },
      { id: 'brand', fr: 'Marque', ar: 'الماركة', type: 'text', placeholder: 'Ex : Nike, Adidas' }] },
    { id: 'traditional', fr: 'Tenues traditionnelles', ar: 'لبسة تقليدية', fields: [
      { id: 'type', fr: 'Tenue', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['jebba', 'Jebba', 'جبة'], ['kachabia', 'Kachabia / burnous', 'كشابية / برنوس'], ['keswa', 'Keswa / tenue de mariée', 'كسوة'], ['sefsari', 'Sefsari', 'سفساري'], ['chechia', 'Chéchia', 'شاشية'], ['other', 'Autre', 'أخرى']]) }] },
    { id: 'watches', fr: 'Montres & bijoux', ar: 'مونطرات وذهب', fields: [] },
    { id: 'bags', fr: 'Sacs & accessoires', ar: 'صاكات وأكسسوارات', fields: [] },
    { id: 'beauty', fr: 'Beauté & parfums', ar: 'تجميل وعطور', fields: [] },
  ],
  jobs: [
    { id: 'offers', fr: 'Offres d\'emploi', ar: 'عروض شغل', fields: [
      { id: 'contract', fr: 'Contrat', ar: 'نوع العقد', type: 'select', filter: true, card: true, options: o([['cdi', 'CDI'], ['cdd', 'CDD'], ['sivp', 'SIVP / Karama', 'SIVP / كرامة'], ['intern', 'Stage', 'تربص'], ['parttime', 'Temps partiel', 'نص وقت'], ['freelance', 'Freelance', 'فريلانس'], ['seasonal', 'Saisonnier', 'موسمي']]) },
      { id: 'sector', fr: 'Secteur', ar: 'القطاع', type: 'select', filter: true, card: true, options: o([['commerce', 'Commerce / vente', 'تجارة'], ['hotel', 'Hôtellerie / restauration', 'نزل ومطاعم'], ['it', 'Informatique', 'إعلامية'], ['callcenter', 'Centre d\'appels', 'كول سنتر'], ['industry', 'Industrie / usine', 'صناعة'], ['building', 'BTP / chantier', 'بناء'], ['health', 'Santé', 'صحة'], ['education', 'Enseignement', 'تعليم'], ['transport', 'Transport / livraison', 'نقل'], ['admin', 'Administration / compta', 'إدارة'], ['other', 'Autre', 'أخرى']]) }] },
    { id: 'services', fr: 'Services & artisans', ar: 'خدمات وصنايعية', fields: [
      { id: 'type', fr: 'Service', ar: 'الخدمة', type: 'select', filter: true, card: true, options: o([['plumber', 'Plomberie', 'بلومبي'], ['electrician', 'Électricité', 'تريسيان'], ['painter', 'Peinture', 'دهان'], ['carpenter', 'Menuiserie', 'نجار'], ['mason', 'Maçonnerie', 'بناي'], ['ac', 'Climatisation / froid', 'كليماتيزور'], ['repair', 'Réparation électroménager / téléphone', 'تصليح'], ['cleaning', 'Ménage', 'تنظيف'], ['garden', 'Jardinage', 'جنان'], ['mechanic', 'Mécanique auto', 'ميكانيك'], ['other', 'Autre', 'أخرى']]) }] },
    { id: 'lessons', fr: 'Cours particuliers', ar: 'دروس خصوصية', fields: [
      { id: 'subject', fr: 'Matière', ar: 'المادة', type: 'select', filter: true, card: true, options: o([['math', 'Maths', 'رياضيات'], ['physics', 'Physique', 'فيزياء'], ['sciences', 'Sciences', 'علوم'], ['french', 'Français', 'فرنسية'], ['english', 'Anglais', 'إنقليزية'], ['arabic', 'Arabe', 'عربية'], ['info', 'Informatique', 'إعلامية'], ['music', 'Musique', 'موسيقى'], ['quran', 'Coran', 'قرآن'], ['other', 'Autre', 'أخرى']]) },
      { id: 'level', fr: 'Niveau', ar: 'المستوى', type: 'select', filter: true, card: true, options: o([['primary', 'Primaire', 'ابتدائي'], ['college', 'Collège', 'إعدادي'], ['lycee', 'Lycée', 'ثانوي'], ['bac', 'Bac', 'باك'], ['uni', 'Université', 'جامعة'], ['adult', 'Adultes', 'كبار']]) }] },
    { id: 'moving', fr: 'Déménagement & transport', ar: 'نقل وتبديل دار', fields: [] },
    { id: 'events', fr: 'Fêtes & événements', ar: 'أفراح ومناسبات', fields: [
      { id: 'type', fr: 'Prestation', ar: 'الخدمة', type: 'select', filter: true, card: true, options: o([['catering', 'Traiteur', 'تريتور'], ['photo', 'Photographe / vidéo', 'مصور'], ['music', 'DJ / troupe', 'دي جي / فرقة'], ['hall', 'Salle des fêtes', 'قاعة أفراح'], ['decor', 'Décoration', 'ديكور'], ['hairdresser', 'Coiffure / maquillage', 'حجامة / ماكياج'], ['other', 'Autre', 'أخرى']]) }] },
  ],
  leisure: [
    { id: 'bikes', fr: 'Vélos & trottinettes', ar: 'بسكلاتات وتروتينات', fields: [
      { id: 'type', fr: 'Type', ar: 'النوع', type: 'select', filter: true, card: true, options: o([['road', 'Vélo de route', 'بسكلات طريق'], ['vtt', 'VTT', 'VTT'], ['kids', 'Vélo enfant', 'بسكلات صغار'], ['electric', 'Vélo électrique', 'بسكلات كهربائية'], ['scooter', 'Trottinette', 'تروتينات']]) }] },
    { id: 'sport', fr: 'Sport & fitness', ar: 'رياضة', fields: [] },
    { id: 'music', fr: 'Instruments de musique', ar: 'آلات موسيقية', fields: [] },
    { id: 'books', fr: 'Livres & BD', ar: 'كتب', fields: [] },
    { id: 'toys', fr: 'Jeux & jouets', ar: 'لعب صغار', fields: [] },
    { id: 'camping', fr: 'Camping & pêche', ar: 'كمبينغ وحوت', fields: [] },
    { id: 'animals', fr: 'Animaux & accessoires', ar: 'حيوانات وأكسسوارات', fields: [
      { id: 'type', fr: 'Animal', ar: 'الحيوان', type: 'select', filter: true, card: true, options: o([['dog', 'Chien', 'كلب'], ['cat', 'Chat', 'قطوس'], ['bird', 'Oiseau', 'عصفور'], ['fish', 'Poisson', 'حوت'], ['horse', 'Cheval', 'حصان'], ['sheep', 'Mouton / chèvre', 'علوش / معزة'], ['accessory', 'Accessoire', 'أكسسوار'], ['other', 'Autre', 'أخرى']]) }] },
  ],
  other: [],
};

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
  }
  return true;
}
