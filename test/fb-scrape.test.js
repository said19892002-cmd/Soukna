// Tests du scraper Facebook (src/fb-scrape.js). On n'appelle PAS facebook.com depuis
// les tests : on passe un fetchImpl de remplacement qui renvoie le HTML voulu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeUrl, toMbasic, toDesktop, toEmbed, isLoginWall, isShareUrl, resolveShareUrl,
  extractMbasicImages, extractMbasicText, extractEmbedText, extractEmbedImages, scrapeFacebook,
} from '../src/fb-scrape.js';

// Fabrique un fetchImpl : accepte une table { urlOuSubstring: { status, html } } et renvoie
// la 1re entrée dont l'URL d'appel contient la clé. Simule stream.body comme la vraie fetch.
function mockFetch(routes) {
  return async (url) => {
    const found = Object.entries(routes).find(([k]) => url.includes(k));
    if (!found) throw new Error('no_route:' + url);
    const { status = 200, html = '' } = found[1];
    const bytes = new TextEncoder().encode(html);
    const body = {
      getReader() {
        let sent = false;
        return {
          read: async () => sent ? { done: true } : (sent = true, { value: bytes, done: false }),
          cancel: async () => { },
        };
      },
    };
    return { status, ok: status >= 200 && status < 300, url, body };
  };
}

test('normalizeUrl : garde facebook/m/mbasic/fb.watch, déballe l.facebook.com, refuse le reste', () => {
  assert.equal(normalizeUrl('https://www.facebook.com/post/123'), 'https://facebook.com/post/123');
  assert.equal(normalizeUrl('https://m.facebook.com/x'), 'https://m.facebook.com/x');
  assert.equal(normalizeUrl('https://mbasic.facebook.com/abc'), 'https://mbasic.facebook.com/abc');
  assert.equal(normalizeUrl('https://fb.watch/abc'), 'https://fb.watch/abc');
  // l.facebook.com/l.php?u=<url> est déballé vers l'URL cible.
  assert.equal(
    normalizeUrl('https://l.facebook.com/l.php?u=https%3A%2F%2Fwww.facebook.com%2Ftest%2Fposts%2F1'),
    'https://facebook.com/test/posts/1',
  );
  assert.equal(normalizeUrl('https://l.facebook.com/l.php'), null);
  assert.equal(normalizeUrl('https://evil.com/fb'), null);
  assert.equal(normalizeUrl('pas une url'), null);
  assert.equal(normalizeUrl(''), null);
});

test('toEmbed : construit l\'URL du plugin facebook.com/plugins/post.php', () => {
  const e = toEmbed('https://facebook.com/username/posts/123');
  assert.ok(e.startsWith('https://www.facebook.com/plugins/post.php?href='));
  assert.ok(e.includes(encodeURIComponent('/username/posts/123')));
  assert.ok(e.includes('show_text=true'));
});

test('extractEmbedText : prend le bloc post_message / userContent', () => {
  const html = `<div data-testid="post_message"><p>Villa à louer Hammamet 800 DT/mois, pas d'intermédiaire. Visite libre.</p></div>`;
  assert.ok(extractEmbedText(html).includes('Villa à louer Hammamet'));
  const html2 = `<div class="userContent"><p>Picanto 2015 bon état, 9500 DT, négociable. Contact 22 333 444.</p></div>`;
  assert.ok(extractEmbedText(html2).includes('Picanto 2015'));
});

test('extractEmbedImages : garde scontent/fbcdn, inclut background-image CSS', () => {
  const html = `
    <img src="https://scontent.xx.fbcdn.net/photo1.jpg">
    <div style="background-image:url('https://scontent-cdg.xx.fbcdn.net/photo2.webp')"></div>
    <img src="https://external.com/pub.gif">
  `;
  const imgs = extractEmbedImages(html);
  assert.ok(imgs.includes('https://scontent.xx.fbcdn.net/photo1.jpg'));
  assert.ok(imgs.includes('https://scontent-cdg.xx.fbcdn.net/photo2.webp'));
  assert.ok(!imgs.some((u) => u.includes('external.com')));
});

test('toMbasic/toDesktop : réécrit le host', () => {
  assert.equal(toMbasic('https://facebook.com/p/1'), 'https://mbasic.facebook.com/p/1');
  assert.equal(toMbasic('https://m.facebook.com/p/1'), 'https://mbasic.facebook.com/p/1');
  assert.equal(toMbasic('https://fb.watch/xyz'), 'https://fb.watch/xyz');
  assert.equal(toDesktop('https://mbasic.facebook.com/p/1'), 'https://www.facebook.com/p/1');
});

