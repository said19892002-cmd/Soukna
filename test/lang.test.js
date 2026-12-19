// Examen de langue de 3am Rjab : il répond dans la langue du message, derja par défaut.
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLangInfo, chooseLang, detectLang } from '../src/assistant.js';
import { say, REPLIES, LANGS } from '../src/rjab-replies.js';

const CASES = {
  fr: ['je cherche une voiture pas chère à Sousse', 'bonjour', 'bonsoir', 'salut', 'merci', 'combien coûte un iPhone 13 ?', 'cherche appartement', 'Je cherche plutôt un iPhone 13',
    'ça va ?', 'je veux vendre ma voiture', 'aide-moi pour le titre', 'est-ce que c\'est gratuit ?', 'comment supprimer mon annonce', 'vous avez des vélos ?', 'voiture', 'appartement à louer à Tunis',
    'je voudrais un frigo', 'quel est le prix moyen d\'une Golf 7', 'merci beaucoup', 'pourquoi mon annonce est masquée'],
  en: ['I want a car', 'hello', 'hi', 'thanks', 'how much is a ps5 here?', 'looking for an apartment in Tunis', 'cheap phone please', 'yes', 'what can you do', 'sell my car',
    'find me a bike', 'where is my ad', 'thank you', 'bye', 'help me write a title', 'any house for rent in Sfax'],
  tn: ['n7eb karhba fi sousse', 'aslema', '3aslema', 'salam 3alaykom', 'labes ?', 'merci barcha', 'fama karhba b 15 mlayen ?', '9addech iphone 13', 'nbi3 telifouni', 'lawjli 3la dar fi sfax',
    'chnowa ta3ref ta3mel', 'yaychek', 'behi barcha', 'nabbahni ki ywalli fama ps5', 'karhba ta7t 20 melyoun', 'mrigel', 'bislema', 'kifech nfassa5 i3lani', 'a5er soum ?', 'win nal9a frigo rkhis'],
  ar: ['نحب كرهبة', 'شنوة فما جديد', 'قداش ايفون 13', 'نلوج على دار في صفاقس', 'يعيشك', 'باهي برشا', 'نحب نبيع تلفوني', 'وين نلقى فريجيدار رخيص', 'كيفاش نفسخ الإعلان متاعي', 'عسلامة'],
  msa: ['أريد سيارة في سوسة', 'هل يوجد شقة للكراء في صفاقس', 'أبحث عن هاتف مستعمل', 'كم سعر آيفون 13؟', 'ماذا يمكنك أن تفعل', 'أريد أن أبيع سيارتي', 'لماذا تم إخفاء إعلاني', 'من فضلك أريد دراجة'],
};
test('Rjab reconnaît la langue d\'un message clair', () => {
  const fails = [];
  for (const [lang, list] of Object.entries(CASES)) for (const t of list) {
    const got = chooseLang({ text: t, uiLang: 'fr' }).lang;
    if (got !== lang) fails.push(`${t} → ${got} (attendu ${lang})`);
  }
  assert.deepEqual(fails, []);
});
test('Message ambigu : langue habituelle, sinon derja', () => {
  for (const t of ['ok', 'iphone 13', 'golf 7 diesel', 'samsung s21', 'ps5', '1500']) {
    assert.equal(detectLangInfo(t).sure, false, t);
    assert.equal(chooseLang({ text: t, uiLang: 'fr' }).lang, 'tn', t);
    assert.equal(chooseLang({ text: t, uiLang: 'en' }).lang, 'en', t);
    assert.equal(chooseLang({ text: t, uiLang: 'fr', hist: ['fr', 'fr', 'tn', 'fr'] }).lang, 'fr', t);
    assert.equal(chooseLang({ text: t, uiLang: 'fr', hist: ['en'] }).lang, 'en', t);
    assert.equal(chooseLang({ text: t, uiLang: 'fr', pref: 'msa' }).lang, 'msa', t);
  }
  assert.equal(chooseLang({ text: 'ايفون 13', hist: ['msa'] }).lang, 'msa');
  assert.equal(chooseLang({ text: 'ايفون 13', hist: ['fr'] }).lang, 'ar');
});
test('Une demande de langue n\'empêche pas de répondre dans la langue du message', () => {
  assert.equal(chooseLang({ text: 'je cherche un vélo', pref: 'en' }).lang, 'fr');
  assert.equal(chooseLang({ text: 'je cherche un vélo', pref: 'en', hist: ['tn'] }).clearPref, false);
  assert.equal(chooseLang({ text: 'je cherche un vélo', pref: 'en', hist: ['fr'] }).clearPref, true);
});
test('Chaque phrase de Rjab existe dans les 5 langues, avec les mêmes {variables}', () => {
  const miss = [];
  for (const [key, e] of Object.entries(REPLIES)) {
    if (key.startsWith('lang.')) continue;
    const vars = (x) => JSON.stringify([...new Set(String(Array.isArray(x) ? x.join(' ') : x).match(/\{[a-z]+\}/g) || [])].filter((v) => !['{s}', '{es}', '{name}'].includes(v)).sort());
    for (const l of LANGS) {
      if (e[l] == null) miss.push(`${key}.${l}`);
      else if (vars(e[l]) !== vars(e.fr)) miss.push(`${key}.${l} variables ${vars(e[l])} ≠ ${vars(e.fr)}`);
    }
    for (const l of LANGS) assert.ok(say(key, l, {}).length > 0, key + l);
  }
  assert.deepEqual(miss, []);
});

test('lettres allongées en derja : « Rjab il behii » reste en tounsi', () => {
  for (const t of ['Rjab il behii', 'behiii', 'ya rjab barchaaa']) assert.equal(detectLang(t, 'fr'), 'tn', t);
  assert.equal(detectLang('belle voiture', 'fr'), 'fr');
});
