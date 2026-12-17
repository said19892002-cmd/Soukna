// Mémoire de conversation de 3am Rjab : il varie ses phrases et ne répète jamais deux fois de suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Convo, readMemo } from '../src/rjab-memory.js';
import { say, variants, REPLIES, LANGS } from '../src/rjab-replies.js';

test('Jamais deux fois de suite la même formule, et toutes les variantes finissent par sortir', () => {
  for (const key of ['searchFound', 'talk.thanks', 'talk.ok', 'notUnderstood', 'hint', 'alertDone']) {
    for (const l of LANGS) {
      let memo = '';
      const seen = new Set(); let prev = null;
      const n = variants(key, l).length;
      for (let i = 0; i < n * 3; i++) {
        const c = new Convo(memo);
        const s = say(key, l, { n: 3, s: 's', what: 'x' }, c);
        assert.notEqual(s, prev, `${key}.${l} répété`);
        prev = s; seen.add(s); memo = c.end({ text: 'x', intent: 'talk', reply: s });
      }
      assert.equal(seen.size, n, `${key}.${l} : toutes les variantes`);
    }
  }
});
test('Au moins 3 façons de dire les phrases les plus fréquentes, dans les 5 langues', () => {
  const keys = ['searchFound', 'searchNone', 'notUnderstood', 'hint', 'talk.ok', 'talk.thanks', 'talk.bye', 'talk.how', 'alertDone', 'priceStats', 'next.search', 'flavor'];
  for (const k of keys) for (const l of LANGS) assert.ok(variants(k, l).length >= 3 || (k === 'next.search' && variants(k, l).length >= 2), `${k}.${l} : ${variants(k, l).length}`);
  assert.ok(Object.keys(REPLIES).length > 90);
});
test('Le prénom n\'est pas répété à chaque phrase', () => {
  const c = new Convo('');
  assert.equal(c.takeName(' Sami'), ' Sami');
  assert.equal(c.takeName(' Sami'), '');
});
test('Carnet abîmé : valeurs par défaut', () => {
  for (const raw of ['', 'xx', '[]', '{"n":"a","used":5,"pend":"rm -rf"}', null]) {
    const m = readMemo(raw);
    assert.equal(m.n, 0); assert.deepEqual(m.used, []); assert.equal(m.pend, '');
  }
});
