// 3am Rjab connaît son nom : « inti Rjab ? », « Rjouba », « chnowa ismek ? »… et ne confond pas avec une vraie demande.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nameCall } from '../src/rjab-voice.js';

test('Rjab répond fièrement à son nom et à ses surnoms', () => {
  for (const t of ['inti rjab ?', 'enti Rjab wela chkoun', 'chnowa ismek', 'esmek chnowa ?', 'comment tu t\'appelles ?', 'what\'s your name', 'انت رجب؟'])
    assert.match(nameCall(t, 'tn') || '', /Rjab eSamsar|رجب السمسار/, t);
  assert.match(nameCall('inti Rjab ?', 'tn'), /samsar Swikna/i);
  for (const t of ['rjouba', 'ya Rjayib', 'hee rjouba', 'inti rjab wela rjouba wela rjayib ?']) assert.match(nameCall(t, 'tn') || '', /Rjouba|Rjayib/, t);
  for (const t of ['Rjab ?', 'ya si rjab', 'رجب']) assert.ok(nameCall(t, 'tn'), t);
  for (const t of ['ya rjab nlawej 3la karhba', 'Aslema ya Rjab', 'nbi3 karhba', 'rjab ma3ach', '']) assert.equal(nameCall(t, 'tn'), null, t);
});
