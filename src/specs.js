// Fiches techniques de référence (sans IA, sans service payant) : quand le vendeur choisit une marque puis un modèle,
// Swikna propose les années de fabrication, la carrosserie, les motorisations (avec carburant), la boîte de ce modèle
// et les finitions (niveaux d'équipement), ou le stockage / la RAM / l'année de sortie d'un téléphone,
// ou la cylindrée d'un deux-roues, ou les configurations d'un PC/TV.
// Le vendeur choisit ; rien n'est rempli sans son accord.
//
// Voitures : 'années|carrosserie|boîte|motorisations|finitions'
//   années « 2012-2019 » (« 2019- » = toujours produite), carrosserie = id de taxonomy (city, sedan, suv, break, van, coupe, pickup),
//   boîte m = manuelle, a = automatique, ma = les deux ; motorisations séparées par « ; », préfixe e: essence, d: diesel, h: hybride, p: hybride rechargeable (PHEV), x: électrique.
//   Finitions = niveaux d'équipement séparés par « ; » (souvent utilisés dans les titres d'annonces).
// Motos / scooters : 'années|type|cylindrée cc'
//   type = scooter | moto | cyclo | quad.
// Téléphones : 'stockages (Go)|RAM (Go)|année de sortie'
// PC portables : 'écran|CPU|RAM|stockage|année'
// TV : 'tailles|dalle|résolution|année'
// Sources croisées : fiches constructeurs (Tunisie et Europe), catalogues des concessionnaires tunisiens, Wikipédia, automobile.tn, GSMArena, rtta.com.tn.

