// Page d'aide publique /aide : les réponses de 3am Rjab aux questions fréquentes, lisibles par Google (FAQPage).
import { KNOWLEDGE } from './rjab-knowledge.js';
import { say } from './rjab-replies.js';

const TITLES = {
  what: ['C\'est quoi Swikna ?', 'شنوة سويقنا؟', 'What is Swikna?'],
  free: ['Swikna est-il gratuit ?', 'سويقنا بلاش؟', 'Is Swikna free?'],
  login: ['Comment me connecter ?', 'كيفاش ندخل لحسابي؟', 'How do I log in?'],
  profile: ['Comment changer mon nom ou ma ville ?', 'كيفاش نبدّل اسمي ولا ولايتي؟', 'How do I change my name or city?'],
  photos: ['Combien de photos puis-je mettre ?', 'قدّاش من تصويرة نجم نحط؟', 'How many photos can I add?'],
  edit_ad: ['Comment modifier mon annonce ?', 'كيفاش نبدّل إعلاني؟', 'How do I edit my listing?'],
  delete_ad: ['Comment supprimer mon annonce ?', 'كيفاش نفسخ إعلاني؟', 'How do I delete my listing?'],
  bump: ['Comment remonter mon annonce ?', 'كيفاش نطلّع إعلاني للفوق؟', 'How do I bump my listing?'],
  to_fix: ['Pourquoi mon annonce est « à corriger » ?', 'علاش إعلاني «لازم تصليح»؟', 'Why does my listing need changes?'],
  contact: ['Comment contacter un vendeur ?', 'كيفاش نكلّم البايع؟', 'How do I contact a seller?'],
  scam: ['Comment éviter les arnaques ?', 'كيفاش نتجنّب التحيّل؟', 'How do I avoid scams?'],
  payment: ['Comment payer ?', 'كيفاش نخلّص؟', 'How do I pay?'],
  delivery: ['Y a-t-il la livraison ?', 'فما توصيل؟', 'Is there delivery?'],
  exchange: ['Puis-je échanger au lieu de vendre ?', 'نجم نبدّل عوض ما نبيع؟', 'Can I swap instead of selling?'],
  notifs: ['Comment être prévenu des nouvelles annonces ?', 'كيفاش نتعلم بالإعلانات الجديدة؟', 'How do I get alerts for new listings?'],
  follow: ['Comment suivre un vendeur ?', 'كيفاش نتبّع بايع؟', 'How do I follow a seller?'],
  reviews: ['Comment noter un vendeur ?', 'كيفاش نعطي رأي في بايع؟', 'How do I review a seller?'],
  verified: ['Que veulent dire les badges ?', 'شنوة معنى العلامات؟', 'What do the badges mean?'],
  report: ['Comment signaler une annonce ?', 'كيفاش نبلّغ على إعلان؟', 'How do I report a listing?'],
  delete_msg: ['Comment supprimer un message ?', 'كيفاش نفسخ ميساج؟', 'How do I delete a message?'],
  install: ['Y a-t-il une application ?', 'فما تطبيق؟', 'Is there an app?'],
  privacy: ['Que faites-vous de mes données ?', 'شنوة تعملو بالمعطيات متاعي؟', 'What do you do with my data?'],
  delete_account: ['Comment supprimer mon compte ?', 'كيفاش نفسخ حسابي؟', 'How do I delete my account?'],
};
const IDX = { fr: 0, ar: 1, en: 2 };
export function helpList(lang) {
  const L = IDX[lang] != null ? lang : 'fr';
  return KNOWLEDGE.filter((k) => TITLES[k.id]).map((k) => ({ id: k.id, q: TITLES[k.id][IDX[L]], a: say('faq.' + k.id, L), link: k.link ? { href: k.link[0], label: say('faq.' + k.id + '.link', L) } : null }))
    .sort((a, b) => Object.keys(TITLES).indexOf(a.id) - Object.keys(TITLES).indexOf(b.id));
}