test('isLoginWall : détecte redirection /login, /checkpoint, formulaire et pages d\'erreur FB', () => {
  assert.equal(isLoginWall('', 'https://m.facebook.com/login/'), true);
  assert.equal(isLoginWall('', 'https://m.facebook.com/checkpoint/123'), true);
  assert.equal(isLoginWall('<form id="login_form"><input></form>', 'https://m.facebook.com/x'), true);
  assert.equal(isLoginWall('<p>Vous devez vous connecter pour voir ce post</p>', 'https://m.facebook.com/x'), true);
  // Pages d'erreur génériques que FB sert aux visiteurs déconnectés.
  assert.equal(isLoginWall('<h1>Sorry, something went wrong.</h1>', 'https://mbasic.facebook.com/x'), true);
  assert.equal(isLoginWall('<p>This content isn\'t available right now</p>', 'https://www.facebook.com/x'), true);
  assert.equal(isLoginWall('<p>Ce contenu n\'est pas disponible pour le moment</p>', 'https://www.facebook.com/x'), true);
  // Un vrai post ne doit PAS matcher.
  assert.equal(isLoginWall('<p>Voiture à vendre, bon état</p>', 'https://m.facebook.com/x'), false);
});

test('extractMbasicImages : garde scontent/fbcdn, laisse le reste', () => {
  const html = `
    <img src="https://scontent-cdg.xx.fbcdn.net/v/t39/photo1.jpg" alt="">
    <img src="https://static.xx.fbcdn.net/rsrc.php/avatar.png" alt="">
    <img src="https://scontent-mrs.xx.fbcdn.net/photo2.webp" alt="">
    <img src="https://external.com/pub.gif" alt="">
  `;
  const imgs = extractMbasicImages(html);
  assert.ok(imgs.includes('https://scontent-cdg.xx.fbcdn.net/v/t39/photo1.jpg'));
  assert.ok(imgs.includes('https://scontent-mrs.xx.fbcdn.net/photo2.webp'));
  assert.ok(imgs.some((u) => u.includes('fbcdn') && u.includes('avatar')));
  assert.ok(!imgs.some((u) => u.includes('external.com')));
});

test('extractMbasicText : prend le bloc le plus long, ignore le chrome mbasic', () => {
  const html = `
    <div>J'aime · Commenter · Partager</div>
    <p>Polo diesel 2015, boîte manuelle, 160 000 km. Papiers en règle, visite OK. Prix 18500 DT, légèrement négociable. Contact 22 333 444.</p>
    <nav><a href="/login">Se connecter</a></nav>
  `;
  const t = extractMbasicText(html);
  assert.ok(t.includes('Polo diesel 2015'));
  assert.ok(!t.includes('J\'aime'));
});

test('isShareUrl : reconnaît facebook.com/share/p/<id> et variantes', () => {
  assert.equal(isShareUrl('https://facebook.com/share/p/1GC8YKa1xyz/'), true);
  assert.equal(isShareUrl('https://www.facebook.com/share/v/abc/'), true);
  assert.equal(isShareUrl('https://facebook.com/share/r/xyz'), true);
  assert.equal(isShareUrl('https://facebook.com/user/posts/123'), false);
});

test('resolveShareUrl : suit la redirection vers l\'URL canonique du post', async () => {
  const mock = async (url) => {
    // La vraie URL finale (après redirection) est publique.
    if (url.includes('mbasic.facebook.com/share/p/')) {
      return { status: 200, ok: true, url: 'https://mbasic.facebook.com/alice/posts/1', body: emptyBody() };
    }
    throw new Error('no_route:' + url);
  };
  const r = await resolveShareUrl('https://facebook.com/share/p/abc', { fetchImpl: mock });
  assert.ok(r.includes('/alice/posts/1'));
});

test('resolveShareUrl : si FB bloque, lit <link rel=canonical> ou og:url du HTML', async () => {
  const mock = async (url) => ({
    status: 200, ok: true,
    url: 'https://mbasic.facebook.com/share/p/abc',  // bloqué, pas de redirection
    body: streamOf('<link rel="canonical" href="https://facebook.com/alice/posts/42">'),
  });
  const r = await resolveShareUrl('https://facebook.com/share/p/abc', { fetchImpl: mock });
  assert.ok(r.includes('/alice/posts/42'));
});

function emptyBody() {
  return { getReader() { return { read: async () => ({ done: true }), cancel: async () => {} }; } };
}
function streamOf(s) {
  const bytes = new TextEncoder().encode(s);
  return { getReader() { let sent = false; return { read: async () => sent ? { done: true } : (sent = true, { value: bytes, done: false }), cancel: async () => {} }; } };
}