const CARS = {
  peugeot: {
    '108': '2014-2021|city|m|e:1.0 VTi 68-72 ch;e:1.2 PureTech 82 ch|Access;Active;Allure;GT Line;Collection',
    '208': '2012-|city|ma|e:1.0 VTi 68 ch;e:1.2 PureTech 75-82 ch;e:1.2 PureTech 100-130 ch;d:1.4 HDi 68 ch;d:1.5 BlueHDi 100 ch;d:1.6 HDi 92 ch;x:e-208 136-156 ch|Access;Active;Allure;GT;GT Line;Style;Signature;Tech Edition;Roland Garros',
    '2008': '2013-|suv|ma|e:1.2 PureTech 82 ch;e:1.2 PureTech 110-130 ch;d:1.5 BlueHDi 100-130 ch;d:1.6 HDi 92 ch;x:e-2008 136-156 ch|Access;Active;Allure;GT;GT Line;Crossway;Style;Signature',
    '301': '2012-2022|sedan|ma|e:1.2 VTi 72-82 ch;e:1.6 VTi 115 ch;d:1.6 HDi 92 ch;d:1.5 BlueHDi 100 ch|Access;Active;Allure;Style',
    '308': '2007-|city|ma|e:1.2 PureTech 110-130 ch;e:1.6 VTi 120 ch;e:1.6 THP 150 ch;d:1.5 BlueHDi 130 ch;d:1.6 HDi 92-115 ch;h:1.6 Hybrid 180-225 ch;p:1.6 PHEV 180-225 ch|Access;Active;Allure;GT;GT Line;GTi;Féline;Style;Roland Garros',
    '3008': '2009-|suv|ma|e:1.2 PureTech 130 ch;e:1.6 THP 165 ch;d:1.5 BlueHDi 130 ch;d:1.6 HDi 115 ch;d:2.0 BlueHDi 150-180 ch;h:1.6 Hybrid 225 ch;p:1.6 PHEV 225-300 ch|Access;Active;Allure;GT;GT Line;Féline;Crossway;Roland Garros',
    '5008': '2009-|suv|ma|e:1.2 PureTech 130 ch;e:1.6 THP 165 ch;d:1.5 BlueHDi 130 ch;d:1.6 HDi 115 ch;d:2.0 BlueHDi 150-180 ch;h:1.6 Hybrid 225 ch|Access;Active;Allure;GT;GT Line;Crossway;Féline',
    '408': '2010-|sedan|ma|e:1.6 VTi 120 ch;e:1.6 THP 165 ch;d:1.6 HDi 110 ch;d:2.0 HDi 150 ch;h:1.6 Hybrid 180 ch|Access;Active;Allure;GT',
    '508': '2011-|sedan|a|e:1.6 PureTech 180 ch;d:1.5 BlueHDi 130 ch;d:2.0 BlueHDi 160 ch;h:1.6 Hybrid 225 ch;p:1.6 PHEV 225 ch|Access;Active;Allure;GT;GT Line;SW;Féline',
    '206': '1998-2012|city|m|e:1.1 60 ch;e:1.4 75 ch;e:1.6 110 ch;d:1.4 HDi 68 ch;d:1.9 D 70 ch|XR;XT;XS;XT Premium;Génération;Trendy;RC',
    '207': '2006-2014|city|m|e:1.4 75 ch;e:1.4 VTi 95 ch;e:1.6 VTi 120 ch;d:1.4 HDi 68 ch;d:1.6 HDi 90 ch|Access;Trendy;Premium;Sport;RC;Allure;Envy',
    '307': '2001-2008|city|ma|e:1.4 75 ch;e:1.6 110 ch;e:2.0 138 ch;d:1.6 HDi 90-110 ch;d:2.0 HDi 90 ch|XR;XS;XT;XT Premium;Pack Sport;Féline',
    Partner: '1996-|van|m|e:1.6 VTi 98 ch;d:1.6 HDi 75-90 ch;d:1.5 BlueHDi 100 ch|Access;Premium;Tepee;Allure;Style',
    Expert: '1995-|van|m|d:1.6 HDi 90 ch;d:2.0 HDi 120 ch;d:2.0 BlueHDi 150 ch|Standard;Premium;Pack;Tepee',
    Bipper: '2008-2017|van|m|e:1.4 75 ch;d:1.3 HDi 75 ch|Access;Tepee;Outdoor',
    Rifter: '2018-|van|ma|e:1.2 PureTech 110 ch;d:1.5 BlueHDi 100-130 ch|Active;Allure;GT;GT Line',
    Boxer: '1994-|van|m|d:2.2 HDi 110-130 ch;d:2.2 BlueHDi 140 ch|Confort;Premium;Pack',
    Traveller: '2016-|van|ma|d:1.5 BlueHDi 100 ch;d:2.0 BlueHDi 150-180 ch|Active;Allure;Business',
    Landtrek: '2020-|pickup|m|d:1.9 DCT 150 ch|Active;Allure',
  },
  renault: {
    Clio: '1990-|city|ma|e:1.2 75 ch;e:0.9 TCe 90 ch;e:1.0 TCe 90-100 ch;d:1.5 dCi 75-90 ch;h:E-Tech 140-145 ch|Authentique;Expression;Dynamique;Intens;Life;Zen;Business;RS;Trophy;Edition One;Techno;Esprit Alpine;Evolution;Equilibre',
    Symbol: '1999-2020|sedan|m|e:1.2 75 ch;e:1.4 75 ch;e:1.6 90 ch;d:1.5 dCi 65-85 ch|Expression;Confort;Privilège;Extrême;Life;Zen',
    'Mégane': '1995-|city|ma|e:1.6 110 ch;e:1.2 TCe 115-130 ch;e:1.3 TCe 140 ch;d:1.5 dCi 90-110 ch;d:1.9 dCi 120 ch;x:E-Tech EV 220 ch|Authentique;Expression;Dynamique;Intens;Life;Zen;Business;RS;Trophy;GT;GT Line;Techno;Esprit Alpine',
    Captur: '2013-|suv|ma|e:0.9 TCe 90 ch;e:1.0 TCe 90-100 ch;e:1.3 TCe 130-155 ch;d:1.5 dCi 90-115 ch;h:E-Tech 145 ch;p:E-Tech PHEV 160 ch|Life;Zen;Intens;Business;Edition One;Initiale Paris;RS Line;Techno;Esprit Alpine;Equilibre',
    Arkana: '2019-|suv|a|e:1.3 TCe 140-160 ch;h:E-Tech 145 ch|Zen;Intens;RS Line;Techno;Esprit Alpine;Business',
    Kangoo: '1997-|van|m|e:1.6 90 ch;d:1.5 dCi 70-110 ch;x:Kangoo E-Tech 122 ch|Confort;Grand Confort;Authentique;Expression;Life;Zen;Intens',
    Fluence: '2010-2016|sedan|ma|e:1.6 110 ch;d:1.5 dCi 90-110 ch|Authentique;Expression;Dynamique;Privilège',
    Talisman: '2015-2022|sedan|a|e:1.6 TCe 150-200 ch;d:1.6 dCi 130-160 ch|Life;Zen;Intens;Business;Initiale Paris;S-Edition',
    Laguna: '1993-2015|sedan|ma|e:1.6 110 ch;e:2.0 140 ch;d:1.5 dCi 110 ch;d:2.0 dCi 150-180 ch|Expression;Dynamique;Privilège;Initiale',
    Scénic: '1996-2022|van|ma|e:1.4 TCe 130 ch;d:1.5 dCi 110 ch;d:1.9 dCi 130 ch;d:1.5 dCi 90-110 ch|Expression;Dynamique;Privilège;Intens;Life;Zen;Bose',
    Kadjar: '2015-2022|suv|ma|e:1.2 TCe 130 ch;e:1.3 TCe 140 ch;d:1.5 dCi 110-115 ch;d:1.6 dCi 130 ch|Life;Zen;Intens;Business;Edition One;Black Edition',
    Koleos: '2008-|suv|a|e:2.5 170 ch;d:2.0 dCi 175 ch;d:1.6 dCi 130 ch;d:2.0 dCi 190 ch|Life;Zen;Intens;Business;Initiale Paris',
    Duster: '2010-|suv|ma|e:1.6 SCe 115 ch;e:1.3 TCe 130-150 ch;e:1.0 TCe 90-100 ch;d:1.5 dCi 90-115 ch;h:1.6 Hybrid 140 ch|Access;Expression;Confort;Life;Zen;Intens;Techno;Edition One',
    Express: '2021-|van|m|e:1.3 TCe 100 ch;d:1.5 dCi 75-95 ch|Access;Confort;Grand Confort',
    Master: '1980-|van|m|d:2.3 dCi 110-180 ch|Confort;Grand Confort;Pack;Rouge',
    Trafic: '1980-|van|m|d:1.6 dCi 95-145 ch;d:2.0 dCi 110-170 ch|Confort;Grand Confort;Pack;Passenger',
    Austral: '2022-|suv|a|h:1.2 E-Tech 160-200 ch|Techno;Iconic;Esprit Alpine;Equilibre',
  },
  dacia: {
    Logan: '2004-|sedan|ma|e:1.0 SCe 65-73 ch;e:1.2 16V 75 ch;e:1.4 MPI 75 ch;e:1.6 MPI 85-90 ch;e:0.9 TCe 90 ch;d:1.5 dCi 70-90 ch|Authentique;Ambiance;Lauréate;Essentiel;Expression;Access;Confort;Prestige;Stepway;Journey;Extreme',
    Sandero: '2008-|city|ma|e:1.0 SCe 65-73 ch;e:1.0 TCe 90-100 ch;e:1.2 16V 75 ch;e:1.4 MPI 75 ch;e:1.6 MPI 85 ch;d:1.5 dCi 75-90 ch|Access;Essentiel;Expression;Confort;Prestige;Stepway;Journey;Extreme',
    Duster: '2010-|suv|ma|e:1.6 SCe 115 ch;e:1.3 TCe 130-150 ch;e:1.0 TCe 90-100 ch;d:1.5 dCi 90-115 ch;h:1.6 Hybrid 140 ch|Access;Essentiel;Confort;Prestige;Journey;Extreme;Lauréate',
    Dokker: '2012-2021|van|m|e:1.6 MPI 85 ch;d:1.5 dCi 75-90 ch|Ambiance;Lauréate;Stepway;Essentiel',
    Lodgy: '2012-2022|van|m|e:1.6 MPI 85 ch;e:1.2 TCe 115 ch;d:1.5 dCi 90-110 ch|Ambiance;Lauréate;Silver Line;Stepway',
    Jogger: '2022-|suv|ma|e:1.0 TCe 110 ch;h:1.6 Hybrid 140 ch|Essentiel;Expression;Extreme;Journey',
    Spring: '2021-|city|a|x:Spring 45-65 ch|Essentiel;Expression;Confort;Extreme',
  },
  volkswagen: {
    Polo: '1975-|city|ma|e:1.0 MPI 65-80 ch;e:1.0 TSI 95-110 ch;e:1.2 60-70 ch;e:1.4 85 ch;e:1.6 MPI 110 ch;d:1.2 TDI 75 ch;d:1.6 TDI 75-105 ch|Trendline;Comfortline;Highline;R-Line;Life;Style;GTI;Beats;Edition',
    'Up!': '2011-2023|city|m|e:1.0 60-75 ch;e:1.0 TSI 90-115 ch;x:e-Up! 83 ch|Take;Move;High;Beats;GTI;Black;White',
    Golf: '1974-|city|ma|e:1.0 TSI 110 ch;e:1.2 TSI 105 ch;e:1.4 TSI 122-150 ch;e:1.5 TSI 130-150 ch;e:2.0 TSI GTI 230-245 ch;d:1.6 TDI 90-115 ch;d:2.0 TDI 115-150 ch;p:1.4 eHybrid 204 ch;x:e-Golf 136 ch|Trendline;Comfortline;Highline;R-Line;Life;Style;GTI;GTD;GTE;R;Match;Edition;BlueMotion',
    Passat: '1973-|sedan|ma|e:1.4 TSI 150 ch;e:1.8 TSI 160 ch;d:1.6 TDI 120 ch;d:2.0 TDI 150-190 ch;p:1.4 GTE 218 ch|Trendline;Comfortline;Highline;R-Line;Business;Elegance;Alltrack;GTE;BlueMotion',
    Jetta: '1979-|sedan|ma|e:1.4 TSI 125-150 ch;e:1.6 MPI 105 ch;d:1.6 TDI 105 ch;d:2.0 TDI 140 ch|Trendline;Comfortline;Highline;Match;SE;R-Line',
    Arteon: '2017-|sedan|a|e:1.5 TSI 150 ch;e:2.0 TSI 190-320 ch;d:2.0 TDI 150-200 ch;p:1.4 eHybrid 218 ch|Elegance;R-Line;R;Shooting Brake',
    Tiguan: '2007-|suv|ma|e:1.4 TSI 150 ch;e:1.5 TSI 150 ch;e:2.0 TSI 180-220 ch;d:2.0 TDI 115-190 ch;p:1.4 eHybrid 245 ch|Trendline;Comfortline;Highline;R-Line;Life;Elegance;R;Allspace',
    'T-Roc': '2017-|suv|ma|e:1.0 TSI 110-115 ch;e:1.5 TSI 150 ch;e:2.0 TSI 190-300 ch;d:2.0 TDI 115-150 ch|Style;Sport;R-Line;R;Life;Design;Cabriolet',
    'T-Cross': '2019-|suv|ma|e:1.0 TSI 95-115 ch;e:1.5 TSI 150 ch;d:1.6 TDI 95-115 ch|Life;Style;R-Line;Design;Edition',
    Touareg: '2002-|suv|a|d:3.0 TDI V6 231-286 ch;e:3.0 TSI V6 340 ch;p:3.0 eHybrid 381-462 ch|Atmosphere;Elegance;R-Line;R',
    Touran: '2003-|van|ma|e:1.2 TSI 110 ch;e:1.4 TSI 150 ch;d:1.6 TDI 115 ch;d:2.0 TDI 115-150 ch|Trendline;Comfortline;Highline;R-Line;Family',
    Caddy: '1980-|van|m|e:1.2 TSI 84 ch;d:1.6 TDI 75-102 ch;d:2.0 TDI 75-122 ch|Trendline;Life;Style;Dark Label;Maxi',
    Amarok: '2010-|pickup|ma|d:2.0 TDI 140-180 ch;d:3.0 TDI V6 204-258 ch|Startline;Trendline;Highline;Aventura;PanAmericana;Style',
    Transporter: '1950-|van|ma|d:2.0 TDI 84-204 ch|Standard;Confort;Highline;Multivan;California',
    'ID.3': '2020-|city|a|x:ID.3 150-204 ch|Pure;Life;Family;Max;Tour;Pro',
    'ID.4': '2020-|suv|a|x:ID.4 150-299 ch|Pure;Life;Max;Family;Pro;GTX',
  },
  citroen: {
    C1: '2005-2022|city|m|e:1.0 VTi 68-72 ch;e:1.2 PureTech 82 ch|Attraction;Dynamique;Exclusive;Airscape;Shine;Feel;Live;Elle',
    C3: '2002-|city|ma|e:1.0 VTi 68 ch;e:1.2 PureTech 82-110 ch;e:1.4 75 ch;d:1.4 HDi 68 ch;d:1.6 BlueHDi 75-100 ch|Attraction;Dynamique;Confort;Exclusive;Feel;Shine;Live;You!;Max;Plus;Origins',
    C3Aircross: '2017-|suv|ma|e:1.2 PureTech 82-130 ch;d:1.5 BlueHDi 100-120 ch|Live;Feel;Shine;C-Series;Max;You!',
    C4: '2004-|city|ma|e:1.2 PureTech 110-130 ch;e:1.6 VTi 120 ch;d:1.5 BlueHDi 110-130 ch;d:1.6 HDi 92-112 ch;x:ë-C4 136-156 ch|Live;Feel;Shine;C-Series;Max;Plus;Exclusive;You!',
    'C-Elysée': '2012-2022|sedan|ma|e:1.2 VTi 72-82 ch;e:1.6 VTi 115 ch;d:1.6 HDi 92 ch;d:1.5 BlueHDi 100 ch|Attraction;Confort;Exclusive;Live;Feel;Shine',
    C5: '2001-|sedan|ma|e:1.6 THP 155 ch;d:1.6 HDi 110 ch;d:2.0 HDi 140-163 ch|Attraction;Confort;Exclusive;Millenium;X',
    'C5 Aircross': '2017-|suv|a|e:1.2 PureTech 130 ch;e:1.6 PureTech 180 ch;d:1.5 BlueHDi 130 ch;d:2.0 BlueHDi 180 ch;p:1.6 Hybrid 225 ch|Live;Feel;Shine;C-Series;Business;Max',
    Berlingo: '1996-|van|ma|e:1.6 VTi 98 ch;e:1.2 PureTech 110 ch;d:1.6 HDi 75-90 ch;d:1.5 BlueHDi 100-130 ch;x:ë-Berlingo 136 ch|Attraction;Multispace;Live;Feel;Shine;XTR;Business;Van',
    Jumpy: '1995-|van|m|d:1.6 HDi 90 ch;d:2.0 HDi 120 ch;d:2.0 BlueHDi 150 ch;x:ë-Jumpy 136 ch|Confort;Business;Combi;Driver;Spacetourer',
    Jumper: '1994-|van|m|d:2.2 HDi 110-150 ch;d:2.2 BlueHDi 140 ch|Confort;Pack;Club',
    Nemo: '2008-2017|van|m|e:1.4 75 ch;d:1.3 HDi 75 ch|Attraction;Dynamique;Multispace',
    Saxo: '1996-2003|city|m|e:1.1 60 ch;e:1.4 75 ch;d:1.5 D 57 ch|SX;VTS;VTR;Furio;West Coast',
    DS3: '2009-2019|city|m|e:1.2 VTi 82-130 ch;e:1.6 THP 150-208 ch;d:1.4 HDi 68 ch;d:1.6 HDi 90-115 ch|Chic;So Chic;Sport Chic;Ultra Prestige;Performance;Racing;Cabrio',
  },
  ds: {
    'DS 3': '2019-|city|ma|e:1.2 PureTech 100-130 ch;d:1.5 BlueHDi 100-130 ch;x:E-Tense 136-156 ch|So Chic;Performance Line;Grand Chic;Opera;Louvre;Rivoli;Bastille;Etoile',
    'DS 4': '2010-|city|ma|e:1.2 PureTech 130-180 ch;e:1.6 PureTech 180-225 ch;d:1.5 BlueHDi 130 ch;d:2.0 BlueHDi 180 ch;p:1.6 E-Tense 225 ch|Chic;So Chic;Sport Chic;Executive;Performance Line;Bastille;Rivoli;Opera;Etoile',
    'DS 7': '2017-|suv|a|e:1.2 PureTech 130 ch;e:1.6 PureTech 180-225 ch;d:1.5 BlueHDi 130 ch;d:2.0 BlueHDi 180 ch;p:1.6 E-Tense 225-360 ch|So Chic;Performance Line;Grand Chic;Opera;Rivoli;Bastille;Louvre;Etoile',
    'DS 9': '2020-|sedan|a|e:1.6 PureTech 225 ch;p:1.6 E-Tense 225-360 ch|Bastille;Performance Line;Rivoli;Opera;Louvre',
  },
  kia: {
    Picanto: '2004-|city|ma|e:1.0 MPI 67 ch;e:1.25 MPI 84 ch;e:1.0 T-GDi 100 ch|Motion;Active;Fusion;Style;GT Line;Cool;Launch Edition;First Edition',
    Rio: '2000-|city|ma|e:1.2 MPI 84 ch;e:1.4 MPI 100 ch;e:1.0 T-GDi 100-120 ch;d:1.4 CRDi 90 ch|Motion;Active;Fusion;Style;GT Line;Spirit;First Edition',
    Cerato: '2003-|sedan|ma|e:1.6 MPI 128 ch;e:2.0 MPI 150 ch;d:1.6 CRDi 128 ch|Active;Fusion;Style;Premium;GT;GT Line',
    Forte: '2008-|sedan|ma|e:1.6 MPI 123 ch;e:2.0 MPI 150 ch;e:1.6 T-GDi 201 ch|LX;S;EX;GT;GT Line',
    Sportage: '1993-|suv|ma|e:1.6 GDi 132 ch;e:1.6 T-GDi 177 ch;e:2.0 MPI 155 ch;d:1.6 CRDi 115-136 ch;d:2.0 CRDi 136-185 ch;h:1.6 T-GDi Hybrid 230 ch;p:1.6 PHEV 265 ch|Motion;Active;Fusion;Style;GT Line;Spirit;Premium;X-Line;GT-Line S',
    Sorento: '2002-|suv|a|e:2.4 GDi 188 ch;d:2.2 CRDi 197-200 ch;h:1.6 T-GDi Hybrid 230 ch;p:1.6 PHEV 265 ch|Motion;Active;Fusion;Style;Premium;GT Line;Spirit',
    Soul: '2008-|suv|ma|e:1.6 GDi 132 ch;d:1.6 CRDi 128 ch;x:e-Soul 136-204 ch|Shaker;Premium;Edition;Explorer;GT Line;Mojave;Trail;Urban',
    Seltos: '2019-|suv|a|e:1.6 MPI 123 ch;e:1.4 T-GDi 140 ch;d:1.5 CRDi 115 ch|LX;S;EX;GT Line;X-Line;Prestige',
    Stonic: '2017-|suv|ma|e:1.0 T-GDi 100-120 ch;e:1.25 MPI 84 ch;e:1.4 MPI 100 ch;h:1.0 Hybrid 120 ch|Motion;Active;Fusion;Style;GT Line;First Edition;Launch Edition',
    K2700: '1997-|pickup|m|d:2.7 D 80 ch|Standard;Extra;Pack',
    Carnival: '1998-|van|a|d:2.2 CRDi 199-202 ch;e:3.5 V6 290 ch|LX;EX;SX;SXL;Prestige;Signature',
    Niro: '2016-|suv|a|h:1.6 Hybrid 141 ch;p:1.6 PHEV 183 ch;x:e-Niro 204 ch|LX;S;EX;Fusion;GT Line;Spirit',
    EV6: '2021-|suv|a|x:EV6 170-585 ch|Air;Earth;GT Line;GT;Wind;Range',
    Stinger: '2017-2023|sedan|a|e:2.0 T-GDi 255 ch;e:3.3 T-GDi V6 366 ch;d:2.2 CRDi 200 ch|GT;GT Line;GT1;GT2;Premium',
  },
  hyundai: {
    'Grand i10': '2013-|city|ma|e:1.0 MPI 66 ch;e:1.2 MPI 83-87 ch|Classic;Confort;Confort Plus;Access;Style;Intuitive;Creative;Urban',
    i10: '2007-|city|ma|e:1.0 MPI 67 ch;e:1.2 MPI 84 ch|Classic;Confort;Access;Edition;Style;N Line;Intuitive;Creative',
    i20: '2008-|city|ma|e:1.2 MPI 84 ch;e:1.4 MPI 100 ch;e:1.0 T-GDi 100-120 ch;d:1.4 CRDi 90 ch;h:1.0 Hybrid 120 ch|Classic;Confort;Access;Style;Intuitive;Creative;N Line;N',
    i30: '2007-|city|ma|e:1.0 T-GDi 120 ch;e:1.4 T-GDi 140 ch;e:1.5 T-GDi 160 ch;e:2.0 T-GDi N 250-280 ch;d:1.6 CRDi 95-136 ch|Classic;Confort;Access;Edition;Style;Intuitive;Creative;N Line;N;Fastback',
    Accent: '1994-|sedan|ma|e:1.4 MPI 100 ch;e:1.6 MPI 123 ch;d:1.6 CRDi 128 ch|GL;GLS;SE;GLX;Blue;Essence',
    Elantra: '1990-|sedan|ma|e:1.6 MPI 128 ch;e:2.0 MPI 150 ch;e:1.6 T-GDi 201 ch;d:1.6 CRDi 128 ch;h:1.6 Hybrid 141 ch|SE;Value;Limited;Sport;N Line;N;Ultimate',
    Sonata: '1985-|sedan|a|e:2.0 T-GDi 180-290 ch;e:2.5 T-GDi 290 ch;h:2.0 Hybrid 192 ch|SE;Value;Limited;Sport;N Line',
    Tucson: '2004-|suv|ma|e:1.6 GDi 132 ch;e:1.6 T-GDi 177 ch;e:2.0 MPI 155 ch;d:1.6 CRDi 115-136 ch;d:2.0 CRDi 136-185 ch;h:1.6 T-GDi Hybrid 230 ch;p:1.6 PHEV 265 ch|SE;Value;Limited;SEL;N Line;Ultimate;Comfort;Creative;Executive',
    Creta: '2015-|suv|ma|e:1.6 MPI 123 ch;e:1.5 MPI 115 ch;e:1.4 T-GDi 140 ch;d:1.6 CRDi 128 ch|E;EX;S;SX;Prestige;Sportz;Alpha',
    'Santa Fe': '2000-|suv|a|e:2.4 GDi 188 ch;d:2.2 CRDi 197-200 ch;h:1.6 T-GDi Hybrid 230 ch;p:1.6 PHEV 265 ch|SE;Value;Limited;SEL;Calligraphy;XRT;Executive;Creative',
    H100: '1993-|pickup|m|d:2.5 CRDi 130 ch;d:2.6 D 80 ch|Standard;Pack',
    H1: '1997-|van|m|d:2.5 CRDi 170 ch|Standard;Pack;Premium',
    Kona: '2017-|suv|ma|e:1.0 T-GDi 120 ch;e:1.6 T-GDi 177-198 ch;h:1.6 Hybrid 141 ch;x:Kona Electric 136-204 ch|SE;SEL;Limited;N Line;N;Ultimate;Creative;Executive',
    Ioniq: '2016-|sedan|a|h:1.6 Hybrid 141 ch;p:1.6 PHEV 141 ch;x:Ioniq 120-136 ch|Blue;SE;Limited',
    Staria: '2021-|van|a|d:2.2 CRDi 177 ch;e:3.5 V6 272 ch|Signature;Premium;Lounge',
  },
  toyota: {
    Aygo: '2005-2022|city|m|e:1.0 VVT-i 68-72 ch|x-;x-cool;x-play;x-cite;Vibe;Trend;Match',
    Yaris: '1999-|city|ma|e:1.0 VVT-i 69-72 ch;e:1.33 VVT-i 99 ch;e:1.5 VVT-i 111-125 ch;d:1.4 D-4D 90 ch;h:1.5 Hybrid 100-116 ch|Luna;Sol;Sport;Design;Dynamic;Lounge;GR;Style;Premiere',
    'Yaris Cross': '2020-|suv|ma|e:1.5 VVT-i 125 ch;h:1.5 Hybrid 116 ch|Dynamic;Design;Lounge;Style;Premiere;Luna',
    Corolla: '1966-|sedan|ma|e:1.6 VVT-i 124-132 ch;e:1.8 VVT-i 140 ch;d:1.4 D-4D 90 ch;h:1.8 Hybrid 122-140 ch;h:2.0 Hybrid 184-196 ch|Luna;Sol;Lounge;Dynamic;Design;GR Sport;Premium;Style;Comfort',
    'Corolla Cross': '2020-|suv|ma|e:1.8 VVT-i 140 ch;h:1.8 Hybrid 140 ch;h:2.0 Hybrid 197 ch|LE;SE;XLE;GR Sport;Dynamic;Design;Lounge',
    Camry: '1980-|sedan|a|e:2.5 Dynamic Force 200 ch;h:2.5 Hybrid 218 ch;e:3.5 V6 301 ch|LE;SE;XLE;XSE;TRD',
    Hilux: '1968-|pickup|ma|d:2.4 D-4D 150 ch;d:2.5 D-4D 102-144 ch;d:2.8 D-4D 177-204 ch;e:2.7 VVT-i 160 ch|SR;SR5;GR Sport;GR-S;Legend;Invincible;Challenger;Adventure;Rogue',
    RAV4: '1994-|suv|ma|e:2.0 VVT-i 150-175 ch;d:2.2 D-4D 150 ch;h:2.5 Hybrid 218-222 ch;p:2.5 PHEV 306 ch|LE;XLE;XLE Premium;Limited;Adventure;TRD;Prime;Dynamic;Lounge;Style',
    'Land Cruiser': '1951-|suv|a|d:2.8 D-4D 204 ch;d:4.5 V8 D-4D 272 ch;e:4.0 V6 228-282 ch|GX;VX;VXR;VX-R;Executive;Sahara;Heritage;GR Sport;ZX',
    Prado: '1990-|suv|a|d:2.8 D-4D 177-204 ch;d:3.0 D-4D 173 ch;e:4.0 V6 282 ch|GX;GXL;VX;VXL;TXL;Kakadu;Altitude',
    Fortuner: '2004-|suv|a|d:2.8 D-4D 204 ch;e:2.7 VVT-i 164 ch|GX;G;VX;SR5;Legender;GR Sport',
    Auris: '2006-2018|city|ma|e:1.33 VVT-i 99 ch;e:1.6 VVT-i 132 ch;d:1.4 D-4D 90 ch;h:1.8 Hybrid 136 ch|Terra;Luna;Sol;Lounge;Executive;Design;Style',
    'C-HR': '2016-|suv|a|e:1.2 Turbo 116 ch;h:1.8 Hybrid 122-140 ch;h:2.0 Hybrid 184-198 ch|Dynamic;Design;Lounge;Distinctive;Style;GR Sport;Premiere',
    Avensis: '1997-2018|sedan|ma|e:1.6 VVT-i 132 ch;e:1.8 VVT-i 147 ch;d:2.0 D-4D 124-150 ch;d:2.2 D-4D 150-177 ch|Terra;Luna;Sol;Executive;Lounge',
    Highlander: '2000-|suv|a|h:2.5 Hybrid 248 ch;e:3.5 V6 295 ch|L;LE;XLE;Limited;Platinum;Premium',
    Proace: '2013-|van|ma|d:1.5 D-4D 100-120 ch;d:2.0 D-4D 150-180 ch|Confort;Dynamic;Business;Family;Verso',
  },
  fiat: {
    Punto: '1993-2018|city|m|e:1.2 60-69 ch;e:1.4 77 ch;e:1.4 T-Jet 120 ch;d:1.3 Multijet 75-95 ch|SX;ELX;HLX;Dynamic;Emotion;Sport;Easy;Pop;Lounge;Abarth',
    Panda: '2003-|city|ma|e:1.2 69 ch;e:0.9 TwinAir 85 ch;e:1.0 Hybrid 70 ch;d:1.3 Multijet 75-95 ch|Active;Dynamic;Emotion;Easy;Pop;Lounge;Cross;Trekking;4x4;Sport;Garmin',
    Tipo: '2016-|sedan|ma|e:1.4 95 ch;e:1.6 E-Torq 110 ch;e:1.0 T3 100 ch;d:1.3 Multijet 95 ch;d:1.6 Multijet 120-130 ch|Easy;Lounge;Life;City Life;Cross;Garmin;S-Design;Street;Mirror;Sport;Hybrid',
    Palio: '1996-2017|city|m|e:1.2 73 ch;e:1.4 85 ch;d:1.3 Multijet 70 ch|Fire;ELX;HLX;Attractive;Essence;Sporting',
    Siena: '1997-2016|sedan|m|e:1.4 85 ch;e:1.6 103 ch;d:1.3 Multijet 70 ch|EL;ELX;HLX;Attractive;Essence',
    '500': '2007-|city|ma|e:1.2 69 ch;e:0.9 TwinAir 85 ch;e:1.0 Hybrid 70 ch;x:500e 95-118 ch|Pop;Lounge;Sport;Star;Rockstar;Dolcevita;La Prima;Icon;Red;Abarth',
    '500X': '2014-|suv|ma|e:1.0 T3 120 ch;e:1.4 T-Jet 140 ch;e:1.5 Hybrid 130 ch;d:1.3 Multijet 95 ch;d:1.6 Multijet 120 ch|Pop;Lounge;Sport;Cross;City Cross;Opening Edition;Hey Google;Dolcevita;Yachting;Club;Urban',
    '500L': '2012-2022|van|ma|e:1.4 95 ch;e:0.9 TwinAir 105 ch;d:1.3 Multijet 85 ch;d:1.6 Multijet 120 ch|Pop;Lounge;Trekking;Cross;Beats;Mirror;City Cross;Living',
    Doblo: '2000-|van|m|e:1.4 95 ch;d:1.3 Multijet 90 ch;d:1.6 Multijet 105-120 ch|Pop;Lounge;Trekking;Easy;Combi;Professional;Family',
    Fiorino: '1977-|van|m|e:1.4 77 ch;d:1.3 Multijet 75-95 ch|Pop;Dynamic;Combi;Adventure',
    Uno: '1983-2013|city|m|e:1.0 Fire 45-55 ch;e:1.4 70 ch;d:1.7 D 60 ch|Fire;Mille;Way;Economy',
    Ducato: '1981-|van|m|d:2.2 Multijet 120-180 ch;d:2.3 Multijet 120-180 ch|Classic;Confort;Premium;Pack',
    'Tipo Cross': '2016-|suv|ma|e:1.0 T3 100 ch;e:1.5 Hybrid 130 ch|City Cross;Cross;Red;Garmin',
    Freemont: '2011-2016|suv|a|d:2.0 Multijet 140-170 ch;e:3.6 V6 276 ch|Urban;Lounge;Black Code;Cross',
  },
  seat: {
    Ibiza: '1984-|city|ma|e:1.0 MPI 75-80 ch;e:1.0 TSI 95-115 ch;e:1.2 TSI 90-110 ch;e:1.4 85 ch;d:1.6 TDI 90-105 ch|Reference;Style;FR;Xcellence;Cupra;Beats;Anniversary;Connect',
    Leon: '1999-|city|ma|e:1.2 TSI 105-110 ch;e:1.4 TSI 125-150 ch;e:1.5 TSI 130-150 ch;d:1.6 TDI 90-115 ch;d:2.0 TDI 150 ch;p:1.4 e-Hybrid 204 ch|Reference;Style;FR;Xcellence;Cupra;Cupra R;Cupra ST',
    Arona: '2017-|suv|ma|e:1.0 TSI 95-115 ch;e:1.5 TSI 150 ch;d:1.6 TDI 95-115 ch|Reference;Style;FR;Xcellence;Xperience;Beats;ANNIVERSARY',
    Ateca: '2016-|suv|ma|e:1.0 TSI 115 ch;e:1.5 TSI 150 ch;e:2.0 TSI 190 ch;d:2.0 TDI 115-190 ch|Reference;Style;FR;Xcellence;Xperience;Cupra',
    Tarraco: '2018-|suv|a|e:1.5 TSI 150 ch;e:2.0 TSI 190 ch;d:2.0 TDI 150-200 ch;p:1.4 e-Hybrid 245 ch|Style;Xcellence;FR;Cupra',
    Toledo: '1991-2019|sedan|ma|e:1.2 TSI 105 ch;e:1.4 TSI 122 ch;d:1.6 TDI 90-115 ch|Reference;Style;Xcellence;FR;I-Tech',
  },
  skoda: {
    Fabia: '1999-|city|ma|e:1.0 MPI 60-75 ch;e:1.0 TSI 95-110 ch;e:1.2 60-70 ch;e:1.4 85 ch;d:1.4 TDI 75-105 ch;d:1.6 TDI 90 ch|Active;Ambition;Style;Monte Carlo;Scoutline;Drive;Sport;Edition',
    Scala: '2019-|city|ma|e:1.0 TSI 95-115 ch;e:1.5 TSI 150 ch;d:1.6 TDI 115 ch|Active;Ambition;Style;Monte Carlo;Edition;Sport',
    Octavia: '1996-|sedan|ma|e:1.0 TSI 110 ch;e:1.4 TSI 140-150 ch;e:1.5 TSI 150 ch;e:1.6 MPI 102-110 ch;d:1.6 TDI 105-115 ch;d:2.0 TDI 150-200 ch;p:1.4 iV 204 ch|Active;Ambition;Style;Elegance;RS;L&K;Combi;Scout;First Edition;Sportline',
    Superb: '2001-|sedan|ma|e:1.4 TSI 150 ch;e:2.0 TSI 220-280 ch;d:2.0 TDI 150-190 ch;p:1.4 iV 218 ch|Active;Ambition;Style;Laurin & Klement;SportLine;Scout;L&K;Business',
    Rapid: '2012-2019|sedan|ma|e:1.0 TSI 95-110 ch;e:1.2 TSI 90-110 ch;e:1.6 MPI 90-110 ch;d:1.6 TDI 90-115 ch|Active;Ambition;Style;Elegance;Spaceback;Monte Carlo;Sport',
    Kodiaq: '2016-|suv|a|e:1.5 TSI 150 ch;e:2.0 TSI 190 ch;d:2.0 TDI 150-200 ch|Active;Ambition;Style;Laurin & Klement;SportLine;RS;Scout',
    Kamiq: '2019-|suv|ma|e:1.0 TSI 95-115 ch;e:1.5 TSI 150 ch;d:1.6 TDI 115 ch|Active;Ambition;Style;Monte Carlo;SportLine;Scout',
    Karoq: '2017-|suv|ma|e:1.0 TSI 115 ch;e:1.5 TSI 150 ch;d:1.6 TDI 115 ch;d:2.0 TDI 150 ch|Active;Ambition;Style;Scout;SportLine;Monte Carlo',
  },
  ford: {
    Fiesta: '1976-2023|city|ma|e:1.0 EcoBoost 100-125 ch;e:1.25 60-82 ch;e:1.4 96 ch;e:1.6 120 ch;d:1.4 TDCi 68 ch;d:1.5 TDCi 75-95 ch|Ambiente;Trend;Titanium;ST-Line;ST;Vignale;Active;Sport;Red Edition;Black Edition',
    Focus: '1998-2025|city|ma|e:1.0 EcoBoost 100-125 ch;e:1.6 Ti-VCT 105-125 ch;d:1.5 TDCi 95-120 ch;d:1.6 TDCi 90-115 ch;d:2.0 TDCi 150 ch|Ambiente;Trend;Titanium;ST-Line;ST;Vignale;Active;RS;Ghia;Edge',
    Fusion: '2002-2012|city|m|e:1.4 80 ch;e:1.6 100 ch;d:1.4 TDCi 68 ch;d:1.6 TDCi 90 ch|Ambiente;Trend;Elegance;Durashift',
    Mondeo: '1993-2022|sedan|ma|e:2.0 EcoBoost 203-240 ch;e:1.5 EcoBoost 160 ch;d:2.0 TDCi 115-180 ch;h:2.0 Hybrid 187 ch|Trend;Titanium;Ambiente;Ghia;Vignale;ST-Line',
    Kuga: '2008-|suv|ma|e:1.5 EcoBoost 120-182 ch;d:1.5 TDCi 120 ch;d:2.0 TDCi 150-180 ch;h:2.5 Hybrid 190 ch;p:2.5 PHEV 225 ch|Trend;Titanium;ST-Line;ST-Line X;Vignale;Active;FHEV;PHEV',
    Puma: '2019-|suv|ma|e:1.0 EcoBoost 125-155 ch;e:1.5 EcoBoost ST 200 ch;h:1.0 Hybrid 125-155 ch|Titanium;ST-Line;ST-Line X;ST;Vignale;Design;Gold Edition',
    EcoSport: '2003-2022|suv|ma|e:1.0 EcoBoost 100-125 ch;e:1.5 Ti-VCT 112 ch;d:1.5 TDCi 95-100 ch|Ambiente;Trend;Titanium;ST-Line;Vignale;Business;Active;Freestyle',
    Ranger: '1983-|pickup|ma|d:2.2 TDCi 125-160 ch;d:2.0 EcoBlue 170-213 ch;d:3.2 TDCi 200 ch;e:3.0 EcoBoost V6 288 ch|XL;XLT;Limited;Wildtrak;Platinum;Raptor;Stormtrak;Thunder',
    Transit: '1965-|van|m|d:2.0 EcoBlue 105-185 ch;d:2.2 TDCi 100-155 ch;d:2.4 TDCi 100-140 ch|Base;Trend;Limited;Sport;Custom;Connect;Courier;Tourneo',
    Mustang: '1964-|coupe|a|e:2.3 EcoBoost 290-317 ch;e:5.0 V8 GT 420-480 ch|Ecoboost;GT;Mach 1;Shelby GT500;Bullitt;Dark Horse;Premium',
    Explorer: '1990-|suv|a|e:2.3 EcoBoost 300 ch;e:3.0 V6 EcoBoost 400 ch;h:3.3 Hybrid 322 ch;p:3.0 PHEV 457 ch|XLT;Limited;Platinum;King Ranch;ST;Timberline;Base',
    Edge: '2006-2024|suv|a|e:2.0 EcoBoost 245 ch;d:2.0 TDCi 180-210 ch;e:2.7 V6 EcoBoost 335 ch|SE;SEL;Titanium;ST;ST-Line;Sport',
  },
  opel: {
    Corsa: '1982-|city|ma|e:1.0 65 ch;e:1.2 75-100 ch;e:1.4 90-100 ch;d:1.3 CDTi 75-95 ch;d:1.5 D 100 ch;x:Corsa-e 136-156 ch|Edition;Enjoy;Elegance;GS Line;Ultimate;Business;OPC;GSi;Color Edition',
    Astra: '1991-|city|ma|e:1.4 Turbo 125-150 ch;e:1.6 115 ch;e:1.2 Turbo 110-130 ch;d:1.6 CDTi 110-136 ch;d:1.7 CDTi 110-125 ch;p:1.6 PHEV 180-225 ch|Edition;Enjoy;Elegance;GS Line;Ultimate;Business;OPC;GSi;Innovation;Dynamic',
    Insignia: '2008-2022|sedan|ma|e:1.5 Turbo 165 ch;e:1.6 Turbo 170 ch;d:1.6 CDTi 136 ch;d:2.0 CDTi 130-170 ch|Edition;Enjoy;Elegance;GS Line;Ultimate;Business;OPC;GSi;Grand Sport;Country Tourer',
    Combo: '1993-|van|m|e:1.4 95 ch;d:1.3 CDTi 90 ch;d:1.5 D 100-130 ch;d:1.6 CDTi 105 ch|Edition;Enjoy;Elegance;Life;Tour;Cargo;XL;Essentia',
    Mokka: '2012-|suv|ma|e:1.2 Turbo 100-130 ch;e:1.4 Turbo 140 ch;d:1.6 CDTi 136 ch;d:1.5 D 110 ch;x:Mokka-e 136-156 ch|Edition;Enjoy;Elegance;GS Line;Ultimate;Business;First Edition',
    Crossland: '2017-|suv|ma|e:1.2 83-130 ch;d:1.5 D 110-120 ch|Edition;Enjoy;Elegance;GS Line;Ultimate;Business',
    Grandland: '2017-|suv|a|e:1.2 Turbo 130 ch;e:1.6 Turbo 180 ch;d:1.5 D 130 ch;d:2.0 D 180 ch;p:1.6 PHEV 225-300 ch|Edition;Enjoy;Elegance;GS Line;Ultimate;Business;Hybrid',
    Zafira: '1999-2019|van|ma|e:1.4 Turbo 140 ch;d:1.6 CDTi 136 ch;d:2.0 CDTi 130-170 ch|Edition;Enjoy;Elegance;Life;Tour;Innovation',
    Vivaro: '2001-|van|m|d:1.5 D 102-120 ch;d:2.0 D 122-180 ch;x:Vivaro-e 136 ch|Edition;Elegance;Life;Combi;Cargo',
  },
  mercedes: {
    'Classe A': '1997-|city|ma|e:A 160 / A 180 / A 200 (1.3-1.6 Turbo) 109-163 ch;e:A 250 / AMG 224-421 ch;d:A 180 d / A 200 d 109-150 ch;p:A 250 e Hybrid 218 ch|Progressive;Style;AMG Line;AMG;Premium;Executive;Night;Pack AMG;Edition 1',
    'Classe B': '2005-|van|ma|e:B 180 / B 200 (1.3-1.6) 136-163 ch;e:B 250 224 ch;d:B 180 d / B 200 d / B 220 d 116-190 ch;p:B 250 e 218 ch|Style;Progressive;AMG Line;Business;Premium;Night;Edition',
    'Classe C': '1993-|sedan|ma|e:C 180 / C 200 (1.5-2.0) 156-204 ch;e:C 300 258 ch;e:C 43 / C 63 AMG 390-680 ch;d:C 200 d / C 220 d 136-200 ch;p:C 300 e Hybrid 313 ch|Style;Avantgarde;AMG Line;AMG;Edition C;Business;Executive;Premium;Night;Coupé;Cabriolet',
    'Classe E': '1993-|sedan|a|e:E 200 / E 300 (2.0) 184-258 ch;e:E 43 / E 53 AMG 385-435 ch;d:E 200 d / E 220 d 150-200 ch;d:E 350 d 258 ch;p:E 300 e Hybrid 320 ch|Avantgarde;AMG Line;Business;Executive;Premium;Night;Coupé;Cabriolet;All-Terrain;4MATIC',
    'Classe S': '1972-|sedan|a|e:S 450 / S 500 367-435 ch;d:S 350 d / S 400 d 286-340 ch;p:S 580 e Hybrid 510 ch;e:S 63 / S 65 AMG 612-630 ch|Executive;Premium;AMG Line;Maybach;Night;First Class;Pullman',
    CLA: '2013-|sedan|a|e:CLA 180 / CLA 200 122-163 ch;e:CLA 250 224 ch;e:CLA 35 / 45 AMG 306-421 ch;d:CLA 200 d 150 ch|Style;Progressive;AMG Line;AMG;Business;Premium;Night;Shooting Brake;Edition',
    CLS: '2004-|coupe|a|e:CLS 350 / 450 299-367 ch;e:CLS 53 AMG 435 ch;d:CLS 300 d / 400 d 265-340 ch|Premium;AMG Line;AMG;Edition;Night;Executive',
    GLA: '2013-|suv|a|e:GLA 200 163 ch;e:GLA 250 224 ch;e:GLA 35 / 45 AMG 306-421 ch;d:GLA 200 d 150 ch;p:GLA 250 e 218 ch|Style;Progressive;AMG Line;AMG;Business;Premium;Night',
    GLB: '2019-|suv|a|e:GLB 180 / 200 / 250 136-224 ch;d:GLB 180 d / 200 d / 220 d 116-190 ch;e:GLB 35 AMG 306 ch|Progressive;AMG Line;Business;Premium;Night',
    GLC: '2015-|suv|a|e:GLC 200 / GLC 300 197-258 ch;e:GLC 43 / 63 AMG 390-680 ch;d:GLC 220 d 163-197 ch;p:GLC 300 e / 400 e Hybrid 313-381 ch|Avantgarde;AMG Line;AMG;Business;Premium;Night;Coupé',
    GLE: '2015-|suv|a|e:GLE 350 / 450 272-367 ch;e:GLE 53 / 63 AMG 435-612 ch;d:GLE 300 d / 400 d 272-340 ch;p:GLE 350 de / 400 e Hybrid 333-381 ch|Premium;AMG Line;AMG;Coupé;Night;Edition',
    GLS: '2006-|suv|a|e:GLS 450 / 580 367-510 ch;d:GLS 350 d / 400 d 286-340 ch;e:GLS 63 AMG 612 ch|Premium;AMG Line;AMG;Maybach;Night',
    'Classe G': '1979-|suv|a|d:G 350 d 286 ch;e:G 500 422 ch;e:G 63 AMG 585 ch|Professional;Premium;AMG Line;AMG;Edition;Stronger Than Time',
    Vito: '1996-|van|ma|d:1.6-2.1 CDI 88-190 ch|Pro;Select;Tourer;Combi;Mixto',
    Sprinter: '1995-|van|ma|d:2.1-3.0 CDI 95-190 ch|Pro;Select;Tourer;Combi;Chassis',
    EQA: '2021-|suv|a|x:EQA 190-292 ch|Progressive;AMG Line;Night;Premium',
    EQC: '2019-|suv|a|x:EQC 300-408 ch|Progressive;AMG Line;Premium',
  },
  bmw: {
    'Série 1': '2004-|city|ma|e:116i / 118i 109-140 ch;e:120i / 125i 170-218 ch;e:M135i 306-306 ch;d:116d / 118d 116-150 ch;d:120d 177-190 ch|Advantage;Sport Line;Luxury Line;M Sport;M;Edition;Shadow;Urban Line',
    'Série 2': '2014-|coupe|ma|e:218i / 220i 136-184 ch;e:M240i 306-387 ch;d:218d / 220d 150-190 ch|Advantage;Sport Line;Luxury Line;M Sport;M;Gran Coupé;Active Tourer;Gran Tourer',
    'Série 3': '1975-|sedan|ma|e:318i / 320i 136-184 ch;e:330i 252-258 ch;e:M3 / M3 Competition 450-530 ch;d:316d / 318d 116-150 ch;d:320d 163-190 ch;p:330e Hybrid 292 ch|Advantage;Sport Line;Luxury Line;M Sport;M;Touring;Gran Turismo;Edition;Shadow',
    'Série 4': '2013-|coupe|ma|e:420i / 430i 184-258 ch;e:M4 / M4 Competition 450-530 ch;d:420d 190 ch;d:430d 286 ch|Advantage;Sport Line;Luxury Line;M Sport;M;Gran Coupé;Cabriolet',
    'Série 5': '1972-|sedan|a|e:520i / 530i 184-252 ch;e:540i 333-340 ch;e:M5 / M5 Competition 600-635 ch;d:520d 190 ch;d:530d 265-286 ch;p:530e Hybrid 292 ch|Business;Luxury Line;M Sport;M;Touring;Edition',
    'Série 6': '1976-|coupe|a|e:630i / 640i 258-340 ch;d:630d / 640d 258-313 ch;e:M6 560 ch|Gran Turismo;Gran Coupé;M Sport',
    'Série 7': '1977-|sedan|a|e:730i / 740i 258-333 ch;d:730d / 740d 265-340 ch;p:745e Hybrid 394 ch|Executive;M Sport;Edition;Pure Excellence;Individual',
    X1: '2009-|suv|ma|e:sDrive18i / 20i 136-192 ch;d:sDrive18d / 20d 150-190 ch;p:X1 xDrive25e Hybrid 220 ch|Advantage;xLine;M Sport;Sport Line;Edition',
    X2: '2017-|suv|ma|e:sDrive18i / 20i 136-192 ch;d:sDrive18d / 20d 150-190 ch;e:M35i 306 ch|Advantage;xLine;M Sport;M Sport X;M35i',
    X3: '2003-|suv|a|e:xDrive20i / 30i 184-252 ch;e:M40i 360 ch;d:xDrive20d 190 ch;d:xDrive30d 265-286 ch;p:xDrive30e Hybrid 292 ch|Advantage;xLine;M Sport;M;Edition',
    X4: '2014-|suv|a|e:xDrive20i / 30i 184-252 ch;e:M40i / M40d 360 ch;d:xDrive20d 190 ch;d:xDrive30d 265-286 ch|Advantage;xLine;M Sport;M;Edition',
    X5: '1999-|suv|a|e:xDrive40i 340-381 ch;d:xDrive30d / 40d 258-340 ch;e:M50i / M 530-625 ch;p:xDrive45e / 50e 394-489 ch|xLine;M Sport;M;Pure Excellence;Individual;Edition',
    X6: '2008-|suv|a|e:xDrive40i 340-381 ch;d:xDrive30d / 40d 258-340 ch;e:M50i / M 530-625 ch|xLine;M Sport;M;Edition',
    X7: '2019-|suv|a|e:xDrive40i 340-381 ch;d:xDrive30d / 40d 258-340 ch;e:M50i / M60i 530-625 ch|Pure Excellence;M Sport;M;Design Pure Excellence',
    i3: '2013-2022|city|a|x:i3 170-184 ch|Standard;Suite;Advantage;Edition',
    i4: '2021-|sedan|a|x:i4 eDrive35 / 40 286-340 ch;x:M50 544 ch|Advantage;M Sport;M',
    iX: '2021-|suv|a|x:iX xDrive40 / 50 326-523 ch;x:M60 619 ch|Business;M Sport;Sport',
  },
  audi: {
    A1: '2010-|city|ma|e:1.0 / 1.4 / 1.5 TFSI 95-150 ch;e:2.0 TFSI 192 ch;d:1.6 TDI 90-116 ch|Advanced;S Line;Black Edition;Admired;Sportback;Edition One',
    A3: '1996-|city|ma|e:1.0 / 1.4 / 1.5 TFSI 110-150 ch;e:2.0 TFSI 190-310 ch;d:1.6 TDI 105-116 ch;d:2.0 TDI 150-184 ch;p:40 TFSIe PHEV 204-245 ch|Attraction;Ambition;Design;S Line;Black Edition;Sportback;Cabriolet;Admired;RS3;S3',
    A4: '1994-|sedan|ma|e:1.4 / 2.0 TFSI 150-252 ch;e:3.0 TFSI 272-333 ch;d:2.0 TDI 136-190 ch;d:3.0 TDI 218-272 ch|Ambition;Design;S Line;Avant;Allroad;Black Edition;S4;RS4',
    A5: '2007-|coupe|a|e:2.0 TFSI 190-252 ch;e:3.0 TFSI 272-354 ch;d:2.0 TDI 136-190 ch;d:3.0 TDI 231-286 ch|Ambition;Design;S Line;Black Edition;Coupé;Cabriolet;Sportback;S5;RS5',
    A6: '1994-|sedan|a|e:2.0 / 3.0 TFSI 252-340 ch;d:2.0 TDI 163-204 ch;d:3.0 TDI 218-286 ch;p:55 TFSIe PHEV 367 ch|Business;Design;S Line;Avant;Allroad;Black Edition;S6;RS6',
    A7: '2010-|sedan|a|e:3.0 TFSI 340 ch;d:3.0 TDI 286 ch;p:55 TFSIe PHEV 367 ch|Design;S Line;Sportback;Black Edition;S7;RS7',
    A8: '1994-|sedan|a|e:3.0 / 4.0 TFSI 340-585 ch;d:3.0 TDI 286 ch;p:60 TFSIe PHEV 462 ch|Base;Long;Executive;S Line;S8',
    Q2: '2016-|suv|ma|e:1.0 / 1.5 TFSI 116-150 ch;d:1.6 / 2.0 TDI 116-190 ch|Advanced;S Line;Admired;Edition One;Design;SQ2',
    Q3: '2011-|suv|ma|e:1.4 / 1.5 TFSI 150 ch;e:2.0 TFSI 180-230 ch;d:2.0 TDI 120-184 ch|Advanced;Design;S Line;Black Edition;Sportback;RSQ3',
    Q5: '2008-|suv|a|e:2.0 TFSI 204-265 ch;d:2.0 TDI 150-204 ch;d:3.0 TDI 240-286 ch;p:55 TFSIe Hybrid 299-367 ch|Design;Advanced;S Line;Sportback;Black Edition;SQ5',
    Q7: '2006-|suv|a|e:3.0 TFSI 333-340 ch;d:3.0 TDI 231-286 ch;p:55 TFSIe PHEV 381 ch|Design;Advanced;S Line;Black Edition;SQ7',
    Q8: '2018-|suv|a|e:3.0 TFSI 340 ch;d:3.0 / 4.0 TDI 286-435 ch;p:55 TFSIe Hybrid 381-462 ch|Design;Advanced;S Line;Black Edition;SQ8;RSQ8',
    'e-tron': '2019-|suv|a|x:e-tron 50 / 55 313-408 ch;x:S e-tron 503 ch|Advanced;Design;S Line;Sportback;e-tron GT',
    'Q4 e-tron': '2021-|suv|a|x:Q4 e-tron 170-299 ch|Advanced;Design;S Line;Sportback',
  },
  nissan: {
    Micra: '1982-2023|city|ma|e:1.0 71 ch;e:1.2 80 ch;e:0.9 IG-T 90 ch;d:1.5 dCi 68-90 ch|Visia;Acenta;Tekna;N-Connecta;N-Sport;Elegance;Business',
    Note: '2004-2017|city|ma|e:1.2 80 ch;e:1.5 108 ch;d:1.5 dCi 90 ch|Visia;Acenta;Tekna;N-Connecta',
    Sunny: '1966-|sedan|ma|e:1.5 99 ch;e:1.6 109 ch|SE;SV;Luxury;Grand Luxury',
    Almera: '1995-|sedan|ma|e:1.5 99 ch;e:1.6 109 ch;d:1.5 dCi 82 ch|SE;SV;Visia;Acenta;Tekna;Premium',
    Sentra: '1982-|sedan|ma|e:1.6 127 ch;e:2.0 152 ch|S;SV;SR;SR Turbo;SL;Nismo',
    Maxima: '1981-|sedan|a|e:3.5 V6 300 ch|S;SV;SL;Platinum;Midnight Edition',
    Qashqai: '2006-|suv|ma|e:1.2 DIG-T 115 ch;e:1.3 DIG-T 140-160 ch;e:1.6 117 ch;d:1.5 dCi 110-115 ch;d:1.6 dCi 130 ch;h:e-Power 190 ch|Visia;Acenta;N-Connecta;Tekna;Tekna+;N-Sport;N-Design;Business;Premier Edition',
    Juke: '2010-|suv|ma|e:1.0 DIG-T 114 ch;e:1.6 94-117 ch;e:1.6 DIG-T 190 ch;d:1.5 dCi 110 ch;h:1.6 Hybrid 143 ch|Visia;Acenta;N-Connecta;Tekna;N-Sport;Nismo;Premier Edition',
    'X-Trail': '2000-|suv|ma|e:2.5 171 ch;d:1.6 dCi 130 ch;d:2.0 dCi 150-177 ch;h:e-Power 204-213 ch|Visia;Acenta;N-Connecta;Tekna;Tekna+;N-Design;Business',
    Patrol: '1951-|suv|a|e:5.6 V8 400 ch;e:4.0 V6 275 ch|XE;SE;LE;Platinum;Nismo',
    Pathfinder: '1985-|suv|a|e:3.5 V6 284 ch|S;SV;SL;Platinum;Rock Creek',
    Navara: '1997-|pickup|ma|d:2.3 dCi 160-190 ch;d:2.5 dCi 133-190 ch|XE;SE;Tekna;N-Guard;Pro-4X;Platinum;Double Cab',
    Leaf: '2010-|city|a|x:Leaf 110-217 ch|Acenta;N-Connecta;Tekna;e+;SV;SL',
    Terrano: '1986-2017|suv|ma|d:1.5 dCi 90-110 ch;e:1.6 105 ch|XE;SE;Tekna',
  },
  suzuki: {
    Swift: '1983-|city|ma|e:1.2 Dualjet 83-90 ch;e:1.0 Boosterjet 111 ch;e:1.4 Boosterjet Sport 140 ch;h:1.2 Hybrid 83 ch|GL;GLS;GLX;Sport;Allgrip;Attitude;Hybrid;Comfort;Privilège',
    Celerio: '2008-|city|ma|e:1.0 K10 68 ch|GA;GL;GLX;Comfort',
    Alto: '1979-|city|m|e:0.8 47 ch;e:1.0 K10 68 ch|GA;VX;VXL;Lxi',
    Baleno: '1995-|city|ma|e:1.2 90 ch;e:1.0 Boosterjet 111 ch;h:1.2 Hybrid 83 ch|GL;GLS;GLX;Hybrid;Comfort;Privilège',
    Dzire: '2008-|sedan|ma|e:1.2 K12 83-90 ch|GA;GL;GLX;Lxi;Vxi;Zxi',
    Ciaz: '2014-|sedan|ma|e:1.4 92 ch;e:1.3 90 ch|Sigma;Delta;Zeta;Alpha',
    Vitara: '1988-|suv|ma|e:1.6 120 ch;e:1.4 Boosterjet 140 ch;h:1.4 Hybrid 129 ch;h:1.5 Hybrid 115 ch|GL;GLX;Allgrip;Comfort;Privilège;Sport;Hybrid',
    Jimny: '1970-|suv|ma|e:1.3 85 ch;e:1.5 102 ch|Base;Mode;Comfort;Pro;Rock',
    'S-Cross': '2013-|suv|ma|e:1.4 Boosterjet 140 ch;h:1.5 Hybrid 116 ch;d:1.6 DDiS 120 ch|GL;GLX;Allgrip;Hybrid;Confort;Privilège',
    'S-Presso': '2019-|city|ma|e:1.0 K10 68 ch|Std;VXi;VXi+;Lxi',
    'Grand Vitara': '1998-|suv|ma|e:1.5 Hybrid 101 ch;e:1.5 103 ch;e:2.4 169 ch;d:1.9 DDiS 129 ch|GL;GLX;Allgrip;Comfort;Premium',
  },
  mitsubishi: {
    L200: '1978-|pickup|ma|d:2.4 DI-D 154-181 ch;d:2.5 DI-D 136-178 ch|Inform;Invite;Intense;Instyle;Sport;Dakar;Barbarian;Warrior;Legend;Diamond',
    Pajero: '1982-2021|suv|ma|d:3.2 DI-D 160-200 ch;e:3.0 / 3.8 V6 178-250 ch|GLS;GLX;Instyle;Super;Sport;Final Edition;Shogun',
    'Pajero Sport': '1996-|suv|a|d:2.4 DI-D 181 ch;d:3.2 DI-D 200 ch|GLS;GLX;Instyle;Sport;Dakar',
    ASX: '2010-|suv|ma|e:1.6 117 ch;e:2.0 150 ch;d:1.8 / 2.2 DI-D 116-150 ch;h:1.6 PHEV 188 ch|Inform;Invite;Intense;Instyle;ClearTec;Edition;Diamond',
    Outlander: '2001-|suv|ma|e:2.0 150 ch;e:2.4 170 ch;d:2.2 DI-D 150-175 ch;p:2.4 PHEV 224 ch|Inform;Invite;Intense;Instyle;Diamond;Diamond Edition;PHEV',
    'Eclipse Cross': '2017-|suv|ma|e:1.5 Turbo 150 ch;e:2.4 170 ch;p:2.4 PHEV 188 ch|Inform;Invite;Intense;Instyle;Diamond',
    Lancer: '1973-2017|sedan|ma|e:1.6 117 ch;e:2.0 150 ch;e:2.0 Evo 295 ch|Inform;Invite;Intense;Instyle;Ralliart;Evo IX;Evo X;GSR;FQ',
    'Space Star': '2012-|city|ma|e:1.0 71 ch;e:1.2 80 ch|Inform;Invite;Intense;Instyle;Diamond',
    Attrage: '2013-|sedan|ma|e:1.2 80 ch|Inform;Invite;Intense;GLS;GLX;Comfort',
    Xpander: '2017-|van|a|e:1.5 105 ch|GLS;GLX;Sport;Cross',
    Triton: '2024-|pickup|a|d:2.4 DI-D 184 ch|GLS;GLX;Athlete;GSR',
  },
  isuzu: {
    'D-Max': '2002-|pickup|ma|d:1.9 Ddi 150-163 ch;d:2.5 TD 136 ch;d:3.0 TD 130-190 ch|Single Cab;Space Cab;Double Cab;LS;LSX;Blade;Arctic;V-Cross;DL20;DL40;XTR',
    NPR: '1984-|van|m|d:4.8 / 5.2 TD 150 ch|Standard;Pack',
    NKR: '1984-|van|m|d:2.8 / 3.0 TD 100-120 ch|Standard;Pack',
    MUX: '2013-|suv|a|d:3.0 Ddi 177 ch|LS;LS-M;LS-U;LS-T;LS-A',
  },
  chery: {
    'Tiggo 2': '2017-|suv|ma|e:1.5 106 ch|Comfort;Luxury;Premium',
    'Tiggo 3': '2018-|suv|ma|e:1.6 126 ch;e:1.5 Turbo 147 ch|Comfort;Luxury;Premium',
    'Tiggo 4': '2018-|suv|ma|e:1.5 113 ch;e:1.5 Turbo 147 ch|Comfort;Luxury;Premium;Pro',
    'Tiggo 5': '2014-2019|suv|ma|e:2.0 139 ch;e:1.5 Turbo 147 ch|Comfort;Luxury;Premium',
    'Tiggo 7': '2016-|suv|a|e:1.5 Turbo 147-156 ch;e:1.6 TGDI 186 ch|Comfort;Luxury;Premium;Pro',
    'Tiggo 8': '2018-|suv|a|e:1.6 TGDI 186 ch;e:2.0 TGDI 254 ch;p:1.5 TGDI PHEV 326 ch|Comfort;Luxury;Premium;Pro;Pro Max',
    'Arrizo 5': '2015-|sedan|ma|e:1.5 113 ch;e:1.5 Turbo 147 ch|Comfort;Luxury;Premium',
    'Arrizo 6': '2018-|sedan|ma|e:1.5 Turbo 147 ch|Comfort;Luxury;Premium',
    'Omoda 5': '2022-|suv|a|e:1.5 Turbo 156 ch;e:1.6 TGDI 194 ch|Comfort;Luxury;Premium;Supreme',
  },
  geely: {
    Coolray: '2018-|suv|a|e:1.5 Turbo 177 ch|Comfort;Luxury;Sport;Premium',
    Emgrand: '2009-|sedan|ma|e:1.5 103-114 ch|Standard;Comfort;Luxury',
    GX3: '2017-|suv|ma|e:1.5 106 ch|Standard;Luxury',
    Okavango: '2020-|suv|a|e:1.5 Turbo 177 ch|Comfort;Luxury;Premium',
    Tugella: '2019-|suv|a|e:2.0 Turbo 238 ch|Flagship;Sport;Premium',
    Atlas: '2016-|suv|a|e:1.8 Turbo 184 ch;e:2.0 Turbo 238 ch|Comfort;Luxury;Sport',
    'Monjaro': '2022-|suv|a|e:2.0 Turbo 238 ch|Flagship;Sport;Exclusive',
  },
  mg: {
    MG3: '2011-|city|ma|e:1.5 106 ch;h:1.5 Hybrid+ 194 ch|Vibe;Explore;Excite;Exclusive;Trophy;Hybrid+',
    MG4: '2022-|city|a|x:MG4 170-435 ch|Standard;Comfort;Luxury;Trophy;XPower',
    MG5: '2012-|sedan|ma|e:1.5 114 ch;e:1.5 Turbo 173 ch;x:MG5 EV 156 ch|Excite;Exclusive;Trophy;Trophy Connect;Luxury',
    MG6: '2010-|sedan|ma|e:1.5 Turbo 170 ch;p:1.5 PHEV 272 ch|Comfort;Deluxe;Luxury;Trophy;XPower',
    ZS: '2017-|suv|ma|e:1.5 106-114 ch;e:1.0 Turbo 111 ch;h:1.5 Hybrid+ 197 ch;x:ZS EV 156-177 ch|Excite;Exclusive;Trophy;Luxury;Comfort;Pride;SE',
    HS: '2018-|suv|a|e:1.5 Turbo 162-170 ch;h:1.5 PHEV 258 ch|Excite;Exclusive;Trophy;Luxury;Comfort;Essence;X',
    RX5: '2016-|suv|a|e:1.5 Turbo 169 ch|Excite;Exclusive;Luxury',
    Marvel: '2020-|suv|a|x:Marvel R 180-288 ch|Comfort;Performance;Luxury',
  },
  mazda: {
    '2': '2002-|city|ma|e:1.5 75-115 ch;h:1.5 Hybrid 116 ch|Center-Line;Prime-Line;Exclusive-Line;Homura;GT;Sport;Luxe',
    '3': '2003-|city|ma|e:1.5 / 2.0 Skyactiv-G 100-165 ch;e:2.0 Skyactiv-X 180-186 ch;d:1.5 / 2.2 Skyactiv-D 105-150 ch|Center-Line;Prime-Line;Exclusive-Line;Homura;GT;Sport;Luxe',
    '6': '2002-|sedan|ma|e:2.0 / 2.5 Skyactiv-G 145-194 ch;e:2.5 Turbo 230 ch;d:2.2 Skyactiv-D 150-184 ch|Center-Line;Prime-Line;Exclusive-Line;Homura;GT;Sport;Luxe;Signature',
    'CX-3': '2015-|suv|ma|e:2.0 Skyactiv-G 120-150 ch;d:1.5 / 1.8 Skyactiv-D 105-115 ch|Center-Line;Prime-Line;Exclusive-Line;GT;Sport',
    'CX-30': '2019-|suv|ma|e:2.0 Skyactiv-G 122-150 ch;e:2.0 Skyactiv-X 180-186 ch;d:1.8 Skyactiv-D 116 ch|Center-Line;Prime-Line;Exclusive-Line;Homura;GT;Sport',
    'CX-5': '2012-|suv|ma|e:2.0 / 2.5 Skyactiv-G 160-194 ch;d:2.2 Skyactiv-D 150-184 ch|Center-Line;Prime-Line;Exclusive-Line;Homura;GT;Sport;Signature;Takumi',
    'CX-9': '2006-|suv|a|e:2.5 Turbo Skyactiv-G 230 ch|Sport;Touring;Grand Touring;Signature',
    'MX-5': '1989-|coupe|m|e:1.5 / 2.0 Skyactiv-G 132-184 ch|Prime-Line;Exclusive-Line;Homura;RF;GT',
    'BT-50': '2006-|pickup|ma|d:2.2 / 3.2 TD 150-200 ch;d:3.0 TD 190 ch|XT;XTR;GT;Thunder',
  },
  honda: {
    Civic: '1972-|sedan|ma|e:1.0 / 1.5 VTEC Turbo 126-182 ch;e:1.8 i-VTEC 140 ch;e:2.0 Type R 320-329 ch;d:1.6 i-DTEC 120 ch;h:2.0 e:HEV 184 ch|DX;LX;Sport;EX;EX-L;Touring;Type R;Executive;Elegance;Comfort',
    Jazz: '2001-|city|ma|e:1.2 / 1.3 / 1.4 i-VTEC 90-102 ch;h:1.5 e:HEV 109-122 ch|LX;EX;Sport;Comfort;Elegance;Executive;Crosstar',
    City: '1981-|sedan|ma|e:1.5 i-VTEC 120 ch;h:1.5 e:HEV 109 ch|LX;EX;EX-L;Sport;ZX;V',
    Accord: '1976-|sedan|a|e:1.5 VTEC Turbo 192 ch;e:2.0 VTEC Turbo 252 ch;h:2.0 i-MMD 215 ch;h:2.0 e:HEV 215 ch|LX;Sport;EX;EX-L;Touring;Hybrid;Executive',
    'CR-V': '1995-|suv|a|e:1.5 VTEC Turbo 173-193 ch;e:2.0 i-VTEC 155 ch;d:1.6 i-DTEC 120-160 ch;h:2.0 / 2.0 e:HEV 184 ch;p:2.0 PHEV 184 ch|LX;EX;EX-L;Touring;Executive;Elegance;Comfort;Hybrid',
    'HR-V': '1999-|suv|ma|e:1.5 i-VTEC 130 ch;h:1.5 e:HEV 131 ch|LX;EX;EX-L;Sport;Elegance;Executive;Advance',
    Pilot: '2002-|suv|a|e:3.5 V6 280-285 ch|LX;Sport;EX-L;Touring;Elite;Black Edition;TrailSport',
  },
  chevrolet: {
    Spark: '2005-2022|city|ma|e:1.0 68 ch;e:1.2 82 ch|LS;LT;LTZ;Premier;Activ;Activ+',
    Aveo: '2002-|city|ma|e:1.2 84 ch;e:1.4 100 ch;e:1.6 115 ch|LS;LT;LTZ;LTZ+;SX;Premier',
    Cruze: '2008-2019|sedan|ma|e:1.6 113-124 ch;e:1.8 141 ch;d:2.0 VCDi 163 ch|LS;LT;LTZ;Premier;RS;Diamond',
    Malibu: '1964-|sedan|a|e:1.5 Turbo 160 ch;e:2.0 Turbo 250 ch;h:1.8 Hybrid 182 ch|LS;LT;Premier;RS',
    Captiva: '2006-|suv|ma|e:2.4 167 ch;d:2.2 VCDi 163-184 ch|LS;LT;LTZ;Premier',
    Trax: '2013-|suv|ma|e:1.4 Turbo 140 ch;e:1.2 Turbo 130 ch|LS;LT;Premier;Activ;RS',
    Equinox: '2004-|suv|a|e:1.5 Turbo 170 ch;e:2.0 Turbo 252 ch;d:1.6 VCDi 136 ch|LS;LT;LTZ;Premier;RS',
    Tahoe: '1994-|suv|a|e:5.3 V8 355 ch;d:3.0 Duramax 277 ch|LS;LT;Z71;Premier;RST;High Country',
    Silverado: '1998-|pickup|a|d:3.0 Duramax 277 ch;e:5.3 / 6.2 V8 355-420 ch|WT;Custom;LT;RST;LTZ;High Country;Trail Boss',
    Optra: '2002-2013|sedan|ma|e:1.6 109 ch;e:1.8 122 ch|LS;LT;LTZ;SX',
    Sail: '2001-|sedan|m|e:1.4 102 ch;e:1.5 109 ch|LS;LT;LTZ',
  },
  mahindra: {
    Scorpio: '2002-|suv|m|d:2.2 mHawk 120-140 ch|S3;S5;S7;S9;S11;Z4;Z6;Z8;Classic;Getaway',
    'Pik-up': '2006-|pickup|m|d:2.2 mHawk 120-140 ch;d:2.5 CRDe 75 ch|S4;S6;S10;Single Cab;Double Cab;Karoo',
    XUV500: '2011-2021|suv|ma|d:2.2 mHawk 140-155 ch|W4;W6;W8;W10;W11',
    XUV700: '2021-|suv|a|d:2.2 mHawk 185 ch;e:2.0 mStallion 200 ch|MX;AX3;AX5;AX7;Black',
    KUV100: '2016-|city|m|e:1.2 mFalcon 82 ch|K2;K4;K6;K8;NXT;Trip',
    Bolero: '2000-|suv|m|d:2.5 D 63-99 ch|B4;B6;B8;SLX;SLE',
    Thar: '2010-|suv|m|d:2.2 mHawk 150 ch;e:2.0 mStallion 150 ch|AX;LX;Hardtop;Softtop',
  },
  haval: {
    Jolion: '2020-|suv|a|e:1.5 Turbo 150 ch;h:1.5 Hybrid 190 ch|Premium;Luxury;Ultra;Comfort',
    H6: '2011-|suv|a|e:1.5 Turbo 150-170 ch;e:2.0 Turbo 197 ch;h:1.5 Hybrid 243 ch|Premium;Luxury;Ultra;Sport;GT',
    H2: '2014-2021|suv|ma|e:1.5 Turbo 143-150 ch|Premium;Luxury;Standard',
    H9: '2014-|suv|a|e:2.0 Turbo 218-245 ch|Luxury;Ultra;Premium',
    Dargo: '2020-|suv|a|e:2.0 Turbo 197-211 ch|Premium;Luxury;Ultra',
  },
  byd: {
    'Atto 3': '2022-|suv|a|x:Atto 3 204 ch|Comfort;Design;Pro;Premium',
    Dolphin: '2021-|city|a|x:Dolphin 95-204 ch|Active;Boost;Comfort;Design',
    Seal: '2022-|sedan|a|x:Seal 313-530 ch|Design;Excellence;Premium;Performance',
    F3: '2005-2021|sedan|m|e:1.5 107 ch|Standard;GL;GLX',
    Han: '2020-|sedan|a|x:Han EV 380-517 ch;p:Han DM-i 192-253 ch|Flagship;Honor;Premium',
    Song: '2015-|suv|a|x:Song EV 184 ch;p:Song PLUS DM-i 197 ch|Pro;PLUS;Max;DM-i',
    Yuan: '2016-|suv|a|x:Yuan Plus 150-204 ch|Base;Premium;Flagship',
    Tang: '2015-|suv|a|x:Tang EV 505 ch;p:Tang DM 598 ch|Flagship;Design;Premium',
  },
  jeep: {
    Renegade: '2014-|suv|ma|e:1.0 / 1.3 Turbo 120-150 ch;e:1.4 MultiAir 140 ch;d:1.6 MultiJet 120-130 ch;d:2.0 MultiJet 140-170 ch;p:1.3 4xe 190-240 ch|Sport;Longitude;Limited;Trailhawk;Latitude;S;Night Eagle;Upland;Summit;Business;80th Anniversary',
    Compass: '2006-|suv|ma|e:1.3 / 1.4 Turbo 130-170 ch;d:1.6 / 2.0 MultiJet 120-170 ch;p:1.3 4xe 190-240 ch|Sport;Longitude;Limited;Trailhawk;S;Night Eagle;Upland;80th Anniversary;Summit;High Altitude',
    Wrangler: '1986-|suv|ma|e:2.0 Turbo 272 ch;e:3.6 V6 284 ch;d:2.2 / 2.8 CRD 200 ch;p:2.0 4xe 380 ch|Sport;Sport S;Sahara;Rubicon;Overland;Willys;Freedom Edition;Unlimited;4xe',
    'Grand Cherokee': '1992-|suv|a|d:3.0 V6 CRD 250 ch;e:3.6 V6 286 ch;e:6.4 V8 SRT 471 ch;h:5.7 V8 Trackhawk 707 ch;p:2.0 4xe 380 ch|Laredo;Limited;Overland;Trailhawk;SRT;Trackhawk;Summit;High Altitude;80th Anniversary;L',
    'Grand Wagoneer': '2021-|suv|a|e:6.4 V8 471 ch;e:3.0 I6 420 ch|Series I;Series II;Series III;Obsidian',
    Avenger: '2023-|suv|a|e:1.2 Turbo 100 ch;x:Avenger EV 156 ch|Longitude;Altitude;Summit;First Edition',
  },
  landrover: {
    'Range Rover': '1970-|suv|a|d:3.0 TDV6 / D300 258-350 ch;e:3.0 P400 400 ch;e:5.0 V8 525 ch;p:P440e / P510e 440-550 ch|Standard;Autobiography;SVAutobiography;Vogue;HSE;SE;First Edition;Westminster',
    'Range Rover Sport': '2005-|suv|a|d:3.0 TDV6 / D300 249-350 ch;e:3.0 P400 400 ch;e:5.0 V8 575 ch;p:P460e / P510e 460-510 ch|S;SE;HSE;Autobiography;SVR;Dynamic;Silver;First Edition',
    'Range Rover Velar': '2017-|suv|a|d:2.0 D200 / D300 204-300 ch;e:2.0 P250 / P400e 250-400 ch;p:P400e 404 ch|S;SE;HSE;R-Dynamic;First Edition',
    Evoque: '2011-|suv|ma|e:2.0 P200 / P250 200-249 ch;d:2.0 D150 / D180 150-180 ch;p:1.5 P300e 309 ch|S;SE;HSE;R-Dynamic;Autobiography;First Edition',
    Discovery: '1989-|suv|a|d:2.0 SD4 / 3.0 TDV6 240-306 ch;e:3.0 P360 360 ch|S;SE;HSE;R-Dynamic;Landmark;Metropolitan;Dynamic',
    'Discovery Sport': '2014-|suv|ma|e:2.0 P200 / P250 200-250 ch;d:2.0 D150 / D200 150-204 ch;p:1.5 P300e 309 ch|S;SE;HSE;R-Dynamic;Landmark;Urban',
    Defender: '1983-|suv|ma|d:2.2 / 2.4 TD 122 ch;d:3.0 D250 / D300 249-300 ch;e:2.0 P300 300 ch;e:3.0 P400 400 ch;p:P400e 404 ch|Standard;S;SE;HSE;X-Dynamic;X;V8;90;110;130;First Edition',
  },
  volvo: {
    XC40: '2017-|suv|a|e:T2 / T3 / T4 129-190 ch;e:T5 247 ch;d:D3 / D4 150-190 ch;p:T5 Recharge 262 ch;x:Recharge Pure Electric 231-408 ch|Momentum;Inscription;R-Design;Ultimate;Core;Plus;Business',
    XC60: '2008-|suv|a|e:T5 / T6 190-310 ch;d:D4 / D5 190-235 ch;p:T6 / T8 Recharge 340-455 ch|Momentum;Inscription;R-Design;Ultimate;Core;Plus;Business',
    XC90: '2002-|suv|a|e:T5 / T6 250-320 ch;d:D5 225-235 ch;p:T8 Recharge 455 ch|Momentum;Inscription;R-Design;Ultimate;Excellence;Core;Plus',
    S60: '2000-|sedan|a|e:T4 / T5 190-254 ch;d:D4 190 ch;p:T6 / T8 Recharge 340-455 ch|Momentum;Inscription;R-Design;Ultimate;Polestar;Core;Plus',
    S90: '1996-|sedan|a|e:T5 / T6 250-320 ch;d:D4 / D5 190-235 ch;p:T8 Recharge 455 ch|Momentum;Inscription;R-Design;Ultimate;Core;Plus',
    V40: '2012-2019|city|ma|e:T2 / T3 / T4 122-190 ch;d:D2 / D3 / D4 115-190 ch|Momentum;Inscription;R-Design;Cross Country',
    V60: '2010-|break|a|e:T4 / T5 190-254 ch;d:D4 190 ch;p:T6 / T8 Recharge 340-455 ch|Momentum;Inscription;R-Design;Cross Country;Ultimate',
    V90: '1996-|break|a|e:T5 / T6 250-320 ch;d:D4 / D5 190-235 ch;p:T8 Recharge 455 ch|Momentum;Inscription;R-Design;Cross Country;Ultimate',
    EX30: '2023-|suv|a|x:EX30 272-428 ch|Core;Plus;Ultra',
    C40: '2021-|suv|a|x:C40 Recharge 231-408 ch|Core;Plus;Ultra',
  },
  lexus: {
    IS: '1998-|sedan|a|e:IS 300 / 350 245-311 ch;h:IS 300h 223 ch|Base;Pack;F Sport;Luxury;F;Executive',
    ES: '1989-|sedan|a|e:ES 350 300 ch;h:ES 300h 218 ch|Base;Pack Executive;F Sport;Luxury;Business',
    LS: '1989-|sedan|a|e:LS 500 416 ch;h:LS 500h 359 ch|Executive;Luxury;F Sport;Line L',
    UX: '2018-|suv|a|h:UX 200h 173 ch;h:UX 250h 184 ch;x:UX 300e 204 ch|Base;Pack;F Sport;Luxury;Business',
    NX: '2014-|suv|a|e:NX 350 275 ch;h:NX 350h / 450h+ 244-309 ch|Base;Pack;F Sport;Luxury;Executive;Business',
    RX: '1998-|suv|a|e:RX 350 / 500h 275-371 ch;h:RX 350h / 450h+ 250-309 ch|Base;Pack;F Sport;Luxury;Executive;Business',
    GX: '2003-|suv|a|e:GX 460 / 550 304-349 ch|Base;Premium;Luxury;Overtrail',
    LX: '1996-|suv|a|e:LX 570 / 600 362-409 ch|Base;Luxury;F Sport;Ultra Luxury;VIP',
  },
  alfaromeo: {
    Giulia: '2015-|sedan|a|e:2.0 Turbo 200-280 ch;e:2.9 V6 BiTurbo 510 ch;d:2.2 JTD 150-210 ch|Super;Executive;Sprint;Ti;Veloce;Quadrifoglio;Estrema;Competizione',
    Stelvio: '2016-|suv|a|e:2.0 Turbo 200-280 ch;e:2.9 V6 BiTurbo 510 ch;d:2.2 JTD 190-210 ch|Super;Executive;Sprint;Ti;Veloce;Quadrifoglio;Competizione',
    Giulietta: '2010-2020|city|ma|e:1.4 Turbo 120-170 ch;e:1.7 Turbo 240 ch;d:1.6 / 2.0 JTDM 105-175 ch|Progression;Distinctive;Sport;Quadrifoglio;Veloce;Super',
    MiTo: '2008-2018|city|m|e:0.9 TwinAir 85-105 ch;e:1.4 Turbo 120-170 ch;d:1.3 / 1.6 JTDM 85-120 ch|Progression;Distinctive;Sport;Quadrifoglio;Veloce',
    Tonale: '2022-|suv|a|e:1.5 Turbo 160 ch;p:1.3 PHEV 280 ch;d:1.6 JTD 130 ch|Super;Ti;Veloce;Edizione Speciale',
  },
  mini: {
    Cooper: '2001-|city|ma|e:1.5 Turbo 136 ch;e:2.0 Turbo 192-306 ch;d:1.5 / 2.0 136-170 ch;x:Cooper SE 184 ch|One;Cooper;Cooper S;John Cooper Works;Seven;Chili;Resolute;Classic;Favoured',
    Countryman: '2010-|suv|a|e:1.5 Turbo 136 ch;e:2.0 Turbo 192-306 ch;d:2.0 150-170 ch;p:Cooper SE All4 224 ch|One;Cooper;Cooper S;John Cooper Works;Classic;Favoured',
    Clubman: '2015-|city|ma|e:1.5 Turbo 136 ch;e:2.0 Turbo 192-306 ch;d:2.0 150 ch|One;Cooper;Cooper S;John Cooper Works;Classic;Favoured',
    Cabrio: '2004-|coupe|ma|e:1.5 Turbo 136 ch;e:2.0 Turbo 192-306 ch|One;Cooper;Cooper S;John Cooper Works;Favoured;Open 150',
  },
  ssangyong: {
    Tivoli: '2015-|suv|ma|e:1.5 Turbo 163 ch;d:1.6 D 115 ch|EX;SX;ELX;Ultimate;Sport',
    Rexton: '2001-|suv|a|d:2.2 e-XDi 181-202 ch;e:2.2 Turbo 225 ch|EX;SX;ELX;Ultimate;Grand',
    Musso: '1993-|pickup|a|d:2.2 e-XDi 181-202 ch|EX;SX;Saracen;Rhino;Rebel',
    Korando: '1997-|suv|ma|e:1.5 Turbo 163 ch;d:1.6 D 136 ch;x:Korando e-Motion 190 ch|EX;SX;ELX;Ultimate',
  },
  porsche: {
    '911': '1963-|coupe|a|e:3.0 / 3.8 Turbo 385-650 ch;e:4.0 GT3 / GT3 RS 500-525 ch|Carrera;Carrera S;Carrera 4;Carrera 4S;Targa;Turbo;Turbo S;GT3;GT3 RS;GTS;Dakar',
    Cayenne: '2002-|suv|a|e:3.0 V6 / 4.0 V8 Turbo 340-680 ch;p:3.0 E-Hybrid 462-680 ch|Base;Platinum Edition;S;GTS;Turbo;Turbo S;Coupé;E-Hybrid',
    Macan: '2014-|suv|a|e:2.0 / 2.9 V6 Turbo 265-440 ch;x:Macan Electric 408-639 ch|Base;T;S;GTS;Turbo;Macan 4;Macan Turbo Electric',
    Panamera: '2009-|sedan|a|e:2.9 / 4.0 V8 Turbo 330-630 ch;p:E-Hybrid 462-700 ch|Base;4;4S;GTS;Turbo;Turbo S;Executive;Sport Turismo',
    Taycan: '2019-|sedan|a|x:Taycan 326-761 ch|Base;4S;GTS;Turbo;Turbo S;Cross Turismo;Sport Turismo',
  },
  wallyscar: {
    '216': '2006-|suv|m|e:1.6 110 ch|Basic;Pack;Access',
    Iris: '2012-|suv|m|e:1.6 110 ch;d:1.5 dCi 90 ch|Basic;Pack;Access',
    Mini: '2006-|city|m|e:1.2 75 ch|Basic;Pack',
  },
  'greatwall': {
    'Wingle 5': '2006-|pickup|m|d:2.0 TDI 109 ch;e:2.4 136 ch|Base;Deluxe;Luxury',
    'Wingle 7': '2017-|pickup|m|d:2.0 TDI 139 ch;e:2.0 Turbo 190 ch|Base;Deluxe;Premium',
    Steed: '2006-|pickup|m|d:2.0 TDI 109-143 ch;e:2.4 136 ch|Base;Deluxe;Luxury;S',
    Poer: '2019-|pickup|a|d:2.0 TDI 163 ch;e:2.0 Turbo 190 ch|Deluxe;Premium;Elite;Commercial',
  },
  'dongfeng': {
    AX7: '2014-|suv|a|e:1.6 Turbo 175 ch;e:2.0 Turbo 197 ch|Luxury;Premium;Signature',
    'Fengon 500': '2018-|suv|a|e:1.5 Turbo 150 ch|Comfort;Luxury',
    Rich: '2008-|pickup|m|d:2.5 TDI 140 ch|Base;Deluxe;Luxury',
  },
  'jac': {
    S2: '2014-|suv|ma|e:1.5 113 ch|Comfort;Luxury',
    S3: '2014-|suv|ma|e:1.5 120 ch;e:1.6 125 ch|Comfort;Luxury;Premium',
    S5: '2013-|suv|ma|e:2.0 150 ch;e:1.5 Turbo 177 ch|Comfort;Luxury;Premium',
    T6: '2015-|pickup|m|d:2.0 Turbo 139 ch;e:2.0 Turbo 174 ch|Base;Deluxe',
    T8: '2018-|pickup|m|d:2.0 Turbo 139 ch|Base;Deluxe;Premium',
  },
  'tata': {
    Xenon: '2007-|pickup|m|d:2.2 TD 140 ch|Base;LS;LX',
    Indica: '1998-2018|city|m|e:1.4 74 ch;d:1.4 TDI 70 ch|GLG;GLS;GLX;DLX',
    'Indigo': '2002-|sedan|m|e:1.4 86 ch;d:1.4 TDI 70 ch|GLG;GLS;GLX;DLX',
  },
};

