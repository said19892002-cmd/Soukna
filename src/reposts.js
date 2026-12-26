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
const CAT_WORDS = {
  cars: ['voiture', 'auto', 'karhba', 'كرهبة', 'سيارة', 'clio', 'golf', 'picanto', 'polo', 'bmw', 'mercedes', 'peugeot', 'renault'],
  phones: ['iphone', 'samsung', 'xiaomi', 'téléphone', 'telephone', 'portable', 'tel', 'هاتف', 'تيليفون', 'موبايل', 'smartphone'],
  realestate: ['appartement', 'villa', 'maison', 'dar', 'دار', 'شقة', 'فيلا', 'location', 'louer', 'vente', 'kra', 'immobilier'],
  electronics: ['pc', 'ordinateur', 'laptop', 'tv', 'tele', 'télé', 'console', 'ps4', 'ps5', 'xbox', 'tablette'],
  fashion: ['vetement', 'vêtement', 'robe', 'pantalon', 'chemise', 'جلابة', 'veste', 'sandale', 'basket', 'air max', 'nike', 'adidas'],
  home: ['canapé', 'canape', 'meuble', 'table', 'frigo', 'lave linge', 'machine à laver', 'cuisine', 'لحاف', 'سرير'],
  jobs: ['emploi', 'travail', 'khadma', 'شغل', 'stagiaire', 'stage', 'recrute', 'recrutement'],
  services: ['service', 'cours', 'reparation', 'réparation', 'plombier', 'electricien', 'coiffeur'],
};
export function guessCategory(text) {
  const s = String(text || '').toLowerCase();
  let best = '', bestN = 0;
  for (const [cat, words] of Object.entries(CAT_WORDS)) {
    let n = 0;
    for (const w of words) if (s.includes(w)) n++;
    if (n > bestN) { bestN = n; best = cat; }
  }
  return best;
}

// Pack « tout en un » pour l'admin.
export function detect(text) {
  const t = String(text || '');
  return { lang: guessLang(t), phone: guessPhone(t), price: guessPrice(t), title: guessTitle(t), category: guessCategory(t) };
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

// Description qu'on met dans l'annonce publiée : texte repris + mention de l'accord du vendeur,
// son numéro et le lien vers son profil Facebook (confiance). Phrase fixe en fin.
export function buildDescription({ text, phone, fbLink, sellerName }) {
  const parts = [String(text || '').trim()];
  if (fbLink) parts.push(`Profil Facebook du vendeur : ${fbLink}`);
  if (phone) parts.push(`Contact : ${phone}`);
  parts.push('Annonce reprise par l\'équipe Swikna avec l\'accord du vendeur. Pour la retirer, écris-nous.');
  return parts.filter(Boolean).join('\n\n').slice(0, 4000);
}
