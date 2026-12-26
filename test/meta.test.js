// Tests du connecteur Meta : on vérifie seulement la détection de config et les refus avant l'appel réseau.
// Les vrais appels Graph API ne sont pas testés ici (ils demandent un jeton).
import test from 'node:test';
import assert from 'node:assert';

const clear = () => {
  delete process.env.META_FB_PAGE_ID;
  delete process.env.META_FB_PAGE_TOKEN;
  delete process.env.META_IG_USER_ID;
};

test('metaConfigured : faux sans les variables', async () => {
  clear();
  const m = await import('../src/meta.js?nocache=' + Math.random());
  assert.equal(m.metaConfigured(), false);
  assert.equal(m.metaInstaReady(), false);
});

test('metaConfigured : vrai dès que PAGE_ID + TOKEN sont posés', async () => {
  clear();
  process.env.META_FB_PAGE_ID = '1234';
  process.env.META_FB_PAGE_TOKEN = 'x';
  const m = await import('../src/meta.js?nocache=' + Math.random());
  assert.equal(m.metaConfigured(), true);
  assert.equal(m.metaInstaReady(), false);
  process.env.META_IG_USER_ID = '5678';
  assert.equal(m.metaInstaReady(), true);
  clear();
});

test('publishToFacebook refuse un texte vide', async () => {
  clear();
  process.env.META_FB_PAGE_ID = '1234';
  process.env.META_FB_PAGE_TOKEN = 'x';
  const m = await import('../src/meta.js?nocache=' + Math.random());
  const r = await m.publishToFacebook({ text: '   ' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'empty_text');
  clear();
});

test('publishToInstagram exige une image HTTPS', async () => {
  clear();
  process.env.META_FB_PAGE_ID = '1234';
  process.env.META_FB_PAGE_TOKEN = 'x';
  process.env.META_IG_USER_ID = '5678';
  const m = await import('../src/meta.js?nocache=' + Math.random());
  const noImg = await m.publishToInstagram({ caption: 'hello' });
  assert.equal(noImg.error, 'image_required_https');
  const httpImg = await m.publishToInstagram({ caption: 'hello', imageUrl: 'http://example.com/a.jpg' });
  assert.equal(httpImg.error, 'image_required_https');
  clear();
});

test('publishToFacebook refuse si non configuré', async () => {
  clear();
  const m = await import('../src/meta.js?nocache=' + Math.random());
  const r = await m.publishToFacebook({ text: 'hello' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'not_configured');
});