// Motos et scooters (marques et modèles les plus vendus en Tunisie).
// Format : 'années|type|cylindrée cc'
const MOTOS = {
  yamaha: {
    'MT-07': '2014-|moto|689 cc', 'MT-09': '2013-|moto|889 cc', 'MT-10': '2016-|moto|998 cc', 'MT-125': '2014-|moto|125 cc', 'MT-15': '2018-|moto|155 cc',
    'YZF-R1': '1998-|moto|998 cc', 'YZF-R6': '1999-|moto|599 cc', 'YZF-R3': '2015-|moto|321 cc', 'YZF-R125': '2008-|moto|125 cc', 'YZF-R15': '2008-|moto|155 cc',
    'Ténéré 700': '2019-|moto|689 cc', 'Tracer 9': '2021-|moto|889 cc', 'Tracer 7': '2016-|moto|689 cc',
    'TMAX': '2001-|scooter|560 cc', 'XMAX 125': '2017-|scooter|125 cc', 'XMAX 300': '2017-|scooter|292 cc', 'XMAX 400': '2013-|scooter|395 cc',
    'NMAX 125': '2015-|scooter|125 cc', 'NMAX 155': '2015-|scooter|155 cc',
    'Majesty S 125': '2014-|scooter|125 cc', 'DT 125': '1974-|moto|124 cc', 'XT 660': '2004-|moto|660 cc',
    'FZ 150': '2013-|moto|149 cc', 'FJR 1300': '2001-|moto|1298 cc', 'MT-03': '2016-|moto|321 cc',
    'Super Ténéré 1200': '2010-|moto|1199 cc', 'YBR 125': '2005-|moto|125 cc',
  },
  honda: {
    'CBR 1000RR': '2004-|moto|999 cc', 'CBR 650R': '2019-|moto|649 cc', 'CBR 500R': '2013-|moto|471 cc', 'CBR 300R': '2014-|moto|286 cc', 'CBR 125R': '2004-|moto|125 cc', 'CBR 150R': '2012-|moto|149 cc',
    'CB 1000R': '2008-|moto|998 cc', 'CB 650R': '2018-|moto|649 cc', 'CB 500F': '2013-|moto|471 cc', 'CB 300R': '2018-|moto|286 cc', 'CB 125F': '2015-|moto|125 cc', 'CB 150R': '2015-|moto|149 cc', 'CB 190R': '2016-|moto|184 cc',
    'Africa Twin 1100': '2020-|moto|1084 cc', 'Africa Twin 1000': '2016-2019|moto|998 cc', 'NC 750X': '2014-|moto|745 cc',
    'Forza 125': '2015-|scooter|125 cc', 'Forza 250': '2018-|scooter|249 cc', 'Forza 350': '2021-|scooter|330 cc', 'Forza 750': '2021-|scooter|745 cc',
    'PCX 125': '2010-|scooter|125 cc', 'PCX 150': '2010-|scooter|149 cc', 'PCX 160': '2021-|scooter|157 cc',
    'SH 125i': '2001-|scooter|125 cc', 'SH 150i': '2001-|scooter|149 cc', 'SH 300i': '2007-|scooter|279 cc', 'SH 350i': '2021-|scooter|329 cc',
    'ADV 150': '2019-|scooter|149 cc', 'ADV 350': '2022-|scooter|330 cc',
    'Vision 110': '2011-|scooter|108 cc', 'Vario 150': '2017-|scooter|149 cc',
    'Dio 110': '2011-|scooter|109 cc', 'Beat 110': '2008-|scooter|108 cc',
    'Wave 110': '2002-|moto|109 cc', 'XR 150L': '2013-|moto|149 cc',
    'Gold Wing 1800': '2001-|moto|1833 cc', 'Transalp 750': '2023-|moto|755 cc',
  },
  suzuki: {
    'GSX-R1000': '2001-|moto|999 cc', 'GSX-R750': '1985-|moto|750 cc', 'GSX-R600': '1992-|moto|599 cc', 'GSX-R125': '2017-|moto|124 cc',
    'GSX-S1000': '2015-|moto|999 cc', 'GSX-S750': '2017-|moto|749 cc', 'GSX-S125': '2017-|moto|124 cc',
    'V-Strom 1050': '2019-|moto|1037 cc', 'V-Strom 650': '2004-|moto|645 cc', 'V-Strom 250': '2017-|moto|248 cc',
    'Burgman 125': '2002-|scooter|125 cc', 'Burgman 200': '2007-|scooter|200 cc', 'Burgman 400': '1998-|scooter|400 cc', 'Burgman 650': '2002-|scooter|638 cc',
    'Address 110': '2015-|scooter|113 cc', 'Avenis 125': '2022-|scooter|124 cc', 'DR 125': '1985-|moto|124 cc', 'DR 650': '1990-|moto|644 cc',
    'Hayabusa 1300': '1999-|moto|1340 cc', 'GN 125': '1983-2017|moto|124 cc', 'Katana 1000': '2019-|moto|999 cc',
  },
  kawasaki: {
    'Ninja ZX-10R': '2004-|moto|998 cc', 'Ninja 650': '2017-|moto|649 cc', 'Ninja 400': '2018-|moto|399 cc', 'Ninja 300': '2013-2017|moto|296 cc', 'Ninja 250': '1986-|moto|249 cc', 'Ninja 125': '2019-|moto|125 cc',
    'Z1000': '2003-|moto|1043 cc', 'Z900': '2017-|moto|948 cc', 'Z650': '2017-|moto|649 cc', 'Z400': '2019-|moto|399 cc', 'Z300': '2015-|moto|296 cc', 'Z125': '2016-|moto|125 cc',
    'Versys 1000': '2012-|moto|1043 cc', 'Versys 650': '2006-|moto|649 cc', 'Versys-X 300': '2017-|moto|296 cc',
    'KLR 650': '1987-|moto|652 cc', 'KLE 500': '1991-2007|moto|498 cc', 'Vulcan 650': '2015-|moto|649 cc', 'Vulcan 900': '2006-|moto|903 cc',
    'J300': '2014-2019|scooter|299 cc', 'ER-6N': '2005-2017|moto|649 cc',
  },
  kymco: {
    'Agility 50': '2004-|scooter|49 cc', 'Agility 125': '2004-|scooter|125 cc', 'Agility 200': '2007-|scooter|163 cc',
    'People S 125': '2007-|scooter|125 cc', 'People S 200': '2007-|scooter|163 cc', 'People 300i': '2012-|scooter|299 cc',
    'Downtown 125': '2009-|scooter|125 cc', 'Downtown 300i': '2009-|scooter|299 cc', 'Downtown 350i': '2015-|scooter|321 cc',
    'Xciting 300i': '2008-|scooter|299 cc', 'Xciting 400': '2012-|scooter|398 cc', 'Xciting S 400': '2018-|scooter|399 cc',
    'Super 8 50': '2008-|scooter|49 cc', 'Super 8 125': '2008-|scooter|125 cc', 'Like 50': '2009-|scooter|49 cc', 'Like 125': '2009-|scooter|125 cc', 'Like 200': '2010-|scooter|163 cc',
    'Dink 50': '1997-|scooter|49 cc', 'Dink 125': '1997-|scooter|125 cc', 'Dink 200': '2007-|scooter|163 cc',
  },
  sym: {
    'Jet 4': '2004-|scooter|50 cc', 'Jet 14 125': '2015-|scooter|125 cc', 'Jet 14 200': '2015-|scooter|169 cc',
    'Symphony ST 125': '2015-|scooter|125 cc', 'Symphony ST 200': '2015-|scooter|169 cc', 'Symphony SR 125': '2015-|scooter|125 cc',
    'Fiddle II 125': '2009-|scooter|125 cc', 'Fiddle III 125': '2017-|scooter|125 cc', 'Orbit II 125': '2009-|scooter|125 cc', 'Orbit III 125': '2017-|scooter|125 cc',
    'Cruisym 125': '2018-|scooter|125 cc', 'Cruisym 300': '2018-|scooter|278 cc', 'Joymax Z 125': '2019-|scooter|125 cc', 'Joymax Z 300': '2019-|scooter|278 cc',
    'Maxsym 400': '2010-|scooter|399 cc', 'Maxsym 600i': '2013-|scooter|600 cc',
  },
  piaggio: {
    'Liberty 50': '1997-|scooter|49 cc', 'Liberty 125': '1997-|scooter|125 cc', 'Liberty 150': '2015-|scooter|155 cc',
    'Vespa Primavera 50': '2013-|scooter|49 cc', 'Vespa Primavera 125': '2013-|scooter|125 cc', 'Vespa Primavera 150': '2013-|scooter|155 cc',
    'Vespa Sprint 50': '2014-|scooter|49 cc', 'Vespa Sprint 125': '2014-|scooter|125 cc', 'Vespa Sprint 150': '2014-|scooter|155 cc',
    'Vespa GTS 125': '2003-|scooter|125 cc', 'Vespa GTS 300': '2003-|scooter|278 cc', 'Vespa LX 125': '2005-|scooter|125 cc',
    'Medley 125': '2016-|scooter|125 cc', 'Medley 150': '2016-|scooter|155 cc', 'Beverly 300': '2010-|scooter|278 cc', 'Beverly 400': '2020-|scooter|399 cc',
    'MP3 300': '2008-|scooter|278 cc', 'MP3 500': '2008-|scooter|493 cc',
  },
  vespa: {
    'PX 125': '1977-2017|scooter|125 cc', 'PX 150': '1977-2017|scooter|150 cc', 'LX 125': '2005-|scooter|125 cc',
  },
  peugeot: {
    'Kisbee 50': '2010-|scooter|49 cc', 'Kisbee 100': '2022-|scooter|101 cc', 'Tweet 125': '2010-|scooter|125 cc', 'Tweet 150': '2018-|scooter|150 cc',
    'Django 50': '2014-|scooter|49 cc', 'Django 125': '2014-|scooter|125 cc', 'Django 150': '2014-|scooter|151 cc',
    'Metropolis 400': '2013-|scooter|399 cc', 'Pulsion 125': '2018-|scooter|125 cc',
    'Speedfight 50': '1997-|scooter|49 cc', 'Speedfight 125': '2012-|scooter|125 cc',
  },
  benelli: {
    'TNT 125': '2017-|moto|124 cc', 'TNT 300': '2012-|moto|300 cc', 'TNT 600': '2015-|moto|600 cc',
    'TRK 251': '2020-|moto|249 cc', 'TRK 502': '2016-|moto|500 cc', 'TRK 502X': '2016-|moto|500 cc', 'TRK 702': '2023-|moto|698 cc',
    'Leoncino 250': '2020-|moto|249 cc', 'Leoncino 500': '2017-|moto|500 cc', 'Leoncino 800': '2023-|moto|754 cc',
    '502C': '2019-|moto|500 cc', '752S': '2019-|moto|754 cc',
  },
  ktm: {
    'Duke 125': '2011-|moto|125 cc', 'Duke 200': '2012-|moto|199 cc', 'Duke 250': '2017-|moto|248 cc', 'Duke 390': '2013-|moto|373 cc', 'Duke 690': '2008-|moto|690 cc', 'Duke 790': '2018-|moto|799 cc', 'Duke 890': '2020-|moto|889 cc',
    'RC 125': '2014-|moto|125 cc', 'RC 200': '2014-|moto|199 cc', 'RC 390': '2014-|moto|373 cc',
    'Adventure 390': '2020-|moto|373 cc', 'Adventure 790': '2019-|moto|799 cc', 'Adventure 890': '2021-|moto|889 cc', 'Adventure 1290': '2013-|moto|1301 cc',
    'EXC 250': '2005-|moto|249 cc', 'EXC 350': '2011-|moto|350 cc', 'SX 85': '2003-|moto|85 cc', 'SX 125': '1998-|moto|125 cc',
  },
  bmw: {
    'S 1000 RR': '2009-|moto|999 cc', 'S 1000 R': '2014-|moto|999 cc', 'S 1000 XR': '2015-|moto|999 cc',
    'R 1250 GS': '2018-|moto|1254 cc', 'R 1250 GS Adventure': '2018-|moto|1254 cc', 'R 1200 GS': '2004-2018|moto|1170 cc',
    'F 900 R': '2020-|moto|895 cc', 'F 900 XR': '2020-|moto|895 cc', 'F 850 GS': '2018-|moto|853 cc', 'F 750 GS': '2018-|moto|853 cc',
    'G 310 GS': '2016-|moto|313 cc', 'G 310 R': '2016-|moto|313 cc',
    'C 400 GT': '2019-|scooter|350 cc', 'C 400 X': '2018-|scooter|350 cc', 'CE 04': '2022-|scooter|0 cc',
    'K 1600 GTL': '2010-|moto|1649 cc',
  },
  'ducati': {
    'Panigale V4': '2018-|moto|1103 cc', 'Panigale V2': '2020-|moto|955 cc', 'Monster 821': '2014-2020|moto|821 cc', 'Monster 937': '2021-|moto|937 cc',
    'Multistrada 950': '2017-|moto|937 cc', 'Multistrada V4': '2021-|moto|1158 cc', 'Scrambler 800': '2015-|moto|803 cc', 'Streetfighter V4': '2020-|moto|1103 cc',
  },
  'triumph': {
    'Street Triple 765': '2017-|moto|765 cc', 'Trident 660': '2020-|moto|660 cc', 'Tiger 900': '2020-|moto|888 cc', 'Tiger 1200': '2011-|moto|1215 cc',
    'Bonneville T120': '2016-|moto|1200 cc', 'Bonneville T100': '2017-|moto|900 cc', 'Speed Twin 900': '2023-|moto|900 cc', 'Rocket 3': '2019-|moto|2458 cc',
  },
  forza: { // marque locale assembleur Tunisie
    'Lion 125': '2015-|scooter|125 cc', 'City 125': '2015-|scooter|125 cc', 'Trek 125': '2018-|moto|125 cc', 'Cub 110': '2015-|cyclo|110 cc',
  },
  zimota: {
    'ZT 125': '2014-|moto|125 cc', 'ZT 150': '2014-|moto|150 cc', 'ZT 200': '2016-|moto|200 cc', 'Fly 125': '2018-|scooter|125 cc',
  },
  mbk: {
    'Booster 50': '1989-|scooter|49 cc', 'Nitro 50': '1996-|scooter|49 cc', 'Stunt 50': '2000-|scooter|49 cc',
    'Flame 125': '1995-|scooter|125 cc', 'Skycruiser 125': '2006-|scooter|125 cc',
  },
};