test('scrapeFacebook : bad_url pour un lien non Facebook', async () => {
  const r = await scrapeFacebook('https://google.com/x', { fetchImpl: mockFetch({}) });
  assert.deepEqual(r, { ok: false, reason: 'bad_url' });
});

test('scrapeFacebook : succès via le plugin d\'embed en 1er choix', async () => {
  const embedHtml = `
    <html><body>
      <div data-testid="post_message">
        <p>Appartement S+2 à louer à La Marsa. 800 DT/mois. Pas d'intermédiaire. Contact 55 123 456.</p>
      </div>
      <img src="https://scontent.xx.fbcdn.net/v/t39/photo-embed.jpg">
    </body></html>
  `;
  const r = await scrapeFacebook('https://www.facebook.com/x/posts/1', {
    fetchImpl: mockFetch({ 'plugins/post.php': { status: 200, html: embedHtml } }),
  });
  assert.equal(r.ok, true);
  assert.ok(r.text.includes('Appartement S+2'));
  assert.equal(r.images.length, 1);
  assert.equal(r.source, 'embed');
});

test('scrapeFacebook : succès via mbasic quand l\'embed est vide', async () => {
  const html = `
    <html><body>
      <p>Appartement S+2 à louer à La Marsa. 800 DT/mois. Pas d'intermédiaire. Contact 55 123 456.</p>
      <img src="https://scontent.xx.fbcdn.net/v/t39/photo.jpg">
    </body></html>
  `;
  const r = await scrapeFacebook('https://www.facebook.com/x/posts/1', {
    fetchImpl: mockFetch({
      'plugins/post.php': { status: 200, html: '<html><body></body></html>' },
      'mbasic.facebook.com': { status: 200, html },
    }),
  });
  assert.equal(r.ok, true);
  assert.ok(r.text.includes('Appartement S+2'));
  assert.equal(r.images.length, 1);
  assert.equal(r.source, 'mbasic');
});

test('scrapeFacebook : login wall sur mbasic, repli OpenGraph sur desktop', async () => {
  const login = '<form id="login_form"><input name="email"></form>';
  const og = `
    <html><head>
      <meta property="og:description" content="Clio 2012 bon état, 15 000 DT">
      <meta property="og:image" content="https://scontent.xx.fbcdn.net/og.jpg">
    </head></html>
  `;
  const r = await scrapeFacebook('https://www.facebook.com/x', {
    fetchImpl: mockFetch({ 'mbasic.facebook.com': { status: 200, html: login }, 'www.facebook.com': { status: 200, html: og } }),
  });
  assert.equal(r.ok, true);
  assert.ok(r.text.includes('Clio 2012'));
  assert.equal(r.images[0], 'https://scontent.xx.fbcdn.net/og.jpg');
  assert.equal(r.source, 'og');
});

test('scrapeFacebook : login wall sur mbasic ET sur desktop → login_wall', async () => {
  const login = '<form id="login_form"><input name="email"></form>';
  const r = await scrapeFacebook('https://www.facebook.com/priv/posts/1', {
    fetchImpl: mockFetch({ 'mbasic.facebook.com': { status: 200, html: login }, 'www.facebook.com': { status: 200, html: login } }),
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'login_wall');
});

test('scrapeFacebook : 404 propre', async () => {
  const r = await scrapeFacebook('https://www.facebook.com/x', {
    fetchImpl: mockFetch({ 'mbasic.facebook.com': { status: 404, html: '' } }),
  });
  assert.deepEqual(r, { ok: false, reason: 'not_found' });
});

test('scrapeFacebook : 429 → rate_limited', async () => {
  const r = await scrapeFacebook('https://www.facebook.com/x', {
    fetchImpl: mockFetch({ 'mbasic.facebook.com': { status: 429, html: '' } }),
  });
  assert.deepEqual(r, { ok: false, reason: 'rate_limited' });
});

test('scrapeFacebook : page vide (ni texte ni photo) → empty', async () => {
  const r = await scrapeFacebook('https://www.facebook.com/x', {
    fetchImpl: mockFetch({ 'mbasic.facebook.com': { status: 200, html: '<html><body></body></html>' } }),
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'empty');
});

test('scrapeFacebook : fetch échoué → fetch_failed', async () => {
  const r = await scrapeFacebook('https://www.facebook.com/x', {
    fetchImpl: async () => { throw new Error('boom'); },
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'fetch_failed');
});
