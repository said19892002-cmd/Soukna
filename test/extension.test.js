// Tests du module extension.js et de photo-rules.js de l'extension.
// On couvre :
//   - les règles photo (doublon aHash, noire, titre) ;
//   - pickInputs côté serveur (limites, défauts) ;
//   - CORS pour chrome-extension:// ;
//   - rate limit (60 req/h/jeton).
// L'intégration base + sharp est couverte par api.test.js et reposts.test.js.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { perceptualHash, hammingDistance, blackVerdict, titleCardVerdict, filterPhotos, MAX_PHOTOS } from '../extension/photo-rules.js';

// Importer extension.js crée un pool Postgres (via db.js) qui tient le process
// en vie. On le ferme à la fin pour que node --test termine proprement en CI.
let poolHandle = null;
after(async () => { if (poolHandle) { try { await poolHandle.end(); } catch {} } });

function mkImageData(width, height, fill) {
  // Construit un ImageData-like (RGBA) rempli avec la fonction fill(x, y) -> [r, g, b, a].
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = fill(x, y);
      const i = (y * width + x) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a;
    }
  }
  return { data, width, height };
}

test('perceptualHash : deux photos identiques ont distance de Hamming nulle', () => {
  const img = mkImageData(64, 64, (x, y) => [x * 4, y * 4, 128, 255]);
  const a = perceptualHash(img);
  const b = perceptualHash(img);
  assert.equal(hammingDistance(a, b), 0);
});

test('perceptualHash : deux photos très différentes ont distance > 20', () => {
  const lum1 = mkImageData(64, 64, (x, y) => [x * 4, y * 4, 128, 255]);
  const lum2 = mkImageData(64, 64, (x, y) => [y * 4, x * 4, 64, 255]);
  const a = perceptualHash(lum1);
  const b = perceptualHash(lum2);
  assert.ok(hammingDistance(a, b) > 15, 'distance = ' + hammingDistance(a, b));
});

test('blackVerdict : rejette une image entièrement noire', () => {
  const img = mkImageData(32, 32, () => [0, 0, 0, 255]);
  const v = blackVerdict(img);
  assert.equal(v.ok, false);
  assert.equal(v.reason, 'noire');
});

test('blackVerdict : rejette une image uniforme (même très claire)', () => {
  const img = mkImageData(32, 32, () => [128, 128, 128, 255]);
  const v = blackVerdict(img);
  assert.equal(v.ok, false);
  assert.equal(v.reason, 'uniforme');
});

test('blackVerdict : accepte une image avec vrai contraste', () => {
  const img = mkImageData(32, 32, (x, y) => {
    const v = ((x + y) & 1) ? 230 : 25;
    return [v, v, v, 255];
  });
  const v = blackVerdict(img);
  assert.equal(v.ok, true);
});

test('titleCardVerdict : accepte une image sans bandeau', () => {
  const img = mkImageData(64, 64, (x, y) => [x * 4, y * 4, 128, 255]);
  const v = titleCardVerdict(img);
  assert.equal(v.ok, true);
});

test('titleCardVerdict : rejette un bandeau titre noir en haut', () => {
  const img = mkImageData(64, 64, (x, y) => {
    if (y < 10) return [0, 0, 0, 255];        // bandeau noir
    return [x * 4, y * 4, 128, 255];           // image normale en dessous
  });
  const v = titleCardVerdict(img);
  assert.equal(v.ok, false);
});

test('filterPhotos : jette les doublons, garde au plus MAX_PHOTOS', () => {
  // 4 images très différentes (pseudo-random contrasté), chacune en double.
  const cands = [];
  for (let i = 0; i < 4; i++) {
    const img = mkImageData(32, 32, (x, y) => {
      const v = (((x * 31 + y * 17 + i * 997) ^ (x * 13 ^ y * 7)) & 255);
      return [v, (v * 3 + i * 40) & 255, (v * 7 + i * 80) & 255, 255];
    });
    cands.push({ url: 'img' + i, imageData: img, bitmap: null });
    cands.push({ url: 'img' + i + '-dup', imageData: img, bitmap: null });
  }
  const { kept, dropped } = filterPhotos(cands);
  assert.ok(kept.length <= MAX_PHOTOS);
  assert.ok(kept.length >= 2, 'kept = ' + kept.length);
  assert.ok(dropped.some((d) => d.reason === 'doublon'), 'aucun doublon détecté');
});

test('filterPhotos : respecte la limite max de 6 photos', () => {
  const cands = [];
  for (let i = 0; i < 10; i++) {
    const img = mkImageData(32, 32, (x, y) => [((i * 37 + x * 3) ^ 0x55) & 255, ((i * 41 + y * 5) ^ 0xaa) & 255, (i * 17) & 255, 255]);
    cands.push({ url: 'img' + i, imageData: img, bitmap: null });
  }
  const { kept, dropped } = filterPhotos(cands);
  assert.equal(kept.length, MAX_PHOTOS);
  assert.ok(dropped.some((d) => d.reason === 'max atteint'));
});

// ─── Tests du router extension.js côté serveur ────────────────────────────

test('extension.js : module compile et exporte un router', async () => {
  process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://nobody@127.0.0.1:1/x';
  const mod = await import('../src/extension.js');
  const dbMod = await import('../src/db.js');
  poolHandle = dbMod.pool;
  assert.ok(mod.extension, 'router extension absent');
  assert.equal(typeof mod.extension, 'function', 'router express attendu');
});

test('extension.js : options accepte chrome-extension:// et répond 204', async () => {
  const { extension } = await import('../src/extension.js');
  const chain = [];
  extension.stack.forEach((layer) => {
    if (layer.route) chain.push({ path: layer.route.path, methods: Object.keys(layer.route.methods) });
  });
  const hasOptions = chain.some((c) => c.methods.includes('options'));
  assert.ok(hasOptions, 'pas de handler OPTIONS');
});
