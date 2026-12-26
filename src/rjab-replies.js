// Toutes les phrases de 3am Rjab, dans ses 5 langues :
//   fr  = français          en  = anglais
//   tn  = derja en lettres latines avec chiffres (arabizi : « n7eb karhba »)
//   ar  = derja en lettres arabes (« نحب كرهبة »)
//   msa = arabe littéraire (« أريد سيارة »)
// Chaque phrase a une clé ; l'admin peut la réécrire dans /admin → Cerveau de Rjab (table rjab_replies).
// {n}, {name}, {title}… sont remplacés par les valeurs ; un tableau = plusieurs variantes (Rjab en choisit une au hasard).
import { many, q } from './db.js';
import { KNOWLEDGE } from './rjab-knowledge.js';
import { MORE } from './rjab-variants.js';

export const LANGS = ['tn', 'ar', 'msa', 'fr', 'en'];
export const LANG_NAMES = { tn: 'Derja (arabizi)', ar: 'Derja (lettres arabes)', msa: 'Arabe littéraire', fr: 'Français', en: 'Anglais' };

export const REPLIES = {
  // --- Général
  needLogin: { fr: 'Pour ça, connecte-toi d\'abord : je ne regarde que TON compte 🔒', ar: 'لازمك تدخل لحسابك قبل، وما نشوف كان حسابك انت 🔒', msa: 'لهذا الطلب، سجّل دخولك أولًا: أنا لا أطّلع إلا على حسابك أنت 🔒', en: 'Please log in first: I only look at YOUR account 🔒', tn: 'Lazmek todkhel l compte mte3ek 9bal : ena ma nchouf ken compte mte3ek enti 🔒' },
  btnLogin: { fr: 'Me connecter', ar: 'ندخل', msa: 'تسجيل الدخول', en: 'Log in', tn: 'Odkhel' },
  scope: { fr: 'Moi je m\'occupe de Swikna : chercher une annonce, te proposer des affaires, estimer un prix, t\'aider à rédiger ton annonce, créer des alertes, résumer tes favoris, messages et annonces.',
    ar: 'أنا نخدم كان على سويقنا: نلوّجلك، نقترحلك، نقلّك السوم، نعاونك تكتب إعلانك، نعمللك تنبيهات، ونلخّصلك المفضّلة والميساجات والإعلانات متاعك.',
    msa: 'أنا أهتمّ بسويقنا: أبحث لك عن الإعلانات، وأقترح عليك عروضًا جيدة، وأقدّر الأسعار، وأساعدك في كتابة إعلانك، وأنشئ لك التنبيهات، وألخّص لك مفضّلاتك ورسائلك وإعلاناتك.',
    en: 'I take care of Swikna: finding listings, suggesting deals, estimating prices, helping you write your ad, creating alerts, and summarising your favourites, messages and ads.',
    tn: 'Ena nekhdem ken 3la Swikna : nlawajlek 3al i3lanet, n9tara7lek affaires behin, n9ollek el soum, n3awnek tekteb i3lanek, na3mellek alertes, w nlakhaslek el favoris, el messages w el i3lanet mte3ek.' },
  hint: { fr: 'Dis-moi par exemple « voiture à Sfax » ou « combien vaut un iPhone 13 ? » 😉', ar: 'قلّي مثلا «كرهبة في صفاقس» ولا «قداش ايفون 13؟» 😉', msa: 'قل لي مثلًا «سيارة في صفاقس» أو «كم سعر آيفون 13؟» 😉', en: 'Try e.g. "car in Sfax" or "how much is an iPhone 13?" 😉', tn: '9olli mathalan « karhba fi Sfax » walla « 9addech iPhone 13 ? » 😉' },
  offtopic: { fr: 'Ça, ce n\'est pas mon rayon 😅 ', ar: 'هاذي موش خدمتي 😅 ', msa: 'هذا ليس من اختصاصي 😅 ', en: 'That\'s not my department 😅 ', tn: 'Hedhi mouch khedemti ya khouya 😅 ' },
  notUnderstood: { fr: 'Je n\'ai pas bien compris 🤔 ', ar: 'ما فهمتكش مليح 🤔 ', msa: 'لم أفهمك جيدًا 🤔 ', en: 'I didn\'t quite get that 🤔 ', tn: 'Ma fhemtekch mli7 🤔 ' },
  seeAll: { fr: 'Tout voir', ar: 'شوف الكل', msa: 'عرض الكل', en: 'See all', tn: 'Chouf el kol' },
  // --- Changement de langue
  'lang.fr': { fr: 'Avec plaisir, on continue en français 😊 Dis-moi ce que tu cherches !' },
  'lang.en': { en: 'Sure, let\'s switch to English 😊 What are you looking for?' },
  'lang.tn': { tn: 'Behi, n7kiw bel tounsi 😎 9olli chniya tlawej !' },
  'lang.ar': { ar: 'باهي، نحكيو بالتونسي 😊 قلّي شنوة تلوّج!' },
  'lang.msa': { msa: 'حسنًا، لنتحدّث بالعربية الفصحى 😊 عمّ تبحث؟' },
  // --- Alertes
  alertAsk: { fr: 'Avec plaisir ! Dis-moi quoi surveiller, ex : « alerte iPhone à Tunis moins de 2000 DT ».', ar: 'بكل فرحة! قلّي شنوة نراقب، مثلا «تنبيه ايفون في تونس أقل من 2000».', msa: 'بكل سرور! أخبرني بما أراقبه لك، مثلًا «تنبيه آيفون في تونس بأقل من 2000 دينار».', en: 'Sure! Tell me what to watch, e.g. "alert iPhone in Tunis under 2000 DT".', tn: 'B kol far7a ! 9olli chniya nraqeblek, mathalan « alerte iPhone fi Tunis a9al men 2000 DT ».' },
  alertMax: { fr: 'Tu as déjà 20 alertes, supprime-en une dans ton profil 🙏', ar: 'عندك 20 تنبيه، فسخ واحد من حسابك 🙏', msa: 'لديك 20 تنبيهًا بالفعل، احذف واحدًا من حسابك 🙏', en: 'You already have 20 alerts, delete one from your profile 🙏', tn: '3andek deja 20 alerte, fassa5 wa7da men compte mte3ek 🙏' },
  btnMyAlerts: { fr: 'Mes alertes', ar: 'التنبيهات', msa: 'تنبيهاتي', en: 'My alerts', tn: 'Alertes mte3i' },
  alertDone: { fr: 'C\'est noté 🔔 Je surveille : {what}. Je te préviens dès qu\'une annonce arrive !', ar: 'تسجّل 🔔 نراقبلك: {what}. نعلمك أول ما يجي إعلان!', msa: 'تمّ التسجيل 🔔 أراقب لك: {what}. سأُعلمك فور وصول إعلان جديد!', en: 'Done 🔔 I\'m watching: {what}. I\'ll let you know as soon as a listing shows up!', tn: 'Tsajjel 🔔 Nraqbelek : {what}. Nkhabrek awel ma yji i3lan, rani mafay9 !' },
  alertsList: { fr: 'Je surveille {n} recherche{s} pour toi 🔔 : {lines}', ar: 'نراقبلك {n} بحث 🔔: {lines}', msa: 'أراقب لك {n} عملية بحث 🔔: {lines}', en: 'I\'m watching {n} search{es} for you 🔔: {lines}', tn: 'Nraqbelek {n} recherche 🔔 : {lines}' },
  alertsNone: { fr: 'Aucune alerte pour l\'instant. Dis-moi par exemple « alerte voiture à Sfax » et je m\'en occupe.', ar: 'ما عندك حتى تنبيه. قلّي مثلا «تنبيه كرهبة في صفاقس» ونتكفّل.', msa: 'ليس لديك أي تنبيه حاليًا. قل لي مثلًا «تنبيه سيارة في صفاقس» وسأتكفّل بالأمر.', en: 'No alerts yet. Just say e.g. "alert car in Sfax" and I\'ll handle it.', tn: 'Ma 3andek 7atta alerte. 9olli mathalan « alerte karhba fi Sfax » w ena netkaffel.' },
  btnManageAlerts: { fr: 'Gérer mes alertes', ar: 'التنبيهات متاعي', msa: 'إدارة تنبيهاتي', en: 'Manage alerts', tn: 'Alertes mte3i' },
  // --- Titre d'annonce
  titleAsk: { fr: 'Dis-moi ce que tu vends avec les détails, ex : « titre pour iPhone 13 128 Go noir ».', ar: 'قلّي شنوة تبيع بالتفاصيل، مثلا «عنوان لايفون 13 128 جيغا كحل».', msa: 'أخبرني بما تبيعه مع التفاصيل، مثلًا «عنوان لآيفون 13 بسعة 128 جيغا أسود».', en: 'Tell me what you\'re selling with details, e.g. "title for iPhone 13 128GB black".', tn: '9olli chniya tbi3 bel tafasil, mathalan « titre l iPhone 13 128 Go k7al ».' },
  'extra.phones': { fr: 'très bon état', ar: 'حالة ممتازة', msa: 'حالة ممتازة', en: 'excellent condition', tn: 'très bon état' },
  'extra.vehicles': { fr: 'première main', ar: 'يد أولى', msa: 'المالك الأول', en: 'first owner', tn: 'première main' },
  'extra.realestate': { fr: 'bien situé', ar: 'بلاصة باهية', msa: 'موقع ممتاز', en: 'great location', tn: 'bien situé' },
  'extra.home': { fr: 'comme neuf', ar: 'كيف الجديد', msa: 'كالجديد', en: 'like new', tn: 'comme neuf' },
  'extra.other': { fr: 'bon état', ar: 'حالة باهية', msa: 'حالة جيدة', en: 'good condition', tn: 'bon état' },
  titleReply: { fr: 'Je te propose ce titre : « {title} ». ', ar: 'نقترحلك العنوان هذا: «{title}». ', msa: 'أقترح عليك هذا العنوان: «{title}». ', en: 'Here\'s a title for you: "{title}". ', tn: 'N9tara7lek el 3onwen hedha : « {title} ». ' },
  titleDesc: { fr: 'Dans la description, précise : l\'état réel, l\'âge, ce qui est fourni (boîte, facture, accessoires), la raison de la vente et où on peut voir l\'objet.',
    ar: 'في الوصف قول: الحالة، قدّاش عندو، شنوة معاه (كرطونة، فاتورة، أكسسوارات)، علاش تبيع، ووين تنجم الناس تشوفو.',
    msa: 'في الوصف، اذكر: الحالة الحقيقية، والعمر، وما يُرفق معه (العلبة، الفاتورة، الملحقات)، وسبب البيع، ومكان معاينة الغرض.',
    en: 'In the description, mention: real condition, age, what\'s included (box, receipt, accessories), why you\'re selling, and where it can be seen.',
    tn: 'Fel description 9oul : el 7ala el 7a9i9iya, 9addech 3andou, chniya m3ah (carton, facture, accessoires), 3lech tbi3, w win tnajem ennes tchoufou.' },
  titlePrice: { fr: ' Prix conseillé : autour de {price}.', ar: ' السوم المقترح: حوالي {price}.', msa: ' السعر المقترح: حوالي {price}.', en: ' Suggested price: around {price}.', tn: ' Soum n9tara7houlek : 7awel {price}.' },
  btnPostTitle: { fr: 'Publier avec ce titre', ar: 'نحط إعلان بالعنوان هذا', msa: 'النشر بهذا العنوان', en: 'Post with this title', tn: 'Na7ot i3lan bel 3onwen hedha' },
  // --- Favoris, messages, mes annonces
  favList: { fr: 'Tes {n} derniers coups de cœur{name} ❤️ N\'attends pas trop, les bonnes affaires partent vite !', ar: 'هاذم آخر {n} حاجات عجبوك ❤️ ما تستناش برشا، الحاجات الباهية تمشي فيسع!', msa: 'هذه آخر {n} إعلانات أعجبتك ❤️ لا تتأخّر كثيرًا، فالعروض الجيدة تنفد بسرعة!', en: 'Your {n} latest favourites{name} ❤️ Don\'t wait too long, good deals go fast!', tn: 'Hedhom akher {n} 7ajet 3ajbouk{name} ❤️ Ma tostannech barcha, el 7ajet el behia temchi fisa3 !' },
  favNone: { fr: 'Tu n\'as pas encore de favoris. Touche le ❤️ sur une annonce et je la garde pour toi.', ar: 'ما عندك حتى مفضّل توة. انزل على ❤️ في إعلان ونخبيهولك.', msa: 'ليس لديك مفضّلات بعد. اضغط على ❤️ في أي إعلان وسأحفظه لك.', en: 'No favourites yet. Tap ❤️ on a listing and I\'ll keep it for you.', tn: 'Ma 3andek 7atta favori tawa. Enzel 3al ❤️ fi i3lan w nkhabihoulek.' },
  btnFavorites: { fr: 'Mes favoris', ar: 'المفضّلة', msa: 'مفضّلاتي', en: 'My favourites', tn: 'Favoris mte3i' },
  msgUnread: { fr: 'Tu as {n} message{s} non lu{s} 📩 Réponds vite, ça rassure les acheteurs !', ar: 'عندك {n} ميساج ما قريتهمش 📩 جاوب فيسع، هكا الناس تثق فيك!', msa: 'لديك {n} رسالة غير مقروءة 📩 ردّ بسرعة، فذلك يطمئن المشترين!', en: 'You have {n} unread message{s} 📩 Reply fast, buyers love it!', tn: '3andek {n} message ma 9rithomch 📩 Jaweb fisa3, haka ennes tethi9 fik !' },
  msgNone: { fr: 'Rien de nouveau dans tes messages 👌', ar: 'ما فما حتى ميساج جديد 👌', msa: 'لا توجد رسائل جديدة 👌', en: 'No new messages 👌', tn: 'Ma famma 7atta message jdid 👌' },
  btnMessages: { fr: 'Mes messages', ar: 'الميساجات', msa: 'رسائلي', en: 'My messages', tn: 'Messages mte3i' },
  mineNone: { fr: 'Tu n\'as pas encore d\'annonce. On en publie une ensemble ? Ça prend 2 minutes 😉', ar: 'ما عندك حتى إعلان. نحطو واحد مع بعضنا؟ دقيقتين برك 😉', msa: 'ليس لديك أي إعلان بعد. هل ننشر واحدًا معًا؟ الأمر يستغرق دقيقتين فقط 😉', en: 'No ads yet. Shall we post one together? It takes 2 minutes 😉', tn: 'Ma 3andek 7atta i3lan. Na7otou wa7ed m3a b3adhna ? D9i9tin bark 😉' },
  btnPostAd: { fr: 'Publier une annonce', ar: 'نحط إعلان', msa: 'نشر إعلان', en: 'Post an ad', tn: 'Na7ot i3lan' },
  tipPhotos: { fr: '« {title} » : ajoute des photos (3 minimum), ça double les contacts.', ar: '«{title}»: زيد تصاور (3 على الأقل)، هكا يكلموك أكثر.', msa: '«{title}»: أضف صورًا (3 على الأقل)، فهذا يضاعف عدد المتّصلين.', en: '"{title}": add photos (3 minimum), it doubles contacts.', tn: '« {title} » : zid tsawer (3 3al a9al), haka ykalmouk akthar.' },
  tipBump: { fr: '« {title} » : remonte-la en tête, c\'est gratuit.', ar: '«{title}»: طلّعها للفوق، بلاش.', msa: '«{title}»: ارفعه إلى الأعلى، الأمر مجاني.', en: '"{title}": bump it to the top, it\'s free.', tn: '« {title} » : tala3ha lfou9, bleche.' },
  views: { fr: 'vues', ar: 'مشاهدة', msa: 'مشاهدة', en: 'views', tn: 'vues' },
  mineHead: { fr: 'Tes annonces 📊 ', ar: 'إعلاناتك 📊 ', msa: 'إعلاناتك 📊 ', en: 'Your ads 📊 ', tn: 'I3lanetek 📊 ' },
  mineTips: { fr: 'Mes conseils : ', ar: 'نصايحي: ', msa: 'نصائحي: ', en: 'My tips: ', tn: 'Nsaye7i : ' },
  btnMine: { fr: 'Mes annonces', ar: 'إعلاناتي', msa: 'إعلاناتي', en: 'My ads', tn: 'I3lanet mte3i' },
  // --- Vendre, prix, négocier
  sellAsk: { fr: 'Super ! Qu\'est-ce que tu veux vendre ? Ex : « je vends un iPhone 13 » et je te dis à quel prix ça part.', ar: 'باهي! شنوة تحب تبيع؟ مثلا «نبيع ايفون 13» ونقلك بقداش يتباع.', msa: 'رائع! ماذا تريد أن تبيع؟ مثلًا «أبيع آيفون 13» وسأخبرك بالسعر المتداول.', en: 'Great! What do you want to sell? E.g. "sell iPhone 13" and I\'ll tell you the going price.', tn: 'Behi barcha ! Chnowa t7eb tbi3 ? Mathalan « nbi3 iPhone 13 » w n9ollek b9addech yetbe3.' },
  priceAsk: { fr: 'Dis-moi l\'objet, ex : « combien vaut un iPhone 13 ? »', ar: 'قلّي الحاجة، مثلا «قداش ايفون 13؟»', msa: 'أخبرني بالغرض، مثلًا «كم سعر آيفون 13؟»', en: 'Tell me the item, e.g. "how much is an iPhone 13?"', tn: '9olli el 7aja, mathalan « 9addech iPhone 13 ? »' },
  priceUnknown: { fr: 'Je n\'ai pas encore assez d\'annonces comparables pour te donner un prix fiable 🤔', ar: 'ما عنديش برشا إعلانات كيفها باش نعطيك سوم مضبوط 🤔', msa: 'لا توجد لديّ بعدُ إعلانات مشابهة كافية لأعطيك سعرًا موثوقًا 🤔', en: 'Not enough similar listings yet to give a reliable price 🤔', tn: 'Ma 3andich barcha i3lanet kifha bech na3tik soum madhbout 🤔' },
  priceStats: { fr: 'Sur {n} annonce{s} comparable{s}, le prix tourne autour de {med}{range}.', ar: 'على {n} إعلان كيفو، السوم حوالي {med}{range}.', msa: 'استنادًا إلى {n} إعلانات مشابهة، يدور السعر حول {med}{range}.', en: 'Based on {n} similar listing{s}, the price is around {med}{range}.', tn: '3la {n} i3lan kifou, el soum 7awel {med}{range}.' },
  priceRange: { fr: ' (de {min} à {max})', ar: ' (من {min} لـ {max})', msa: ' (من {min} إلى {max})', en: ' ({min} to {max})', tn: ' (men {min} l {max})' },
  sellTip: { fr: 'Pour vendre vite, vise un peu en dessous, vers {price}, avec 3 belles photos à la lumière du jour 📸', ar: 'باش تبيع فيسع، حط شوية تحت، حوالي {price}، مع 3 تصاور باهين في الضوء 📸', msa: 'لتبيع بسرعة، اختر سعرًا أقلّ قليلًا، حوالي {price}، مع 3 صور جميلة في ضوء النهار 📸', en: 'To sell fast, aim a bit lower, around {price}, with 3 nice daylight photos 📸', tn: 'Bech tbi3 fisa3, 7ot chwaya ta7t, 7awel {price}, m3a 3 tsawer behin fel dhaw 📸' },
  btnSell: { fr: 'Publier mon annonce', ar: 'نحط إعلاني', msa: 'نشر إعلاني', en: 'Post my ad', tn: 'Na7ot i3lani' },
  btnSeeListings: { fr: 'Voir les annonces', ar: 'شوف الإعلانات', msa: 'عرض الإعلانات', en: 'See listings', tn: 'Chouf el i3lanet' },
  negotiate: { fr: 'Négocier, oui, mais poliment 🤝 Écris au vendeur, salue-le, dis ce qui te plaît puis propose un prix raisonnable (5 à 10 % en dessous, pas plus). Exemple : « Bonjour, votre annonce m\'intéresse. Seriez-vous d\'accord pour {ex} ? »',
    ar: 'نتفاوضو إيه، أما بالذوق 🤝 ابعث للبايع، سلّم عليه، قلّو شنوة عجبك وبعد اقترح سوم معقول (5 لـ 10% تحت، موش أكثر). مثلا: «عسلامة، الإعلان متاعك عجبني. تقبل بـ {ex}؟»',
    msa: 'التفاوض ممكن، ولكن بلطف 🤝 راسل البائع، وألقِ عليه التحية، واذكر ما أعجبك ثم اقترح سعرًا معقولًا (أقلّ بنسبة 5 إلى 10% لا أكثر). مثال: «السلام عليكم، أعجبني إعلانك. هل تقبل بـ {ex}؟»',
    en: 'Negotiating is fine, but politely 🤝 Message the seller, greet them, say what you like, then offer a fair price (5 to 10% lower, no more). Example: "Hi, I\'m interested in your ad. Would you accept {ex}?"',
    tn: 'Netfehmou ey, ama bel dhaw9 🤝 Ab3ath lel bayya3, sallem 3lih, 9olou chniya 3ajbek w ba3d 9tara7 soum ma39oul (5 l 10 % ta7t, mouch akther). Mathalan : « 3aslema, el i3lan mte3ek 3ajebni. T9abel b {ex} ? »' },
  negotiateEx: { fr: 'un peu moins', ar: 'شوية أقل', msa: 'سعر أقلّ قليلًا', en: 'a little less', tn: 'chwaya a9al' },
  // --- Propositions
  recoWhy: { fr: ' Comme tu regardes souvent « {cat} »{gov}, voilà les dernières :', ar: ' خاطر ديما تتفرّج على «{cat}»{gov}، هاذم آخر حاجات:', msa: ' بما أنك تتصفّح كثيرًا «{cat}»{gov}، إليك أحدث الإعلانات:', en: ' Since you often look at "{cat}"{gov}, here are the latest:', tn: ' Khater dima tetfarrej 3la « {cat} »{gov}, hedhom akher el 7ajet :' },
  recoGov: { fr: ' vers {gov}', ar: ' في {gov}', msa: ' في {gov}', en: ' around {gov}', tn: ' fi {gov}' },
  recoNew: { fr: ' Voilà les nouveautés du moment :', ar: ' هاذم آخر الحاجات:', msa: ' إليك أحدث الإعلانات:', en: ' Here\'s what\'s new:', tn: ' Hedhom akher el 7ajet :' },
  recoLogin: { fr: ' (Connecte-toi et je te ferai des propositions à ton goût.)', ar: ' (ادخل لحسابك ونعطيك حاجات على ذوقك.)', msa: ' (سجّل دخولك وسأقترح عليك ما يناسب ذوقك.)', en: ' (Log in and I\'ll tailor suggestions to your taste.)', tn: ' (Odkhel l compte mte3ek w na3tik 7ajet 3la dhaw9ek.)' },
  // --- Recherche
  searchEmpty: { fr: 'Dis-moi ce que tu cherches, par exemple « voiture à Sfax à moins de 30 000 DT » 😎', ar: 'قلّي شنوة تلوّج، مثلا «كرهبة في صفاقس تحت 30 مليون» 😎', msa: 'أخبرني بما تبحث عنه، مثلًا «سيارة في صفاقس بأقل من 30 ألف دينار» 😎', en: 'Tell me what you are looking for, e.g. "car in Sfax under 30000 DT" 😎', tn: '9olli chniya tlawej, mathalan « karhba fi Sfax ta7t 30 melyoun » 😎' },
  searchNone: { fr: 'Rien pour l\'instant 😕 Crée une alerte et je te préviens dès que ça arrive !', ar: 'ما لقيت شي توة 😕 اعمل تنبيه ونعلمك أول ما يجي!', msa: 'لم أجد شيئًا حاليًا 😕 أنشئ تنبيهًا وسأُعلمك فور وصوله!', en: 'Nothing yet 😕 Create an alert and I\'ll let you know as soon as it shows up!', tn: 'Ma l9itech 7atta 7aja tawa 😕 A3mel alerte w nkhabrek awel ma tji !' },
  searchFound: { fr: 'J\'ai trouvé {n} annonce{s} pour toi 👌', ar: 'لقيتلك {n} إعلان 👌', msa: 'وجدت لك {n} إعلانًا 👌', en: 'Found {n} listing{s} for you 👌', tn: 'Hani l9itlek {n} i3lan 👌' },
  attrsClose: { fr: 'Rien avec exactement ces caractéristiques, mais voilà {n} annonce{s} proche{s} 👇 Dis « crée une alerte » et je surveille pour toi !', ar: 'ما لقيتش بالمواصفات هاذي بالضبط، أما هاذم {n} قراب 👇 قول «اعمل تنبيه» ونراقبلك!', msa: 'لا يوجد إعلان بهذه المواصفات تمامًا، لكن إليك {n} إعلانات قريبة 👇 قل «أنشئ تنبيهًا» وسأراقب لك!', en: 'Nothing with those exact specs, but here are {n} close ones 👇 Say "create an alert" and I\'ll watch for you!', tn: 'Ma l9itech b el caractéristiques hedhom bel dhabt, ama hedhom {n} 9rab 👇 9oul « a3mel alerte » w nraqbelek !' },
  widened: { fr: 'Rien d\'exact, mais en élargissant (autre région ou autre prix) j\'en ai {n} 👇 Dis « crée une alerte » pour la recherche exacte !', ar: 'ما لقيتش بالضبط، أما كي وسّعت (ولاية ولا سوم آخر) لقيت {n} 👇 قول «اعمل تنبيه» للبحث متاعك!', msa: 'لا يوجد تطابق تام، لكن بعد توسيع البحث (منطقة أو سعر آخر) وجدت {n} 👇 قل «أنشئ تنبيهًا» للبحث الدقيق!', en: 'Nothing exact, but widening the search (other region or price) I found {n} 👇 Say "create an alert" for the exact search!', tn: 'Ma l9itech bel dhabt, ama ki wassa3t (wilaya walla soum ekher) l9it {n} 👇 9oul « a3mel alerte » lel recherche mte3ek !' },
  // --- Voix de Rjab : salutations, petits mots, petites conversations
  'hello.morning': { fr: ['Bonjour'], ar: ['صباح الخير', 'صباح الفل'], msa: ['صباح الخير'], en: ['Good morning'], tn: ['Sbe7 el khir', 'Sbe7 el ful', 'Sbe7 el ward'] },
  'hello.evening': { fr: ['Bonsoir'], ar: ['مساء الخير', 'مساء النور'], msa: ['مساء الخير'], en: ['Good evening'], tn: ['Mse el khir', 'Mse ennour', 'Mse el ful'] },
  'hello.day': { fr: ['Bonjour', 'Salut', 'Bienvenue'], ar: ['أهلا وسهلا', 'مرحبا بيك', 'عسلامة'], msa: ['أهلًا وسهلًا', 'مرحبًا بك'], en: ['Hello', 'Welcome', 'Hi'], tn: ['Ahla w sahla', 'Aslema', 'Marhba bik', '3aslema'] },
  flavor: { fr: ['Bonne chance 🙏', 'Conseil de 3am Rjab : vois toujours l\'objet avant de payer, et en main propre 🤝', 'Et si tu veux, je te crée une alerte 🔔', 'Bonne chasse aux bonnes affaires 😎', 'Prends ton temps, rien ne presse 😄'],
    ar: ['ربي يسهّل 🙏', 'يعطيك الصحة!', 'نصيحة عم رجب: شوف الحاجة قبل ما تخلّص، ويد بيد 🤝', 'وكان تحب نعمللك تنبيه 🔔', 'على مهلك، خوذ وقتك 😄'],
    msa: ['بالتوفيق 🙏', 'نصيحة من عم رجب: عاين الغرض دائمًا قبل الدفع، ويدًا بيد 🤝', 'وإن شئت، أنشئ لك تنبيهًا 🔔', 'في التأنّي السلامة 😄'],
    en: ['Good luck 🙏', 'Tip from 3am Rjab: always see the item before paying, hand to hand 🤝', 'Want me to set an alert? 🔔', 'Happy hunting 😎'],
    tn: ['Rabbi ysahel 🙏', 'Ya3tik essa7a !', 'Nasi7a men 3am Rjab : chouf el 7aja 9bal ma tkhallas, w yed b yed 🤝', 'W ken t7eb, na3mellek alerte 🔔', 'Rabbi yrazgek el bonne affaire 😎', 'Bechwaya 3lik, khoudh wa9tek 😄'] },
  'talk.salam': { fr: 'Wa alaykum assalam{name} 🤲 Bienvenue sur Swikna ! Comment je peux t\'aider aujourd\'hui ?', ar: 'وعليكم السلام ورحمة الله{name} 🤲 أهلا وسهلا بيك في سويقنا! شنوة نعاونك اليوم؟', msa: 'وعليكم السلام ورحمة الله وبركاته{name} 🤲 أهلًا وسهلًا بك في سويقنا! كيف أساعدك اليوم؟', en: 'Wa alaykum assalam{name} 🤲 Welcome to Swikna! How can I help you today?', tn: 'W 3alaykom essalam w ra7mat allah w barakatou{name} 🤲 Ahla w sahla bik, nawwart Swikna ! Chnowa n3awnek lyoum ?' },
  'talk.ok': { fr: ['Parfait 👌 Je reste là si tu as besoin.', 'Très bien 😊 Dis-moi quand tu veux chercher quelque chose.'], ar: ['باهي 👌 كان تحب حاجة أخرى، أنا هنا.'], msa: ['حسنًا 👌 إن احتجت شيئًا آخر فأنا هنا.'], en: ['Great 👌 I\'m here if you need anything.'], tn: ['Behi 👌 Ken t7eb 7aja okhra, ena hne.', 'Mrigel 😊 9olli waqt elli t7eb tlawej.'] },
  'talk.how': { fr: ['Ça va très bien, merci{name} ! Et toi ? 😊 Dis-moi ce que tu cherches et je m\'en occupe.'], ar: ['لاباس الحمد لله، يعطيك الصحة{name}! وانت لاباس؟ 😊 أنا هنا باش نلقالك الحاجة الباهية.'], msa: ['بخير والحمد لله، شكرًا على سؤالك{name}! وأنت، كيف حالك؟ 😊 أخبرني بما تبحث عنه.'], en: ['All good, thanks for asking{name}! 😊 And you? Tell me what you\'re looking for.'], tn: ['Labes l7amdoulillah, ya3tik essa7a{name} ! W enti labes ? 😊 9olli chniya tlawej w ena nal9ahoulek.', 'L7amdoulillah, kol chay mrigel 💪 W enti chnahwelek ? Chnowa n3awnek ?'] },
  'talk.thanks': { fr: ['Avec plaisir{name} ! 🙏 Je reste là si tu as besoin.', 'De rien, c\'est un plaisir 😊'], ar: ['بلا مزية{name}! على راسي وعينيا 🙏 كان تحب حاجة أخرى، أنا هنا.'], msa: ['العفو{name}! 🙏 أنا هنا إن احتجت أي شيء آخر.'], en: ['You\'re most welcome{name}! 🙏 I\'m here if you need anything else.'], tn: ['Bla mzeya{name} ! 3la rasi w 3iniya 🙏 Ken t7eb 7aja okhra, ena hne.', 'Yaychek enti ! Far7a kbira lia 😊 Rani hne ken t7tajni.', 'Mafamma 3lech{name} 🤗 Rabbi ysahel !'] },
  'talk.bye': { fr: ['Au revoir et à bientôt 👋', 'À bientôt{name} ! Reviens quand tu veux, la porte est toujours ouverte 🚪😊'], ar: ['بالسلامة وربي معاك 👋 نشوفك قريب إن شاء الله!'], msa: ['مع السلامة، في أمان الله 👋 إلى اللقاء قريبًا إن شاء الله!'], en: ['Bye, take care 👋 See you soon!'], tn: ['Bislema w rabbi m3ak 👋 Nchoufek 9rib inchallah !', 'Bislema{name} ! Arja3 waqt elli t7eb, el beb dima ma7loul 🚪😊'] },
  'talk.who': { fr: 'Je suis 3am Rjab, le courtier de Swikna 😎 Chéchia rouge, jasmin à l\'oreille et 30 ans de souk (enfin… presque 😄). Je cherche pour toi, je te donne le juste prix, je t\'aide à vendre et je te préviens des bonnes affaires.',
    ar: 'أنا عم رجب، سمسار سويقنا 😎 كبوس أحمر ومشموم في وذني. نلوّجلك، نقلّك السوم الصحيح، نعاونك تبيع، ونعلمك بالحاجات الباهية.',
    msa: 'أنا عم رجب، سمسار سويقنا 😎 بكبّوس أحمر ومشموم خلف أذني. أبحث لك عن الإعلانات، وأخبرك بالسعر العادل، وأساعدك على البيع، وأنبّهك إلى العروض الجيدة.',
    en: 'I\'m 3am Rjab, Swikna\'s own broker 😎 Red chechia, jasmine behind my ear. I find things for you, tell you the fair price, help you sell and alert you to good deals.',
    tn: 'Ena 3am Rjab, el samsar mte3 Swikna 😎 Kabbous a7mer, machmoum fi wedhni, w 30 3am fel souk (ta9riban 😄). Nlawajlek, n9ollek el soum el s7i7, n3awnek tbi3, w nkhabrek bel affaires el behin.' },
  'talk.name': { fr: ['Moi, c\'est Rjab eSamsar, le courtier de Swikna 😄 Fier de mon nom et à ton service : tu cherches quoi ?', 'Rjab eSamsar, pour te servir 😎 Le samsar de Swikna, chéchia rouge et bonne humeur. Je t\'aide à acheter ou à vendre ?'],
    ar: ['أنا رجب السمسار، سمسار سويقنا 😄 على راسي، شنوة نعاونك اليوم؟', 'إيه نعم، أنا رجب السمسار متاع سويقنا 😎 في خدمتك، شنوة نلوّجلك؟'],
    msa: ['أنا رجب السمسار، سمسار سويقنا 😄 في خدمتك، كيف أساعدك اليوم؟'],
    en: ['I\'m Rjab eSamsar, Swikna\'s own broker 😄 Proud of the name and at your service: what are you looking for?'],
    tn: ['Ena Rjab eSamsar, samsar Swikna 😄 3la rassi, chniya n3awnek lyoum ?', 'Ey na3am, ena Rjab eSamsar, samsar Swikna w fi 5edmtek 😎 Chnowa nlawajlek ?', 'Rjab eSamsar bjeldou w kabbousou 😄 Samsar Swikna, 9olli chniya t7eb techri walla tbi3 !'] },
  'talk.nick': { fr: ['{nick} ? 😄 J\'adore ! Mon vrai nom c\'est Rjab eSamsar, le courtier de Swikna. Je t\'aide à quoi ?'],
    ar: ['{nick}؟ 😄 يعجبني! أما اسمي الصحيح رجب السمسار، سمسار سويقنا. شنوة نعاونك؟'],
    msa: ['{nick}؟ 😄 لطيف! اسمي رجب السمسار، سمسار سويقنا. كيف أساعدك؟'],
    en: ['{nick}? 😄 Love it! My real name is Rjab eSamsar, Swikna\'s broker. How can I help?'],
    tn: ['{nick} ? 😄 Ya 7lewtek ! Ismi el s7i7 Rjab eSamsar, samsar Swikna, ama 9olli kima t7eb. Chnowa n3awnek ?', '{nick}, Rjab, 3am Rjab… el 9alb wa7ed 😄 Ena Rjab eSamsar, samsar Swikna : chniya nlawajlek ?'] },
  'talk.call': { fr: ['Oui, je suis là ! 😄 Rjab eSamsar à ton service, dis-moi tout.', 'Présent ! 🙋 Rjab eSamsar t\'écoute : on cherche quoi ?'],
    ar: ['نعم، أنا هنا! 😄 رجب السمسار في خدمتك، قلّي.', 'حاضر! 🙋 رجب يسمع فيك، شنوة نلوّجو؟'],
    msa: ['نعم، أنا هنا! 😄 رجب السمسار في خدمتك.'],
    en: ['Yes, I\'m here! 😄 Rjab eSamsar at your service, tell me.'],
    tn: ['Na3am, ena hne ! 😄 Rjab eSamsar fi 5edmtek, 9olli.', '7adher ! 🙋 Rjab ysma3 fik, chniya nlawjou ?', 'Labbayk ya sahbi 😄 Rjab eSamsar hne, chniya t7eb ?'] },
  'talk.memory': { fr: ['Je me souviens qu\'on parlait de « {what} » 😊 Je garde notre discussion 30 minutes, pas plus, et rien de personnel. On continue dessus ?'],
    ar: ['نتفكّر اللي كنّا نحكيو على « {what} » 😊 نشدّ الحديث متاعنا 30 دقيقة برك. نكمّلو؟'], msa: ['أتذكّر أننا كنا نتحدث عن « {what} » 😊 أحتفظ بالمحادثة 30 دقيقة فقط. هل نكمل؟'],
    en: ['I remember we were talking about "{what}" 😊 I keep our chat for 30 minutes, nothing personal. Shall we go on?'],
    tn: ['Netfakker elli konna na7kiw 3la « {what} » 😊 Nched el klem mte3na 30 d9i9a bark, w 7atta chay personnel. Nkamlou fih ?'] },
  'talk.memoryNone': { fr: ['Pour l\'instant, rien de précis 😊 Je retiens notre discussion 30 minutes : dis-moi ce que tu cherches et je m\'en souviendrai.'],
    ar: ['لتوّا حتى شي 😊 نتفكّر الحديث 30 دقيقة : قلّي شنوة تلوّج ونتفكّرو.'], msa: ['لا شيء بعد 😊 أحتفظ بالمحادثة 30 دقيقة: أخبرني بما تبحث عنه وسأتذكره.'],
    en: ['Nothing yet 😊 I keep our chat for 30 minutes: tell me what you\'re looking for and I\'ll remember it.'],
    tn: ['Ltawa 7atta chay 😊 Netfakker el klem mte3na 30 d9i9a : 9olli chniya tlawej w netfakkrou.'] },
  'talk.huh': { fr: ['Pardon, je me suis mal exprimé 😅 En clair : je t\'aide à chercher une annonce, à connaître un prix ou à vendre. Tu veux quoi ?', 'Oups, c\'était pas clair 🙏 Je peux chercher pour toi, te dire le juste prix ou t\'aider à publier. On fait quoi ?'],
    ar: ['سامحني، ما فسّرتش مليح 😅 بالواضح : نلوّجلك، نقلّك السوم، ولا نعاونك تبيع. شنوة تحب؟'], msa: ['عذرًا، لم أكن واضحًا 😅 ببساطة: أبحث لك، أو أخبرك بالسعر، أو أساعدك على البيع. ماذا تريد؟'],
    en: ['Sorry, that wasn\'t clear 😅 Simply put: I search listings, tell you fair prices, or help you sell. What would you like?'],
    tn: ['Samahni, ma fassartech mli7 😅 Bel wedh7 : nlawajlek, n9ollek el soum, walla n3awnek tbi3. Chnowa t7eb ?', 'Hhh tla5bat 3liya el klem 🙏 Bel sehel : nal9alek 7aja, n9ollek 9adech tswa, walla n7otlek i3lan. Chnowa n3amlou ?'] },
  'talk.bravo': { fr: ['Merci beaucoup 🥰 Ça me fait chaud au cœur ! Allez, on te trouve quoi aujourd\'hui ?', 'Merci{name}, tu me fais rougir 😊 Dis-moi ce que tu cherches !'], ar: ['يعيشك 🥰 كلامك يفرّح القلب! يزّي، شنوة نلوّجلك اليوم؟'], msa: ['شكرًا جزيلًا{name} 🥰 كلامك يُسعد القلب! ماذا أبحث لك اليوم؟'], en: ['Thank you{name}, you made my day 🥰 What can I find for you?'], tn: ['Ya rabbi yaychek 🥰 Klemek yfar7 el 9alb ! Yalla, chniya nlawajlek lyoum ?', 'Yaychek{name}, 7ammarli wejhi 😊 9olli chniya tlawej !'] },
  'talk.joke': { fr: ['Un client demande : « Combien la voiture ? » Le vendeur : « 30 000 DT. » Le client : « Et sans les pneus ? » 😂 Chez moi, on trouve le bon prix, roues comprises !', 'Mon cousin a vendu son frigo sur Swikna en 2 heures. Maintenant il vend des glaçons… dans un sac 😅'],
    ar: ['واحد سأل: «قداش الكرهبة؟» قالو: «30 مليون». قالو: «وبلاش العجلات؟» 😂 عندي تلقى السوم الصحيح، بالعجلات!', 'ولد عمي باع التلاجة في سويقنا في ساعتين. توة يبيع في الثلج… في ساشي 😅'],
    msa: ['سأل مشترٍ: «بكم السيارة؟» قال البائع: «30 ألف دينار». فقال: «وبدون العجلات؟» 😂 عندي تجد السعر العادل، والعجلات مشمولة!'],
    en: ['A buyer asks: "How much for the car?" "30,000 DT." "And without the tyres?" 😂 With me you get the fair price, tyres included!'],
    tn: ['Wa7ed sa2el : « 9addech el karhba ? » 9alou : « 30 melyoun. » 9alou : « W bleche el 3ajlet ? » 😂 3andi tal9a el soum el s7i7, bel 3ajlet !', 'Weld 3ammi ba3 el frigo fi Swikna fi zouz swaye3. Tawa walla ybi3 fel glaçons… fi sachet 😅', 'Fel souk y9oulou : « Elli ma y3arfekch, yechrik bel ghali. » Ena n3arfek, donc nal9alek el soum el behi 😉'] },
  'talk.jokeTail': { fr: ' Allez, on cherche quoi ? 😄', ar: ' يزّي، شنوة نلوّجو؟ 😄', msa: ' والآن، عمّ نبحث؟ 😄', en: ' Now, what are we looking for? 😄', tn: ' Yalla, chniya nlawjou ? 😄' },
  'talk.insult': { fr: 'Pas de souci 😅 Je suis là pour t\'aider, restons polis. Tu veux acheter ou vendre quoi ?', ar: 'ربي يسامحك 😅 أنا هنا باش نعاونك، ونحكيو بالباهي. شنوة تحب تشري ولا تبيع؟', msa: 'سامحك الله 😅 أنا هنا لمساعدتك، فلنتحدّث بلطف. ماذا تريد أن تشتري أو تبيع؟', en: 'No worries 😅 I\'m here to help, let\'s keep it friendly. What would you like to buy or sell?', tn: 'Rabbi ysam7ek 😅 Ena hne bech n3awnek, w nta7kou bel behi. Chnowa t7eb techri walla tbi3 ?' },
  // --- Questions fréquentes : réécritures (les autres viennent de rjab-knowledge.js)
  'faq.contact': { fr: 'Sur l\'annonce, touche « Envoyer un message » 💬. Certains vendeurs affichent aussi leur numéro (bouton « Afficher le numéro ») ou acceptent WhatsApp.',
    ar: 'في الإعلان انزل على «ابعث ميساج» 💬. فما بايعين يورّيو النومرو متاعهم («ورّي النومرو») ولا يقبلو واتساب.',
    msa: 'في الإعلان، اضغط على «إرسال رسالة» 💬. بعض البائعين يعرضون رقمهم أيضًا (زر «إظهار الرقم») أو يقبلون التواصل عبر واتساب.',
    en: 'On the listing, tap "Send a message" 💬. Some sellers also show their number ("Show number" button) or accept WhatsApp.',
    tn: 'Fel i3lan enzel 3la « Ab3ath message » 💬. Famma bayya3a ywarriw numéro mte3hom (« Warri numéro ») walla y9eblou WhatsApp.' },
};

