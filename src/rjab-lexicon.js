// Vocabulaire de base de 3am Rjab, en plus de celui écrit dans assistant.js : comment les gens nomment les objets,
// en derja (lettres latines « tn » et arabes « ar »), en arabe littéraire (« msa »), en français et en anglais.
// Chaque mot fait reconnaître la rubrique. Visible et modifiable dans /admin → Cerveau de Rjab.
export const LEXICON = {
  vehicles: {
    tn: ['karhba', 'karehba', 'kar7ba', 'karhbet', 'karhabet', 'krahib', 'kraheb', 'moutour', 'motor', 'motour', 'mobylette', 'mobilette', 'vespa', 'camionette', 'kamioun', 'kamion', 'trakteur', 'tracteur', 'louage', 'taxi', 'jeep', 'remorque', 'jant', 'jantet', 'pneuet', '3ajla', '3ajlet', 'batterie karhba', 'pare choc', 'parechoc', 'phare', 'moteur'],
    ar: ['كرهبة', 'كراهب', 'موتور', 'موتورات', 'كميون', 'كاميونة', 'تراكتور', 'لواج', 'تاكسي', 'جيب', 'ريموك', 'عجلة', 'عجلات', 'جانط', 'باطري', 'فيسبا'],
    msa: ['سيارة', 'سيارات', 'دراجة نارية', 'شاحنة', 'شاحنات', 'جرار', 'حافلة', 'عربة', 'مقطورة', 'إطارات', 'محرك', 'قطع غيار'],
    fr: ['voiture', 'voitures', 'auto', 'automobile', 'berline', 'citadine', 'utilitaire', 'camion', 'camionnette', 'moto', 'motos', 'scooter', 'quad', 'bateau', 'jet ski', 'caravane', 'camping car', 'pneus', 'jantes', 'piece auto', 'pieces auto', 'pieces detachees', 'autoradio', 'gps voiture'],
    en: ['car', 'cars', 'vehicle', 'truck', 'van', 'motorbike', 'motorcycle', 'boat', 'tyres', 'tires', 'wheels', 'car parts', 'spare parts'],
  },
  phones: {
    tn: ['portable', 'tilifoun', 'telifoun', 'tlifoun', 'telifon', 'talifoun', 'tilifounet', 'pc', 'laptop', 'ordi', 'tablette', 'tablet', 'chargeur', 'kabl', 'cable', 'camera', 'kamira', 'parabole', 'demo', 'recepteur', 'casque', 'ecouteurs', 'manette', 'jeux video', 'flash disque', 'cle usb', 'disque dur', 'smart watch', 'montre connectee'],
    ar: ['تليفون', 'تلفون', 'بورطابل', 'بيسي', 'لابتوب', 'طابلات', 'شارجور', 'كابل', 'كاميرا', 'برابول', 'ديمو', 'ريسبتور', 'كاسك', 'مانات', 'فلاش ديسك', 'شاشة'],
    msa: ['هاتف', 'هواتف', 'جوال', 'هاتف ذكي', 'حاسوب', 'حاسوب محمول', 'لوحة إلكترونية', 'شاحن', 'سماعات', 'تلفاز', 'شاشة', 'آلة تصوير', 'طابعة', 'ساعة ذكية', 'جهاز ألعاب', 'لوحة مفاتيح'],
    fr: ['telephone', 'smartphone', 'mobile', 'ordinateur', 'ordinateur portable', 'pc portable', 'pc gamer', 'tablette', 'ipad', 'imprimante', 'ecran', 'moniteur', 'television', 'tele', 'enceinte', 'baffle', 'appareil photo', 'drone', 'console', 'playstation', 'disque dur', 'carte graphique', 'processeur', 'ram', 'routeur', 'montre connectee'],
    en: ['phone', 'phones', 'smartphone', 'mobile phone', 'laptop', 'computer', 'tablet', 'printer', 'monitor', 'screen', 'tv', 'speaker', 'headphones', 'earbuds', 'charger', 'camera', 'drone', 'console', 'gaming pc', 'graphics card', 'smartwatch', 'router'],
  },
  realestate: {
    tn: ['dar', 'dyar', 'bit', 'bit lel kra', 'appart', 'studio', 'villa', 'terrain', 'ard', 'arth', 'hanout', '7anout', 'mahal', 'ma7al', 'depot', 'garage', 'kra', 'kira', 'lel kra', 'etage', 'rez de chaussee', 'jnina', 'sanya', 'houch', '7ouch', 'foundouk'],
    ar: ['دار', 'ديار', 'بيت', 'منزل', 'حانوت', 'محل', 'كراء', 'للكراء', 'أرض', 'ارض', 'سانية', 'جنينة', 'حوش', 'برج', 'ستوديو', 'فيلا', 'مستودع', 'قاراج'],
    msa: ['شقة', 'شقق', 'منزل', 'منازل', 'بيت', 'فيلا', 'أرض', 'قطعة أرض', 'محل تجاري', 'مكتب', 'مستودع', 'مرآب', 'للإيجار', 'إيجار', 'استئجار', 'غرفة', 'غرف', 'عقار', 'عقارات', 'بناية', 'طابق'],
    fr: ['appartement', 'appart', 'maison', 'villa', 'studio', 'duplex', 'triplex', 'terrain', 'lot de terrain', 'local commercial', 'bureau', 'depot', 'entrepot', 'garage', 'chambre', 'colocation', 'location', 'a louer', 'immeuble', 'ferme', 'fonds de commerce', 's+1', 's+2', 's+3', 's+4', 'location vacances', 'maison de vacances'],
    en: ['apartment', 'flat', 'house', 'villa', 'studio', 'land', 'plot', 'shop', 'office', 'warehouse', 'room', 'for rent', 'rent', 'rental', 'real estate', 'property', 'holiday rental'],
  },
  home: {
    tn: ['frigo', 'frijider', 'frigidaire', 'thalaja', 'tallaja', 'machina', 'machine a laver', 'machinet sabboun', 'kouzina', 'cuisiniere', 'fourneau', 'micro onde', 'klima', 'klimatizeur', 'chauffage', 'chauffe eau', 'ventilateur', 'tawla', 'kraser', 'korsi', 'fotey', 'fauteuil', 'salon', 'sedda', 'farch', 'matela', 'zarbia', 'mardhoum', 'bit nom', 'chambre a coucher', 'armoire', 'placard', 'commode', 'mraya', 'tapis', 'rideaux', 'lampe', 'lustre', 'vaisselle', 'tanjra', 'kas', 'kisan', 'brad', 'tabouna', 'mixeur', 'blender', 'aspirateur', 'fer a repasser', 'machine cafe'],
    ar: ['فريجيدار', 'ثلاجة', 'تلاجة', 'ماكينة', 'ماكينة صابون', 'كوجينة', 'فورنو', 'كليماتيزور', 'شوفاج', 'فونتيلاتور', 'طاولة', 'كراسي', 'كرسي', 'صالون', 'سدّة', 'فرش', 'زربية', 'مرقوم', 'بيت نوم', 'خزانة', 'مراية', 'طنجرة', 'كاس', 'كيسان', 'براد', 'طابونة', 'مكنسة'],
    msa: ['ثلاجة', 'غسالة', 'غسالة ملابس', 'موقد', 'فرن', 'ميكروويف', 'مكيف', 'مكيّف هواء', 'مدفأة', 'سخان ماء', 'مروحة', 'أثاث', 'طاولة', 'كرسي', 'كراسي', 'أريكة', 'سرير', 'فراش', 'خزانة ملابس', 'سجاد', 'سجادة', 'ستائر', 'مصباح', 'أواني', 'خلاط', 'مكنسة كهربائية', 'مكواة', 'غرفة نوم'],
    fr: ['meuble', 'meubles', 'canape', 'salon', 'lit', 'matelas', 'armoire', 'table', 'chaise', 'chaises', 'bureau en bois', 'etagere', 'commode', 'buffet', 'refrigerateur', 'congelateur', 'lave linge', 'lave vaisselle', 'seche linge', 'cuisiniere', 'micro ondes', 'climatiseur', 'radiateur', 'chauffe eau', 'aspirateur', 'robot cuisine', 'cafetiere', 'machine a cafe', 'vaisselle', 'tapis', 'rideaux', 'luminaire', 'decoration', 'jardin', 'barbecue', 'outillage', 'perceuse', 'bricolage'],
    en: ['furniture', 'sofa', 'couch', 'bed', 'mattress', 'wardrobe', 'table', 'chair', 'chairs', 'desk', 'shelf', 'fridge', 'refrigerator', 'freezer', 'washing machine', 'dishwasher', 'oven', 'stove', 'microwave', 'air conditioner', 'heater', 'vacuum cleaner', 'blender', 'coffee machine', 'rug', 'carpet', 'curtains', 'lamp', 'kitchenware', 'tools', 'drill'],
  },
  fashion: {
    tn: ['7wayej', 'hwayej', 'lbes', 'sabbat', 'sbabet', 'sebbat', 'chlaka', 'chlakat', 'basket', 'jebba', 'jebbet', 'kachabia', 'barnous', 'sefsari', 'blouza', 'kabbous', 'chachia', 'mdhalla', 'sac', 'sakoch', 'mongela', 'mongala', 'khatem', 'bague', '7lag', 'mdhamma', 'parfum', 'ri7a', 'maquillage', 'kohl', '7arkous', 'harkous', 'serwel', 'jean', 'trikou', 'tricot', 'manteau', 'jacket', 'kostim', 'robe', 'jupe'],
    ar: ['حوايج', 'لبسة', 'سباط', 'شلاكة', 'جبة', 'كشابية', 'برنوس', 'سفساري', 'بلوزة', 'شاشية', 'كبوس', 'مظلة', 'ساك', 'منقالة', 'خاتم', 'حلق', 'مضمة', 'ريحة', 'عطر', 'حرقوس', 'سروال', 'تريكو', 'كوستيم', 'روبة'],
    msa: ['ملابس', 'ثياب', 'حذاء', 'أحذية', 'فستان', 'فساتين', 'قميص', 'سروال', 'معطف', 'سترة', 'حقيبة', 'حقيبة يد', 'ساعة يد', 'مجوهرات', 'خاتم', 'قلادة', 'عطر', 'عطور', 'مستحضرات تجميل', 'نظارات', 'لباس تقليدي'],
    fr: ['vetement', 'vetements', 'habits', 'chaussures', 'baskets', 'sandales', 'sandale', 'bottes', 'escarpins', 'robe', 'robe de soiree', 'robe de mariee', 'jupe', 'pantalon', 'jean', 'chemise', 'pull', 'veste', 'manteau', 'costume', 'sac a main', 'sac', 'portefeuille', 'bijoux', 'collier', 'bracelet', 'boucles d oreilles', 'lunettes de soleil', 'parfum', 'maquillage', 'tenue traditionnelle', 'jebba'],
    en: ['clothes', 'clothing', 'shoes', 'sneakers', 'boots', 'sandals', 'dress', 'wedding dress', 'skirt', 'trousers', 'pants', 'jeans', 'shirt', 'jacket', 'coat', 'handbag', 'bag', 'wallet', 'watch', 'jewelry', 'jewellery', 'necklace', 'ring', 'perfume', 'makeup', 'sunglasses'],
  },
  jobs: {
    tn: ['khedma', '5edma', 'khidma', 'nlawej 3la khedma', 'stage', 'blombi', 'plombi', 'trisian', 'menuisier', 'njar', 'dahhan', 'bennay', 'ma3allem', 'ma3lem', 'bannay', 'chauffeur', 'livreur', 'nounou', 'femme de menage', 'tanthif', 'cours', 'cours particuliers', 'prof', 'ostedh', 'gardien', 'serveur', 'cuisinier', 'tbib', 'secretaire', 'comptable', 'informaticien', 'graphiste', 'tasli7', 'reparation', 'demenagement', 'transport'],
    ar: ['خدمة', 'خدمات', 'ستاج', 'بلومبي', 'تريسيان', 'نجار', 'دهان', 'بناي', 'معلم', 'شوفور', 'ليفرور', 'تنظيف', 'قراية', 'أستاذ', 'قارد', 'سرفور', 'طباخ', 'تصليح', 'دمنجمون'],
    msa: ['عمل', 'وظيفة', 'وظائف', 'شغل', 'فرصة عمل', 'تدريب', 'تربص', 'سباك', 'كهربائي', 'نجار', 'دهّان', 'بنّاء', 'سائق', 'عامل توصيل', 'مربية', 'عاملة تنظيف', 'دروس خصوصية', 'مدرس', 'حارس', 'نادل', 'طاهٍ', 'محاسب', 'مبرمج', 'مصمم', 'إصلاح', 'صيانة', 'نقل أثاث'],
    fr: ['emploi', 'travail', 'job', 'offre d emploi', 'cdi', 'cdd', 'stage', 'alternance', 'freelance', 'plombier', 'electricien', 'menuisier', 'peintre', 'macon', 'chauffeur', 'livreur', 'baby sitter', 'nounou', 'femme de menage', 'menage', 'cours particuliers', 'professeur', 'soutien scolaire', 'gardien', 'serveur', 'cuisinier', 'secretaire', 'comptable', 'developpeur', 'graphiste', 'reparation', 'depannage', 'demenagement', 'traiteur', 'photographe'],
    en: ['job', 'jobs', 'work', 'employment', 'hiring', 'internship', 'freelance', 'plumber', 'electrician', 'carpenter', 'painter', 'driver', 'delivery driver', 'babysitter', 'nanny', 'cleaner', 'cleaning', 'tutor', 'tutoring', 'teacher', 'waiter', 'cook', 'accountant', 'developer', 'designer', 'repair', 'moving', 'photographer'],
  },
  leisure: {
    tn: ['bechklita', 'beskleta', 'bisklet', 'velo', 'kora', 'ballon', 'kteb', 'ktab', 'kotob', 'kelb', 'kleb', 'qattous', 'gattous', 'gtates', 'chiot', 'chaton', '3allouch', '3ozz', 'ma3za', 'dejej', 'farrouj', 'kanari', 'pigeon', '7mam', 'hmam', 'oud', 'darbouka', 'guitare', 'piano', 'tente', 'peche', 'sanara', 'chabka', 'sport', 'salle de sport', 'halteres', 'tapis de course', 'trottinette', 'jouet', 'l3ab', 'poupee'],
    ar: ['بشكليطة', 'بسكلات', 'كورة', 'كتاب', 'كتب', 'كلب', 'كلاب', 'قطوس', 'قطاطس', 'علوش', 'معزة', 'دجاج', 'فروج', 'كناري', 'حمام', 'عود', 'دربوكة', 'قيتارة', 'بيانو', 'خيمة', 'صنارة', 'شبكة', 'لعب', 'لعبة'],
    msa: ['دراجة', 'دراجة هوائية', 'كرة', 'كتاب', 'كتب', 'رواية', 'كلب', 'جرو', 'قط', 'قطة', 'خروف', 'ماعز', 'طيور', 'حصان', 'آلة موسيقية', 'عود', 'غيتار', 'بيانو', 'خيمة', 'تخييم', 'صيد', 'معدات صيد', 'رياضة', 'معدات رياضية', 'ألعاب أطفال', 'دمية', 'تذاكر'],
    fr: ['velo', 'vtt', 'trottinette', 'roller', 'skate', 'ballon', 'livre', 'livres', 'roman', 'bd', 'manga', 'chien', 'chiot', 'chat', 'chaton', 'mouton', 'chevre', 'poules', 'poule', 'oiseau', 'perroquet', 'cheval', 'aquarium', 'guitare', 'piano', 'violon', 'batterie musique', 'synthetiseur', 'tente', 'camping', 'peche', 'canne a peche', 'sport', 'appareil de musculation', 'halteres', 'tapis de course', 'jouet', 'jouets', 'poupee', 'lego', 'puzzle', 'billet', 'billets', 'collection', 'timbres', 'pieces de monnaie'],
    en: ['bike', 'bicycle', 'scooter for kids', 'skateboard', 'ball', 'book', 'books', 'novel', 'comics', 'dog', 'puppy', 'cat', 'kitten', 'sheep', 'goat', 'bird', 'parrot', 'horse', 'aquarium', 'guitar', 'piano', 'violin', 'drums', 'tent', 'camping', 'fishing', 'fishing rod', 'gym', 'dumbbells', 'treadmill', 'toy', 'toys', 'doll', 'lego', 'tickets', 'collectibles', 'stamps', 'coins'],
  },
};

