// File d'attente Groq : espacement entre appels + pause automatique après 3 x 429.
import test from 'node:test';
import assert from 'node:assert/strict';
import { queueGroq, rateStats, _resetRateForTest, _note429ForTest, _rateForTest } from '../src/rjab-groq.js';

test('queueGroq sérialise les appels (jamais deux en même temps)', async () => {
  _resetRateForTest();
  // Espacement raccourci pour le test, sans toucher au réglage du site.
  const R = _rateForTest(); const saveMin = R.spacingMinMs, saveMax = R.spacingMaxMs;
  R.spacingMinMs = 20; R.spacingMaxMs = 40;
  let active = 0, maxActive = 0, done = 0;
  const task = async (i) => { active++; maxActive = Math.max(maxActive, active); await new Promise((r) => setTimeout(r, 10)); active--; done++; return i; };
  const results = await Promise.all([1, 2, 3, 4].map((i) => queueGroq(() => task(i))));
  R.spacingMinMs = saveMin; R.spacingMaxMs = saveMax;
  assert.equal(done, 4);
  assert.equal(maxActive, 1, 'un seul appel à la fois');
  assert.deepEqual(results, [1, 2, 3, 4]);
  assert.ok(rateStats().delayed >= 3, 'au moins les 3 appels suivants sont retardés');
});

test('3 x 429 en moins d\'une minute : Groq passe en pause', async () => {
  _resetRateForTest();
  _note429ForTest(); _note429ForTest(); _note429ForTest();
  const s = rateStats();
  assert.equal(s.hits429, 3);
  assert.ok(s.pauseRemainingMs > 0, 'pause active');
  assert.ok(s.pauseRemainingMs <= s.pauseMs, 'pause ne dépasse pas le réglage');
});

test('Pendant la pause, queueGroq saute l\'appel sans le lancer', async () => {
  _resetRateForTest();
  _note429ForTest(); _note429ForTest(); _note429ForTest();
  let called = false;
  const out = await queueGroq(async () => { called = true; return 'ko'; });
  assert.equal(called, false, 'fn pas appelée');
  assert.equal(out, null, 'renvoie null pour que Rjab retombe sur ses règles');
  assert.ok(rateStats().pausedCalls >= 1);
});
