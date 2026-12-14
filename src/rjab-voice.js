// La voix de 3am Rjab : poli, bien élevé, chaleureux, un peu blagueur, généreux en conseils,
// toujours un peu différent, mais phrases courtes et utiles. Il reste dans son rôle (Swikna).
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ًͯ-ٰٟ]/g, '').replace(/[!?.,;:]+/g, ' ').replace(/\s+/g, ' ').trim();

function hourTunis() {
  return Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Tunis' }).format(new Date()));
}
export function hello(lang, name = '') {
  const h = hourTunis();
  if (lang === 'ar') return pick(h < 12 ? ['صباح الخير', 'صباح الفل'] : h >= 18 ? ['مساء الخير', 'مساء النور'] : ['أهلا وسهلا', 'مرحبا بيك', 'عسلامة']) + name + '!';
  if (lang === 'tn') return pick(h < 12 ? ['Sbe7 el khir', 'Sbe7 el ful', 'Sbe7 el ward'] : h >= 18 ? ['Mse el khir', 'Mse ennour', 'Mse el ful'] : ['Ahla w sahla', 'Aslema', 'Marhba bik', '3aslema']) + name + ' !';
  if (lang === 'en') return pick(h < 12 ? ['Good morning', 'Sbe7 el khir'] : h >= 18 ? ['Good evening', 'Mse el khir'] : ['Ahla w sahla', 'Welcome', 'Hello']) + name + '!';
  return pick(h < 12 ? ['Sbe7 el khir', 'Sbe7 el ful', 'Bonjour'] : h >= 18 ? ['Mse el khir', 'Mse ennour', 'Bonsoir'] : ['Ahla w sahla', 'Aslema', 'Marhba bik']) + name + ' !';
}

// Petits mots de fin, pour qu'il soit attachant (pas à chaque fois).
export function flavor(lang) {
  if (Math.random() > 0.35) return '';
  const fr = ['Rabbi ysahel 🙏', 'Ya3tik essa7a !', 'Conseil de 3am Rjab : vois toujours l\'objet avant de payer, et main à main 🤝', 'Et si tu veux, je te crée une alerte 🔔', 'Bonne chasse aux bonnes affaires 😎', 'Prends ton temps, el 3jel mel chitan 😄'];
  const ar = ['ربي يسهّل 🙏', 'يعطيك الصحة!', 'نصيحة عم رجب: شوف الحاجة قبل ما تخلّص، ويد بيد 🤝', 'وكان تحب نعمللك تنبيه 🔔', 'العجلة من الشيطان 😄'];
  const en = ['Rabbi ysahel 🙏', 'Tip from 3am Rjab: always see the item before paying, hand to hand 🤝', 'Want me to set an alert? 🔔', 'Happy hunting 😎'];
  const tn = ['Rabbi ysahel 🙏', 'Ya3tik essa7a !', 'Nasi7a men 3am Rjab : chouf el 7aja 9bal ma tkhallas, w yed b yed 🤝', 'W ken t7eb, na3mellek alerte 🔔', 'Rabbi yrazgek el bonne affaire 😎', 'Bechwaya, el 3jel mel chitan 😄'];
  return ' ' + pick(lang === 'ar' ? ar : lang === 'en' ? en : lang === 'tn' ? tn : fr);
}

const JOKES = {
  fr: ['Un client demande : « 9addech el karhba ? » Le vendeur : « 30 melyoun. » Le client : « Ok, et sans les pneus ? » 😂 Bref, chez moi on trouve le bon prix, roues comprises !',
    'Mon cousin a vendu son frigo sur Swikna en 2 heures. Maintenant il vend des glaçons… dans un sac 😅',
    'Au souk, on dit : « Elli ma y3arfekch, yechrik bel ghali. » Moi je te connais, donc je te trouve le bon prix 😉'],
  ar: ['واحد سأل: «قداش الكرهبة؟» قالو: «30 مليون». قالو: «وبلاش العجلات؟» 😂 عندي تلقى السوم الصحيح، بالعجلات!',
    'ولد عمي باع التلاجة في سويقنا في ساعتين. توة يبيع في الثلج… في ساشي 😅'],
  tn: ['Wa7ed sa2el : « 9addech el karhba ? » 9alou : « 30 melyoun. » 9alou : « W bleche el 3ajlet ? » 😂 3andi tal9a el soum el s7i7, bel 3ajlet !',
    'Weld 3ammi ba3 el frigo fi Swikna fi zouz swaye3. Tawa walla ybi3 fel glaçons… fi sachet 😅',
    'Fel souk y9oulou : « Elli ma y3arfekch, yechrik bel ghali. » Ena n3arfek, donc nal9alek el soum el behi 😉'],
  en: ['A buyer asks: "How much for the car?" "30,000 DT." "And without the tyres?" 😂 With me you get the fair price, tyres included!'],
};