// Façons d'écrire un même mot → le mot que les vendeurs mettent dans leurs annonces.
export const SYN_EXTRA = {
  frijider: 'frigo', frigider: 'frigo', tallaja: 'frigo', thalaja: 'frigo', refrigerateur: 'frigo', fridge: 'frigo',
  telifoun: 'telephone', tlifoun: 'telephone', telifon: 'telephone', talifoun: 'telephone', tilifoun: 'telephone',
  moutour: 'moto', motour: 'moto', motor: 'moto', mobilette: 'mobylette', kamioun: 'camion', kamion: 'camion',
  laptop: 'pc portable', ordi: 'ordinateur', computer: 'ordinateur', bisklet: 'velo', bicycle: 'velo', bike: 'velo',
  matela: 'matelas', fotey: 'fauteuil', kostim: 'costume', trikou: 'tricot', serwel: 'pantalon', chlaka: 'sandale', chlakat: 'sandale',
  kelb: 'chien', kleb: 'chien', qattous: 'chat', gattous: 'chat', gtates: 'chat', dejej: 'poule', kanari: 'canari',
  'كلب': 'chien', 'قطوس': 'chat', 'ثلاجة': 'frigo', 'فريجيدار': 'frigo', 'بشكليطة': 'velo', 'دراجة': 'velo', 'تلفون': 'telephone', 'تليفون': 'telephone', 'هاتف': 'telephone',
  // Lot 16 : vocabulaire bébé, musique, cuisine, voiture, sport, beauté
  '9alouz': 'poussette', 'bercau': 'lit bebe', 'bercaou': 'lit bebe', 'berceau': 'lit bebe', 'coussette': 'poussette',
  'ma7fadha': 'couche', 'ma7fadhet': 'couche', 'yapron': 'bavoir', 'zarbia bb': 'tapis bebe', 'korzi bb': 'chaise bebe',
  'gitara': 'guitare', 'qitara': 'guitare', 'violin': 'violon', 'bateria musique': 'batterie', 'synthi': 'synthetiseur',
  'tanjra': 'marmite', 'brad': 'theiere', 'mechwi': 'barbecue', 'mi9la': 'poele', 'me3ya': 'passoire', 'me3jina': 'petrin',
  'batterie karhba': 'batterie', 'bougies karhba': 'bougies', 'pare choc': 'pare-choc', 'phares': 'phare', 'retroviseur': 'retroviseur',
  'jantta': 'jante', 'pneuwet': 'pneus', 'kartable': 'cartable', 'echarpe': 'echarpe',
  'maquina qahwa': 'machine a cafe', 'cafetiere italienne': 'cafetiere', 'moulin cafe': 'moulin a cafe',
  'reflex': 'appareil photo', 'drone dji': 'drone', 'manette ps': 'manette',
  'coll7a': 'colle', 'sob7a': 'bureau', 'knapes': 'canape', 'knapez': 'canape',
  'bain': 'baignoire', 'lavabo': 'lavabo', 'robinet': 'robinet', 'wc': 'toilettes',
  'treteau': 'treteau', 'escabeau': 'escabeau', 'perceuse': 'perceuse', 'meuleuse': 'meuleuse',
  // arabe
  'عربة': 'poussette', 'سرير طفل': 'lit bebe', 'كرسي طفل': 'chaise bebe', 'حفاضات': 'couches',
  'قيتارة': 'guitare', 'كمان': 'violon', 'مكنسة': 'aspirateur', 'براد': 'theiere', 'طنجرة': 'marmite',
  'بطارية': 'batterie', 'فرامل': 'freins', 'عجلات': 'pneus',
};