// Téléphones : 'stockages (Go)|RAM (Go)|année de sortie'. Sources : fiches constructeurs, GSMArena.
const PHONES = {
  apple: {
    'iPhone 16 Pro Max': '256,512,1000|8|2024', 'iPhone 16 Pro': '128,256,512,1000|8|2024', 'iPhone 16 Plus': '128,256,512|8|2024', 'iPhone 16': '128,256,512|8|2024',
    'iPhone 15 Pro Max': '256,512,1000|8|2023', 'iPhone 15 Pro': '128,256,512,1000|8|2023', 'iPhone 15 Plus': '128,256,512|6|2023', 'iPhone 15': '128,256,512|6|2023',
    'iPhone 14 Pro Max': '128,256,512,1000|6|2022', 'iPhone 14 Pro': '128,256,512,1000|6|2022', 'iPhone 14 Plus': '128,256,512|6|2022', 'iPhone 14': '128,256,512|6|2022',
    'iPhone 13 Pro Max': '128,256,512,1000|6|2021', 'iPhone 13 Pro': '128,256,512,1000|6|2021', 'iPhone 13': '128,256,512|4|2021', 'iPhone 13 Mini': '128,256,512|4|2021',
    'iPhone 12 Pro Max': '128,256,512|6|2020', 'iPhone 12 Pro': '128,256,512|6|2020', 'iPhone 12': '64,128,256|4|2020', 'iPhone 12 Mini': '64,128,256|4|2020',
    'iPhone 11 Pro Max': '64,256,512|4|2019', 'iPhone 11 Pro': '64,256,512|4|2019', 'iPhone 11': '64,128,256|4|2019',
    'iPhone XS Max': '64,256,512|4|2018', 'iPhone XS': '64,256,512|4|2018', 'iPhone XR': '64,128,256|3|2018', 'iPhone X': '64,256|3|2017',
    'iPhone 8 Plus': '64,128,256|3|2017', 'iPhone 8': '64,128,256|2|2017', 'iPhone 7 Plus': '32,128,256|3|2016', 'iPhone 7': '32,128,256|2|2016',
    'iPhone 6s Plus': '16,32,64,128|2|2015', 'iPhone 6s': '16,32,64,128|2|2015', 'iPhone 6 Plus': '16,64,128|1|2014', 'iPhone 6': '16,64,128|1|2014',
    'iPhone SE (3e gen)': '64,128,256|4|2022', 'iPhone SE (2e gen)': '64,128,256|3|2020', 'iPhone SE': '16,32,64,128|2|2016',
  },
  samsung: {
    // Galaxy S
    'Galaxy S24 Ultra': '256,512,1000|12|2024', 'Galaxy S24+': '256,512|12|2024', 'Galaxy S24': '128,256,512|8|2024',
    'Galaxy S23 Ultra': '256,512,1000|8,12|2023', 'Galaxy S23+': '256,512|8|2023', 'Galaxy S23': '128,256,512|8|2023', 'Galaxy S23 FE': '128,256|8|2023',
    'Galaxy S22 Ultra': '128,256,512,1000|8,12|2022', 'Galaxy S22+': '128,256|8|2022', 'Galaxy S22': '128,256|8|2022',
    'Galaxy S21 Ultra': '128,256,512|12,16|2021', 'Galaxy S21+': '128,256|8|2021', 'Galaxy S21': '128,256|8|2021', 'Galaxy S21 FE': '128,256|6,8|2022',
    'Galaxy S20 Ultra': '128,256,512|12,16|2020', 'Galaxy S20+': '128,256,512|8,12|2020', 'Galaxy S20': '128,256,512|8,12|2020', 'Galaxy S20 FE': '128,256|6,8|2020',
    'Galaxy S10+': '128,512,1000|8,12|2019', 'Galaxy S10': '128,512|8|2019', 'Galaxy S10e': '128,256|6,8|2019', 'Galaxy S10 Lite': '128,512|6,8|2020',
    'Galaxy S9+': '64,128,256|6|2018', 'Galaxy S9': '64,128,256|4|2018', 'Galaxy S8+': '64,128|4|2017', 'Galaxy S8': '64,128|4|2017',
    // Galaxy A (volume Tunisie)
    'Galaxy A55': '128,256|8,12|2024', 'Galaxy A54': '128,256|6,8|2023', 'Galaxy A53': '128,256|4,6,8|2022', 'Galaxy A52': '128,256|4,6,8|2021', 'Galaxy A51': '128,256|4,6,8|2019',
    'Galaxy A35': '128,256|6,8|2024', 'Galaxy A34': '128,256|6,8|2023', 'Galaxy A33': '128|6|2022', 'Galaxy A32': '64,128|4,6,8|2022', 'Galaxy A31': '64,128|4,6|2020', 'Galaxy A30': '32,64|3,4|2019',
    'Galaxy A25': '128,256|6,8|2024', 'Galaxy A24': '128|4,6,8|2023', 'Galaxy A23': '64,128|4,6|2022', 'Galaxy A22': '64,128|4,6|2021', 'Galaxy A21s': '32,64,128|3,4,6|2020', 'Galaxy A20': '32|3|2019',
    'Galaxy A15': '128,256|4,6,8|2023', 'Galaxy A14': '64,128|4,6|2023', 'Galaxy A13': '32,64,128|3,4,6|2022', 'Galaxy A12': '32,64,128|3,4,6|2020', 'Galaxy A11': '32|2,3|2020', 'Galaxy A10': '32|2|2019',
    'Galaxy A05': '64,128|4,6|2023', 'Galaxy A05s': '64,128|4,6|2023', 'Galaxy A04': '32,64|3,4|2022', 'Galaxy A04s': '32,64,128|3,4|2022', 'Galaxy A03': '32,64|3,4|2021', 'Galaxy A03s': '32,64|3,4|2021', 'Galaxy A03 Core': '16,32|1,2|2021',
    // Galaxy M
    'Galaxy M34': '128|6,8|2023', 'Galaxy M33': '128|6,8|2022', 'Galaxy M32': '64,128|4,6,8|2021', 'Galaxy M23': '128|4,6|2022', 'Galaxy M14': '64,128|4,6|2023',
    'Galaxy M54': '128,256|8|2023', 'Galaxy M53': '128,256|6,8|2022', 'Galaxy M52': '128|6,8|2021',
    // Galaxy Note
    'Galaxy Note 20 Ultra': '256,512|12|2020', 'Galaxy Note 20': '256|8|2020', 'Galaxy Note 10+': '256,512|12|2019', 'Galaxy Note 10': '256|8|2019', 'Galaxy Note 9': '128,512|6,8|2018', 'Galaxy Note 8': '64,128,256|6|2017',
    // Galaxy Z
    'Galaxy Z Fold 5': '256,512,1000|12|2023', 'Galaxy Z Fold 4': '256,512,1000|12|2022', 'Galaxy Z Fold 3': '256,512|12|2021',
    'Galaxy Z Flip 5': '256,512|8|2023', 'Galaxy Z Flip 4': '128,256,512|8|2022', 'Galaxy Z Flip 3': '128,256|8|2021',
  },
  xiaomi: {
    // Xiaomi phares
    'Xiaomi 14 Ultra': '256,512,1000|12,16|2024', 'Xiaomi 14 Pro': '256,512,1000|12,16|2023', 'Xiaomi 14': '256,512|12|2023',
    'Xiaomi 13 Ultra': '256,512,1000|12,16|2023', 'Xiaomi 13 Pro': '256,512|12|2023', 'Xiaomi 13': '128,256,512|8,12|2023', 'Xiaomi 13T Pro': '256,512,1000|12,16|2023', 'Xiaomi 13T': '256|8,12|2023',
    'Xiaomi 12 Pro': '128,256|8,12|2022', 'Xiaomi 12': '128,256|8,12|2022', 'Xiaomi 12T Pro': '128,256|8,12|2022', 'Xiaomi 12T': '128,256|8|2022',
    'Xiaomi 11T Pro': '128,256|8,12|2021', 'Xiaomi 11T': '128,256|8|2021', 'Mi 11 Lite': '64,128|6,8|2021',
    'Mi 10T Pro': '128,256|8|2020', 'Mi 10T': '128|6,8|2020', 'Mi 9T Pro': '64,128|6,8|2019', 'Mi 9T': '64,128|6|2019',
    // Redmi Note
    'Redmi Note 13 Pro+': '256,512|8,12|2024', 'Redmi Note 13 Pro': '256,512|8,12|2024', 'Redmi Note 13': '128,256|6,8|2024',
    'Redmi Note 12 Pro+': '256|8,12|2022', 'Redmi Note 12 Pro': '128,256|6,8|2022', 'Redmi Note 12': '64,128,256|4,6,8|2023', 'Redmi Note 12S': '128,256|6,8|2023',
    'Redmi Note 11 Pro': '64,128,256|6,8|2022', 'Redmi Note 11': '64,128|4,6|2022', 'Redmi Note 11S': '64,128|6,8|2022',
    'Redmi Note 10 Pro': '64,128|6,8|2021', 'Redmi Note 10': '64,128|4,6|2021', 'Redmi Note 10S': '64,128|6,8|2021',
    'Redmi Note 9 Pro': '64,128|6|2020', 'Redmi Note 9': '64,128|3,4|2020', 'Redmi Note 9S': '64,128|4,6|2020',
    'Redmi Note 8 Pro': '64,128|6,8|2019', 'Redmi Note 8': '32,64,128|3,4,6|2019', 'Redmi Note 7': '32,64,128|3,4|2019',
    // Redmi
    'Redmi 13C': '128,256|4,6,8|2023', 'Redmi 12C': '32,64,128|3,4,6|2022', 'Redmi 12': '128,256|4,8|2023', 'Redmi 10C': '32,64,128|3,4|2022', 'Redmi 10': '64,128|4,6|2021', 'Redmi 9A': '32,64|2,3|2020', 'Redmi 9C': '32,64|2,3,4|2020', 'Redmi 9': '32,64,128|3,4|2020',
    'Redmi A3': '64,128|3,4|2024', 'Redmi A2': '32,64|2,3|2023', 'Redmi A1': '32,64|2,3|2022',
    // Poco
    'Poco X6 Pro': '256,512|8,12|2024', 'Poco X6': '256,512|8,12|2024', 'Poco X5 Pro': '128,256|6,8|2023', 'Poco X5': '128,256|6,8|2023', 'Poco X4 Pro': '128,256|6,8|2022', 'Poco X3 Pro': '128,256|6,8|2021',
    'Poco F5 Pro': '256,512|8,12|2023', 'Poco F5': '256,512|8,12|2023', 'Poco F4': '128,256|6,8,12|2022',
    'Poco M6 Pro': '128,256|8,12|2024', 'Poco M5': '64,128|4,6|2022', 'Poco M4 Pro': '64,128|4,6,8|2021', 'Poco C65': '128,256|6,8|2023', 'Poco C55': '64,128,256|4,6|2023',
  },
  oppo: {
    'Find X7 Ultra': '256,512,1000|12,16|2024', 'Find X7': '256,512|12,16|2024', 'Find X6 Pro': '256,512|12,16|2023', 'Find X5 Pro': '256,512|12|2022', 'Find X5': '128,256|8|2022',
    'Reno 11 Pro': '256,512|8,12|2024', 'Reno 11': '256|8,12|2024', 'Reno 10 Pro': '256|8,12|2023', 'Reno 10': '256|8|2023', 'Reno 9 Pro': '256|8,12|2022', 'Reno 8 Pro': '128,256|8,12|2022', 'Reno 8': '128,256|8|2022', 'Reno 7': '128,256|8|2022', 'Reno 6': '128|8|2021', 'Reno 5': '128|8|2020',
    A98: '256|8|2023', A79: '128,256|4,6,8|2023', A78: '128,256|8|2023', A77: '128|4,6,8|2022', A76: '128|4,6|2022', A74: '128|4,6,8|2021', A73: '128|6,8|2020', A72: '128|6|2020', A71: '128|6,8|2020',
    A58: '128|6,8|2023', A57: '64,128|4|2022', A55: '64,128|4,6|2021', A54: '64,128|4,6|2021', A53: '64,128|4,6|2020', A52: '64,128|6|2020',
    A38: '128|4|2023', A17: '64,128|4|2022', A18: '64,128|4|2023', A15: '32,64|3,4|2020', A16: '32,64,128|3,4|2021', A12: '32,64|3,4|2020', A11: '32,64|3,4|2020', A9: '64,128|4,8|2019', A5: '32,64,128|3,4|2019',
  },
  realme: {
    'GT 5 Pro': '256,512,1000|12,16|2024', 'GT 5': '256,512,1000|8,12,16|2023', 'GT Neo 5': '256,512,1000|8,12,16|2023', 'GT 2 Pro': '128,256,512|8,12|2022', 'GT 2': '128,256|8,12|2022', 'GT Neo 3': '128,256|8,12|2022', 'GT Master': '128,256|6,8|2021',
    '12 Pro+': '256,512|8,12|2024', '12 Pro': '256,512|8,12|2024', '11 Pro+': '256,512|8,12|2023', '11 Pro': '128,256|8,12|2023', '11': '128,256|8|2023', '10 Pro+': '128,256|8,12|2023', '10 Pro': '128,256|6,8,12|2023', '10': '128|4,6,8|2023', '9 Pro+': '128,256|6,8|2022', '9 Pro': '128,256|6,8|2022',
    C67: '128,256|6,8|2023', C65: '128,256|6,8|2024', C55: '128,256|6,8|2023', C53: '128,256|6,8|2023', C51: '64,128|4|2023', C35: '64,128|4|2022', C33: '64,128|4|2022', C31: '32,64|3,4|2021',
    'Narzo 60 Pro': '256|8,12|2023', 'Narzo 60': '128,256|8|2023', 'Narzo 50 Pro': '128,256|6,8|2022', 'Narzo 50': '64,128|4,6|2022',
  },
  honor: {
    'Magic 6 Pro': '256,512,1000|12,16|2024', 'Magic 6': '256,512|12|2024', 'Magic 5 Pro': '256,512|12|2023', 'Magic 5': '256,512|12|2023', 'Magic 4 Pro': '128,256,512|8,12|2022',
    '100 Pro': '256,512,1000|8,12,16|2023', '100': '256,512|12|2023', '90 Pro': '256,512|12,16|2023', '90': '256,512|8,12|2023', '80 Pro': '256,512|8,12|2022', '80': '128,256|8,12|2022', '70': '128,256|8|2022',
    'X9b': '256|8,12|2024', 'X9a': '256|8,12|2023', 'X8b': '128,256|8|2024', 'X8a': '128,256|6,8|2023', 'X7b': '128,256|6,8|2023', 'X7a': '128|4,6|2023', 'X6': '64,128|4|2022', 'X5': '64|4|2022',
    '50 Pro': '256,512|8,12|2023', '50': '128,256|8,12|2023', '20 Pro': '256|6,8|2019', '10 Lite': '128|4|2019',
  },
  huawei: {
    'P60 Pro': '256,512,1000|8,12|2023', 'P60': '256,512|8,12|2023', 'P50 Pro': '256,512|8,12|2022', 'P50': '128,256|8|2022', 'P40 Pro+': '512|8|2020', 'P40 Pro': '256,512|8|2020', 'P40': '128|8|2020', 'P30 Pro': '128,256,512|6,8|2019', 'P30 Lite': '64,128|4,6|2019', 'P30': '64,128|6,8|2019',
    'Mate 60 Pro': '256,512,1000|12|2023', 'Mate 50 Pro': '256,512|8|2022', 'Mate 40 Pro': '256,512|8|2020', 'Mate 30 Pro': '256|8|2019',
    'Nova 12 Pro': '256,512|8,12|2024', 'Nova 11 Pro': '256,512|8|2023', 'Nova 11': '256|8|2023', 'Nova 10 Pro': '256|8|2022', 'Nova 10': '128,256|8|2022', 'Nova 9': '128,256|8|2021', 'Nova 8i': '128|8|2021',
    'Y9': '64,128|4,6|2019', 'Y9a': '128|6,8|2020', 'Y9s': '128|6|2019', 'Y7p': '64|4|2020', 'Y7': '32|3|2019', 'Y6p': '64|3,4|2020', 'Y6s': '32,64|3|2019',
  },
  infinix: {
    'Zero 30 5G': '256|8,12|2023', 'Zero 30 4G': '256|8|2023', 'Zero 20': '128,256|8|2022', 'Zero X Pro': '128|8|2021',
    'Note 40 Pro+': '256|12|2024', 'Note 40 Pro': '128,256|8,12|2024', 'Note 40': '256|8|2024', 'Note 30 Pro': '128,256|8|2023', 'Note 30 VIP': '256|8,12|2023', 'Note 30': '128,256|8|2023', 'Note 12 Pro': '128,256|8|2022', 'Note 12': '64,128|4,8|2022',
    'Hot 40 Pro': '128,256|8|2023', 'Hot 40i': '128,256|4,8|2023', 'Hot 40': '128,256|8|2023', 'Hot 30 Play': '128,256|4,8|2023', 'Hot 30i': '64,128|4|2023', 'Hot 30': '128,256|4,8|2023', 'Hot 20 Play': '64,128|4,6|2022', 'Hot 20': '128|4,6|2022',
    'Smart 8 Pro': '128|4|2023', 'Smart 8': '64,128|3,4|2023', 'Smart 7': '32,64|2,3,4|2022', 'Smart 6': '32,64|2,3|2021',
  },
  tecno: {
    'Phantom V Flip': '256|8|2023', 'Phantom V Fold': '256,512|12|2023', 'Phantom X2 Pro': '256|8,12|2022', 'Phantom X2': '256|8,12|2022',
    'Camon 30 Pro': '256,512|8,12|2024', 'Camon 30': '256,512|8,12|2024', 'Camon 20 Pro': '256|8|2023', 'Camon 20': '128,256|8|2023', 'Camon 19 Pro': '128|8|2022', 'Camon 19': '128|6,8|2022',
    'Spark 20 Pro+': '256|8|2024', 'Spark 20 Pro': '128,256|8|2024', 'Spark 20': '128,256|8|2023', 'Spark 10 Pro': '128,256|8|2023', 'Spark 10': '128|4,8|2023', 'Spark 9 Pro': '128|4,6|2022', 'Spark 9': '128|2,4|2022',
    'Pova 6 Pro': '256|12|2024', 'Pova 6': '256|8,12|2024', 'Pova 5 Pro': '128,256|8|2023', 'Pova 5': '128,256|8|2023', 'Pova 4': '128|4,8|2022',
    'Pop 8': '64,128|3,4|2023', 'Pop 7 Pro': '64|4|2023', 'Pop 7': '64|4|2023', 'Pop 6': '32,64|2,3,4|2022',
  },
  vivo: {
    X100: '256,512|12,16|2023', 'X90 Pro': '256,512|12|2022', 'X80 Pro': '256,512|8,12|2022',
    V30: '256,512|8,12|2024', V29: '128,256|8,12|2023', V27: '256|8,12|2023', V25: '128,256|8,12|2022', V23: '128,256|8,12|2022', V21: '128,256|8|2021',
    Y100: '128,256|8|2023', Y78: '128,256|8|2023', Y36: '128,256|8|2023', Y33s: '128|8|2021', Y27: '128,256|6,8|2023', Y22: '64,128|4|2022', Y21: '64,128|4,6|2021', Y20: '64,128|4,6|2020', Y17s: '64,128|4,6|2023', Y16: '64,128|3,4|2022', Y15s: '32,64|3,4|2022', Y12: '32,64|3,4|2019', Y11: '32,64|3,4|2019',
    iQOO12: '256,512|12,16|2023', 'iQOO Neo 9': '256|12,16|2024',
  },
  google: {
    'Pixel 8 Pro': '128,256,512,1000|12|2023', 'Pixel 8': '128,256|8|2023', 'Pixel 7 Pro': '128,256,512|12|2022', 'Pixel 7': '128,256|8|2022', 'Pixel 7a': '128|8|2023',
    'Pixel 6 Pro': '128,256,512|12|2021', 'Pixel 6': '128,256|8|2021', 'Pixel 6a': '128|6|2022', 'Pixel 5': '128|8|2020', 'Pixel 4a': '128|6|2020', 'Pixel 4': '64,128|6|2019',
  },
  oneplus: {
    '12': '256,512|12,16|2024', '11': '128,256|8,16|2023', '10 Pro': '128,256|8,12|2022', '10T': '128,256|8,12,16|2022', '9 Pro': '128,256|8,12|2021', '9': '128,256|8,12|2021', '8T': '128,256|8,12|2020', '8 Pro': '128,256|8,12|2020', '8': '128,256|8,12|2020', '7T Pro': '256|8,12|2019', '7T': '128,256|8|2019', '7 Pro': '128,256|6,8,12|2019',
    'Nord 3': '128,256|8,16|2023', 'Nord CE 3': '128,256|8,12|2023', 'Nord 2T': '128,256|8,12|2022', 'Nord 2': '128,256|6,8,12|2021', 'Nord CE': '128,256|6,8,12|2021',
    'Open': '512|16|2023',
  },
  nokia: {
    'G22': '64,128|4,6|2023', 'G21': '64,128|4|2022', 'G20': '64|4|2020', 'G11': '32,64|3,4|2022', 'G10': '32,64|3,4|2021',
    'C32': '64,128|4|2023', 'C22': '64|2,3|2023', 'C21': '32,64|2,3|2022', 'C12': '64|3|2023', 'C02': '32|2|2023', 'C01': '16,32|1,2|2021',
    'X30': '128,256|8|2022', 'X20': '128|6,8|2021', 'X10': '64,128|4,6|2021',
    '8.3': '64,128|6,8|2020', '7.2': '64,128|4,6|2019', '5.4': '64,128|4,6|2021', '2.4': '32,64|2,3|2020',
    '110 2023': '0|0|2023', '105 2023': '0|0|2023', '150 2023': '0|0|2023', '225 4G': '0|0|2020', '5310': '0|0|2020', '8210 4G': '0|0|2022',
  },
  itel: {
    'Vision 3': '32,64|2,3|2022', 'Vision 3 Plus': '64,128|3,4|2022', 'A70': '128|3,4|2023', 'A58': '64|3,4|2022', 'A56': '32|2|2021',
    'S23': '128|4,8|2023', 'P55': '64,128|4,8|2023', 'P40': '32,64|2,3|2021', 'P38': '32,64|3,4|2021',
    'it5631': '0|0|2021', 'it2163': '0|0|2021',
  },
  nothing: {
    'Phone (2)': '128,256,512|8,12|2023', 'Phone (1)': '128,256,512|8,12|2022', 'Phone (2a)': '128,256|8,12|2024',
  },
  asus: {
    'ROG Phone 8 Pro': '256,512,1000|12,16,24|2024', 'ROG Phone 7': '256,512|12,16|2023', 'ROG Phone 6': '128,256,512|8,12,16|2022', 'Zenfone 10': '128,256,512|8,16|2023', 'Zenfone 9': '128,256|8,16|2022',
  },
  'lg': {
    'Velvet': '128|6,8|2020', 'G8': '128|6|2019', 'Wing': '128,256|8|2020', 'K52': '64|4|2020',
  },
};

