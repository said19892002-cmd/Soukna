// Tests du module bookmarklet : code JS généré, auth par jeton, CORS, rate limit.
// Les vraies photos passent par processPhoto et R2/bytea ; ces tests couvrent
// seulement la génération du bookmarklet. L'intégration DB est couverte par
// api.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookmarkletCode } from '../src/bookmarklet.js';

test('bookmarkletCode : contient l\'origine, le jeton, et l\'URL d\'envoi (chemin formulaire)', () => {
  const js = bookmarkletCode({ token: 'abc123_token', origin: 'https://swikna.com' });
  assert.match(js, /abc123_token/);
  // Le POST passe maintenant par /reprises-form (urlencoded) pour contourner le CSP de facebook.com.
  assert.match(js, /swikna\.com\/bookmarklet\/reprises-form/);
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
  assert.match(js, /https:\/\/ok\.com\/bookmarklet\/reprises-form/);
});

test('bookmarkletCode : variables séparées pour texte et jeton (pas de collision)', () => {
  // La version buggée utilisait `t` pour les deux.
  const js = bookmarkletCode({ token: 'MY_TOKEN_42', origin: 'https://swikna.com' });
  // Le jeton apparaît tel quel (pas remplacé par le texte lu sur la page).
  assert.match(js, /token:'MY_TOKEN_42'/);
});

test('bookmarkletCode : soumission de formulaire, pas fetch (contournement du CSP connect-src de facebook.com)', () => {
  const js = bookmarkletCode({ token: 'x', origin: 'https://swikna.com' });
  // Création d'un <form> et submit() : CSP form-action est absent de facebook.com, donc ça passe.
  assert.match(js, /createElement\('form'\)/);
  assert.match(js, /\.submit\(\)/);
  assert.match(js, /name='payload'/);
  // L'ancien chemin fetch+JSON.stringify ne doit plus être là.
  assert.ok(!/fetch\('https?:\/\/[^']*\/bookmarklet\/reprises'/.test(js), 'ne doit plus poster via fetch');
});

test('bookmarkletCode : ouvre l\'onglet d\'attente sous le clic (anti-popup)', () => {
  const js = bookmarkletCode({ token: 'x', origin: 'https://swikna.com' });
  // window.open appelé AVANT les await : garde le gesture utilisateur, sinon Chrome bloquerait.
  assert.match(js, /window\.open\('about:blank'/);
});

test('bookmarkletCode : se restreint au modal du post (role=dialog + data-ad-preview)', () => {
  const js = bookmarkletCode({ token: 'x', origin: 'https://swikna.com' });
  // Sur un permalink/profil, Facebook ouvre le post dans un dialog ; sinon
  // og:description est vide et les images de la page sont polluées. Le
  // bookmarklet doit détecter ce cas et y restreindre la cueillette.
  assert.match(js, /\[role="dialog"\]/);
  assert.match(js, /data-ad-preview="message"/);
  assert.match(js, /data-ad-comet-preview="message"/);
});
