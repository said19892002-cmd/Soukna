// Fiches techniques de référence (sans IA, sans service payant) : quand le vendeur choisit une marque puis un modèle,
// Swikna propose les années de fabrication, la carrosserie, les motorisations (avec carburant) et la boîte de ce modèle,
// ou le stockage / la RAM / l'année de sortie d'un téléphone. Le vendeur choisit ; rien n'est rempli sans son accord.
//
// Voitures : 'années|carrosserie|boîte|motorisations'
//   années « 2012-2019 » (« 2019- » = toujours produite), carrosserie = id de taxonomy (city, sedan, suv, break, van, coupe, pickup),
//   boîte m = manuelle, a = automatique, ma = les deux ; motorisations séparées par « ; », préfixe e: essence, d: diesel, h: hybride, x: électrique.
// Sources croisées : fiches constructeurs (Tunisie et Europe), catalogues des concessionnaires tunisiens, Wikipédia, automobile.tn.
const CARS = {
  peugeot: {
    '208': '2012-|city|ma|e:1.0 VTi 68 ch;e:1.2 PureTech 75-82 ch;e:1.2 PureTech 100-130 ch;d:1.4 HDi 68 ch;d:1.5 BlueHDi 100 ch;d:1.6 HDi 92 ch;x:e-208 136 ch',
    '2008': '2013-|suv|ma|e:1.2 PureTech 82 ch;e:1.2 PureTech 110-130 ch;d:1.5 BlueHDi 100-130 ch;d:1.6 HDi 92 ch;x:e-2008 136 ch',
    '301': '2012-2022|sedan|ma|e:1.2 VTi 72-82 ch;e:1.6 VTi 115 ch;d:1.6 HDi 92 ch;d:1.5 BlueHDi 100 ch',
    '308': '2007-|city|ma|e:1.2 PureTech 110-130 ch;e:1.6 VTi 120 ch;e:1.6 THP 150 ch;d:1.5 BlueHDi 130 ch;d:1.6 HDi 92-115 ch;h:1.6 Hybrid 180 ch',
    '3008': '2009-|suv|ma|e:1.2 PureTech 130 ch;e:1.6 THP 165 ch;d:1.5 BlueHDi 130 ch;d:1.6 HDi 115 ch;d:2.0 BlueHDi 150-180 ch;h:1.6 Hybrid 225 ch',
    '508': '2011-|sedan|a|e:1.6 PureTech 180 ch;d:1.5 BlueHDi 130 ch;d:2.0 BlueHDi 160 ch;h:1.6 Hybrid 225 ch',
    '206': '1998-2012|city|m|e:1.1 60 ch;e:1.4 75 ch;e:1.6 110 ch;d:1.4 HDi 68 ch;d:1.9 D 70 ch',
    '207': '2006-2014|city|m|e:1.4 75 ch;e:1.4 VTi 95 ch;e:1.6 VTi 120 ch;d:1.4 HDi 68 ch;d:1.6 HDi 90 ch',
    '307': '2001-2008|city|ma|e:1.4 75 ch;e:1.6 110 ch;e:2.0 138 ch;d:1.6 HDi 90-110 ch;d:2.0 HDi 90 ch',
    Partner: '1996-|van|m|e:1.6 VTi 98 ch;d:1.6 HDi 75-90 ch;d:1.5 BlueHDi 100 ch',
    Expert: '1995-|van|m|d:1.6 HDi 90 ch;d:2.0 HDi 120 ch;d:2.0 BlueHDi 150 ch',
    Bipper: '2008-2017|van|m|e:1.4 75 ch;d:1.3 HDi 75 ch',
    Rifter: '2018-|van|ma|e:1.2 PureTech 110 ch;d:1.5 BlueHDi 100-130 ch',
    Boxer: '1994-|van|m|d:2.2 HDi 110-130 ch;d:2.2 BlueHDi 140 ch',
  },
  renault: {
    Clio: '1990-|city|ma|e:1.2 75 ch;e:0.9 TCe 90 ch;e:1.0 TCe 90-100 ch;d:1.5 dCi 75-90 ch;h:E-Tech 140 ch',
    Symbol: '1999-2020|sedan|m|e:1.2 75 ch;e:1.4 75 ch;e:1.6 90 ch;d:1.5 dCi 65-85 ch',
    'Mégane': '1995-|city|ma|e:1.6 110 ch;e:1.2 TCe 115-130 ch;e:1.3 TCe 140 ch;d:1.5 dCi 90-110 ch;d:1.9 dCi 120 ch',
    Captur: '2013-|suv|ma|e:0.9 TCe 90 ch;e:1.0 TCe 90-100 ch;e:1.3 TCe 130-155 ch;d:1.5 dCi 90-115 ch;h:E-Tech 145 ch',
    Kangoo: '1997-|van|m|e:1.6 90 ch;d:1.5 dCi 70-110 ch',
    Fluence: '2010-2016|sedan|ma|e:1.6 110 ch;d:1.5 dCi 90-110 ch',
    Talisman: '2015-2022|sedan|a|e:1.6 TCe 150-200 ch;d:1.6 dCi 130-160 ch',
    Kadjar: '2015-2022|suv|ma|e:1.2 TCe 130 ch;e:1.3 TCe 140 ch;d:1.5 dCi 110-115 ch;d:1.6 dCi 130 ch',
    Express: '2021-|van|m|e:1.3 TCe 100 ch;d:1.5 dCi 75-95 ch',
    Master: '1980-|van|m|d:2.3 dCi 110-180 ch',
    Trafic: '1980-|van|m|d:1.6 dCi 95-145 ch;d:2.0 dCi 110-170 ch',
  },
  volkswagen: {
    Polo: '1975-|city|ma|e:1.0 MPI 65-80 ch;e:1.0 TSI 95-110 ch;e:1.2 60-70 ch;e:1.4 85 ch;e:1.6 MPI 110 ch;d:1.2 TDI 75 ch;d:1.6 TDI 75-105 ch',
    Golf: '1974-|city|ma|e:1.0 TSI 110 ch;e:1.2 TSI 105 ch;e:1.4 TSI 122-150 ch;e:1.5 TSI 130-150 ch;e:2.0 TSI GTI 230-245 ch;d:1.6 TDI 90-115 ch;d:2.0 TDI 115-150 ch',
    Passat: '1973-|sedan|ma|e:1.4 TSI 150 ch;e:1.8 TSI 160 ch;d:1.6 TDI 120 ch;d:2.0 TDI 150-190 ch',
    Jetta: '1979-|sedan|ma|e:1.4 TSI 125-150 ch;e:1.6 MPI 105 ch;d:1.6 TDI 105 ch;d:2.0 TDI 140 ch',
    Tiguan: '2007-|suv|ma|e:1.4 TSI 150 ch;e:1.5 TSI 150 ch;e:2.0 TSI 180-220 ch;d:2.0 TDI 115-190 ch',
    'T-Roc': '2017-|suv|ma|e:1.0 TSI 110-115 ch;e:1.5 TSI 150 ch;d:2.0 TDI 115-150 ch',
    Touareg: '2002-|suv|a|d:3.0 TDI V6 231-286 ch;e:3.0 TSI V6 340 ch',
    Caddy: '1980-|van|m|e:1.2 TSI 84 ch;d:1.6 TDI 75-102 ch;d:2.0 TDI 75-122 ch',
    Amarok: '2010-|pickup|ma|d:2.0 TDI 140-180 ch;d:3.0 TDI V6 204-258 ch',
    Transporter: '1950-|van|ma|d:2.0 TDI 84-204 ch',
  },
  citroen: {
    C3: '2002-|city|ma|e:1.0 VTi 68 ch;e:1.2 PureTech 82-110 ch;e:1.4 75 ch;d:1.4 HDi 68 ch;d:1.6 BlueHDi 75-100 ch',
    C4: '2004-|city|ma|e:1.2 PureTech 110-130 ch;e:1.6 VTi 120 ch;d:1.5 BlueHDi 110-130 ch;d:1.6 HDi 92-112 ch;x:ë-C4 136 ch',
    'C-Elysée': '2012-2022|sedan|ma|e:1.2 VTi 72-82 ch;e:1.6 VTi 115 ch;d:1.6 HDi 92 ch;d:1.5 BlueHDi 100 ch',
    C5: '2001-|sedan|ma|e:1.6 THP 155 ch;d:1.6 HDi 110 ch;d:2.0 HDi 140-163 ch',
    Berlingo: '1996-|van|ma|e:1.6 VTi 98 ch;e:1.2 PureTech 110 ch;d:1.6 HDi 75-90 ch;d:1.5 BlueHDi 100-130 ch',
    Jumpy: '1995-|van|m|d:1.6 HDi 90 ch;d:2.0 HDi 120 ch;d:2.0 BlueHDi 150 ch',
    Nemo: '2008-2017|van|m|e:1.4 75 ch;d:1.3 HDi 75 ch',
    Saxo: '1996-2003|city|m|e:1.1 60 ch;e:1.4 75 ch;d:1.5 D 57 ch',
    'C3 Aircross': '2017-|suv|ma|e:1.2 PureTech 82-130 ch;d:1.5 BlueHDi 100-120 ch',
  },
  kia: {
    Picanto: '2004-|city|ma|e:1.0 MPI 67 ch;e:1.25 MPI 84 ch',
    Rio: '2000-|city|ma|e:1.2 MPI 84 ch;e:1.4 MPI 100 ch;e:1.0 T-GDi 100-120 ch;d:1.4 CRDi 90 ch',
    Cerato: '2003-|sedan|ma|e:1.6 MPI 128 ch;e:2.0 MPI 150 ch;d:1.6 CRDi 128 ch',
    Sportage: '1993-|suv|ma|e:1.6 GDi 132 ch;e:1.6 T-GDi 177 ch;e:2.0 MPI 155 ch;d:1.6 CRDi 115-136 ch;d:2.0 CRDi 136-185 ch;h:1.6 T-GDi Hybrid 230 ch',
    Sorento: '2002-|suv|a|e:2.4 GDi 188 ch;d:2.2 CRDi 197-200 ch;h:1.6 T-GDi Hybrid 230 ch',
    Soul: '2008-|suv|ma|e:1.6 GDi 132 ch;d:1.6 CRDi 128 ch;x:e-Soul 204 ch',
    Seltos: '2019-|suv|a|e:1.6 MPI 123 ch;e:1.4 T-GDi 140 ch',
    Stonic: '2017-|suv|ma|e:1.0 T-GDi 100-120 ch;e:1.25 MPI 84 ch;e:1.4 MPI 100 ch',
    K2700: '1997-|pickup|m|d:2.7 D 80 ch',
  },
  hyundai: {
    'Grand i10': '2013-|city|ma|e:1.0 MPI 66 ch;e:1.2 MPI 83-87 ch',
    i10: '2007-|city|ma|e:1.0 MPI 67 ch;e:1.2 MPI 84 ch',
    i20: '2008-|city|ma|e:1.2 MPI 84 ch;e:1.4 MPI 100 ch;e:1.0 T-GDi 100-120 ch;d:1.4 CRDi 90 ch',
    Accent: '1994-|sedan|ma|e:1.4 MPI 100 ch;e:1.6 MPI 123 ch;d:1.6 CRDi 128 ch',
    Elantra: '1990-|sedan|ma|e:1.6 MPI 128 ch;e:2.0 MPI 150 ch;d:1.6 CRDi 128 ch',
    Tucson: '2004-|suv|ma|e:1.6 GDi 132 ch;e:1.6 T-GDi 177 ch;e:2.0 MPI 155 ch;d:1.6 CRDi 115-136 ch;d:2.0 CRDi 136-185 ch;h:1.6 T-GDi Hybrid 230 ch',
    Creta: '2015-|suv|ma|e:1.6 MPI 123 ch;e:1.5 MPI 115 ch',
    'Santa Fe': '2000-|suv|a|e:2.4 GDi 188 ch;d:2.2 CRDi 197-200 ch;h:1.6 T-GDi Hybrid 230 ch',
    H100: '1993-|pickup|m|d:2.5 CRDi 130 ch;d:2.6 D 80 ch',
    Kona: '2017-|suv|ma|e:1.0 T-GDi 120 ch;e:1.6 T-GDi 177-198 ch;h:1.6 Hybrid 141 ch;x:Kona Electric 136-204 ch',
  },
  toyota: {
    Yaris: '1999-|city|ma|e:1.0 VVT-i 69-72 ch;e:1.33 VVT-i 99 ch;e:1.5 VVT-i 111-125 ch;d:1.4 D-4D 90 ch;h:1.5 Hybrid 100-116 ch',
    Corolla: '1966-|sedan|ma|e:1.6 VVT-i 124-132 ch;e:1.8 VVT-i 140 ch;d:1.4 D-4D 90 ch;h:1.8 Hybrid 122-140 ch;h:2.0 Hybrid 184-196 ch',
    Hilux: '1968-|pickup|ma|d:2.4 D-4D 150 ch;d:2.5 D-4D 102-144 ch;d:2.8 D-4D 177-204 ch;e:2.7 VVT-i 160 ch',
    RAV4: '1994-|suv|ma|e:2.0 VVT-i 150-175 ch;d:2.2 D-4D 150 ch;h:2.5 Hybrid 218-222 ch',
    'Land Cruiser': '1951-|suv|a|d:2.8 D-4D 204 ch;d:4.5 V8 D-4D 272 ch;e:4.0 V6 228-282 ch',
    Prado: '1990-|suv|a|d:2.8 D-4D 177-204 ch;d:3.0 D-4D 173 ch;e:4.0 V6 282 ch',
    Auris: '2006-2018|city|ma|e:1.33 VVT-i 99 ch;e:1.6 VVT-i 132 ch;d:1.4 D-4D 90 ch;h:1.8 Hybrid 136 ch',
    'C-HR': '2016-|suv|a|e:1.2 Turbo 116 ch;h:1.8 Hybrid 122-140 ch;h:2.0 Hybrid 184-198 ch',
  },
  fiat: {
    Punto: '1993-2018|city|m|e:1.2 60-69 ch;e:1.4 77 ch;e:1.4 T-Jet 120 ch;d:1.3 Multijet 75-95 ch',
    Panda: '2003-|city|ma|e:1.2 69 ch;e:0.9 TwinAir 85 ch;e:1.0 Hybrid 70 ch;d:1.3 Multijet 75-95 ch',
    Tipo: '2016-|sedan|ma|e:1.4 95 ch;e:1.6 E-Torq 110 ch;e:1.0 T3 100 ch;d:1.3 Multijet 95 ch;d:1.6 Multijet 120-130 ch',
    Palio: '1996-2017|city|m|e:1.2 73 ch;e:1.4 85 ch;d:1.3 Multijet 70 ch',
    Siena: '1997-2016|sedan|m|e:1.4 85 ch;e:1.6 103 ch;d:1.3 Multijet 70 ch',
    '500': '2007-|city|ma|e:1.2 69 ch;e:0.9 TwinAir 85 ch;e:1.0 Hybrid 70 ch;x:500e 95-118 ch',
    Doblo: '2000-|van|m|e:1.4 95 ch;d:1.3 Multijet 90 ch;d:1.6 Multijet 105-120 ch',
    Fiorino: '1977-|van|m|e:1.4 77 ch;d:1.3 Multijet 75-95 ch',
    Uno: '1983-2013|city|m|e:1.0 Fire 45-55 ch;e:1.4 70 ch;d:1.7 D 60 ch',
    Ducato: '1981-|van|m|d:2.2 Multijet 120-180 ch;d:2.3 Multijet 120-180 ch',
  },
  dacia: {
    Logan: '2004-|sedan|ma|e:1.0 SCe 65-73 ch;e:1.2 16V 75 ch;e:1.4 MPI 75 ch;e:1.6 MPI 85-90 ch;e:0.9 TCe 90 ch;d:1.5 dCi 70-90 ch',
    Sandero: '2008-|city|ma|e:1.0 SCe 65-73 ch;e:1.0 TCe 90-100 ch;e:1.2 16V 75 ch;e:1.4 MPI 75 ch;e:1.6 MPI 85 ch;d:1.5 dCi 75-90 ch',
    Duster: '2010-|suv|ma|e:1.6 SCe 115 ch;e:1.3 TCe 130-150 ch;e:1.0 TCe 90-100 ch;d:1.5 dCi 90-115 ch;h:1.6 Hybrid 140 ch',
    Dokker: '2012-2021|van|m|e:1.6 MPI 85 ch;d:1.5 dCi 75-90 ch',
    Lodgy: '2012-2022|van|m|e:1.6 MPI 85 ch;e:1.2 TCe 115 ch;d:1.5 dCi 90-110 ch',
  },
  ford: {
    Fiesta: '1976-2023|city|ma|e:1.0 EcoBoost 100-125 ch;e:1.25 60-82 ch;e:1.4 96 ch;e:1.6 120 ch;d:1.4 TDCi 68 ch;d:1.5 TDCi 75-95 ch',
    Focus: '1998-2025|city|ma|e:1.0 EcoBoost 100-125 ch;e:1.6 Ti-VCT 105-125 ch;d:1.5 TDCi 95-120 ch;d:1.6 TDCi 90-115 ch;d:2.0 TDCi 150 ch',
    Fusion: '2002-2012|city|m|e:1.4 80 ch;e:1.6 100 ch;d:1.4 TDCi 68 ch;d:1.6 TDCi 90 ch',
    Kuga: '2008-|suv|ma|e:1.5 EcoBoost 120-182 ch;d:1.5 TDCi 120 ch;d:2.0 TDCi 150-180 ch;h:2.5 Hybrid 190 ch',
    EcoSport: '2003-2022|suv|ma|e:1.0 EcoBoost 100-125 ch;e:1.5 Ti-VCT 112 ch;d:1.5 TDCi 95-100 ch',
    Ranger: '1983-|pickup|ma|d:2.2 TDCi 125-160 ch;d:2.0 EcoBlue 170-213 ch;d:3.2 TDCi 200 ch',
    Transit: '1965-|van|m|d:2.0 EcoBlue 105-185 ch;d:2.2 TDCi 100-155 ch;d:2.4 TDCi 100-140 ch',
  },
  opel: {
    Corsa: '1982-|city|ma|e:1.0 65 ch;e:1.2 75-100 ch;e:1.4 90-100 ch;d:1.3 CDTi 75-95 ch;d:1.5 D 100 ch;x:Corsa-e 136 ch',
    Astra: '1991-|city|ma|e:1.4 Turbo 125-150 ch;e:1.6 115 ch;e:1.2 Turbo 110-130 ch;d:1.6 CDTi 110-136 ch;d:1.7 CDTi 110-125 ch',
    Insignia: '2008-2022|sedan|ma|e:1.5 Turbo 165 ch;e:1.6 Turbo 170 ch;d:1.6 CDTi 136 ch;d:2.0 CDTi 130-170 ch',
    Combo: '1993-|van|m|e:1.4 95 ch;d:1.3 CDTi 90 ch;d:1.5 D 100-130 ch;d:1.6 CDTi 105 ch',
    Mokka: '2012-|suv|ma|e:1.2 Turbo 100-130 ch;e:1.4 Turbo 140 ch;d:1.6 CDTi 136 ch;d:1.5 D 110 ch;x:Mokka-e 136 ch',
    Crossland: '2017-|suv|ma|e:1.2 83-130 ch;d:1.5 D 110-120 ch',
  },
  seat: {
    Ibiza: '1984-|city|ma|e:1.0 MPI 75-80 ch;e:1.0 TSI 95-115 ch;e:1.2 TSI 90-110 ch;e:1.4 85 ch;d:1.6 TDI 90-105 ch',
    Leon: '1999-|city|ma|e:1.2 TSI 105-110 ch;e:1.4 TSI 125-150 ch;e:1.5 TSI 130-150 ch;d:1.6 TDI 90-115 ch;d:2.0 TDI 150 ch',
    Arona: '2017-|suv|ma|e:1.0 TSI 95-115 ch;e:1.5 TSI 150 ch;d:1.6 TDI 95-115 ch',
    Ateca: '2016-|suv|ma|e:1.0 TSI 115 ch;e:1.5 TSI 150 ch;d:2.0 TDI 115-190 ch',
    Toledo: '1991-2019|sedan|ma|e:1.2 TSI 105 ch;e:1.4 TSI 122 ch;d:1.6 TDI 90-115 ch',
  },
  skoda: {
    Fabia: '1999-|city|ma|e:1.0 MPI 60-75 ch;e:1.0 TSI 95-110 ch;e:1.2 60-70 ch;e:1.4 85 ch;d:1.4 TDI 75-105 ch;d:1.6 TDI 90 ch',
    Octavia: '1996-|sedan|ma|e:1.0 TSI 110 ch;e:1.4 TSI 140-150 ch;e:1.5 TSI 150 ch;e:1.6 MPI 102-110 ch;d:1.6 TDI 105-115 ch;d:2.0 TDI 150 ch',
    Superb: '2001-|sedan|ma|e:1.4 TSI 150 ch;e:2.0 TSI 220-280 ch;d:2.0 TDI 150-190 ch',
    Rapid: '2012-2019|sedan|ma|e:1.0 TSI 95-110 ch;e:1.2 TSI 90-110 ch;e:1.6 MPI 90-110 ch;d:1.6 TDI 90-115 ch',
    Kodiaq: '2016-|suv|a|e:1.5 TSI 150 ch;e:2.0 TSI 190 ch;d:2.0 TDI 150-200 ch',
    Kamiq: '2019-|suv|ma|e:1.0 TSI 95-115 ch;e:1.5 TSI 150 ch;d:1.6 TDI 115 ch',
  },
  mercedes: {
    'Classe A': '1997-|city|ma|e:A 160 / A 180 / A 200 (1.3-1.6 Turbo) 109-163 ch;e:A 250 / AMG 224-421 ch;d:A 180 d / A 200 d 109-150 ch',
    'Classe C': '1993-|sedan|ma|e:C 180 / C 200 (1.5-2.0) 156-204 ch;e:C 300 258 ch;d:C 200 d / C 220 d 136-200 ch;h:C 300 e Hybrid 313 ch',
    'Classe E': '1993-|sedan|a|e:E 200 / E 300 (2.0) 184-258 ch;d:E 200 d / E 220 d 150-200 ch;d:E 350 d 258 ch;h:E 300 e Hybrid 320 ch',
    'Classe S': '1972-|sedan|a|e:S 450 / S 500 367-435 ch;d:S 350 d / S 400 d 286-340 ch',
    CLA: '2013-|sedan|a|e:CLA 180 / CLA 200 122-163 ch;e:CLA 250 224 ch;d:CLA 200 d 150 ch',
    GLA: '2013-|suv|a|e:GLA 200 163 ch;e:GLA 250 224 ch;d:GLA 200 d 150 ch',
    GLC: '2015-|suv|a|e:GLC 200 / GLC 300 197-258 ch;d:GLC 220 d 163-197 ch;h:GLC 300 e Hybrid 313 ch',
    Vito: '1996-|van|ma|d:1.6-2.1 CDI 88-190 ch',
    Sprinter: '1995-|van|ma|d:2.1-3.0 CDI 95-190 ch',
  },
  bmw: {
    'Série 1': '2004-|city|ma|e:116i / 118i 109-140 ch;e:120i / 125i 170-218 ch;d:116d / 118d 116-150 ch;d:120d 177-190 ch',
    'Série 3': '1975-|sedan|ma|e:318i / 320i 136-184 ch;e:330i 252-258 ch;d:316d / 318d 116-150 ch;d:320d 163-190 ch;h:330e Hybrid 292 ch',
    'Série 5': '1972-|sedan|a|e:520i / 530i 184-252 ch;d:520d 190 ch;d:530d 265-286 ch;h:530e Hybrid 292 ch',
    X1: '2009-|suv|ma|e:sDrive18i / 20i 136-192 ch;d:sDrive18d / 20d 150-190 ch',
    X3: '2003-|suv|a|e:xDrive20i / 30i 184-252 ch;d:xDrive20d 190 ch;d:xDrive30d 265-286 ch',
    X5: '1999-|suv|a|e:xDrive40i 340-381 ch;d:xDrive30d / 40d 258-340 ch;h:xDrive45e / 50e 394-489 ch',
  },
  audi: {
    A3: '1996-|city|ma|e:1.0 / 1.4 / 1.5 TFSI 110-150 ch;e:2.0 TFSI 190-310 ch;d:1.6 TDI 105-116 ch;d:2.0 TDI 150-184 ch',
    A4: '1994-|sedan|ma|e:1.4 / 2.0 TFSI 150-252 ch;d:2.0 TDI 136-190 ch;d:3.0 TDI 218-272 ch',
    A6: '1994-|sedan|a|e:2.0 / 3.0 TFSI 252-340 ch;d:2.0 TDI 163-204 ch;d:3.0 TDI 218-286 ch',
    Q2: '2016-|suv|ma|e:1.0 / 1.5 TFSI 116-150 ch;d:1.6 / 2.0 TDI 116-190 ch',
    Q3: '2011-|suv|ma|e:1.4 / 1.5 TFSI 150 ch;e:2.0 TFSI 180-230 ch;d:2.0 TDI 120-184 ch',
    Q5: '2008-|suv|a|e:2.0 TFSI 204-265 ch;d:2.0 TDI 150-204 ch;d:3.0 TDI 240-286 ch;h:2.0 TFSI e Hybrid 299-367 ch',
    Q7: '2006-|suv|a|e:3.0 TFSI 333-340 ch;d:3.0 TDI 231-286 ch',
  },
  nissan: {
    Micra: '1982-2023|city|ma|e:1.0 71 ch;e:1.2 80 ch;e:0.9 IG-T 90 ch;d:1.5 dCi 68-90 ch',
    Sunny: '1966-|sedan|ma|e:1.5 99 ch;e:1.6 109 ch',
    Qashqai: '2006-|suv|ma|e:1.2 DIG-T 115 ch;e:1.3 DIG-T 140-160 ch;e:1.6 117 ch;d:1.5 dCi 110-115 ch;d:1.6 dCi 130 ch;h:e-Power 190 ch',
    Juke: '2010-|suv|ma|e:1.0 DIG-T 114 ch;e:1.6 94-117 ch;e:1.6 DIG-T 190 ch;d:1.5 dCi 110 ch;h:1.6 Hybrid 143 ch',
    'X-Trail': '2000-|suv|ma|e:2.5 171 ch;d:1.6 dCi 130 ch;d:2.0 dCi 150-177 ch;h:e-Power 204-213 ch',
    Navara: '1997-|pickup|ma|d:2.3 dCi 160-190 ch;d:2.5 dCi 133-190 ch',
  },
  suzuki: {
    Swift: '1983-|city|ma|e:1.2 Dualjet 83-90 ch;e:1.0 Boosterjet 111 ch;e:1.4 Boosterjet Sport 140 ch;h:1.2 Hybrid 83 ch',
    Celerio: '2008-|city|ma|e:1.0 K10 68 ch',
    Alto: '1979-|city|m|e:0.8 47 ch;e:1.0 K10 68 ch',
    Dzire: '2008-|sedan|ma|e:1.2 K12 83-90 ch',
    Vitara: '1988-|suv|ma|e:1.6 120 ch;e:1.4 Boosterjet 140 ch;h:1.4 Hybrid 129 ch;h:1.5 Hybrid 115 ch',
    Jimny: '1970-|suv|ma|e:1.3 85 ch;e:1.5 102 ch',
    'S-Presso': '2019-|city|ma|e:1.0 K10 68 ch',
  },
  mitsubishi: {
    L200: '1978-|pickup|ma|d:2.4 DI-D 154-181 ch;d:2.5 DI-D 136-178 ch',
    Pajero: '1982-2021|suv|ma|d:3.2 DI-D 160-200 ch;e:3.0 / 3.8 V6 178-250 ch',
    ASX: '2010-|suv|ma|e:1.6 117 ch;e:2.0 150 ch;d:1.8 / 2.2 DI-D 116-150 ch',
    Lancer: '1973-2017|sedan|ma|e:1.6 117 ch;e:2.0 150 ch',
    'Space Star': '2012-|city|ma|e:1.0 71 ch;e:1.2 80 ch',
    Attrage: '2013-|sedan|ma|e:1.2 80 ch',
  },
  isuzu: { 'D-Max': '2002-|pickup|ma|d:1.9 Ddi 150-163 ch;d:2.5 TD 136 ch;d:3.0 TD 130-190 ch', NPR: '1984-|van|m|d:4.8 / 5.2 TD 150 ch', NKR: '1984-|van|m|d:2.8 / 3.0 TD 100-120 ch' },
  chery: {
    'Tiggo 2': '2017-|suv|ma|e:1.5 106 ch', 'Tiggo 4': '2018-|suv|ma|e:1.5 113 ch;e:1.5 Turbo 147 ch', 'Tiggo 7': '2016-|suv|a|e:1.5 Turbo 147-156 ch;e:1.6 TGDI 186 ch',
    'Tiggo 8': '2018-|suv|a|e:1.6 TGDI 186 ch;e:2.0 TGDI 254 ch', 'Arrizo 5': '2015-|sedan|ma|e:1.5 113 ch;e:1.5 Turbo 147 ch',
  },
  geely: { Coolray: '2018-|suv|a|e:1.5 Turbo 177 ch', Emgrand: '2009-|sedan|ma|e:1.5 103-114 ch', GX3: '2017-|suv|ma|e:1.5 106 ch', Okavango: '2020-|suv|a|e:1.5 Turbo 177 ch' },
  mg: { MG3: '2011-|city|ma|e:1.5 106 ch;h:1.5 Hybrid+ 194 ch', MG5: '2012-|sedan|ma|e:1.5 114 ch;e:1.5 Turbo 173 ch', ZS: '2017-|suv|ma|e:1.5 106-114 ch;e:1.0 Turbo 111 ch;h:1.5 Hybrid+ 197 ch;x:ZS EV 156-177 ch', HS: '2018-|suv|a|e:1.5 Turbo 162-170 ch;h:1.5 PHEV 258 ch', RX5: '2016-|suv|a|e:1.5 Turbo 169 ch' },
  mazda: { '2': '2002-|city|ma|e:1.5 75-115 ch;h:1.5 Hybrid 116 ch', '3': '2003-|city|ma|e:1.5 / 2.0 Skyactiv-G 100-165 ch;d:1.5 / 2.2 Skyactiv-D 105-150 ch', '6': '2002-|sedan|ma|e:2.0 / 2.5 Skyactiv-G 145-194 ch;d:2.2 Skyactiv-D 150-184 ch', 'CX-3': '2015-|suv|ma|e:2.0 Skyactiv-G 120-150 ch;d:1.5 / 1.8 Skyactiv-D 105-115 ch', 'CX-5': '2012-|suv|ma|e:2.0 / 2.5 Skyactiv-G 160-194 ch;d:2.2 Skyactiv-D 150-184 ch', 'BT-50': '2006-|pickup|ma|d:2.2 / 3.2 TD 150-200 ch;d:3.0 TD 190 ch' },
  honda: { Civic: '1972-|sedan|ma|e:1.0 / 1.5 VTEC Turbo 126-182 ch;e:1.8 i-VTEC 140 ch;d:1.6 i-DTEC 120 ch;h:2.0 e:HEV 184 ch', Jazz: '2001-|city|ma|e:1.2 / 1.3 / 1.4 i-VTEC 90-102 ch;h:1.5 e:HEV 109-122 ch', City: '1981-|sedan|ma|e:1.5 i-VTEC 120 ch', 'CR-V': '1995-|suv|a|e:1.5 VTEC Turbo 173-193 ch;e:2.0 i-VTEC 155 ch;d:1.6 i-DTEC 120-160 ch;h:2.0 / 2.0 e:HEV 184 ch', 'HR-V': '1999-|suv|ma|e:1.5 i-VTEC 130 ch;h:1.5 e:HEV 131 ch' },
  chevrolet: { Spark: '2005-2022|city|ma|e:1.0 68 ch;e:1.2 82 ch', Aveo: '2002-|city|ma|e:1.2 84 ch;e:1.4 100 ch;e:1.6 115 ch', Cruze: '2008-2019|sedan|ma|e:1.6 113-124 ch;e:1.8 141 ch;d:2.0 VCDi 163 ch', Captiva: '2006-|suv|ma|e:2.4 167 ch;d:2.2 VCDi 163-184 ch', Optra: '2002-2013|sedan|ma|e:1.6 109 ch;e:1.8 122 ch', Sail: '2001-|sedan|m|e:1.4 102 ch;e:1.5 109 ch' },
  mahindra: { Scorpio: '2002-|suv|m|d:2.2 mHawk 120-140 ch', 'Pik-up': '2006-|pickup|m|d:2.2 mHawk 120-140 ch;d:2.5 CRDe 75 ch', XUV500: '2011-2021|suv|ma|d:2.2 mHawk 140-155 ch', KUV100: '2016-|city|m|e:1.2 mFalcon 82 ch' },
  haval: { Jolion: '2020-|suv|a|e:1.5 Turbo 150 ch;h:1.5 Hybrid 190 ch', H6: '2011-|suv|a|e:1.5 Turbo 150-170 ch;e:2.0 Turbo 197 ch;h:1.5 Hybrid 243 ch', H2: '2014-2021|suv|ma|e:1.5 Turbo 143-150 ch' },
  byd: { 'Atto 3': '2022-|suv|a|x:Atto 3 204 ch', Dolphin: '2021-|city|a|x:Dolphin 95-204 ch', Seal: '2022-|sedan|a|x:Seal 313-530 ch', F3: '2005-2021|sedan|m|e:1.5 107 ch' },
  jeep: { Renegade: '2014-|suv|ma|e:1.0 / 1.3 Turbo 120-150 ch;e:1.4 MultiAir 140 ch;d:1.6 MultiJet 120-130 ch;d:2.0 MultiJet 140-170 ch;h:1.3 4xe 190-240 ch', Compass: '2006-|suv|ma|e:1.3 / 1.4 Turbo 130-170 ch;d:1.6 / 2.0 MultiJet 120-170 ch;h:1.3 4xe 190-240 ch', Wrangler: '1986-|suv|ma|e:2.0 Turbo 272 ch;e:3.6 V6 284 ch;d:2.2 / 2.8 CRD 200 ch;h:2.0 4xe 380 ch', 'Grand Cherokee': '1992-|suv|a|d:3.0 V6 CRD 250 ch;e:3.6 V6 286 ch;h:2.0 4xe 380 ch' },
  landrover: { 'Range Rover': '1970-|suv|a|d:3.0 TDV6 / D300 258-350 ch;e:3.0 P400 400 ch;e:5.0 V8 525 ch;h:P440e 440-550 ch', Evoque: '2011-|suv|ma|e:2.0 P200 / P250 200-249 ch;d:2.0 D150 / D180 150-180 ch;h:1.5 P300e 309 ch', Discovery: '1989-|suv|a|d:2.0 SD4 / 3.0 TDV6 240-306 ch', Defender: '1983-|suv|ma|d:2.2 / 2.4 TD 122 ch;d:3.0 D250 / D300 249-300 ch;e:2.0 P300 300 ch' },
};

