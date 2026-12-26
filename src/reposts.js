// Reprise d'annonces Facebook (lot 19, 26/12/2026) : l'admin voit une annonce sur Facebook,
// la partage vers Swikna (ou la colle à la main), prépare le message privé à envoyer au vendeur,
// et, une fois le OUI reçu, publie l'annonce sur Swikna en un tap. Il envoie lui-même sur Messenger.
//
// Décision PDG 26/12 : derja en lettres arabes par défaut ; signature « fri9 Swikna » et swikna.tn ;
// facebook.com interdit l'envoi automatique à des inconnus (compte bloqué en quelques heures).

export const REPOST_LANGS = ['ar', 'tn', 'fr'];
export const LANG_NAMES = { ar: 'Derja (lettres arabes)', tn: 'Derja (lettres latines)', fr: 'Français' };

// Devine la langue du texte du vendeur : lettres arabes → ar ; mots derja en latin fréquents → tn ;
// sinon → fr. Si on hésite, on prend ar (choix PDG).
export function guessLang(text) {
  const s = String(text || '');
  if (/[\u0600-\u06ff]/.test(s)) return 'ar';
  const low = s.toLowerCase();
  const tnHits = (low.match(/\b(bech|w|fi|mte3|m3a|3al|9bal|rabbi|flous|7aja|chnowa|chniya|yezzi|behi|barcha|tarf|tounsi|nhebb|n7eb|nhabit|nhab|fama|karhba|dar|chedd|tabi3|tabi3ha|t7eb)\b/g) || []).length;
  const frHits = (low.match(/\b(je|le|la|les|une?|des|pour|avec|dans|vends|vendre|très|neuf|nouvelle?|état|contact|négociable|négocier|pièces|bon)\b/g) || []).length;
  if (tnHits >= 1 && tnHits >= frHits) return 'tn';
  if (frHits >= 1) return 'fr';
  return 'ar';
}

// Trouve un numéro tunisien dans le texte (+216 XX XXX XXX, 8 chiffres groupés ou pas).
export function guessPhone(text) {
  const raw = String(text || '');
  const compact = raw.replace(/[\s\-.()]/g, '');            // on enlève les séparateurs usuels
  const m1 = compact.match(/\+?216(\d{8})/);                // +216 suivi de 8 chiffres
  if (m1) return '+216' + m1[1];
  const m2 = compact.match(/(?:^|\D)([23457589]\d{7})(?:\D|$)/); // 8 chiffres qui commencent par un chiffre TN
  if (m2) return '+216' + m2[1];
  return '';
}

// Devine un prix (« 45 TND », « 45 DT », « 45 D », « 45dinars »).
export function guessPrice(text) {
  const s = String(text || '').toLowerCase();
  const m = s.match(/(\d{1,3}(?:[\s.,]\d{3})*|\d+)\s*(?:tnd|dt|d\b|dinar|dinars|dinaar|د\.?ت|دت|دينار)/i);
  if (!m) return null;
  const n = Number(String(m[1]).replace(/\D/g, ''));
  return Number.isFinite(n) && n > 0 && n < 10_000_000 ? n : null;
}

// Titre court : 1re ligne non vide du texte, coupée à 60 caractères. Sans numéros ni emojis gras.
export function guessTitle(text) {
  const first = String(text || '').split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 2) || '';
  return first.replace(/\s+/g, ' ').replace(/[\p{Emoji_Presentation}]/gu, '').slice(0, 60).trim();
}

