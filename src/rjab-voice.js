// La voix de 3am Rjab : poli, bien élevé, chaleureux, un peu blagueur, généreux en conseils,
// toujours un peu différent, mais phrases courtes et utiles. Il reste dans son rôle (Swikna).
import { say, variants } from './rjab-replies.js';
import { pickWisdom } from './rjab-wisdom.js';
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ًͯ-ٰٟ]/g, '').replace(/[!?.,;:]+/g, ' ').replace(/\s+/g, ' ').trim();

function hourTunis() {
  return Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Tunis' }).format(new Date()));
}
// Avec la mémoire (convo) : « Bonjour » la première fois, puis « Re-bonjour », « Ah, te revoilà ! »…
export function hello(lang, name = '', convo = null) {
  if (convo?.m.bye) { convo.m.bye = false; convo.m.greet = true; return say('back.afterBye', lang, { name }, convo); }
  if (convo?.m.greet) return say('back.again', lang, { name }, convo);
  if (convo) convo.m.greet = true;
  const h = hourTunis();
  const s = say(h < 12 ? 'hello.morning' : h >= 18 ? 'hello.evening' : 'hello.day', lang, {}, convo) + (convo ? convo.takeName(name) : name);
  return s + (['fr', 'tn'].includes(lang) ? ' !' : '!');
}

// Petits mots de fin, pour qu'il soit attachant (pas à chaque fois).
// Avec la mémoire : jamais deux fois de suite, jamais si la personne écrit court ou vient d'être impolie.
export function flavor(lang, convo = null) {
  if (convo && !convo.canFlavor()) return '';
  if (Math.random() > (convo ? 0.5 : 0.35)) return '';
  convo?.markFlavor();
  // Une fois sur trois, Rjab glisse une « sagesse » utile (sécurité, prix, timing)
  // au lieu de sa petite phrase habituelle, et retient laquelle pour ne pas se répéter.
  if (Math.random() < 0.33) {
    const w = pickWisdom(lang, convo?.m?.lastWisdom || null);
    if (w) { if (convo?.m) convo.m.lastWisdom = w.id; return ' ' + w.text; }
  }
  return ' ' + say('flavor', lang, {}, convo);
}

// Son nom : on l'appelle « Rjab », « Rjouba », « Rjayib »… ou on lui demande « inti Rjab ? », « chnowa ismek ? ».
// Il répond fièrement « Ena Rjab eSamsar, samsar Swikna », et prend les surnoms avec le sourire.
const NAMES = /^(rjab|rjeb|rajab|rejeb|rjaab|rjoub|rjouba|rjoba|rjouuba|rjayeb|rjayib|rjayb|rjiyeb|rjiyib|rjib|rjibou|rjibo|rajboun|rajbouna|رجب|رجوبة|رجوبه|رجيب|رجيّب|رجايب|رجبون)$/;
const CALL_W = new Set(('ya he hee hey ye yee yo eh ey si sidi 3am 3ammi ammi am oncle tonton monsieur mr m3allem inti enti enta nta inta ent ent nti int t tu es t\'es tes es-tu est-ce are you you r u wela walla wala willa ou or wala ولا والا او أو هل ' +
  'chkoun chkon chkounek chkounik qui who ena rak raw houwa howa toi c est cest يا سي سيدي عم عمي انت إنت انتي إنتي أنت شكون من').split(' '));