// Téléphones : 'stockages (Go)|RAM (Go)|année de sortie'. Sources : fiches constructeurs, GSMArena.
const PHONES = {
  apple: {
    'iPhone 16 Pro Max': '256,512,1000|8|2024', 'iPhone 16 Pro': '128,256,512,1000|8|2024', 'iPhone 16': '128,256,512|8|2024',
    'iPhone 15 Pro Max': '256,512,1000|8|2023', 'iPhone 15 Pro': '128,256,512,1000|8|2023', 'iPhone 15': '128,256,512|6|2023',
    'iPhone 14 Pro Max': '128,256,512,1000|6|2022', 'iPhone 14 Pro': '128,256,512,1000|6|2022', 'iPhone 14': '128,256,512|6|2022',
    'iPhone 13 Pro Max': '128,256,512,1000|6|2021', 'iPhone 13 Pro': '128,256,512,1000|6|2021', 'iPhone 13': '128,256,512|4|2021',
    'iPhone 12 Pro': '128,256,512|6|2020', 'iPhone 12': '64,128,256|4|2020', 'iPhone 11 Pro': '64,256,512|4|2019', 'iPhone 11': '64,128,256|4|2019',
    'iPhone XR': '64,128,256|3|2018', 'iPhone SE': '64,128,256|3|2022',
  },
  samsung: {
    'Galaxy S24 Ultra': '256,512,1000|12|2024', 'Galaxy S24': '128,256,512|8|2024', 'Galaxy S23 Ultra': '256,512,1000|8,12|2023', 'Galaxy S23': '128,256,512|8|2023',
    'Galaxy S22': '128,256|8|2022', 'Galaxy A55': '128,256|8,12|2024', 'Galaxy A54': '128,256|6,8|2023', 'Galaxy A35': '128,256|6,8|2024', 'Galaxy A34': '128,256|6,8|2023',
    'Galaxy A25': '128,256|6,8|2023', 'Galaxy A15': '128,256|4,6,8|2023', 'Galaxy A05': '64,128|4,6|2023', 'Galaxy Z Flip': '256,512|8,12|2023', 'Galaxy Z Fold': '256,512,1000|12|2023',
    'Galaxy Note 20': '256|8|2020',
  },
  xiaomi: {
    'Redmi Note 13 Pro': '256,512|8,12|2024', 'Redmi Note 13': '128,256|6,8|2024', 'Redmi Note 12': '64,128,256|4,6,8|2023', 'Redmi 13C': '128,256|4,6,8|2023',
    'Redmi 12': '128,256|4,8|2023', 'Redmi A3': '64,128|3,4|2024', 'Poco X6': '256,512|8,12|2024', 'Poco F5': '256,512|8,12|2023', 'Xiaomi 14': '256,512|12|2024', 'Xiaomi 13T': '256|8,12|2023',
  },
  oppo: { 'Reno 11': '256|8,12|2024', 'Reno 10': '256|8|2023', A98: '256|8|2023', A78: '128,256|8|2023', A58: '128|6,8|2023', A38: '128|4|2023', A18: '64,128|4|2023' },
  huawei: { P30: '128|6,8|2019', P40: '128|8|2020', P60: '256,512|8|2023', 'Nova 11': '256|8|2023', 'Nova 10': '128,256|8|2022', Y9: '64,128|4,6|2019' },
  honor: { 'Magic 6': '256,512|12|2024', '90': '256,512|8,12|2023', X9b: '256|8,12|2024', X8b: '128,256|8|2023', X7b: '128,256|6,8|2023', X6: '64,128|4|2022' },
  realme: { '12 Pro': '256,512|8,12|2024', '11': '128,256|8|2023', C67: '128,256|6,8|2023', C55: '128,256|6,8|2023', C53: '128,256|6,8|2023', C51: '64,128|4|2023' },
  infinix: { 'Zero 30': '256|8,12|2023', 'Note 40': '256|8|2024', 'Note 30': '128,256|8|2023', 'Hot 40': '128,256|8|2023', 'Hot 30': '128,256|4,8|2023', 'Smart 8': '64,128|3,4|2023' },
  tecno: { 'Camon 30': '256,512|8,12|2024', 'Camon 20': '128,256|8|2023', 'Spark 20': '128,256|8|2023', 'Spark 10': '128|4,8|2023', 'Pova 6': '256|8,12|2024', 'Pop 8': '64,128|3,4|2023' },
  vivo: { V30: '256,512|8,12|2024', Y36: '128,256|8|2023', Y27: '128,256|6,8|2023', Y17s: '64,128|4,6|2023' },
  google: { 'Pixel 8': '128,256|8|2023', 'Pixel 7': '128,256|8|2022', 'Pixel 6': '128,256|8|2021' },
  oneplus: { '12': '256,512|12,16|2024', '11': '128,256|8,16|2023', 'Nord 3': '128,256|8,16|2023' },
  nokia: { G21: '64,128|4|2022', C32: '64,128|4|2023', '105': '0|0|2023' },
};