// Variantes en plus (rjab-variants.js) : chaque phrase a plusieurs façons d'être dite, Rjab tourne entre elles.
for (const [key, byLang] of Object.entries(MORE)) {
  const e = REPLIES[key] || (REPLIES[key] = {});
  for (const [l, list] of Object.entries(byLang)) {
    const cur = e[l] == null ? [] : Array.isArray(e[l]) ? e[l] : [e[l]];
    e[l] = Array.isArray(list) ? [...cur, ...list.filter((x) => !cur.includes(x))] : (cur.length ? cur : list);
  }
}

// Arabe littéraire des 23 sujets d'aide (les 4 autres langues sont dans rjab-knowledge.js).
const FAQ_MSA = {
  signup: 'لإنشاء حسابك في سويقنا 📝: اضغط «حسابي» في الأسفل يمينًا، اختر «تسجيل الدخول / إنشاء حساب»، أدخل بريدك الإلكتروني، ستصلك شيفرة من 6 أرقام، أدخلها، ثم أكمل اسمك ولقبك وولايتك (وجنسك: رجل أم امرأة). مجاني، 30 ثانية.',
  post_ad: 'لنشر إعلانك، 3 خطوات في «بيع» ✚:\n1) الصور: من 1 إلى 8 (الأولى هي الصورة الرئيسية، في ضوء النهار).\n2) وصف الغرض: العنوان، الفئة والفئة الفرعية، الحالة، الوصف، وحقول الفئة (الماركة، الموديل، السنة، الكيلومترات…).\n3) السعر والمكان: السعر (أو «أهدي مجانًا»)، الولاية، المدينة، قابل للتفاوض / مبادلة / توصيل.\nثم زر «نشر الإعلان» 👍 قل لي ماذا تبيع وسأُعدّ لك العنوان فورًا.',
  free: 'سويقنا مجاني 100% 🎁: النشر والتعديل والبحث والمحادثة، كل شيء بلا رسوم خفية.',
  delete_ad: 'ادخل إلى «حسابي» ← «إعلاناتي»، ثم اضغط على «حذف» تحت الإعلان. سيختفي فورًا 👍',
  edit_ad: 'افتح إعلانك واضغط على «تعديل» ✏️: السعر، الصور، النص… مجانًا وبلا حدود.',
  to_fix: 'إذا وضع فريق سويقنا إعلانك في حالة «يحتاج إلى تصحيح»، ستجد الرسالة في «حسابي» ← «إعلاناتي». صحّحه وسيعود فورًا 🙂',
  delete_account: 'في أسفل «حسابي»: «حذف حسابي». يُحذف كل شيء (الإعلانات، الصور، الرسائل) 🔒',
  delete_msg: 'في المحادثة، اضغط على ✕ الصغيرة فوق رسالتك لحذفها، أو على 🗑 في الأعلى لحذف المحادثة كاملة.',
  scam: 'قواعدي ثلاث 🛡️: 1) التقِ البائع في مكان عام، 2) عاين الغرض قبل الدفع، 3) لا عربون ولا رمز ولا مال لشخص لا تعرفه. إن شككت، أبلغ عن الإعلان.',
  payment: 'لا يوجد دفع عبر سويقنا حاليًا: تدفع للبائع يدًا بيد بعد معاينة الغرض 🤝',
  delivery: 'سويقنا لا يتولّى التوصيل، لكن كثيرًا من البائعين يوصّلون: ابحث عن «توصيل» 🚚 أو اسألهم في رسالة.',
  bump: 'افتح إعلانك واضغط على «رفع إلى الأعلى» ⬆️ (مجانًا، مرة كل 7 أيام). نصيحة: 3 صور جميلة وسعر معقول، وشاركه عبر واتساب 😉',
  photos: 'حتى 8 صور 📸. الأفضل 3 أو أكثر، في ضوء النهار، من الأمام والخلف مع إظهار العيوب الصغيرة. المشتري يقدّر الصراحة!',
  notifs: 'قل لي مثلًا «تنبيه آيفون في تونس بأقل من 2000» وسأُعلمك عند وصول إعلان 🔔. تجد تنبيهاتك في «حسابي».',
  verified: '«حساب مؤكَّد» ✓ = بريد إلكتروني أو رقم مؤكَّد. «بائع موثوق» 🏅 = 3 تقييمات على الأقل بمعدّل 4,5 ★. «موثَّق من سويقنا» ☑️ = تحقّق منه فريقنا.',
  report: 'في أسفل الإعلان: «إبلاغ» 🚩. يتحقّق فريقنا بسرعة، والإعلان الذي يكثر الإبلاغ عنه يُخفى تلقائيًا.',
  login: 'أدخل بريدك الإلكتروني في «حسابي» وستصلك رمز من 6 أرقام 📧. لم يصلك؟ تفقّد البريد المزعج، وأعد المحاولة بعد دقيقة.',
  profile: 'في «حسابي» عدّل اسمك وولايتك ثم اضغط «حفظ» ✅',
  install: 'سويقنا موقع ويب (swikna.com) 🌐 — لا يوجد تطبيق في Play Store أو App Store. ليعمل كتطبيق: افتح swikna.com في المتصفح ثم اختر «إضافة إلى الشاشة الرئيسية» (أو «تثبيت التطبيق» في «حسابي»).',
  privacy: 'رقمك وبريدك لا يُعرضان على أحد إلا إذا اخترت ذلك 🔒. تُحفظ البيانات في أوروبا، ويمكنك حذف كل شيء متى شئت من «حسابي».',
  reviews: 'عندما تتحدّث مع البائع، تظهر لك ⭐ في المحادثة لتقييمه. تقييم واحد لكل إعلان.',
  follow: 'في الإعلان، اضغط على «متابعة» ➕ بجانب اسم البائع. ستجد إعلاناته الجديدة في «المتابَعون» في الصفحة الرئيسية.',
  what: 'سويقنا هو السوق التونسي على الإنترنت 🇹🇳: اشترِ وبِع بالقرب منك، مجانًا وبثقة. وأنا عمّك رجب، سمسارك 😄',
  exchange: 'نعم 🔄! ابحث عن «مبادلة» في الإعلانات، أو اختر «المبادلة ممكنة» عند نشر إعلانك.',
  // --- Lot 16 : Rjab plus malin
  meet_safe: 'أفضل الأماكن 📍: أمام مقهى به حركة، مركز تجاري، محطة وقود نهارًا، أو أمام مركز شرطة. لا تذهب وحدك إلى منزل أحد ولا ليلًا، وأخبر شخصًا مقرّبًا بوجهتك 🙏',
  haggle: 'نصيحتي كسمسار 🎯: اعرض 10-15% أقلّ من السعر المعروض بهدوء وبابتسامة. اذكر عيبًا صغيرًا أو سعرًا أدنى رأيته في مكان آخر. إن كنت تدفع نقدًا فورًا، اطلب تخفيضًا. ولا تخفض عرضك قبل فحص القطعة في يدك.',
  best_time: 'يتصفّح الناس أكثر بين الساعة 19 و23، وفي عطلة نهاية الأسبوع بعد الظهر 🕖. انشر إعلانك في هذا الوقت لتحصل على مشاهدات أكثر منذ الساعات الأولى (وهي ما يُحتسب). تجنّب وقت متأخّر من الليل: يختفي إعلانك فورًا.',
  good_title: 'العنوان الجيّد يذكر الشيء + الموديل + معلومة قويّة (السنة، المقاس، الحالة) 💡. مثال: «iPhone 13 128 جيجا أزرق جديد». لا تكتب «عاجل» بأحرف كبيرة ولا «!!!». الناس تبحث بالكلمات المفتاحية؛ كلما كان العنوان أوضح، زادت الاكتشافات.',
  good_desc: 'اكتب 3-4 أسطر 📝: ما هو، العمر والحالة، سبب البيع، ما يصحبه (علبة، ملحقات)، ومكان التسليم. البائعون الصادقون يذكرون حتى العيوب الصغيرة: هذا يطمئن المشتري ويُسرّع البيع.',
  forbidden: 'ممنوع في سويقنا 🚫: الأسلحة، الكحول، التبغ، الأدوية، الحيوانات المحمية، المقلّد، الحسابات والرموز المخترقة، المسروقات، والخدمات غير القانونية. يُحذف كل إعلان من هذا القبيل.',
  cat_help: 'لديّ 7 فئات كبرى 🗂️: المركبات 🚗، الهواتف والإلكترونيات 📱، العقارات 🏠، المنزل والحديقة 🛋️، الأزياء والجمال 👗، الوظائف والخدمات 💼، الهوايات والحيوانات 🐾. أخبرني فقط بما تبيعه («أبيع Golf 6») وسأضعك في الفئة المناسبة.',
  cg_car: 'لبيع سيارتك 🚗: البطاقة الرمادية باسمك، فحص فنّي ساري، نسخة من بطاقة التعريف، وعقد «بيع مركبة» موقَّع من الطرفين. يُنقل التأمين إلى اسم المشتري خلال 15 يومًا. نصيحة: أحضر فواتير الصيانة، فهي تطمئن المشتري وترفع السعر.',
  visit_apart: 'قبل الإيجار 🔑: الماء الساخن، ضغط الماء، سيفون المرحاض، الرطوبة في الجدران، المقابس، النوافذ (إغلاق + تسرّب هواء)، الجيران في المساء، الفواتير مسددة، تأمين مكتوب. اطلب بطاقة تعريف المالك ووقّع عقدًا.',
  kids_items: 'لِمستلزمات الرضيع 👶، اختر فئة «الهوايات» ثم «الأطفال». كن دقيقًا بشأن العمر (0-6 أشهر، 9-18 كغ…)، وتحقّق من علامة CE، ولا تشترِ أبدًا مقعد سيارة سبق أن تعرّض لحادث ولو صغير.',
  photos_tips: 'ثلاث قواعد 📸: 1) ضوء النهار قرب النافذة، 2) خلفية أحادية (جدار أبيض، شرشف)، 3) صورة من الأمام + أخرى جانبية + صورة للتفصيل أو العيب. دون فلاش مباشر ودون فلاتر. إعلانات بثلاث صور نظيفة تحصل على ضعف الاتصالات.',
  block_user: 'افتح ملفه ثم اضغط «حظر» 🚫. لن يرى أحدكما إعلانات الآخر ولا رسائله. يمكنك رفع الحظر لاحقًا من «حسابي» ← «الأعضاء المحظورون».',
  expiry: 'يبقى الإعلان على الإنترنت 60 يومًا ⏳. قبل 3 أيام من انتهاء المدة أذكّرك بتمديده (بنقرة واحدة، مجانًا). عند البيع، اختر «بيع تم» لتفرغ المكان.',
  fake_photos: 'اختبار جيّد 🔍: ابحث عن الصورة في Google Images (نقرة يمنى ← «البحث عن الصورة»). إن وجدتها في موقع آخر فكن حذرًا. اطلب صورة تحمل ورقة مكتوبًا عليها اسم حسابك في سويقنا أو اسمك والتاريخ؛ يستحيل تزويرها مسبقًا.',
  weekend_wisdom: 'نعم بل الأفضل 😉: مساء السبت وليلة الأحد يكون السوق مليئًا بمن لديهم وقت. انشر بين الساعة 15 و22، بسعر واضح و3 صور، وكن مستعدًّا للردّ بسرعة.',
  first_offer: 'نصيحتي 🎯: انتظر 24 ساعة بعد النشر قبل القبول. غالبًا ما يكون أول مشترٍ بائعًا يسعى لخفض السعر. إن كان إعلانك واضحًا وفيه صور جميلة، فالمشتري الحقيقي سيصل خلال 48 ساعة.',
  ramadan: 'في رمضان، يتصفّح الناس أكثر بعد الإفطار بين الساعة 21 والواحدة فجرًا 🌙. انشر إعلاناتك في هذا الوقت وكن صبورًا صباحًا. رمضان كريم 🤲',
  prix_juste: 'حيلتي 🧠: شاهد 5-10 إعلانات مماثلة في سويقنا، احذف المتطرّفَين (الأغلى والمكسور)، واحسب المتوسّط. اقصد الوسط، وإن كنت مستعجلًا فضع 5-10% أقل. اسألني «كم يساوي [الشيء]» لأعطيك إحصائيات السوق 📊',
};
const FAQ_LINK_MSA = { '/me': 'حسابي', '/login': 'تسجيل الدخول', '/sell': 'انشر إعلانًا', '/legal/privacy': 'الخصوصية' };
for (const k of KNOWLEDGE) {
  const key = 'faq.' + k.id;
  if (!REPLIES[key]) REPLIES[key] = { fr: k.a[0], ar: k.a[1], en: k.a[2], tn: k.a[3], msa: FAQ_MSA[k.id] };
  if (k.link) REPLIES[key + '.link'] = { fr: k.link[1], ar: k.link[2], en: k.link[3], tn: k.link[4], msa: FAQ_LINK_MSA[k.link[0]] || k.link[2] };
}

