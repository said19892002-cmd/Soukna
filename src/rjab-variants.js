// Variantes supplémentaires des phrases de 3am Rjab, pour qu'il ne dise jamais deux fois la même chose de suite,
// et nouvelles phrases de conversation (relances, retour, incompréhension qui insiste…).
// Elles s'ajoutent aux phrases de rjab-replies.js (même clé = nouvelles façons de dire la même chose).
// Mêmes {variables} que la phrase d'origine. L'admin peut tout réécrire dans /admin → Cerveau de Rjab.
export const MORE = {
  // --- Général
  needLogin: {
    fr: ['Connecte-toi d\'abord et je regarde ça pour toi 🔒 (je ne vois que TON compte)', 'Il me faut ton compte pour ça 🙂 Connecte-toi, c\'est rapide.'],
    en: ['Log in first and I\'ll check that for you 🔒 (I only see YOUR account)', 'I need your account for that 🙂 Logging in takes a second.'],
    tn: ['Odkhel l compte mte3ek w nchoufhalek 🔒 (ma nchouf ken mte3ek enti)', 'Lazemni compte mte3ek bech na3mel hedhi 🙂 Odkhel, ma takhoudch wa9t.'],
    ar: ['ادخل لحسابك ونشوفهالك 🔒 (ما نشوف كان متاعك انت)', 'يلزمني حسابك باش نعمل هاذي 🙂 ادخل، ما ياخذش وقت.'],
    msa: ['سجّل دخولك وسأتحقّق من ذلك 🔒 (لا أرى إلا حسابك)', 'أحتاج إلى حسابك لهذا 🙂 تسجيل الدخول سريع.'],
  },
  hint: {
    fr: ['Essaie par exemple « frigo pas cher à Sousse » 😉', 'Tu peux me dire « appartement S+2 à Tunis » ou « je vends ma Golf » 😉', 'Écris-moi simplement : l\'objet, la ville, le prix max. Ex : « PS5 Sfax 1200 DT » 😉'],
    en: ['Try e.g. "cheap fridge in Sousse" 😉', 'You can say "2-bedroom flat in Tunis" or "I\'m selling my Golf" 😉', 'Just write: the item, the city, the max price. E.g. "PS5 Sfax 1200 DT" 😉'],
    tn: ['Jarreb mathalan « frigo rkhis fi Sousse » 😉', 'Tnajem t9olli « dar S+2 fi Tunis » walla « nbi3 el Golf mte3i » 😉', 'Ekteb bel sehel : el 7aja, el blasa, w a9sa soum. Mathalan « PS5 Sfax 1200 DT » 😉'],
    ar: ['جرّب مثلا «فريجيدار رخيص في سوسة» 😉', 'تنجم تقلّي «دار S+2 في تونس» ولا «نبيع القولف متاعي» 😉', 'اكتب بالساهل: الحاجة، البلاصة، وأقصى سوم. مثلا «PS5 صفاقس 1200» 😉'],
    msa: ['جرّب مثلًا «ثلاجة رخيصة في سوسة» 😉', 'يمكنك أن تقول «شقة من غرفتين في تونس» أو «أبيع سيارتي» 😉', 'اكتب ببساطة: الغرض، والمدينة، وأقصى سعر. مثلًا «PS5 صفاقس 1200 دينار» 😉'],
  },
  offtopic: {
    fr: ['Là, tu me poses une colle 😅 Moi, c\'est le souk ! ', 'Je ne m\'y connais pas en ça, désolé 🙏 Mon métier, ce sont les annonces. '],
    en: ['You\'ve got me there 😅 I\'m a market man! ', 'Not my thing, sorry 🙏 My job is listings. '],
    tn: ['Hedhi ma na3refhech ya sa7bi 😅 Ena metrabbi fel souk ! ', 'Samme7ni 🙏 khedemti el i3lanet bark. '],
    ar: ['هاذي ما نعرفهاش يا صاحبي 😅 أنا متربّي في السوق! ', 'سامحني 🙏 خدمتي الإعلانات برك. '],
    msa: ['هذا خارج معرفتي 😅 أنا رجل سوق! ', 'عذرًا 🙏 عملي هو الإعلانات فقط. '],
  },
  notUnderstood: {
    fr: ['Hmm, je n\'ai pas saisi 🤔 ', 'Pardon, tu peux le dire autrement ? 🤔 ', 'Là, je sèche un peu 😅 '],
    en: ['Hmm, I didn\'t catch that 🤔 ', 'Sorry, can you say it another way? 🤔 ', 'You lost me there 😅 '],
    tn: ['Hmm, ma fhemtech 🤔 ', 'Samme7ni, 9olhali b tari9a okhra ? 🤔 ', 'Hna tla5bat 3liya chwaya 😅 '],
    ar: ['امم، ما فهمتش 🤔 ', 'سامحني، قولهالي بطريقة أخرى؟ 🤔 ', 'هنا تلخبطت عليّ شوية 😅 '],
    msa: ['عذرًا، لم أفهم 🤔 ', 'هل يمكنك أن تقولها بطريقة أخرى؟ 🤔 ', 'لم أتمكّن من الفهم هنا 😅 '],
  },
  // --- Alertes
  alertAsk: {
    fr: ['Je surveille quoi pour toi ? Dis-moi l\'objet, la ville et le prix max 🔔', 'Une alerte, bonne idée ! Sur quoi ? Ex : « alerte Golf 7 diesel à Sousse ».'],
    en: ['What should I watch for you? Item, city and max price 🔔', 'An alert, good idea! For what? E.g. "alert Golf 7 diesel in Sousse".'],
    tn: ['Chnowa nraqbelek ? 9olli el 7aja, el blasa w a9sa soum 🔔', 'Alerte, fekra behia ! 3la chniya ? Mathalan « alerte Golf 7 diesel fi Sousse ».'],
    ar: ['شنوة نراقبلك؟ قلّي الحاجة، البلاصة وأقصى سوم 🔔', 'تنبيه، فكرة باهية! على شنوة؟ مثلا «تنبيه قولف 7 مازوط في سوسة».'],
    msa: ['ماذا أراقب لك؟ أخبرني بالغرض والمدينة وأقصى سعر 🔔', 'تنبيه، فكرة جيدة! عن ماذا؟ مثلًا «تنبيه غولف 7 ديزل في سوسة».'],
  },
  alertDone: {
    fr: ['Alerte posée 🔔 {what}. Dès qu\'une annonce tombe, tu es le premier au courant !', 'C\'est parti, je garde l\'œil ouvert 👀 : {what}.', 'Noté dans mon carnet 📒 : {what}. Je te fais signe dès que ça arrive.'],
    en: ['Alert set 🔔 {what}. You\'ll be the first to know!', 'On it, I\'m keeping an eye out 👀: {what}.', 'Written in my notebook 📒: {what}. I\'ll ping you as soon as it shows up.'],
    tn: ['Alerte t7attet 🔔 {what}. Awel ma yji i3lan, enti l awel elli ya3ref !', 'Hani 3ini 3leha 👀 : {what}.', 'Ktebtha fel karnet mte3i 📒 : {what}. Nkalmek awel ma tji.'],
    ar: ['التنبيه تحطّ 🔔 {what}. أول ما يجي إعلان، انت الأول اللي يعرف!', 'هاني عيني عليها 👀: {what}.', 'كتبتها في الكارني متاعي 📒: {what}. نكلمك أول ما تجي.'],
    msa: ['تم وضع التنبيه 🔔 {what}. ستكون أول من يعلم!', 'سأبقى منتبهًا 👀: {what}.', 'سجّلته في دفتري 📒: {what}. سأُعلمك فور ظهوره.'],
  },
  // --- Titre
  titleReply: {
    fr: ['Voilà un titre qui accroche : « {title} ». ', 'Moi j\'écrirais : « {title} ». ', 'Titre proposé : « {title} » 👌 '],
    en: ['Here\'s a catchy title: "{title}". ', 'I\'d write: "{title}". ', 'Suggested title: "{title}" 👌 '],
    tn: ['Hedha 3onwen yjib ennes : « {title} ». ', 'Ena nekteb : « {title} ». ', 'El 3onwen : « {title} » 👌 '],
    ar: ['هذا عنوان يجيب الناس: «{title}». ', 'أنا نكتب: «{title}». ', 'العنوان: «{title}» 👌 '],
    msa: ['إليك عنوانًا جذّابًا: «{title}». ', 'أنا سأكتب: «{title}». ', 'العنوان المقترح: «{title}» 👌 '],
  },
  // --- Favoris, messages, annonces
  favNone: {
    fr: ['Pas encore de favoris ❤️ Quand une annonce te plaît, touche le cœur et je la mets de côté.', 'Ta liste de favoris est vide pour l\'instant. Un petit ❤️ sur une annonce et elle arrive ici.'],
    en: ['No favourites yet ❤️ When you like a listing, tap the heart and I\'ll set it aside.', 'Your favourites list is empty for now. A little ❤️ on a listing and it lands here.'],
    tn: ['Mazel ma 3andek 7atta favori ❤️ Ki y3ajbek i3lan, enzel 3al 9alb w nkhabihoulek.', 'Favoris mte3ek farghin tawa. ❤️ sghir 3la i3lan w yji lehna.'],
    ar: ['مازال ما عندك حتى مفضّل ❤️ كي يعجبك إعلان، انزل على القلب ونخبّيهولك.', 'المفضّلة متاعك فارغة توة. ❤️ صغير على إعلان ويجي لهنا.'],
    msa: ['لا مفضّلات بعد ❤️ عندما يعجبك إعلان، اضغط على القلب وسأحتفظ به.', 'قائمة مفضّلاتك فارغة حاليًا. ❤️ صغير على إعلان وسيظهر هنا.'],
  },
  msgNone: {
    fr: ['Boîte calme, aucun nouveau message 📭', 'Pas de nouveau message pour le moment. Je te préviens dès qu\'on t\'écrit 😉'],
    en: ['All quiet, no new messages 📭', 'No new messages right now. I\'ll tell you when someone writes 😉'],
    tn: ['Hedi, ma famma 7atta message jdid 📭', 'Ma famma 7atta message tawa. Ki ykalmek 7ad nkhabrek 😉'],
    ar: ['هادي، ما فما حتى ميساج جديد 📭', 'ما فما حتى ميساج توة. كي يكلمك حد نخبرك 😉'],
    msa: ['كل شيء هادئ، لا رسائل جديدة 📭', 'لا رسائل جديدة الآن. سأُعلمك عندما يراسلك أحد 😉'],
  },
  msgUnread: {
    fr: ['{n} message{s} t\'attend{s} 📩 Un acheteur qui reçoit vite une réponse, c\'est souvent une vente !', 'Psst, {n} message{s} non lu{s} 📩 Va voir, ça a peut-être l\'air sérieux.'],
    en: ['{n} message{s} waiting for you 📩 A quick reply often means a sale!', 'Psst, {n} unread message{s} 📩 Go check, it might be serious.'],
    tn: ['{n} message ystannew fik 📩 Jaweb fisa3, el chari elli yjeweb 3lih fisa3 yechri !', 'Psst, {n} message ma 9rithomch 📩 Ochof, yemkenech 7ad jedi.'],
    ar: ['{n} ميساج يستناو فيك 📩 جاوب فيسع، الشاري اللي يتجاوب فيسع يشري!', 'بسّت، {n} ميساج ما قريتهمش 📩 شوف، يمكن حد جدّي.'],
    msa: ['{n} رسالة بانتظارك 📩 الردّ السريع غالبًا ما يعني بيعًا!', 'لديك {n} رسالة غير مقروءة 📩 ألقِ نظرة، قد يكون الأمر جديًا.'],
  },
  mineNone: {
    fr: ['Aucune annonce en ligne pour l\'instant. Tu as sûrement un objet qui dort dans un placard 😄 On le met en vente ?', 'Tu n\'as rien en vente. Dis-moi « je vends… » et je t\'aide de A à Z.'],
    en: ['No ads online yet. Surely something is gathering dust in a cupboard 😄 Shall we sell it?', 'Nothing for sale yet. Say "I\'m selling…" and I\'ll help from A to Z.'],
    tn: ['Ma 3andek 7atta i3lan tawa. Akid famma 7aja r9da fel placard 😄 Nbi3ouha ?', 'Ma 3andek chay lel bi3. 9olli « nbi3… » w n3awnek mel lowel lel lekher.'],
    ar: ['ما عندك حتى إعلان توة. أكيد فما حاجة راقدة في البلاكار 😄 نبيعوها؟', 'ما عندك شي للبيع. قلّي «نبيع…» ونعاونك من الأول للآخر.'],
    msa: ['لا إعلانات منشورة بعد. لا بدّ أن هناك غرضًا مركونًا في خزانة 😄 هل نعرضه للبيع؟', 'لا شيء معروض للبيع. قل «أبيع…» وسأساعدك من البداية إلى النهاية.'],
  },
  // --- Vendre, prix
  sellAsk: {
    fr: ['Tu vends quoi ? Donne-moi l\'objet (et le modèle si tu l\'as), je te dis le prix du marché 💰', 'Bonne idée de vendre ! C\'est quoi ? Ex : « je vends une PS5 » 😉'],
    en: ['What are you selling? Give me the item (and model), I\'ll tell you the market price 💰', 'Good call! What is it? E.g. "selling a PS5" 😉'],
    tn: ['Chnowa tbi3 ? 9olli el 7aja (w el modèle ken ta3rfou), w n9ollek soum el souk 💰', 'Fekra behia ! Chnowa hiya ? Mathalan « nbi3 PS5 » 😉'],
    ar: ['شنوة تبيع؟ قلّي الحاجة (والموديل كان تعرفو) ونقلّك سوم السوق 💰', 'فكرة باهية! شنوة هي؟ مثلا «نبيع PS5» 😉'],
    msa: ['ماذا تبيع؟ أخبرني بالغرض (والطراز إن وُجد) وسأخبرك بسعر السوق 💰', 'فكرة جيدة! ما هو؟ مثلًا «أبيع PS5» 😉'],
  },
  priceAsk: {
    fr: ['Le prix de quoi ? Donne-moi le modèle, ex : « prix d\'une Golf 7 ».', 'Dis-moi l\'objet et je regarde les annonces semblables 🔍'],
    en: ['The price of what? Give me the model, e.g. "price of a Golf 7".', 'Tell me the item and I\'ll check similar listings 🔍'],
    tn: ['Soum chniya ? 9olli el modèle, mathalan « 9addech Golf 7 ».', '9olli el 7aja w nchouf el i3lanet elli kifha 🔍'],
    ar: ['سوم شنوة؟ قلّي الموديل، مثلا «قداش قولف 7».', 'قلّي الحاجة ونشوف الإعلانات اللي كيفها 🔍'],
    msa: ['سعر ماذا؟ أخبرني بالطراز، مثلًا «سعر غولف 7».', 'أخبرني بالغرض وسأطّلع على الإعلانات المشابهة 🔍'],
  },
  priceUnknown: {
    fr: ['Pas assez d\'annonces semblables pour un prix sûr 🤔 Regarde les prix dans les annonces récentes, ou reviens dans quelques jours.', 'Je préfère ne pas inventer un prix 🙏 Il me manque des annonces comparables.'],
    en: ['Not enough similar listings for a safe price 🤔 Check recent listings or come back in a few days.', 'I\'d rather not make up a price 🙏 I lack comparable listings.'],
    tn: ['Ma famech barcha i3lanet kifha bech na3tik soum s7i7 🤔 Chouf el i3lanet el jdod walla arja3li ba3d ayyem.', 'Ma n7ebech nekhtra3 soum 🙏 Ma 3andich i3lanet kifha.'],
    ar: ['ما فماش برشا إعلانات كيفها باش نعطيك سوم صحيح 🤔 شوف الإعلانات الجديدة ولا ارجعلي بعد أيام.', 'ما نحبش نخترع سوم 🙏 ما عنديش إعلانات كيفها.'],
    msa: ['لا توجد إعلانات مشابهة كافية لسعر موثوق 🤔 اطّلع على الإعلانات الحديثة أو عد بعد أيام.', 'أفضّل ألّا أخترع سعرًا 🙏 تنقصني إعلانات مماثلة.'],
  },
  priceStats: {
    fr: ['J\'ai regardé {n} annonce{s} semblable{s} : en général c\'est autour de {med}{range}.', 'D\'après {n} annonce{s}, le prix du marché tourne vers {med}{range} 📊'],
    en: ['I looked at {n} similar listing{s}: usually around {med}{range}.', 'From {n} listing{s}, the market price is about {med}{range} 📊'],
    tn: ['Chafit {n} i3lan kifou : 3ada el soum 7awel {med}{range}.', 'Men {n} i3lan, soum el souk 9rib {med}{range} 📊'],
    ar: ['شفت {n} إعلان كيفو: عادة السوم حوالي {med}{range}.', 'من {n} إعلان، سوم السوق قريب {med}{range} 📊'],
    msa: ['اطّلعت على {n} إعلانات مشابهة: عادةً حوالي {med}{range}.', 'بحسب {n} إعلانات، سعر السوق نحو {med}{range} 📊'],
  },
  sellTip: {
    fr: ['Mon conseil : affiche vers {price} et soigne les photos 📸, ça part plus vite.', 'Un prix vers {price}, une description honnête, et tu verras les messages arriver 😉'],
    en: ['My tip: list around {price} and take care with photos 📸, it sells faster.', 'A price around {price}, an honest description, and the messages will come 😉'],
    tn: ['Nasi7ti : 7ot 7awel {price} w a3mel tsawer behin 📸, yetba3 fisa3.', 'Soum 7awel {price}, description s7i7a, w tchouf el messages tji 😉'],
    ar: ['نصيحتي: حط حوالي {price} واعمل تصاور باهين 📸، يتباع فيسع.', 'سوم حوالي {price}، وصف صحيح، وتشوف الميساجات تجي 😉'],
    msa: ['نصيحتي: اعرضه بنحو {price} واعتنِ بالصور 📸، يُباع أسرع.', 'سعر حوالي {price} ووصف صادق، وسترى الرسائل تتوالى 😉'],
  },
  // --- Propositions
  recoNew: {
    fr: [' Regarde ce qui vient d\'arriver :', ' Tout frais sur Swikna :', ' Les dernières pépites du souk :'],
    en: [' Look what just came in:', ' Fresh on Swikna:', ' Latest gems from the souk:'],
    tn: [' Chouf chniya ja tawa :', ' Jdid Swikna :', ' Akher el 7ajet el behia fel souk :'],
    ar: [' شوف شنوة جا توة:', ' جديد سويقنا:', ' آخر الحاجات الباهية في السوق:'],
    msa: [' انظر ما وصل للتوّ:', ' جديد سويقنا:', ' أحدث ما في السوق:'],
  },
  // --- Recherche
  searchEmpty: {
    fr: ['Tu cherches quoi aujourd\'hui ? Un objet, une ville, un budget 😎', 'Vas-y, je t\'écoute : quoi, où, à quel prix ? 🔍'],
    en: ['What are you after today? Item, city, budget 😎', 'Go ahead, I\'m listening: what, where, what price? 🔍'],
    tn: ['Chnowa tlawej lyoum ? El 7aja, el blasa, el budget 😎', 'Yalla, hani nesma3 fik : chniya, win, w b9addech ? 🔍'],
    ar: ['شنوة تلوّج اليوم؟ الحاجة، البلاصة، والبودجي 😎', 'يزّي، هاني نسمع فيك: شنوة، وين، وبقداش؟ 🔍'],
    msa: ['عمّ تبحث اليوم؟ الغرض والمدينة والميزانية 😎', 'تفضّل، أنا أسمعك: ماذا، وأين، وبأيّ سعر؟ 🔍'],
  },
  searchNone: {
    fr: ['Rien qui corresponde pour l\'instant 😕 Je peux te mettre une alerte : tu seras prévenu dès qu\'il y en a une.', 'Le souk est vide sur ce coup-là 😕 Essaie un mot plus simple, ou laisse-moi surveiller avec une alerte 🔔'],
    en: ['Nothing matching yet 😕 I can set an alert so you\'re told as soon as one shows up.', 'The souk is empty on that one 😕 Try a simpler word, or let me watch with an alert 🔔'],
    tn: ['Ma famma chay tawa 😕 Na3mellek alerte w nkhabrek awel ma tji.', 'El souk fargh 3la hedhi 😕 Jarreb kelma ashel, walla khalini nraqbelha b alerte 🔔'],
    ar: ['ما فما شي توة 😕 نعمللك تنبيه ونخبرك أول ما تجي.', 'السوق فارغ على هاذي 😕 جرّب كلمة أسهل، ولا خليني نراقبها بتنبيه 🔔'],
    msa: ['لا شيء مطابق حاليًا 😕 يمكنني وضع تنبيه لأُعلمك فور ظهوره.', 'السوق خالٍ من هذا 😕 جرّب كلمة أبسط، أو دعني أراقب بتنبيه 🔔'],
  },
  searchFound: {
    fr: ['Voilà {n} annonce{s} pour toi 👇', '{n} annonce{s} pour toi, regarde 👇', 'Trouvé ! {n} annonce{s} 🔍'],
    en: ['Here are {n} listing{s} you might like 👇', '{n} listing{s} for you, take a look 👇', 'Found it! {n} listing{s} 🔍'],
    tn: ['Hedhom {n} i3lan ynajmou y3ajbouk 👇', '{n} i3lan lik, chouf 👇', 'L9itha ! {n} i3lan 🔍'],
    ar: ['هاذم {n} إعلان ينجمو يعجبوك 👇', '{n} نتيجة ليك، شوف 👇', 'لقيتها! {n} إعلان 🔍'],
    msa: ['إليك {n} إعلانًا قد يعجبك 👇', '{n} نتيجة لك، ألقِ نظرة 👇', 'وجدتها! {n} إعلانًا 🔍'],
  },
  // --- Petites conversations
  'hello.day': { fr: ['Ahla'], en: ['Hey there'], tn: ['Ahlan'], ar: ['أهلا'], msa: ['أهلًا'] },
  flavor: {
    fr: ['Et n\'oublie pas : jamais d\'acompte à un inconnu 🛡️', 'Si tu ne trouves pas aujourd\'hui, demain il y aura du nouveau 😉'],
    en: ['And remember: never pay a deposit to a stranger 🛡️', 'If not today, tomorrow there\'ll be something new 😉'],
    tn: ['W ma tensech : 3arboun l 7ad ma ta3rfouch, la 🛡️', 'Ken ma l9itech lyoum, ghodwa yji jdid 😉'],
    ar: ['وما تنساش: عربون لحد ما تعرفوش، لا 🛡️', 'كان ما لقيتش اليوم، غدوة يجي جديد 😉'],
    msa: ['ولا تنسَ: لا عربون لشخص لا تعرفه 🛡️', 'إن لم تجد اليوم، فغدًا جديد 😉'],
  },
  'talk.salam': {
    fr: ['Wa alaykum assalam{name} 🤲 Ravi de te voir ! Tu cherches quelque chose ?'],
    en: ['Wa alaykum assalam{name} 🤲 Good to see you! Looking for something?'],
    tn: ['W 3alaykom essalam{name} 🤲 Marhba bik ! Chnowa tlawej ?'],
    ar: ['وعليكم السلام{name} 🤲 مرحبا بيك! شنوة تلوّج؟'],
    msa: ['وعليكم السلام{name} 🤲 مرحبًا بك! عمّ تبحث؟'],
  },
  'talk.ok': {
    fr: ['Ça marche 👍', 'Ok ! Je ne bouge pas 😄', 'D\'accord. Une autre idée en tête ?'],
    en: ['Sounds good 👍', 'Ok! I\'m not going anywhere 😄', 'Alright. Anything else in mind?'],
    tn: ['Mrigel 👍', 'Ok ! Ena hne ma nemchi 7atta blasa 😄', 'Behi. 3andek fekra okhra ?', 'Sa7a 👌'],
    ar: ['مريقل 👍', 'أوكي! أنا هنا ما نمشي حتى بلاصة 😄', 'باهي. عندك فكرة أخرى؟'],
    msa: ['حسنًا 👍', 'تمام! أنا هنا 😄', 'لا بأس. هل لديك شيء آخر في ذهنك؟'],
  },
  'talk.how': {
    fr: ['Toujours en forme{name}, le souk ne dort jamais 😄 Et toi, ça va ?', 'Très bien, merci ! Prêt à dénicher des affaires 💪 Et toi ?'],
    en: ['Always in shape{name}, the souk never sleeps 😄 How about you?', 'Very well, thanks! Ready to hunt for deals 💪 And you?'],
    tn: ['Dima labes{name}, el souk ma yor9edch 😄 W enti ?', 'Labes, l7amdoulillah ! Hani m7adher nlawej 💪 W enti chnahwelek ?'],
    ar: ['ديما لاباس{name}، السوق ما يرقدش 😄 وانت؟', 'لاباس الحمد لله! حاضر نلوّج 💪 وانت شنحوالك؟'],
    msa: ['بخير دائمًا{name}، السوق لا ينام 😄 وأنت؟', 'بخير، شكرًا! مستعدّ للبحث عن العروض 💪 وأنت؟'],
  },
  'talk.thanks': {
    fr: ['Tout le plaisir est pour moi 😊', 'Merci à toi{name} ! 🙏', 'Avec grand plaisir, reviens quand tu veux 🤗'],
    en: ['My pleasure 😊', 'Thank YOU{name}! 🙏', 'Anytime, come back whenever you like 🤗'],
    tn: ['3la rasi 😊', 'Yaychek enti{name} ! 🙏', 'Bla mzeya, arja3 waqt elli t7eb 🤗'],
    ar: ['على راسي 😊', 'يعيشك انت{name}! 🙏', 'بلا مزية، ارجع وقت اللي تحب 🤗'],
    msa: ['بكل سرور 😊', 'شكرًا لك أنت{name}! 🙏', 'في أي وقت، عد متى شئت 🤗'],
  },
  'talk.bye': {
    fr: ['Bonne journée{name} ! 👋', 'À la prochaine, et bonnes affaires 😎👋'],
    en: ['Have a good one{name}! 👋', 'Until next time, happy deals 😎👋'],
    tn: ['Nharek zin{name} ! 👋', 'Bislema, w rabbi yrazgek el bonnes affaires 😎👋'],
    ar: ['نهارك زين{name}! 👋', 'بالسلامة، وربي يرزقك الحاجات الباهية 😎👋'],
    msa: ['يومك سعيد{name}! 👋', 'إلى اللقاء، وصفقات موفّقة 😎👋'],
  },
  'talk.bravo': {
    fr: ['Oh merci, ça me touche 🥰', 'Tu es trop gentil{name} 😊 On continue ?'],
    en: ['Oh thank you, that\'s sweet 🥰', 'You\'re too kind{name} 😊 Shall we continue?'],
    tn: ['Ya3ychek, klemek 7lou 🥰', 'Enti 7anin barcha{name} 😊 Nkamlou ?'],
    ar: ['يعيشك، كلامك حلو 🥰', 'انت حنين برشا{name} 😊 نكمّلو؟'],
    msa: ['شكرًا، كلامك لطيف 🥰', 'أنت لطيف جدًا{name} 😊 هل نكمل؟'],
  },
  'talk.joke': {
    fr: ['Un vendeur dit : « Ce vélo n\'a jamais roulé. » L\'acheteur : « Il a peur de quoi ? » 🚲😂'],
    en: ['A seller says: "This bike has never been ridden." The buyer: "What\'s it scared of?" 🚲😂'],
    tn: ['Bayya3 9al : « El bisklet hedhi 3omrha ma tamchet. » El chari : « 3lech, mkhalla ? » 🚲😂'],
    ar: ['بايع قال: «البسكلات هاذي عمرها ما تمشات.» الشاري: «علاش، مخلّعة؟» 🚲😂', 'فل السوق يقولو: «اللي ما يعرفكش، يشريك بالغالي.» أنا نعرفك، معناها نلقالك السوم الباهي 😉'],
    msa: ['قال البائع: «هذه الدراجة لم تُستعمل قط.» فقال المشتري: «ممّ تخاف؟» 🚲😂', 'سألني زبون: «هل السعر قابل للتفاوض؟» قلت: «نعم، لكن ليس بالصراخ!» 😄'],
  },
  'talk.insult': {
    fr: ['On garde le sourire 🙂 Je suis là pour t\'aider à trouver ou vendre quelque chose.', 'Allez, on repart du bon pied 🙏 Qu\'est-ce que je peux faire pour toi ?'],
    en: ['Let\'s keep smiling 🙂 I\'m here to help you find or sell something.', 'Come on, let\'s start again on the right foot 🙏 What can I do for you?'],
    tn: ['Bechwaya 3liya 🙂 Ena hne bech n3awnek tal9a walla tbi3.', 'Yezzi, nebdew men jdid 🙏 Chnowa n3awnek ?'],
    ar: ['بشوية عليّ 🙂 أنا هنا باش نعاونك تلقى ولا تبيع.', 'يزّي، نبداو من جديد 🙏 شنوة نعاونك؟'],
    msa: ['لنحافظ على الابتسامة 🙂 أنا هنا لمساعدتك في الشراء أو البيع.', 'هيا نبدأ من جديد 🙏 كيف أساعدك؟'],
  },

  // ---------- Nouvelles phrases : le fil de la conversation ----------
  // Déjà salué : pas de « Bonjour » à chaque fois.
  'back.again': {
    fr: ['Re-bonjour{name} !', 'Me revoilà !', 'Toujours là{name} !'], en: ['Hi again{name}!', 'Here I am again!', 'Still here{name}!'],
    tn: ['3aslema mara okhra{name} !', 'Hani rja3t !', 'Mazelt hne{name} !'], ar: ['عسلامة مرة أخرى{name}!', 'هاني رجعت!', 'مازلت هنا{name}!'],
    msa: ['أهلًا مجددًا{name}!', 'ها أنا ذا!', 'ما زلت هنا{name}!'],
  },
  // La personne avait dit au revoir et revient.
  'back.afterBye': {
    fr: ['Ah, te revoilà{name} ! 😄', 'Tu ne pouvais pas te passer de moi 😄'], en: ['Oh, you\'re back{name}! 😄', 'Couldn\'t stay away, huh? 😄'],
    tn: ['Ah, rja3t{name} ! 😄', 'Ma najjamtech t3ich blech bia 😄'], ar: ['آه، رجعت{name}! 😄', 'ما نجّمتش تعيش بلاش بيّا 😄'],
    msa: ['آه، عدت{name}! 😄', 'لم تستطع الابتعاد 😄'],
  },
  // La personne renvoie exactement la même phrase.
  'again.same': {
    fr: ['Même question, même réponse 😄 ', 'Je te le redis : ', 'Comme tout à l\'heure : '], en: ['Same question, same answer 😄 ', 'Let me say it again: ', 'Like a moment ago: '],
    tn: ['Nafs el sou2el, nafs el jweb 😄 ', 'N3awedhalek : ', 'Kima 9bila : '], ar: ['نفس السؤال، نفس الجواب 😄 ', 'نعاودهالك: ', 'كيما قبيلة: '],
    msa: ['السؤال نفسه، الجواب نفسه 😄 ', 'أكرّر لك: ', 'كما قبل قليل: '],
  },
  // Deuxième incompréhension d'affilée : Rjab change d'approche.
  'miss.2': {
    fr: ['Je n\'y arrive toujours pas, désolé 😅 Faisons simple : écris juste l\'objet, par exemple « vélo » ou « iPhone 12 ».', 'Toujours pas compris, pardon 🙏 Un seul mot peut suffire : « frigo », « Golf », « S+2 »…'],
    en: ['Still not getting it, sorry 😅 Let\'s keep it simple: just write the item, e.g. "bike" or "iPhone 12".', 'Still lost, sorry 🙏 One word can be enough: "fridge", "Golf", "2-bedroom"…'],
    tn: ['Mazelt ma fhemtech, samme7ni 😅 Nsahlouha : ekteb el 7aja bark, mathalan « bisklet » walla « iPhone 12 ».', 'Mazelt, samme7ni 🙏 Kelma wa7da tekfi : « frigo », « Golf », « S+2 »…'],
    ar: ['مازلت ما فهمتش، سامحني 😅 نسهّلوها: اكتب الحاجة برك، مثلا «بسكلات» ولا «ايفون 12».', 'مازلت، سامحني 🙏 كلمة وحدة تكفي: «فريجيدار»، «قولف»، «S+2»…'],
    msa: ['ما زلت لا أفهم، عذرًا 😅 لنبسّط: اكتب الغرض فقط، مثل «دراجة» أو «آيفون 12».', 'عذرًا مجددًا 🙏 كلمة واحدة تكفي: «ثلاجة»، «غولف»، «شقة»…'],
  },
  'miss.3': {
    fr: ['Bon, je crois que je ne suis pas assez malin pour ça 😅 Voici ce que je sais faire, choisis un bouton 👇', 'On ne se comprend pas aujourd\'hui 😄 Prends un de ces raccourcis 👇'],
    en: ['Ok, I\'m not clever enough for that one 😅 Here\'s what I can do, pick a button 👇', 'We\'re not clicking today 😄 Take one of these shortcuts 👇'],
    tn: ['Behi, yodhherli ma nefhemch hedhi 😅 Hedha chniya na3ref na3mel, ekhtar bouton 👇', 'Lyoum ma tfehemnech 😄 Ekhtar wa7ed men hedhom 👇'],
    ar: ['باهي، يظهرلي ما نفهمش هاذي 😅 هذا شنوة نعرف نعمل، اختار بوتون 👇', 'اليوم ما تفاهمناش 😄 اختار واحد من هاذم 👇'],
    msa: ['يبدو أنني لا أفهم هذا 😅 هذا ما أستطيع فعله، اختر زرًا 👇', 'لم نتفاهم اليوم 😄 اختر أحد هذه الاختصارات 👇'],
  },
  btnSearch: { fr: 'Chercher une annonce', en: 'Search listings', tn: 'Nlawej 3la i3lan', ar: 'نلوّج على إعلان', msa: 'البحث عن إعلان' },
  btnHelp: { fr: 'Aide', en: 'Help', tn: 'Mou3awna', ar: 'مساعدة', msa: 'مساعدة' },
  // Suite d'une recherche (« w fi Sousse ? ») : il montre qu'il a suivi.
  'follow.lead': {
    fr: ['Je garde ta recherche et j\'ajuste 👌 ', 'D\'accord, on affine : ', 'Bien vu, je modifie : '], en: ['Keeping your search and adjusting 👌 ', 'Ok, narrowing down: ', 'Good thinking, updating: '],
    tn: ['Nkhalli el recherche mte3ek w nbaddel 👌 ', 'Behi, nzidou ndhab9ou : ', 'Behi, nbaddel : '], ar: ['نخلّي البحث متاعك ونبدّل 👌 ', 'باهي، نزيدو نضبّطو: ', 'باهي، نبدّل: '],
    msa: ['أحتفظ ببحثك وأعدّله 👌 ', 'حسنًا، نضيّق البحث: ', 'فكرة جيدة، أعدّل: '],
  },
  // Il reprend le sujet d'avant (« 9addech golf 7 » puis « nbi3ha »).
  'topic.reuse': {
    fr: ['Pour « {what} » : ', 'Toujours à propos de « {what} » : ', 'Si on parle de « {what} » : '], en: ['For "{what}": ', 'Still about "{what}": ', 'Talking about "{what}": '],
    tn: ['3la « {what} » : ', 'Dima 3la « {what} » : ', 'Ken 3la « {what} » : '], ar: ['على «{what}»: ', 'ديما على «{what}»: ', 'كان على «{what}»: '],
    msa: ['بخصوص «{what}»: ', 'دائمًا بخصوص «{what}»: ', 'إن كنا نتحدث عن «{what}»: '],
  },
  // Deuxième « ça va ? »
  'talk.how2': {
    fr: ['Toujours aussi bien qu\'il y a 2 minutes 😄', 'Ça n\'a pas changé : en pleine forme 💪'], en: ['Just as good as 2 minutes ago 😄', 'Still in great shape 💪'],
    tn: ['Kima 9bal d9i9tin, labes 😄', 'Mazelt labes, ma tbaddel chay 💪'], ar: ['كيما قبل دقيقتين، لاباس 😄', 'مازلت لاباس، ما تبدّل شي 💪'],
    msa: ['كما كنت قبل دقيقتين، بخير 😄', 'ما زلت بخير 💪'],
  },
  // Plus de blagues en stock.
  'talk.jokeOut': {
    fr: ['J\'ai vidé mon sac de blagues 😅 Par contre, en bonnes affaires, j\'ai du stock !', 'Plus de blagues pour aujourd\'hui, je garde les meilleures pour demain 😄'],
    en: ['I\'m out of jokes 😅 But I\'ve got plenty of deals!', 'No more jokes today, saving the best for tomorrow 😄'],
    tn: ['Kmelt el nokat mte3i 😅 Ama el bonnes affaires, 3andi barcha !', 'Ma 3adech nokat lyoum, nkhabbi el behin l ghodwa 😄'],
    ar: ['كمّلت النكت متاعي 😅 أما الحاجات الباهية، عندي برشا!', 'ما عادش نكت اليوم، نخبّي الباهين لغدوة 😄'],
    msa: ['نفدت نكاتي 😅 لكن لديّ الكثير من العروض!', 'لا مزيد من النكات اليوم، سأحتفظ بالأفضل للغد 😄'],
  },
  // Insultes répétées : plus ferme, toujours poli.
  'talk.insult2': {
    fr: ['Je reste poli, mais je ne réponds pas à ce genre de mots. Si tu as besoin d\'une annonce, je suis là.', 'Swikna est un souk respectueux 🙏 Je t\'aide volontiers dès qu\'on parle d\'annonces.'],
    en: ['I\'ll stay polite, but I won\'t answer that kind of language. If you need a listing, I\'m here.', 'Swikna is a respectful souk 🙏 Happy to help as soon as we talk about listings.'],
    tn: ['Ena n9a3ed mrabbi, ama el klem hedha ma njewbouch. Ken t7eb i3lan, ena hne.', 'Swikna souk fih el i7tiram 🙏 N3awnek b kol far7a ki n7kiw 3al i3lanet.'],
    ar: ['أنا نقعد مربّي، أما الكلام هذا ما نجاوبوش. كان تحب إعلان، أنا هنا.', 'سويقنا سوق فيه الاحترام 🙏 نعاونك بكل فرحة كي نحكيو على الإعلانات.'],
    msa: ['سأبقى مهذبًا، لكنني لا أردّ على هذا الكلام. إن احتجت إعلانًا فأنا هنا.', 'سويقنا سوق محترم 🙏 يسعدني مساعدتك عندما نتحدث عن الإعلانات.'],
  },
  // Relances : Rjab propose la suite pour faire avancer la conversation (pas à chaque message).
  'next.search': {
    fr: [' Je peux chercher moins cher, ou dans une autre ville : dis-le moi simplement.', ' Dis « ar5es » pour les moins chères, ou « w fi Sousse ? » pour changer de ville 😉'],
    en: [' I can look cheaper or in another city: just tell me.', ' Say "cheaper" for the lowest prices, or "and in Sousse?" to switch city 😉'],
    tn: [' Nnajjem nlawjlek ar5es, walla fi wilaya okhra : 9olli bark.', ' 9oul « ar5es » w nwarrik el rkhis, walla « w fi Sousse ? » 😉'],
    ar: [' ننجم نلوّجلك أرخص، ولا في ولاية أخرى: قلّي برك.', ' قول «أرخص» ونورّيك الرخيص، ولا «وفي سوسة؟» 😉'],
    msa: [' يمكنني البحث عن الأرخص أو في مدينة أخرى: أخبرني فقط.', ' قل «الأرخص» لأقلّ الأسعار، أو «وفي سوسة؟» لتغيير المدينة 😉'],
  },
  // Proposition d'alerte : si la personne répond « oui / ey / ok », Rjab la crée.
  'next.searchAlert': {
    fr: [' Rien ne te plaît ? Je te mets une alerte sur cette recherche ? 🔔', ' Tu veux que je surveille cette recherche pour toi ? 🔔'],
    en: [' Nothing you like? Shall I set an alert on this search? 🔔', ' Want me to watch this search for you? 🔔'],
    tn: [' Ma 3ajbek chay ? Na3mellek alerte 3al recherche hedhi ? 🔔', ' T7eb nraqbelek el recherche hedhi ? 🔔'],
    ar: [' ما عجبك شي؟ نعمللك تنبيه على البحث هذا؟ 🔔', ' تحب نراقبلك البحث هذا؟ 🔔'],
    msa: [' لم يعجبك شيء؟ هل أضع تنبيهًا على هذا البحث؟ 🔔', ' هل تريد أن أراقب هذا البحث لك؟ 🔔'],
  },
  'next.price': {
    fr: [' C\'est pour vendre ? Je t\'écris le titre de l\'annonce, tu veux ? ✍️', ' Si tu le vends, je te prépare un titre qui accroche ?'],
    en: [' Is it to sell? Want me to write the ad title? ✍️', ' If you\'re selling, shall I prepare a catchy title?'],
    tn: [' Bech tbi3 ? Nektbelek 3onwen el i3lan, t7eb ? ✍️', ' Ken bech tbi3ha, n7adherlek 3onwen yjib ennes ?'],
    ar: [' باش تبيع؟ نكتبلك عنوان الإعلان، تحب؟ ✍️', ' كان باش تبيعها، نحضّرلك عنوان يجيب الناس؟'],
    msa: [' هل هو للبيع؟ أكتب لك عنوان الإعلان؟ ✍️', ' إن كنت تبيعه، هل أجهّز لك عنوانًا جذّابًا؟'],
  },
  'next.sell': {
    fr: [' Dis « fais-moi le titre » et je te rédige l\'annonce ✍️', ' Je peux aussi t\'écrire un titre qui accroche, tu veux ?'],
    en: [' Say "write the title" and I\'ll draft your ad ✍️', ' I can also write a catchy title, want one?'],
    tn: [' 9olli « ekteblili el 3onwen » w nekteblek el i3lan ✍️', ' Nnajjem zeda nekteblek 3onwen yjib ennes, t7eb ?'],
    ar: [' قلّي «اكتبلي العنوان» ونكتبلك الإعلان ✍️', ' ننجم زادة نكتبلك عنوان يجيب الناس، تحب؟'],
    msa: [' قل «اكتب العنوان» وسأحرّر لك الإعلان ✍️', ' يمكنني أيضًا كتابة عنوان جذّاب، هل تريد؟'],
  },
  'next.title': {
    fr: [' Et surtout : 3 belles photos minimum 📸', ' Une fois en ligne, partage-la sur WhatsApp, ça marche très bien 😉'],
    en: [' And above all: at least 3 nice photos 📸', ' Once online, share it on WhatsApp, it works great 😉'],
    tn: [' W lmohem : 3 tsawer behin 3al a9al 📸', ' Ki tetnchar, ab3athha 3al WhatsApp, tekhdem barcha 😉'],
    ar: [' والمهم: 3 تصاور باهين على الأقل 📸', ' كي تتنشر، ابعثها على الواتساب، تخدم برشا 😉'],
    msa: [' والأهم: 3 صور جميلة على الأقل 📸', ' بعد النشر، شاركه عبر واتساب، فهذا فعّال جدًا 😉'],
  },
  'next.alert': {
    fr: [' Autre chose à surveiller ?', ' Tes alertes sont dans « Mon compte » si tu veux les changer.'],
    en: [' Anything else to watch?', ' Your alerts are in "My account" if you want to change them.'],
    tn: [' Famma 7aja okhra nraqbelek ?', ' Alertes mte3ek fi « Compte mte3i » ken t7eb tbaddelhom.'],
    ar: [' فما حاجة أخرى نراقبلك؟', ' التنبيهات متاعك في «حسابي» كان تحب تبدّلهم.'],
    msa: [' هل هناك شيء آخر أراقبه؟', ' تنبيهاتك في «حسابي» إن أردت تعديلها.'],
  },
  'next.faq': {
    fr: [' Une autre question ? Sinon, on cherche quelque chose ensemble 😉', ' C\'est plus clair ?'],
    en: [' Another question? Or shall we look for something together 😉', ' Clearer now?'],
    tn: [' 3andek sou2el ekher ? Walla nlawjou 3la 7aja m3a b3adhna 😉', ' Wdhe7et taw ?'],
    ar: [' عندك سؤال آخر؟ ولا نلوّجو على حاجة مع بعضنا 😉', ' وضحت توة؟'],
    msa: [' سؤال آخر؟ أو نبحث معًا عن شيء 😉', ' هل اتّضح الأمر؟'],
  },
  // « Non » à une proposition de Rjab.
  'talk.no': {
    fr: ['Pas de souci 👌 Autre chose ?', 'D\'accord, comme tu veux 🙂', 'Ok, je n\'insiste pas 😄'], en: ['No problem 👌 Anything else?', 'Alright, as you like 🙂', 'Ok, I won\'t insist 😄'],
    tn: ['Mouch mochkla 👌 7aja okhra ?', 'Behi, kima t7eb 🙂', 'Ok, ma nzidech 😄'], ar: ['موش مشكلة 👌 حاجة أخرى؟', 'باهي، كيما تحب 🙂', 'أوكي، ما نزيدش 😄'],
    msa: ['لا مشكلة 👌 شيء آخر؟', 'حسنًا، كما تريد 🙂', 'حسنًا، لن ألحّ 😄'],
  },
  // Merci, alors qu'on parlait d'un objet : Rjab propose la suite.
  'next.thanksTopic': {
    fr: [' Et pour « {what} », je te mets une alerte ?', ' Si tu veux, je continue à chercher « {what} » pour toi 🔔'],
    en: [' And for "{what}", shall I set an alert?', ' If you like, I\'ll keep looking for "{what}" 🔔'],
    tn: [' W 3la « {what} », na3mellek alerte ?', ' Ken t7eb, nkammel nlawej 3la « {what} » 🔔'],
    ar: [' وعلى «{what}»، نعمللك تنبيه؟', ' كان تحب، نكمّل نلوّج على «{what}» 🔔'],
    msa: [' وبخصوص «{what}»، هل أضع لك تنبيهًا؟', ' إن شئت، أواصل البحث عن «{what}» 🔔'],
  },
};
