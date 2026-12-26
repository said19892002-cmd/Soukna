// Tests de la reprise d'annonces Facebook (src/reposts.js) : détection, templates de message.
// Les vrais aller-retours sur l'API sont couverts par test/api.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guessLang, guessPhone, guessPrice, guessTitle, guessCategory, detect, buildMessage, buildDescription, REPOST_LANGS } from '../src/reposts.js';

test('guessLang : lettres arabes → ar, mots derja latin fréquents → tn, sinon fr, défaut ar', () => {
  assert.equal(guessLang('سيارة كيا بيكانتو 2015 نظيفة برشا'), 'ar');
  assert.equal(guessLang('Picanto 2015 nadhifa barcha, w mta3 fama fiha chnowa'), 'tn');
  assert.equal(guessLang('Je vends une Picanto 2015 en très bon état, prix à débattre'), 'fr');
  assert.equal(guessLang(''), 'ar');
  assert.equal(guessLang('OK'), 'ar');
});

test('guessPhone : trouve un numéro tunisien, +216 ou 8 chiffres', () => {
  assert.equal(guessPhone('Contact : +216 22 333 444'), '+21622333444');
  assert.equal(guessPhone('Appelle 55123456'), '+21655123456');
  assert.equal(guessPhone('Tel 94 123 456 whatsapp'), '+21694123456');
  assert.equal(guessPhone('aucun numéro'), '');
  // Un numéro à 8 chiffres qui commence par un chiffre interdit n'est pas pris.
  assert.equal(guessPhone('ref 11111111'), '');
});

test('guessPrice : TND, DT, D, dinar, arabe', () => {
  assert.equal(guessPrice('Prix 45 DT'), 45);
  assert.equal(guessPrice('45 TND négociable'), 45);
  assert.equal(guessPrice('1200 dinars'), 1200);
  assert.equal(guessPrice('السعر 320 دت'), 320);
  assert.equal(guessPrice('échangeable, pas de prix'), null);
});

test('guessTitle : prend la première ligne non vide, 60 caractères max', () => {
  assert.equal(guessTitle('iPhone 11 128 Go\nTrès bon état'), 'iPhone 11 128 Go');
  assert.equal(guessTitle(' \n\n Titre tardif'), 'Titre tardif');
  assert.ok(guessTitle('x'.repeat(120)).length <= 60);
});

test('guessCategory : le plus de mots-clés gagne', () => {
  assert.equal(guessCategory('Polo diesel 2015 voiture clio'), 'cars');
  assert.equal(guessCategory('iPhone 12 Pro à vendre'), 'phones');
  assert.equal(guessCategory('Appartement S+2 Tunis location'), 'realestate');
  assert.equal(guessCategory('Rien de particulier à dire'), '');
});

test('detect : regroupe la langue, le numéro, le titre, le prix et la catégorie', () => {
  const d = detect('Nhabit karhba Kia Picanto 2015, 95 000 km\n9500 DT, bech tabi3ha\nTel 22 333 444');
  assert.equal(d.lang, 'tn');
  assert.equal(d.phone, '+21622333444');
  assert.equal(d.price, 9500);
  assert.equal(d.category, 'cars');
  assert.ok(d.title.toLowerCase().includes('karhba') || d.title.toLowerCase().includes('picanto'));
});

test('buildMessage ask : chaque langue contient Swikna, swikna.tn et fri9/équipe Swikna', () => {
  for (const lang of REPOST_LANGS) {
    const m = buildMessage({ kind: 'ask', lang, nameTag: 'Mehdi' });
    assert.ok(m.includes('swikna.tn'), `${lang} doit citer swikna.tn`);
    assert.ok(/Swikna|سويقنا/i.test(m), `${lang} doit nommer Swikna`);
    assert.ok(m.includes('Mehdi'), `${lang} doit interpoler le prénom`);
    assert.ok(m.length < 2000);
  }
});

test('buildMessage thanks : inclut l\'URL de l\'annonce', () => {
  const m = buildMessage({ kind: 'thanks', lang: 'ar', listingUrl: 'https://swikna.tn/annonce/42' });
  assert.ok(m.includes('https://swikna.tn/annonce/42'));
  const m2 = buildMessage({ kind: 'thanks', lang: 'fr', listingUrl: 'https://swikna.tn/annonce/42' });
  assert.ok(m2.includes('https://swikna.tn/annonce/42'));
});

test('buildDescription : garde le texte, ajoute le profil FB, le numéro et la mention d\'accord', () => {
  const d = buildDescription({ text: 'Polo diesel 2015, boîte manuelle', phone: '+21622333444', fbLink: 'https://facebook.com/vendeur', sellerName: 'Ali' });
  assert.ok(d.includes('Polo diesel 2015'));
  assert.ok(d.includes('+21622333444'));
  assert.ok(d.includes('facebook.com/vendeur'));
  assert.ok(d.includes('avec l\'accord du vendeur'));
  // Jamais de tiret long (règle PDG).
  assert.ok(!d.includes('—'));
});

test('buildMessage : aucune langue ne contient de tiret long (règle PDG 22/12)', () => {
  for (const kind of ['ask', 'thanks']) {
    for (const lang of REPOST_LANGS) {
      const m = buildMessage({ kind, lang, nameTag: 'Mehdi', listingUrl: 'https://swikna.tn/annonce/1' });
      assert.ok(!m.includes('—'), `${kind}/${lang} ne doit pas contenir "—"`);
    }
  }
});