// PC portables et de bureau (format : 'écran|CPU|RAM|stockage|année').
// CPU : liste séparée par virgule (ex : i5,i7). RAM / stockage en Go.
const COMPUTERS = {
  hp: {
    'Pavilion 15': '15|i5,i7,r5,r7|8,16|256,512,1000|2023',
    'Pavilion 14': '14|i5,i7,r5,r7|8,16|256,512|2023',
    'EliteBook 840': '14|i5,i7|8,16,32|256,512,1000|2022',
    'EliteBook 850': '15|i5,i7|8,16,32|256,512,1000|2022',
    'ProBook 450': '15|i3,i5,i7|8,16|256,512|2022',
    'Omen 16': '16|i7,i9,r7|16,32|512,1000|2023',
    'Victus 15': '15|i5,i7,r5|8,16|256,512|2023',
    'Spectre x360 14': '14|i5,i7|8,16,32|512,1000|2023',
    'EliteDesk 800': '0|i5,i7|8,16|256,512,1000|2022',
    'Chromebook 14': '14|i3,i5|4,8|64,128,256|2022',
  },
  dell: {
    'Inspiron 15': '15|i3,i5,i7,r5,r7|8,16|256,512,1000|2023',
    'Inspiron 14': '14|i3,i5,i7|8,16|256,512|2023',
    'Latitude 5420': '14|i5,i7|8,16,32|256,512,1000|2022',
    'Latitude 5520': '15|i5,i7|8,16,32|256,512,1000|2022',
    'Vostro 3510': '15|i3,i5,i7|8,16|256,512|2022',
    'XPS 13': '13|i5,i7|8,16,32|256,512,1000|2023',
    'XPS 15': '15|i7,i9|16,32,64|512,1000,2000|2023',
    'XPS 17': '17|i7,i9|16,32,64|512,1000,2000|2023',
    'Alienware m15': '15|i7,i9|16,32|512,1000|2022',
    'G15': '15|i5,i7,r5,r7|8,16|512,1000|2023',
    'Precision 5570': '15|i7,i9|16,32,64|512,1000,2000|2022',
  },
  lenovo: {
    'ThinkPad X1 Carbon': '14|i5,i7|8,16,32|256,512,1000|2023',
    'ThinkPad T14': '14|i5,i7,r5,r7|8,16,32|256,512,1000|2023',
    'ThinkPad T15': '15|i5,i7|8,16,32|256,512,1000|2022',
    'ThinkPad L15': '15|i3,i5,i7|8,16|256,512|2022',
    'ThinkPad E15': '15|i3,i5,i7,r5,r7|8,16|256,512|2022',
    'IdeaPad 3': '15|i3,i5,i7,r5,r7|4,8,16|128,256,512|2023',
    'IdeaPad 5': '15|i5,i7,r5,r7|8,16|256,512|2023',
    'Legion 5 Pro': '16|i7,i9,r7,r9|16,32|512,1000|2023',
    'Legion 7': '16|i7,i9,r7,r9|16,32,64|1000,2000|2023',
    'Yoga 7i': '14|i5,i7|8,16|256,512|2023',
    'Yoga Slim 7': '14|i5,i7,r5,r7|8,16,32|512,1000|2023',
    'ThinkCentre M70': '0|i3,i5,i7|8,16|256,512|2022',
  },
  asus: {
    'VivoBook 15': '15|i3,i5,i7,r5,r7|8,16|256,512|2023',
    'VivoBook 14': '14|i3,i5,i7,r5|8,16|256,512|2023',
    'ZenBook 14': '14|i5,i7|8,16,32|512,1000|2023',
    'ZenBook 15': '15|i7,i9|16,32|512,1000|2023',
    'ROG Strix G15': '15|i7,i9,r7,r9|16,32|512,1000|2023',
    'ROG Zephyrus G14': '14|r7,r9|16,32|512,1000|2023',
    'TUF Gaming F15': '15|i5,i7|8,16|512,1000|2023',
    'ExpertBook B9': '14|i5,i7|8,16,32|512,1000|2022',
  },
  acer: {
    'Aspire 5': '15|i3,i5,i7,r5,r7|8,16|256,512|2023',
    'Aspire 3': '15|i3,i5,r3,r5|4,8|128,256|2023',
    'Aspire 7': '15|i5,i7,r5,r7|8,16|512,1000|2023',
    'Nitro 5': '15|i5,i7,r5,r7|8,16|512,1000|2023',
    'Predator Helios 300': '15|i7,i9|16,32|512,1000|2023',
    'Swift 3': '14|i5,i7,r5,r7|8,16|256,512|2023',
    'Swift 5': '14|i5,i7|8,16|512,1000|2023',
    'TravelMate P2': '14|i3,i5,i7|8,16|256,512|2022',
    'Chromebook 314': '14|i3,i5|4,8|64,128|2022',
  },
  apple: {
    'MacBook Air M1': '13|m1|8,16|256,512,1000,2000|2020',
    'MacBook Air M2': '13|m2|8,16,24|256,512,1000,2000|2022',
    'MacBook Air M2 15"': '15|m2|8,16,24|256,512,1000,2000|2023',
    'MacBook Air M3': '13|m2|8,16,24|256,512,1000,2000|2024',
    'MacBook Pro 13 M1': '13|m1|8,16|256,512,1000,2000|2020',
    'MacBook Pro 13 M2': '13|m2|8,16,24|256,512,1000,2000|2022',
    'MacBook Pro 14 M3': '14|m2|8,16,24,36|512,1000,2000|2023',
    'MacBook Pro 16 M3': '16|m2|16,32,64,96|512,1000,2000|2023',
    'iMac 24 M3': '24|m2|8,16,24|256,512,1000,2000|2023',
    'Mac Mini M2': '0|m2|8,16,24|256,512,1000,2000|2023',
  },
  msi: {
    'Modern 14': '14|i5,i7|8,16|512,1000|2023',
    'Modern 15': '15|i5,i7|8,16|512,1000|2023',
    'Katana GF66': '15|i5,i7|8,16|512,1000|2023',
    'Katana 17': '17|i7,i9|16,32|512,1000|2023',
    'Raider GE78': '17|i7,i9|16,32,64|1000,2000|2023',
    'Stealth 15': '15|i7,i9|16,32|512,1000|2023',
    'Prestige 14': '14|i5,i7|8,16|512,1000|2023',
  },
  toshiba: {
    'Satellite Pro C50': '15|i3,i5,i7|8,16|256,512|2022',
    'Tecra A50': '15|i5,i7|8,16|256,512|2022',
    'Portege X30': '13|i5,i7|8,16|256,512|2022',
  },
  samsung: {
    'Galaxy Book3': '15|i5,i7|8,16|256,512|2023',
    'Galaxy Book3 Pro': '14|i5,i7|16,32|512,1000|2023',
    'Galaxy Book3 Ultra': '16|i7,i9|16,32|512,1000|2023',
    'Chromebook 4': '11|i3,i5|4,8|64,128|2022',
  },
  huawei: {
    'MateBook D14': '14|i3,i5,i7,r5,r7|8,16|256,512|2023',
    'MateBook D15': '15|i3,i5,i7,r5,r7|8,16|256,512|2023',
    'MateBook X Pro': '14|i5,i7|16,32|512,1000|2023',
    'MateBook 14': '14|i5,i7|8,16|512,1000|2023',
    'MateStation': '0|i3,i5,i7|8,16|256,512|2022',
  },
  microsoft: {
    'Surface Laptop 5': '13|i5,i7|8,16,32|256,512,1000|2022',
    'Surface Laptop 4': '13|i5,i7,r5,r7|8,16,32|256,512,1000|2021',
    'Surface Pro 9': '13|i5,i7|8,16,32|128,256,512,1000|2022',
    'Surface Pro 8': '13|i3,i5,i7|8,16|128,256,512,1000|2021',
    'Surface Book 3': '13|i5,i7|8,16,32|256,512,1000|2020',
  },
};