// Catégorie : on prend celle qui a le plus de mots-clés dans le texte. Toujours suggéré, l'admin corrige.
// Les clés ci-dessous sont EXACTEMENT celles du catalogue de Swikna (src/catalog.js) pour qu'une
// catégorie détectée ici passe la vérification au moment de publier.
// Décision PDG 26/12 : la reprise doit couvrir tous les métiers de Swikna, pas seulement les voitures
// (maisons, terrains, chaussures, habits, meubles, barbecues, pièces détachées, téléphones, etc.).
const CAT_WORDS = {
  vehicles: [
    'voiture', 'auto', 'karhba', 'كرهبة', 'سيارة', 'كاميو', 'camion', 'moto', 'scooter', 'vélo', 'velo', 'bike', 'bicyclette',
    'clio', 'golf', 'picanto', 'polo', 'bmw', 'mercedes', 'peugeot', 'renault', 'kia', 'hyundai', 'toyota', 'citroen', 'fiat',
    'diesel', 'essence', 'gasoil', 'boîte manuelle', 'boite manuelle', 'boite auto', 'boîte auto', 'km\b', 'kilometrage', 'kilométrage',
    'pièces détachées', 'pieces detachees', 'قطع غيار', 'موتور', 'بيع كرهبة', 'بيع سيارة',
  ],
  phones: [
    'iphone', 'samsung', 'xiaomi', 'téléphone', 'telephone', 'portable', 'tel\b', 'هاتف', 'تيليفون', 'موبايل', 'smartphone',
    'redmi', 'oppo', 'realme', 'huawei', 'pixel', 'infinix', 'tecno', 'android', 'ios',
    'pc\b', 'ordinateur', 'laptop', 'macbook', 'imac', 'tablette', 'tablet', 'ipad', 'écran', 'ecran', 'tv\b', 'télé\b', 'tele\b',
    'console', 'ps3', 'ps4', 'ps5', 'xbox', 'nintendo', 'switch', 'manette', 'casque', 'écouteurs', 'ecouteurs', 'airpods',
    'كمبيوتر', 'لاب توب', 'تابلت', 'شاشة', 'تلفزيون',
  ],
  realestate: [
    'appartement', 'app ', 's+1', 's+2', 's+3', 's+4', 'studio', 'villa', 'maison', 'dar', 'دار', 'شقة', 'فيلا',
    'terrain', 'lot', 'أرض', 'أراضي', 'بيع أرض', 'مزرعة', 'ferme',
    'location', 'louer', 'à louer', 'a louer', 'vente', 'à vendre', 'a vendre', 'kra\b', 'كراء', 'immobilier',
    'duplex', 'étage', 'etage', 'rez de chaussée', 'rdc\b', 'meublé', 'meuble', 'vide', 'منزل', 'طابق',
  ],
  home: [
    'canapé', 'canape', 'salon', 'meuble', 'table', 'chaise', 'lit', 'armoire', 'commode', 'buffet',
    'frigo', 'réfrigérateur', 'refrigerateur', 'lave linge', 'machine à laver', 'machine a laver', 'four', 'micro-onde', 'microonde',
    'cuisine', 'mangal', 'منقل', 'barbecue', 'bbq', 'grill', 'ventilateur', 'climatiseur', 'clim\b', 'chauffage',
    'لحاف', 'سرير', 'طاولة', 'كرسي', 'خزانة', 'مطبخ', 'ثلاجة', 'غسالة',
  ],
  fashion: [
    'vetement', 'vêtement', 'habit', 'robe', 'pantalon', 'jean', 'chemise', 'جلابة', 'veste', 'manteau', 'pull',
    'sandale', 'sandales', 'basket', 'baskets', 'سبدرية', 'سبدريات', 'chaussure', 'chaussures', 'souliers', 'escarpin',
    'air max', 'air force', 'jordan', 'nike', 'adidas', 'puma', 'reebok', 'new balance', 'converse',
    'sac', 'sac à main', 'sacoche', 'ceinture', 'écharpe', 'echarpe', 'gants', 'bonnet', 'casquette',
    'ملابس', 'سراويل', 'حوايج', 'حذاء', 'صندل', 'بدلة',
    'bijou', 'bijoux', 'bague', 'collier', 'bracelet', 'montre', 'parfum', 'maquillage',
  ],
  jobs: [
    'emploi', 'travail', 'khadma', 'شغل', 'stagiaire', 'stage', 'recrute', 'recrutement', 'cherche travail', 'offre emploi',
    'service', 'services', 'cours', 'reparation', 'réparation', 'plombier', 'electricien', 'électricien', 'coiffeur', 'coiffeuse',
    'baby-sitter', 'babysitter', 'nounou', 'ménage', 'menage', 'livreur', 'chauffeur', 'serveur', 'serveuse',
    'خدمة', 'عامل', 'موظف', 'سائق', 'نادل',
  ],
  leisure: [
    'sport', 'musculation', 'fitness', 'yoga', 'tapis de course', 'vélo elliptique', 'velo elliptique',
    'guitare', 'piano', 'oud', 'عود', 'tabla', 'instrument',
    'jouet', 'jouets', 'لعبة', 'ألعاب', 'poussette', 'lit bébé', 'lit bebe', 'بيبي', 'bébé', 'bebe',
    'livre', 'bande dessinée', 'bd\b', 'كتاب',
    'ballon', 'tente', 'camping', 'pêche', 'peche', 'chasse',
  ],
  other: [
    'animal', 'chat', 'chien', 'oiseau', 'قطوس', 'كلب', 'عصفور', 'poule', 'coq',
    'matériel', 'materiel', 'outillage', 'outils', 'perceuse', 'scie', 'marteau',
  ],
};
export function guessCategory(text) {
  const s = String(text || '').toLowerCase();
  let best = '', bestN = 0;
  for (const [cat, words] of Object.entries(CAT_WORDS)) {
    let n = 0;
    for (const w of words) {
      // Un mot avec \b est traité comme un motif regex, sinon simple includes.
      if (w.includes('\\b')) { if (new RegExp(w, 'i').test(s)) n++; }
      else if (s.includes(w)) n++;
    }
    if (n > bestN) { bestN = n; best = cat; }
  }
  return best;
}