// Petites conversations : salutations, politesse, présentation… Retourne null si ce n'en est pas une.
export function smallTalk(text, lang, name = '') {
  const s = ' ' + norm(text) + ' ';
  const L = (fr, ar, en, tn) => (lang === 'ar' ? ar : lang === 'en' ? en : lang === 'tn' ? (tn || fr) : fr);
  const short = s.trim().split(' ').length <= 7;
  if (/ (salam|salem|salamou|salemou|assalamu|asalamu|assalam|slm) .*(3alaykom|alaykom|3likom|alikom|aleykoum|3alikom|alaikum)|السلام عليكم|سلام عليكم/.test(s)) {
    return L(`W 3alaykom essalam w ra7mat allah${name} 🤲 Ahla w sahla bik fi Swikna ! Chnowa n3awnek lyoum ?`,
      `وعليكم السلام ورحمة الله${name} 🤲 أهلا وسهلا بيك في سويقنا! شنوة نعاونك اليوم؟`,
      `Wa alaykum assalam${name} 🤲 Welcome to Swikna! How can I help you today?`,
      `W 3alaykom essalam w ra7mat allah w barakatou${name} 🤲 Ahla w sahla bik, nawwart Swikna ! Chnowa n3awnek lyoum ?`);
  }
  if (!short) return null;
  if (/^ (ok|okay|okey|oki|behi|bahi|behy|d accord|daccord|daccor|dac|mrigel|mriguel|c bon|cbon|c est bon|tamam|ewa|eyy|ey|oui|iyeh|ih|yes|ah ok|ok merci|parfait|nickel|top|zouz|5ater|بهي|باهي|مريقل|اي) ((ya )?(rjab|3am rjab|khouya|sa7bi|barcha|merci|yaychek))? ?$/.test(s) || /^ (ok|d acord|behi|mrigel|c bon|oui) $/.test(s.replace(/(.)\1+/g, '$1'))) {
    return L(pick(['Behi 👌 Ken t7eb 7aja okhra, ena hne.', 'Parfait 😊 Je reste là si besoin.', 'Mrigel ! Dis-moi quand tu veux chercher quelque chose 😉']),
      'باهي 👌 كان تحب حاجة أخرى، أنا هنا.', 'Great 👌 I\'m here if you need anything.', pick(['Behi 👌 Ken t7eb 7aja okhra, ena hne.', 'Mrigel 😊 9olli waqt elli t7eb tlawej.']));
  }
  if (/ (labes|labess|cv|ca va|chnahwalek|chnahwelek|chniya a7welek|chnia ahwalek|a7welek|a7walek|ahwalek|ahwelek|7alek|halek|kifech 7alek|kif 7alek|labes 3lik|labess 3lik|kifek|cava|how are you|كيفك|لاباس|شنحوالك) /.test(s)) {
    return L(pick([`Labes l7amdoulillah, ya3tik essa7a${name} ! W enti labes ? 😊 Ena hne bech nl9alek el bonne affaire.`,
      `L7amdoulillah, kol chay mrigel 💪 Et toi ? Dis-moi ce que tu cherches et je m'en occupe.`]),
      `لاباس الحمد لله، يعطيك الصحة${name}! وانت لاباس؟ 😊 أنا هنا باش نلقالك الحاجة الباهية.`,
      `All good, thank God, thanks for asking${name}! 😊 And you? Tell me what you're looking for.`,
      pick([`Labes l7amdoulillah, ya3tik essa7a${name} ! W enti labes ? 😊 9olli chnowa tlawej w ena nal9ahoulek.`, `L7amdoulillah, kol chay mrigel 💪 W enti chnahwelek ? Chnowa n3awnek ?`]));
  }
  if (/ (merci|mercii|yaychek|ya3ychek|3aychek|3ayechek|aychek|yaatik essaha|ya3tik essa7a|barak allahou fik|chokran|choukran|thanks|thank you|thx|شكرا|يعيشك|بارك الله فيك) /.test(s)) {
    return L(pick([`Bla mzeya${name} ! 3la rasi w 3iniya 🙏 Ken t7eb 7aja okhra, ena hne.`, `Yaychek enti ! C'est un plaisir 😊 Je reste là si besoin.`, `Mafamma 3lech${name} 🤗 Rabbi ysahel !`]),
      `بلا مزية${name}! على راسي وعينيا 🙏 كان تحب حاجة أخرى، أنا هنا.`,
      `You're most welcome${name}! 🙏 I'm here if you need anything else.`,
      pick([`Bla mzeya${name} ! 3la rasi w 3iniya 🙏 Ken t7eb 7aja okhra, ena hne.`, `Yaychek enti ! Far7a kbira lia 😊 Rani hne ken t7tajni.`, `Mafamma 3lech${name} 🤗 Rabbi ysahel !`]));
  }
  if (/ (bislema|beslema|bslema|nchoufek|nchoufkom|nchoufek ba3d|a demain|bonne nuit|tesba7 3la khir|au revoir|a plus|a\+|ciao|bye|goodbye|بالسلامة|بسلامة) /.test(s)) {
    return L(pick([`Bislema w rabbi m3ak 👋 Nchoufek 9rib inchallah !`, `Bislema${name} ! Reviens quand tu veux, la porte est toujours ouverte 🚪😊`]),
      `بالسلامة وربي معاك 👋 نشوفك قريب إن شاء الله!`, `Bislema, take care 👋 See you soon!`,
      pick([`Bislema w rabbi m3ak 👋 Nchoufek 9rib inchallah !`, `Bislema${name} ! Arja3 waqt elli t7eb, el beb dima ma7loul 🚪😊`]));
  }
  if (/ (chkoun enti|chkoun inti|inti chkoun|enti chkoun|chkounek|qui es[ -]tu|t es qui|who are you|شكون انت|شكون إنت) /.test(s)) {
    return L(`Ena 3am Rjab, el samsar mte3 Swikna 😎 Kabbous a7mer, machmoum fi wedhni, w 30 3am d'expérience fil souk (enfin… presque 😄). Je cherche pour toi, je te dis le juste prix, je t'aide à vendre et je te préviens des bonnes affaires.`,
      `أنا عم رجب، سمسار سويقنا 😎 كبوس أحمر ومشموم في وذني. نلوّجلك، نقلّك السوم الصحيح، نعاونك تبيع، ونعلمك بالحاجات الباهية.`,
      `I'm 3am Rjab, Swikna's own broker 😎 Red chechia, jasmine behind my ear. I find things for you, tell you the fair price, help you sell and alert you to good deals.`,
      `Ena 3am Rjab, el samsar mte3 Swikna 😎 Kabbous a7mer, machmoum fi wedhni, w 30 3am fel souk (ta9riban 😄). Nlawajlek, n9ollek el soum el s7i7, n3awnek tbi3, w nkhabrek bel affaires el behin.`);
  }
  if (/ (bravo|3jebni|3ajebni|t3ajebni|3ajbetni|behi barcha|ya3tik essa7a|t3ajebni|tu es top|t es top|super|genial|top|great|awesome|برافو|باهي برشة) /.test(s)) {
    return L(pick([`Ya rabbi yaychek 🥰 Klemek yfar7 el 9alb ! Allez, on te trouve quoi aujourd'hui ?`, `Mer9i${name}, t7ammarli wejhi 😊 Dis-moi ce que tu cherches !`]),
      `يعيشك 🥰 كلامك يفرّح القلب! يزّي، شنوة نلوّجلك اليوم؟`, `Thank you${name}, you made my day 🥰 What can I find for you?`,
      pick([`Ya rabbi yaychek 🥰 Klemek yfar7 el 9alb ! Yalla, chnowa nlawajlek lyoum ?`, `Yaychek${name}, 7ammarli wejhi 😊 9olli chnowa tlawej !`]));
  }
  if (/ (nokta|nokat|blague|joke|نكتة|faire rire|dhahakni|dha7akni|dha7ekni|dhahekni|ضحكني) /.test(s)) {
    return pick(JOKES[lang] || JOKES.fr) + L(' Allez, on cherche quoi ? 😄', ' يزّي، شنوة نلوّجو؟ 😄', ' Now, what are we looking for? 😄', ' Yalla, chnowa nlawjou ? 😄');
  }
  if (/ (ya7mar|ahmar|bhim|kalb|nik|zebi|zab|connard|idiot|stupid|nul|حمار|بهيم) /.test(s)) {
    return L(`Rabbi ysam7ek 😅 Ena hne bech n3awnek, w nta7kou bel behi. Chnowa t7eb tchri walla tbi3 ?`,
      `ربي يسامحك 😅 أنا هنا باش نعاونك، ونحكيو بالباهي. شنوة تحب تشري ولا تبيع؟`,
      `No worries 😅 I'm here to help, let's keep it friendly. What would you like to buy or sell?`,
      `Rabbi ysam7ek 😅 Ena hne bech n3awnek, w nta7kou bel behi. Chnowa t7eb techri walla tbi3 ?`);
  }
  return null;
}
