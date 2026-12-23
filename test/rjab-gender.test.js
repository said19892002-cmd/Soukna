// Rjab parle à un homme au masculin, à une femme au féminin, et reste neutre s'il ne sait pas (genre du profil).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genderize, genderPrompt } from '../src/rjab-gender.js';
import { groqMessages } from '../src/rjab-groq.js';

test('femme : ya sahbi → ya o5ti, ya bacha → ya lella, accords en français', () => {
  assert.equal(genderize('Sa77a ya bacha! 🙌', 'tn', 'F'), 'Sa77a ya lella! 🙌');
  assert.equal(genderize('Ma t9ala9ch ya sahbi, normal', 'tn', 'F'), 'Ma t9ala9ch ya o5ti, normal');
  assert.equal(genderize('3la rassi ya m3allem 😊', 'tn', 'F'), '3la rassi ya m3allma 😊');
  assert.equal(genderize('باهي يا صاحبي، أدخل', 'ar', 'F'), 'باهي يا أختي، أدخل');
  assert.equal(genderize('tu es le premier au courant !', 'fr', 'F'), 'tu es la première au courant !');
  assert.equal(genderize('Sure bro, here you go!', 'en', 'F'), 'Sure dear, here you go!');
});
test('homme : les appels féminins repassent au masculin', () => {
  assert.equal(genderize('Merci ya o5ti 😊', 'tn', 'M'), 'Merci ya sahbi 😊');
  assert.equal(genderize('Sa77a ya bacha!', 'tn', 'M'), 'Sa77a ya bacha!');
});
test('inconnu : aucun appel genré, ponctuation propre', () => {
  assert.equal(genderize('Sa77a ya bacha! 🙌 Fi Swikna', 'tn', null), 'Sa77a! 🙌 Fi Swikna');
  assert.equal(genderize('Ya sahbi, behi', 'tn', ''), 'Behi');
  assert.equal(genderize('Labbayk ya o5ti 😄', 'tn', undefined), 'Labbayk 😄');
  assert.equal(genderize('Super, tu es prêt !', 'fr', null), 'Super, tu es prêt !');
  // Mots qui ressemblent sans être des appels : on n'y touche pas.
  assert.equal(genderize('Famma 7ajja behia', 'tn', 'F'), 'Famma 7ajja behia');
});
test('Groq reçoit le genre et des exemples au bon genre', () => {
  const f = groqMessages('salem', 'tn', '', [], [], 'F');
  assert.match(f[0].content, /UNE FEMME/);
  assert.ok(!f.some((m) => m.role === 'assistant' && /ya (sahbi|bacha|m3allem)\b/i.test(m.content)));
  assert.match(groqMessages('salem', 'tn', '', [], [], null)[0].content, /NE CONNAIS PAS le genre/);
  assert.match(genderPrompt('M', 'tn'), /UN HOMME/);
});
import { paceCalls } from '../src/rjab-gender.js';
import { Convo } from '../src/rjab-memory.js';
import { tounsify } from '../src/rjab-groq.js';
test('« ya sahbi » pas à chaque réponse, et pas toujours le même', () => {
  const c = new Convo('{}');
  const a = paceCalls('Behi ya sahbi, taw nchoufou ya sahbi 😉', 'M', c);
  assert.equal((a.match(/ ya /g) || []).length, 1, a);
  const c2 = new Convo(c.end({ text: 'x', intent: 'talk', reply: a }));
  assert.equal(paceCalls('Sa77a ya sahbi! 🙌', 'M', c2), 'Sa77a! 🙌', 'pas deux réponses de suite');
  const c3 = new Convo(c2.end({ text: 'y', intent: 'talk', reply: 'z' }));
  const b = paceCalls('Sa77a ya sahbi! 🙌', 'M', c3);
  assert.notEqual(b.match(/ya (.+?)!/)[1], c.m.cw, 'appel différent du précédent');
});
test('« chercher » en tounsi : tlawej, jamais t9alib', () => {
  assert.equal(tounsify('Chnowa t9alib 3lih ?', 'tn'), 'Chniya tlawej 3lih ?');
  assert.equal(tounsify('ena n9alleblek', 'tn'), 'ena nlawajlek');
  assert.equal(tounsify('fi 9albi', 'tn'), 'fi 9albi');
  assert.equal(tounsify('شنوة تقلب ؟', 'ar'), 'شنوة تلوّج ؟');
});
test('« contacter » en tounsi : kallem, jamais 3ayet (= crier)', () => {
  assert.equal(tounsify('t3ayetlou 3al numéro', 'tn'), 'kallmou 3al numéro');
  assert.equal(tounsify('3ayetli ki tal9a', 'tn'), 'kallamni ki tal9a');
  assert.equal(tounsify('ama t3ayet lel vendeur', 'tn'), 'ama tkallem lel vendeur');
});
test('marocain du 19/12 soir remis en tounsi', () => {
  assert.equal(tounsify('3andek chi 7aja fil Swikna najam n3awnk biha?', 'tn'), '3andek 7aja fi Swikna najam n3awnk biha?');
  assert.equal(tounsify('Chnowa t7eb, ena hna bech n3awnek!', 'tn'), 'Chniya t7eb, ena hne bech n3awnek!');
  assert.equal(tounsify('wach nta mli7 ?', 'tn'), 'ya3ni inti mli7 ?');
  assert.equal(tounsify('Chnowa t7eb t3ml f Swikna?', 'tn'), 'Chniya t7eb t3ml fi Swikna?');
  assert.equal(tounsify('Nchoufou chiraz w chikh', 'tn'), 'Nchoufou chiraz w chikh');
});