// Gouvernorat : on cherche le nom (FR et AR, aussi variantes courantes) dans le texte.
// Le premier trouvé gagne. Toujours suggéré, l'admin corrige.
const GOV_WORDS = [
  ['tunis', ['tunis', 'تونس', 'العاصمة']],
  ['ariana', ['ariana', 'aryana', 'أريانة', 'اريانة']],
  ['benarous', ['ben arous', 'benarous', 'ben-arous', 'بن عروس']],
  ['manouba', ['manouba', 'la manouba', 'منوبة']],
  ['nabeul', ['nabeul', 'hammamet', 'نابل', 'الحمامات', 'korba', 'kelibia', 'قليبية']],
  ['zaghouan', ['zaghouan', 'زغوان']],
  ['bizerte', ['bizerte', 'menzel bourguiba', 'ras jebel', 'بنزرت']],
  ['beja', ['beja', 'béja', 'باجة']],
  ['jendouba', ['jendouba', 'tabarka', 'جندوبة', 'طبرقة']],
  ['kef', ['le kef', ' kef', 'الكاف']],
  ['siliana', ['siliana', 'سليانة']],
  ['sousse', ['sousse', 'hammam sousse', 'kalaa kebira', 'kantaoui', 'سوسة']],
  ['monastir', ['monastir', 'skanes', 'moknine', 'المنستير']],
  ['mahdia', ['mahdia', 'المهدية']],
  ['sfax', ['sfax', 'sakiet', 'thyna', 'صفاقس']],
  ['kairouan', ['kairouan', 'القيروان']],
  ['kasserine', ['kasserine', 'القصرين']],
  ['sidibouzid', ['sidi bouzid', 'sidi-bouzid', 'سيدي بوزيد']],
  ['gabes', ['gabes', 'gabès', 'قابس']],
  ['medenine', ['medenine', 'djerba', 'jerba', 'zarzis', 'مدنين', 'جربة', 'جرجيس']],
  ['tataouine', ['tataouine', 'تطاوين']],
  ['gafsa', ['gafsa', 'metlaoui', 'قفصة', 'المتلوي']],
  ['tozeur', ['tozeur', 'توزر']],
  ['kebili', ['kebili', 'kébili', 'douz', 'قبلي', 'دوز']],
];
export function guessGovernorate(text) {
  const s = ' ' + String(text || '').toLowerCase() + ' ';
  for (const [id, words] of GOV_WORDS) {
    for (const w of words) {
      if (s.includes(' ' + w + ' ') || s.includes(w)) return id;
    }
  }
  return '';
}