// Téléviseurs (format : 'tailles pouces|dalle|résolution|année').
// dalle : LED, QLED, OLED, Mini-LED, NanoCell ; résolution : HD, FHD, 4K, 8K.
const TVS = {
  samsung: {
    'QN900C': '65,75,85|Neo QLED|8K|2023', 'QN95C': '55,65,75,85|Neo QLED|4K|2023', 'QN90C': '43,50,55,65,75,85|Neo QLED|4K|2023', 'QN85C': '55,65,75,85|Neo QLED|4K|2023',
    'Q80C': '50,55,65,75,85|QLED|4K|2023', 'Q70C': '55,65,75,85|QLED|4K|2023', 'Q60C': '32,43,50,55,65,75,85|QLED|4K|2023',
    'S95C': '55,65,77|OLED|4K|2023', 'S90C': '55,65,77|OLED|4K|2023',
    'CU8000': '43,50,55,65,75,85|LED|4K|2023', 'CU7000': '43,50,55,65,75|LED|4K|2023', 'BU8500': '43,50,55,65,75|LED|4K|2022',
    'The Frame': '32,43,50,55,65,75,85|QLED|4K|2023',
  },
  lg: {
    'C3 OLED': '42,48,55,65,77,83|OLED|4K|2023', 'C2 OLED': '42,48,55,65,77,83|OLED|4K|2022', 'B3 OLED': '55,65,77|OLED|4K|2023', 'G3 OLED': '55,65,77,83|OLED|4K|2023',
    'QNED 85': '55,65,75,86|Mini-LED QNED|4K|2023', 'QNED 90': '55,65,75,86|Mini-LED QNED|4K|2023',
    'NanoCell 75': '43,50,55,65,75|NanoCell|4K|2023', 'NanoCell 80': '55,65,75,86|NanoCell|4K|2023',
    'UQ7500': '43,50,55,65,75,86|LED|4K|2023', 'UR78': '43,50,55,65,75,86|LED|4K|2023', 'LM6300': '32,43|LED|FHD|2022',
  },
  sony: {
    'A95L OLED': '55,65,77|QD-OLED|4K|2023', 'A80L OLED': '55,65,77,83|OLED|4K|2023', 'A75L OLED': '55,65,77|OLED|4K|2023',
    'X95L': '65,75,85|Mini-LED|4K|2023', 'X90L': '55,65,75,85,98|LED|4K|2023', 'X85L': '43,50,55,65,75,85|LED|4K|2023', 'X80L': '43,50,55,65,75,85|LED|4K|2023',
    'W830': '32,43|LED|HD,FHD|2022',
  },
  tcl: {
    'C845': '55,65,75,85|Mini-LED|4K|2023', 'C745': '50,55,65,75,85|QLED|4K|2023', 'C645': '43,50,55,65,75,85|QLED|4K|2023', 'C635': '43,50,55,65,75|QLED|4K|2023',
    'P735': '43,50,55,65,75|LED|4K|2023', 'P635': '43,50,55,65,75,85|LED|4K|2023', 'S5400': '32,40,43|LED|FHD|2023',
  },
  hisense: {
    'U8K': '55,65,75,85|Mini-LED|4K|2023', 'U7K': '55,65,75,85|LED|4K|2023', 'U6K': '50,55,65,75|LED|4K|2023',
    'E7K': '43,50,55,65,75|QLED|4K|2023', 'A7K': '43,50,55,65,75|LED|4K|2023', 'A4K': '32,40,43|LED|HD,FHD|2023',
  },
  philips: {
    'OLED+ 937': '55,65,77|OLED|4K|2023', 'OLED 807': '48,55,65,77|OLED|4K|2022',
    'PUS8807': '43,50,55,65,75,86|LED|4K|2022', 'PUS7607': '43,50,55,65,75|LED|4K|2022', 'PHS5507': '32,43|LED|HD,FHD|2022',
  },
  toshiba: {
    'U7K': '43,50,55,65,75|LED|4K|2023', 'C350': '43,50,55,65|LED|4K|2022', 'L3045': '32,43|LED|HD,FHD|2022',
  },
  condor: {
    'Smart LED 4K': '43,50,55,65,75|LED|4K|2023', 'Smart LED FHD': '32,40,43|LED|FHD|2023', 'Smart LED HD': '24,32|LED|HD|2023',
  },
  xiaomi: {
    'TV A2': '43,50,55,65|LED|4K|2022', 'TV A Pro': '43,55,65|LED|4K|2023', 'TV Q2': '50,55,65|QLED|4K|2023',
  },
};

