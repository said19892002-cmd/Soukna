// Tests du module bookmarklet : code JS généré, auth par jeton, CORS, rate limit.
// Les vraies photos passent par processPhoto et R2/bytea ; ces tests couvrent
// seulement la génération du bookmarklet. L'intégration DB est couverte par
// api.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookmarkletCode } from '../src/bookmarklet.js';

test('bookmarkletCode : contient l\'origine, le jeton, et l\'URL d\'envoi', () => {
  const js = bookmarkletCode({ token: 'abc123_token', origin: 'https://swikna.com' });
  assert.match(js, /abc123_token/);
  assert.match(js, /swikna\.com\/bookmarklet\/reprises/);
  assert.match(js, /og:url/);
  assert.match(js, /og:description/);
  assert.match(js, /scontent\|fbcdn/);
});

test('bookmarkletCode : limite à 8 photos', () => {
  const js = bookmarkletCode({ token: 'x', origin: 'https://swikna.com' });
  assert.match(js, /slice\(0,8\)/);
});

test('bookmarkletCode : filtre les caractères dangereux (pas d\'injection)', () => {
  // On essaie d'injecter une apostrophe qui casserait la chaîne et exécuterait alert().
  const js = bookmarkletCode({ token: "abc'; alert(1)//", origin: "https://ok.com" });
  // Les caractères dangereux ont été nettoyés : plus d'apostrophe, pas de () ni de ;.
  assert.match(js, /token:'abcalert1'/);
  // L'origine n'est pas altérée (caractères autorisés uniquement).
  assert.match(js, /https:\/\/ok\.com\/bookmarklet\/reprises/);
});

test('bookmarkletCode : variables séparées pour texte et jeton (pas de collision)', () => {
  // La version buggée utilisait `t` pour les deux.
  const js = bookmarkletCode({ token: 'MY_TOKEN_42', origin: 'https://swikna.com' });
  // Le jeton apparaît tel quel (pas remplacé par le texte lu sur la page).
  assert.match(js, /token:'MY_TOKEN_42'/);
});

test('bookmarkletCode : JSON.stringify utilisé pour le POST', () => {
  const js = bookmarkletCode({ token: 'x', origin: 'https://swikna.com' });
  assert.match(js, /JSON\.stringify/);
  assert.match(js, /Content-Type.*application\/json/);
});