// Devine si c'est une location (vs vente) : surtout pour l'immobilier. Utilisé pour le résumé en tête.
export function guessIsRental(text) {
  const s = String(text || '').toLowerCase();
  if (/كراء|للكراء/.test(s)) return true;                                         // arabe : \b n'est pas fiable
  // \b ne cadre pas « à » en JS, donc on reste sur includes/regex simple.
  if (/(?:^|\s|,|\.|;|!|\?)(à louer|a louer|location|par mois|par nuit|location mensuelle)(?:$|\s|,|\.|;|!|\?)/i.test(s)) return true;
  if (/\b(kra)\b/i.test(s)) return true;
  return false;
}

// Pack « tout en un » pour l'admin.
export function detect(text) {
  const t = String(text || '');
  return {
    lang: guessLang(t), phone: guessPhone(t), price: guessPrice(t), title: guessTitle(t),
    category: guessCategory(t), governorate: guessGovernorate(t), rental: guessIsRental(t),
  };
}

// Construit le message à envoyer au vendeur (demande ou merci).
// « ask » (demande) : site tounsi jdid, b'lech, demande permission + photos + numéro + lien FB.
// « thanks » (remerciement) : annonce en ligne + comment la retirer.
// nameTag : prénom de l'admin à injecter ([اسمك] / [ton prénom]).
// listingUrl : URL de l'annonce publiée (après le OUI).
const PRENOM = { ar: 'اسمك', tn: 'ton prénom', fr: 'ton prénom' };
const DOMAIN = 'swikna.tn';