// Marques de mode les plus vendues en Tunisie (proposées dans le champ « Marque », saisie libre possible).
export const FASHION_BRANDS = ['Zara', 'H&M', 'Mango', 'Bershka', 'Pull&Bear', 'Stradivarius', 'Massimo Dutti', 'LC Waikiki', 'DeFacto', 'Koton', 'Celio', 'Jules', 'Kiabi', 'Tom Tailor',
  'Nike', 'Adidas', 'Puma', 'Reebok', 'New Balance', 'Skechers', 'Vans', 'Converse', 'Lacoste', 'Tommy Hilfiger', 'Calvin Klein', 'Levi\'s', 'Ralph Lauren', 'Hugo Boss',
  'Guess', 'Michael Kors', 'Louis Vuitton', 'Gucci', 'Dior', 'Chanel', 'Casio', 'Rolex', 'Fossil', 'Swatch', 'Tissot', 'Seiko', 'Daniel Wellington', 'Sacha', 'Bata', 'Kito',
  'Under Armour', 'Decathlon', 'Quechua', 'Domyos', 'Kalenji', 'Kipsta', 'Jack & Jones', 'Only', 'Vero Moda', 'Mustang', 'Diesel', 'G-Star', 'Timberland', 'Dr. Martens', 'The North Face', 'Columbia',
  'Armani', 'Prada', 'Versace', 'Burberry', 'Hermès', 'Balenciaga', 'Fendi', 'Salvatore Ferragamo', 'Yves Saint Laurent', 'Zadig & Voltaire'];