const ASK_NAME = / (chnowa|chnoua|chnou|chnia|chniya|chneya|ach|chen|ch)? ?(ismek|esmek|ismik|esmik|smitek|asmek|ismak|esmak|(?:ism|esm) (?:mte3ek|mta3ek|mtek)) (chnowa|chnoua|chnou|chnia|ach)? ?|chesmek|chismek|ch?esmik|comment tu t ?'? ?appell?es?|tu t ?'? ?appell?es? comment|c ?'? ?est quoi ton (nom|prenom)|ton (petit )?nom|what ?'? ?s your name|what is your name|your name|شنوة اسمك|شنو اسمك|اسمك شنوة|شسمك|ما اسمك|ما هو اسمك|شنية اسمك/;
export function nameCall(text, lang, convo = null) {
  const s = ' ' + norm(text).replace(/[؟]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  if (ASK_NAME.test(s) && s.trim().split(' ').length <= 8) return say('talk.name', lang, {}, convo);
  const w = s.trim().split(' ').filter(Boolean);
  if (!w.length || w.length > 7) return null;
  const nm = w.filter((x) => NAMES.test(x) || NAMES.test(x.replace(/(.)\1+/g, '$1')));
  if (!nm.length || !w.every((x) => NAMES.test(x) || NAMES.test(x.replace(/(.)\1+/g, '$1')) || CALL_W.has(x))) return null;
  const nick = nm.find((x) => !/^(rjab|rjeb|rajab|rejeb|rjaab|رجب)$/.test(x.replace(/(.)\1+/g, '$1')));
  if (nick) return say('talk.nick', lang, { nick: nick[0].toUpperCase() + nick.slice(1) }, convo);
  // « Rjab ? », « ya Rjab », « hee si Rjab » : on l'appelle, il répond présent. « inti Rjab ? » : il confirme fièrement.
  return say(w.length === nm.length || w.every((x) => nm.includes(x) || /^(ya|he|hee|hey|ye|yee|yo|eh|ey|si|sidi|3am|3ammi|ammi|am|يا|سي|سيدي|عم|عمي)$/.test(x)) ? 'talk.call' : 'talk.name', lang, {}, convo);
}

// Petites conversations : salutations, politesse, présentation… Retourne null si ce n'en est pas une.
export function smallTalk(text, lang, name = '', convo = null) {
  const s = ' ' + norm(text) + ' ';
  const L = (key) => say(key, lang, { name }, convo);
  const m = convo?.m;
  const short = s.trim().split(' ').length <= 7;
  const nc = nameCall(text, lang, convo);
  if (nc) return nc;
  // « Tu te souviens de quoi ? » : il dit honnêtement ce qu'il retient (le sujet en cours, 30 minutes), rien d'autre.
  if (/ (tu te souviens|tu te rappelles?|tu te souviens de quoi|tu retiens quoi|you remember|do you remember|tetfakker|tetfakar|tfakart?ni|techfa|tchfa|t9ayed|تتفكر|تتذكر|شنوة تتفكر) /.test(s))
    return m?.tw ? say('talk.memory', lang, { what: m.tw }, convo) : say('talk.memoryNone', lang, {}, convo);
  // « Tu parles de quoi ? », « quoi ?! », « chnowa t9oul ? » juste après une réponse de Rjab : il s'excuse et redit simplement.
  if (m?.n > 0 && / (tu parles? de quoi( la)?|de quoi tu parles?|c ?est quoi (ca|ça)|quoi|hein|comment ca|what|what do you mean|chnowa t9oul|chnoua t9oul|chtet9oul|ch t9oul|ach t9oul|chnowa|chnoua|chnia|chniya|ma fhemtekch|mafhemtekch|ma fhemtech|ma fhemt chay|شنوة تقول|شنوة|ما فهمتكش|ماذا تقصد) $/.test(s.replace(/ la /, ' ')))
    return say('talk.huh', lang, {}, convo);
  if (/ (a?s+a?l[ae]+m[ouw]*|slm) .*(3alaykom|alaykom|3likom|alikom|aleykoum|3alikom|alaikum|(?:3|a)?l[aeiy]*k[ou]+m)|السلام عليكم|سلام عليكم/.test(s)) return L('talk.salam');
  if (!short) return null;
  if (/^ (ok|okay|okey|oki|behi|bahi|behy|d accord|daccord|daccor|dac|mrigel|mriguel|c bon|cbon|c est bon|tamam|ewa|eyy|ey|oui|iyeh|ih|yes|ah ok|ok merci|parfait|nickel|top|zouz|5ater|بهي|باهي|مريقل|اي|حسنا|نعم|طيب) ((ya )?(rjab|3am rjab|khouya|sa7bi|barcha|merci|yaychek))? ?$/.test(s) || /^ (ok|d acord|behi|mrigel|c bon|oui) $/.test(s.replace(/(.)\1+/g, '$1'))) return L('talk.ok');
  if (/ (labes|labess|cv|ca va|chnahwalek|chnahwelek|chniya a7welek|chnia ahwalek|a7welek|a7walek|ahwalek|ahwelek|7alek|halek|kifech 7alek|kif 7alek|labes 3lik|labess 3lik|kifek|cava|how are you|كيفك|لاباس|شنحوالك|كيف حالك|كيف الحال|كيف حالكم|اخبارك|أخبارك|شنية احوالك) /.test(s)) { if (m && m.how++ >= 1) return L('talk.how2'); return L('talk.how'); }
  if (/ (merci|mercii|yaychek|ya3ychek|3aychek|3ayechek|aychek|yaatik essaha|ya3tik essa7a|barak allahou fik|chokran|choukran|thanks|thank you|thx|شكرا|يعيشك|بارك الله فيك) /.test(s)) {
    // Merci, alors qu'on parlait d'un objet : il propose la suite (une alerte sur cet objet).
    if (m?.tw && convo.canNudge() && !m.it.slice(-2).includes('alertCreate')) { convo.markNudge(); convo.pend = 'alertCreate'; return L('talk.thanks') + say('next.thanksTopic', lang, { what: m.tw }, convo); }
    return L('talk.thanks');
  }
  if (/ (bislema|beslema|bslema|nchoufek|nchoufkom|nchoufek ba3d|a demain|bonne nuit|tesba7 3la khir|au revoir|a plus|a\+|ciao|bye|goodbye|بالسلامة|بسلامة|مع السلامة|الى اللقاء) /.test(s)) { if (m) m.bye = true; return L('talk.bye'); }
  if (/ (chkoun enti|chkoun inti|inti chkoun|enti chkoun|chkounek|qui es[ -]tu|t es qui|who are you|شكون انت|شكون إنت|من انت|من أنت) /.test(s)) return L('talk.who');
  if (/ (bravo|3jebni|3ajebni|t3ajebni|3ajbetni|behi barcha|ya3tik essa7a|tu es top|t es top|super|genial|top|great|awesome|برافو|باهي برشة|احسنت|أحسنت) /.test(s)) return L('talk.bravo');
  if (/ (nokta|nokat|blague|joke|نكتة|faire rire|dhahakni|dha7akni|dha7ekni|dhahekni|ضحكني) /.test(s)) {
    if (convo && convo.allUsed('talk.joke' + (lang === 'fr' ? '' : '.' + lang), variants('talk.joke', lang).length)) return L('talk.jokeOut');
    return L('talk.joke') + L('talk.jokeTail');
  }
  if (/ (ya7mar|ahmar|bhim|kalb|nik|zebi|zab|connard|idiot|stupid|nul|حمار|بهيم|غبي) /.test(s)) return insult(lang, convo, name);
  return null;
}

// Insulte : poli la première fois, plus ferme ensuite ; Rjab reste sérieux quelques messages (pas de blagues).
export function insult(lang, convo = null, name = '') {
  if (!convo) return say('talk.insult', lang, { name });
  convo.m.rude++; convo.m.ru = convo.turn;
  return say(convo.m.rude >= 2 ? 'talk.insult2' : 'talk.insult', lang, { name }, convo);
}