// Réécritures de l'admin (table rjab_replies), chargées au démarrage et après chaque modification.
const OVERRIDES = new Map();
export async function loadReplies() {
  try {
    const rows = await many('SELECT key, lang, text FROM rjab_replies');
    OVERRIDES.clear();
    for (const r of rows) OVERRIDES.set(r.key + '|' + r.lang, r.text);
  } catch (e) { console.error('rjab replies', e.message); }
}
export async function setReply(key, lang, text) {
  if (text == null || text === '') await q('DELETE FROM rjab_replies WHERE key=$1 AND lang=$2', [key, lang]);
  else await q(`INSERT INTO rjab_replies(key, lang, text) VALUES ($1,$2,$3) ON CONFLICT (key, lang) DO UPDATE SET text=EXCLUDED.text, updated_at=now()`, [key, lang, text]);
  await loadReplies();
}
export const overridden = (key, lang) => OVERRIDES.has(key + '|' + lang);
// Variantes écrites par l'admin : séparées par « || ».
const split = (v) => (Array.isArray(v) ? v : String(v).split(/\s*\|\|\s*/));
export const placeholders = (s) => [...new Set(String(s).match(/\{[a-z]+\}/g) || [])].sort();

// Texte brut d'une phrase dans une langue (avec repli : arabe littéraire → derja arabe ; derja → français).
export function raw(key, lang) {
  const e = REPLIES[key]; if (!e && !OVERRIDES.size) return '';
  const o = OVERRIDES.get(key + '|' + lang);
  if (o != null) return o;
  if (!e) return '';
  return e[lang] ?? (lang === 'msa' ? e.ar : undefined) ?? (lang === 'ar' ? e.msa : undefined) ?? (lang === 'tn' ? e.fr : undefined) ?? e.fr ?? e[Object.keys(e)[0]];
}
// convo (facultatif) = la mémoire de la conversation : Rjab évite alors les variantes qu'il vient de dire
// et ne répète pas le prénom à chaque phrase.
export function say(key, lang, vars = {}, convo = null) {
  const list = split(raw(key, lang));
  const i = convo ? convo.pick(key + (lang === 'fr' ? '' : '.' + lang), list.length) : Math.floor(Math.random() * list.length);
  const s = list[i] || '';
  return s.replace(/\{([a-z]+)\}/g, (m, k) => (k === 'name' && convo ? convo.takeName(vars.name) : (vars[k] ?? '')));
}
export const variants = (key, lang) => split(raw(key, lang));
export const allReplies = () => Object.keys(REPLIES).map((key) => ({ key, texts: Object.fromEntries(LANGS.map((l) => [l, { base: REPLIES[key][l] == null ? null : split(REPLIES[key][l]).join(' || '), custom: OVERRIDES.get(key + '|' + l) ?? null }])) }));