// Marques de mode les plus vendues en Tunisie (proposées dans le champ « Marque », saisie libre possible).
export const FASHION_BRANDS = ['Zara', 'H&M', 'Mango', 'Bershka', 'Pull&Bear', 'Stradivarius', 'Massimo Dutti', 'LC Waikiki', 'DeFacto', 'Koton', 'Celio', 'Jules', 'Kiabi', 'Tom Tailor',
  'Nike', 'Adidas', 'Puma', 'Reebok', 'New Balance', 'Skechers', 'Vans', 'Converse', 'Lacoste', 'Tommy Hilfiger', 'Calvin Klein', 'Levi\'s', 'Ralph Lauren', 'Hugo Boss',
  'Guess', 'Michael Kors', 'Louis Vuitton', 'Gucci', 'Dior', 'Chanel', 'Casio', 'Rolex', 'Fossil', 'Swatch', 'Tissot', 'Seiko', 'Daniel Wellington', 'Sacha', 'Bata', 'Kito'];

const yearsOf = (y) => { const [a, b] = y.split('-'); return [Number(a), b ? Number(b) : new Date().getFullYear() + 1]; };
const FUEL = { e: 'essence', d: 'diesel', h: 'hybrid', x: 'electric', g: 'gpl' };
function car(s) {
  const [years, body, box, eng] = s.split('|');
  const [from, to] = yearsOf(years);
  const engines = eng.split(';').map((x) => ({ fuel: FUEL[x[0]], label: x.slice(2) }));
  return { from, to, body, gearbox: box === 'ma' ? ['manual', 'auto'] : box === 'a' ? ['auto'] : ['manual'], fuels: [...new Set(engines.map((x) => x.fuel))], engines };
}
function phone(s) {
  const [st, ram, year] = s.split('|');
  const nums = (v) => v.split(',').map(String).filter((x) => x !== '0');
  return { storage: nums(st), ram: nums(ram), year: Number(year) };
}
const build = (src, fn) => Object.fromEntries(Object.entries(src).map(([b, models]) => [b, Object.fromEntries(Object.entries(models).map(([m, s]) => [m, fn(s)]))]));
export const SPECS = { cars: build(CARS, car), smartphones: build(PHONES, phone) };