// Finitions / trims génériques (hors des trims propres aux modèles) — Rjab s'en sert pour deviner le niveau d'équipement.
export const GENERIC_TRIMS = [
  'Access', 'Base', 'Standard', 'Classic', 'Essentiel', 'Life', 'Comfort', 'Confort', 'Dynamic', 'Dynamique',
  'Intens', 'Business', 'Executive', 'Edition', 'Edition One', 'Premium', 'Deluxe', 'Luxury', 'Prestige', 'Elite',
  'Trendline', 'Comfortline', 'Highline', 'Style', 'Elegance', 'Progressive', 'Advantage', 'Advance',
  'Sport', 'Sport Line', 'S Line', 'M Sport', 'R-Line', 'RS', 'RS Line', 'GT', 'GT Line', 'GTI', 'GTD', 'GTE',
  'ST', 'ST Line', 'ST-Line', 'OPC', 'GSi', 'Nismo', 'AMG', 'AMG Line', 'JCW', 'John Cooper Works',
  'Allure', 'Active', 'Techno', 'Esprit Alpine', 'Equilibre', 'Evolution', 'Signature', 'Night', 'Pack', 'Shine', 'Feel',
  'Trophy', 'Red Edition', 'Black Edition', 'Dark Edition', 'White Edition', 'Anniversary', 'First Edition', 'Launch Edition',
  'Stepway', 'Journey', 'Extreme', 'Cross', 'Scout', 'Alltrack', 'Cross Country', 'Trekking', '4x4', 'Allgrip',
  'Trek', 'Adventure', 'Wildtrak', 'Raptor', 'Trailhawk', 'Rubicon', 'Overland', 'Sahara', 'Legend', 'Invincible', 'ZX', 'VX', 'VXR', 'GX', 'GXL', 'VXL', 'TXL',
];

// Mots-clés motorisations (pour reconnaître dans un texte libre un code moteur et deviner carburant + boîte).
// Chaque règle : { re: RegExp, fuel?, gearbox? }
export const ENGINE_HINTS = [
  // Boîte explicite
  { re: /(?<![\p{L}\d])(dsg|edc|tct|at|aut\.?|automatique|auto|boite auto|otomatik|8g|9g|7-speed|6at|8at|cvt|dct|tcs|stronic|tiptronic|powershift|multitronic|اوتوماتيك)(?![\p{L}\d])/iu, gearbox: 'auto' },
  { re: /(?<![\p{L}\d])(manuelle|boite manuelle|mt|manuel|5mt|6mt|يدوية)(?![\p{L}\d])/iu, gearbox: 'manual' },
  // Essence turbo
  { re: /(?<![\p{L}\d])(tsi|tfsi|t-gdi|tgdi|t gdi|pure ?tech|tce|th?p|ecoboost|turbo essence|skyactiv-g|t-jet|multiair|mpi|vti|vvt-i|i-vtec|vtec turbo|dualjet|boosterjet|tig|t-sport|dinamic|igt|t-cross|1\.0 tsi|1\.2 tsi|1\.4 tsi|1\.5 tsi|1\.6 tsi|1\.8 tsi|2\.0 tsi|1\.2 puretech|1\.4 turbo|1\.5 turbo|1\.0 ecoboost|1\.5 ecoboost|2\.0 ecoboost|0\.9 tce|1\.0 tce|1\.3 tce|1\.6 tce|t gdi|bens ?ene)(?![\p{L}\d])/iu, fuel: 'essence' },
  // Diesel
  { re: /(?<![\p{L}\d])(hdi|blue ?hdi|dci|cdti|tdci|tdi|crdi|multijet|djet|skyactiv-d|mjet|mjt|bluemotion|dtec|i-dtec|dddi|ddis|mhawk|crde|d-4d|d4d|2\.0 hdi|1\.5 hdi|1\.6 hdi|1\.9 hdi|1\.4 hdi|2\.0 tdi|1\.6 tdi|1\.5 dci|1\.6 dci|1\.5 blue ?hdi|2\.0 blue ?hdi|2\.2 cdti|2\.2 hdi|cdi mercedes|mazout|gazoil|gasoil)(?![\p{L}\d])/iu, fuel: 'diesel' },
  // Hybride
  { re: /(?<![\p{L}\d])(hybrid|hybride|e-tech|e tech|e-hev|ehev|phev|e-hybrid|plug in|rechargeable|full hybrid|hev|mhev|mild hybrid|4xe|e-power|e power|hybrida|هجين|توين إنجين)(?![\p{L}\d])/iu, fuel: 'hybrid' },
  // Électrique
  { re: /(?<![\p{L}\d])(electrique|electric|ev|bev|elektro|e-?tron|id\.?\d|zoe|leaf|kona ev|e-golf|e-up|e-?208|e-?2008|ë-c4|ev6|ioniq\s?5|ioniq\s?6|model\s?[sy3xy]|taycan|kahraba|كهرباء|كهربائي|كهربائية)(?![\p{L}\d])/iu, fuel: 'electric' },
  // GPL
  { re: /(?<![\p{L}\d])(gpl|lpg|ecog|cng|غاز)(?![\p{L}\d])/iu, fuel: 'gpl' },
];

// Détection fine par marque (quand le code moteur à lui seul indique la boîte sur la plupart des cas).
// Utilisé uniquement pour compléter — ne contredit jamais un choix déjà fait par l'utilisateur.
export const ENGINE_BRAND_HINTS = {
  // Toyota Hybride : presque toujours e-CVT (automatique)
  toyota: [{ re: /hybrid|e[- ]?hev|prius/i, gearbox: 'auto' }],
  lexus: [{ re: /./, gearbox: 'auto' }],
  // BMW : codes XXXd = diesel ; Série 5/7/X5/X6/X7 = auto
  bmw: [
    { re: /\b(1[0-9]{2}d|2[0-9]{2}d|3[0-9]{2}d|4[0-9]{2}d|5[0-9]{2}d|6[0-9]{2}d|7[0-9]{2}d|m[0-9]{2}d|x[dr]rive[0-9]{2}d|sdrive[0-9]{2}d)\b/i, fuel: 'diesel' },
    { re: /\b(1[0-9]{2}i|2[0-9]{2}i|3[0-9]{2}i|4[0-9]{2}i|5[0-9]{2}i|6[0-9]{2}i|7[0-9]{2}i|m[0-9]+i|x[dr]rive[0-9]{2}i|sdrive[0-9]{2}i)\b/i, fuel: 'essence' },
    { re: /\b(i[3478]|ix|ix3)\b/i, fuel: 'electric' },
    { re: /\b(3[0-9]{2}e|4[0-9]{2}e|5[0-9]{2}e|7[0-9]{2}e|x[357] ?xdrive[0-9]{2}e|xdrive[0-9]{2}e)\b/i, fuel: 'phev' },
    { re: /serie [357]|x[567]/i, gearbox: 'auto' },
    { re: /./, gearbox: 'auto' }, // BMW modernes : surtout auto
  ],
  mercedes: [
    { re: /\b([abcelsg]\s?[0-9]{3}\s?d|[0-9]{3}\s?d|cdi|bluetec)\b/i, fuel: 'diesel' },
    { re: /\b([abcelsg]\s?[0-9]{3}\s?e|hybrid)\b/i, fuel: 'phev' },
    { re: /\beq[acse]\b/i, fuel: 'electric' },
    { re: /./, gearbox: 'auto' },
  ],
  audi: [
    { re: /\btdi\b/i, fuel: 'diesel' },
    { re: /\b(tfsi|tfs i|tsi)\b/i, fuel: 'essence' },
    { re: /\be[- ]?tron\b/i, fuel: 'electric' },
    { re: /\btfsi ?e\b/i, fuel: 'phev' },
    { re: /s ?tronic|tiptronic|multitronic|dsg/i, gearbox: 'auto' },
    { re: /q[357]|a6|a7|a8/i, gearbox: 'auto' },
  ],
  volkswagen: [
    { re: /dsg|tiptronic/i, gearbox: 'auto' },
    { re: /\btdi\b/i, fuel: 'diesel' },
    { re: /\btsi\b/i, fuel: 'essence' },
    { re: /\bid\.?\s?[345]\b|e[- ]?golf|e[- ]?up/i, fuel: 'electric' },
  ],
  peugeot: [
    { re: /\b(hdi|bluehdi|blue hdi)\b/i, fuel: 'diesel' },
    { re: /\b(puretech|vti|thp|e-hdi)\b/i, fuel: 'essence' },
    { re: /\be-?20[08]|e-?30[08]|e-?2008|e-?208\b/i, fuel: 'electric' },
    { re: /\bhybrid\b/i, fuel: 'hybrid' },
    { re: /\beat[678]|auto\b/i, gearbox: 'auto' },
  ],
  renault: [
    { re: /\bdci\b/i, fuel: 'diesel' },
    { re: /\b(tce|sce|turbo)\b/i, fuel: 'essence' },
    { re: /\be-?tech\b/i, fuel: 'hybrid' },
    { re: /\bzoe|megane e-?tech ev|dacia spring\b/i, fuel: 'electric' },
    { re: /\b(edc|cvt|x-?tronic)\b/i, gearbox: 'auto' },
  ],
  dacia: [
    { re: /\bdci\b/i, fuel: 'diesel' },
    { re: /\b(tce|sce)\b/i, fuel: 'essence' },
    { re: /spring/i, fuel: 'electric' },
    { re: /\bhybrid\b/i, fuel: 'hybrid' },
  ],
  kia: [
    { re: /\b(crdi|d-crdi)\b/i, fuel: 'diesel' },
    { re: /\b(gdi|t-gdi|mpi)\b/i, fuel: 'essence' },
    { re: /\b(hybrid|hev)\b/i, fuel: 'hybrid' },
    { re: /\b(phev)\b/i, fuel: 'phev' },
    { re: /\b(ev6|niro ev|soul ev|e-soul|e-niro)\b/i, fuel: 'electric' },
  ],
  hyundai: [
    { re: /\b(crdi)\b/i, fuel: 'diesel' },
    { re: /\b(gdi|t-gdi|mpi)\b/i, fuel: 'essence' },
    { re: /\b(hybrid|hev)\b/i, fuel: 'hybrid' },
    { re: /\b(phev)\b/i, fuel: 'phev' },
    { re: /\b(kona ev|ioniq\s?[56]|ev)\b/i, fuel: 'electric' },
  ],
  toyota: [
    { re: /\bd-?4d\b/i, fuel: 'diesel' },
    { re: /\b(vvt-i|dualjet)\b/i, fuel: 'essence' },
    { re: /\b(hybrid|hev|prius)\b/i, fuel: 'hybrid' },
  ],
  fiat: [
    { re: /\b(multijet|jtd|mjt)\b/i, fuel: 'diesel' },
    { re: /\b(twinair|t-jet|firefly|etorq)\b/i, fuel: 'essence' },
    { re: /\b(hybrid)\b/i, fuel: 'hybrid' },
    { re: /\b(500e|elettra)\b/i, fuel: 'electric' },
  ],
  citroen: [
    { re: /\b(hdi|bluehdi|blue hdi)\b/i, fuel: 'diesel' },
    { re: /\b(puretech|vti|thp)\b/i, fuel: 'essence' },
    { re: /\bë-c4|e-c4|hybrid\b/i, fuel: 'hybrid' },
  ],
  ford: [
    { re: /\b(tdci|ecoblue)\b/i, fuel: 'diesel' },
    { re: /\b(ecoboost|ti-vct|duratec)\b/i, fuel: 'essence' },
    { re: /\b(hybrid|mhev|hev)\b/i, fuel: 'hybrid' },
    { re: /\bphev\b/i, fuel: 'phev' },
  ],
  nissan: [
    { re: /\b(dci|dddi)\b/i, fuel: 'diesel' },
    { re: /\b(dig-t|dig t)\b/i, fuel: 'essence' },
    { re: /\b(e-power|e power)\b/i, fuel: 'hybrid' },
    { re: /\b(leaf|ariya)\b/i, fuel: 'electric' },
  ],
  mazda: [
    { re: /\bskyactiv-?d\b/i, fuel: 'diesel' },
    { re: /\bskyactiv-?[gx]\b/i, fuel: 'essence' },
  ],
  honda: [
    { re: /\bi-?dtec\b/i, fuel: 'diesel' },
    { re: /\b(vtec|i-vtec)\b/i, fuel: 'essence' },
    { re: /\b(hybrid|e:hev|ehev)\b/i, fuel: 'hybrid' },
  ],
  volvo: [
    { re: /\bd[2345]\b/i, fuel: 'diesel' },
    { re: /\bt[23456]\b/i, fuel: 'essence' },
    { re: /\b(recharge|t8|twin engine)\b/i, fuel: 'phev' },
    { re: /./, gearbox: 'auto' },
  ],
};

const yearsOf = (y) => { const [a, b] = y.split('-'); return [Number(a), b ? Number(b) : new Date().getFullYear() + 1]; };
const FUEL = { e: 'essence', d: 'diesel', h: 'hybrid', p: 'phev', x: 'electric', g: 'gpl' };

function car(s) {
  const parts = s.split('|');
  const [years, body, box, eng, trims = ''] = parts;
  const [from, to] = yearsOf(years);
  const engines = eng.split(';').map((x) => ({ fuel: FUEL[x[0]] || 'essence', label: x.slice(2) }));
  return {
    from, to, body,
    gearbox: box === 'ma' ? ['manual', 'auto'] : box === 'a' ? ['auto'] : ['manual'],
    fuels: [...new Set(engines.map((x) => x.fuel))],
    engines,
    trims: trims ? trims.split(';').map((t) => t.trim()).filter(Boolean) : [],
  };
}

function moto(s) {
  const [years, type, cc] = s.split('|');
  const [from, to] = yearsOf(years);
  return { from, to, type, cc: Number((cc || '0').replace(/[^0-9]/g, '')) };
}

function phone(s) {
  const [st, ram, year] = s.split('|');
  const nums = (v) => v.split(',').map(String).filter((x) => x !== '0');
  return { storage: nums(st), ram: nums(ram), year: Number(year) };
}

function computer(s) {
  const [screen, cpu, ram, storage, year] = s.split('|');
  return {
    screen: Number(screen) || null,
    cpu: cpu.split(',').map((x) => x.trim()).filter(Boolean),
    ram: ram.split(',').map((x) => x.trim()).filter(Boolean),
    storage: storage.split(',').map((x) => x.trim()).filter(Boolean),
    year: Number(year),
  };
}

function tv(s) {
  const [sizes, panel, resolution, year] = s.split('|');
  return {
    sizes: sizes.split(',').map((x) => Number(x)).filter(Boolean),
    panel: panel.trim(),
    resolutions: resolution.split(',').map((x) => x.trim()).filter(Boolean),
    year: Number(year),
  };
}

const build = (src, fn) => Object.fromEntries(Object.entries(src).map(([b, models]) => [b, Object.fromEntries(Object.entries(models).map(([m, s]) => [m, fn(s)]))]));

export const SPECS = {
  cars: build(CARS, car),
  motos: build(MOTOS, moto),
  smartphones: build(PHONES, phone),
  computers: build(COMPUTERS, computer),
  tv: build(TVS, tv),
};