export function buildMessage({ kind, lang, nameTag, listingUrl } = {}) {
  const l = REPOST_LANGS.includes(lang) ? lang : 'ar';
  const who = nameTag || PRENOM[l];
  const url = listingUrl || `https://${DOMAIN}/listings/XXXX`;
  if (kind === 'thanks') {
    if (l === 'ar') return `ميرسي برشا، ما حبّيت الناس كيف هاك 🙏\nهزّيتلك الإعلان عالسويقنة، تلقاه هنا : ${url}\nكي تحبّ تبدّل شي، تزيد تصاوير، ولا تنحّيها، كلّمني ولا ابعثلي « supprimer » و ننحّيهالك في نهار.\nشكرا إنّك عاونّا نكبّروا السويقنة 🇹🇳`;
    if (l === 'tn') return `Merci barcha, ma 7ebbit ennes kif hak 🙏\nHezzitlek el i3len 3al Swikna, tal9ah hne : ${url}\nKi t7ebb t'baddel chay, tzid tasswir, wla tn7iha, kallamni wla ab3athli « supprimer » w nhahhihalek fi nhar.\nChokran ennek 3awenna n'kabbrou Swikna 🇹🇳`;
    return `Merci beaucoup, ça fait vraiment plaisir 🙏\nJ'ai publié ton annonce sur Swikna, tu la trouves ici : ${url}\nSi tu veux modifier le texte, ajouter des photos ou la retirer, écris-moi ou envoie-moi « supprimer » et je m'en occupe dans la journée.\nMerci de donner un coup de pouce à Swikna 🇹🇳`;
  }
  // demande (ask)
  if (l === 'ar') return `سلام عليك 👋\nمعاك ${who} من فريق سويقنا (${DOMAIN})، سيت تونسي جديد للإعلانات بلاش فلوس، بلا كوميسيون. يستنى البرو و الناس العاديين، الكلّ.\nشفت الإعلان متاعك عالفايسبوك و عجبني. السيت لسّا جديد، و قد ما تحبّ تعاوننا نخلّيوه معروف عند الناس، ربّي يعيشك 🇹🇳\nفي كلمتين : ناخو الإعلان متاعك (التصاوير، النصّ، رقم التيليفون، و لينك للبروفيل فايسبوك متاعك باش الناس يوثقوا و يلقاوك) و نحبّطوه أحنا عالسويقنة. إنتي ما تعملش شي.\nكي تبيع الحاجة ولا ما تحبّش تبقى أونلاين، كلّمني و ننحّيهالك في نهار.\nتوافقني ؟ 🙏`;
  if (l === 'tn') return `Slem 3lik 👋\nM3ak ${who} mel fri9 Swikna (${DOMAIN}), site tounsi jdid lel i3lenet, b'lech w bla kommission. Yistanaa el pro w ennes el 3adiyin, el kol.\nChouft l'annonce mte3ek 3al Facebook w 3ajbetni. El site lissa jdid, w 9ad ma t7ebb t3awenna n5allouh ma3rouf 3and ennes, rabbi y3ayyechek 🇹🇳\nFi kelmtin : na5ou l'annonce mte3ek (tasswir, nass, ra9m telephone, w link lel profil Facebook mte3ek bech ennes yathe9ou w yal9awk) w nhabatou a7na 3al Swikna. Enti ma ta3melch chayy.\nKi tabi3 el 7aja wla ma t7ebbch tab9a online, kallamni w nmahhihalek fi nhar.\nTwefa9ni ? 🙏`;
  return `Salut 👋\nIci ${who}, de l'équipe Swikna (${DOMAIN}), un nouveau site tunisien d'annonces, gratuit et sans commission. C'est pour les pros comme pour les particuliers, tout le monde.\nJ'ai vu ton annonce sur Facebook, elle m'a plu. Le site est tout récent, et si tu veux bien nous aider à le faire connaître, ce serait un vrai coup de main 🇹🇳\nConcrètement : je prends ton annonce (photos, texte, numéro de téléphone et lien vers ton profil Facebook pour que les gens aient confiance et puissent te trouver) et je la publie moi-même sur Swikna. Tu n'as rien à faire.\nSi tu vends ton article ou si tu veux la retirer, écris-moi et je supprime dans la journée.\nTu es d'accord ? 🙏`;
}

// Description qu'on met dans l'annonce publiée. Décision PDG 26/12 : le numéro du vendeur en tête,
// bien visible, parce que c'est l'info qu'un acheteur tunisien cherche en premier. Après : le texte
// repris, le lien vers le profil Facebook du vendeur (confiance), et la mention d'accord en pied.
// Si on connaît le prénom du vendeur ou l'info location/vente, on met une ligne « À propos » juste
// sous le numéro pour que la page soit scannable d'un coup d'œil.
export function buildDescription({ text, phone, fbLink, sellerName, rental } = {}) {
  const parts = [];
  if (phone) parts.push(`📞 Contact direct du vendeur : ${phone}`);
  const quickBits = [];
  if (sellerName) quickBits.push(`Vendeur : ${sellerName}`);
  if (rental) quickBits.push('Location (pas une vente)');
  if (quickBits.length) parts.push(quickBits.join(' · '));
  const body = String(text || '').trim();
  if (body) parts.push(body);
  if (fbLink) parts.push(`Profil Facebook du vendeur : ${fbLink}`);
  parts.push('Annonce reprise par l\'équipe Swikna avec l\'accord du vendeur. Photos reprises depuis Facebook avec son accord. Pour la retirer, écris-nous.');
  return parts.filter(Boolean).join('\n\n').slice(0, 4000);
}
