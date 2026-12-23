// Tests de bout en bout de l'API : npm test (nécessite DATABASE_URL vers une base de test vide).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';

process.env.DEMO_SHOW_CODE = 'true';
process.env.NODE_ENV = 'test';
process.env.PORT = '3999';
process.env.ADMIN_EMAILS = 'admin@test.tn';
const { server } = await import('../src/server.js');
const { pool } = await import('../src/db.js');
const B = 'http://localhost:3999/api';

function client() {
  let cookie = '';
  return async (path, { method = 'GET', body, form } = {}) => {
    const headers = { Origin: 'http://localhost:3999', cookie };
    if (body) headers['Content-Type'] = 'application/json';
    const res = await fetch(B + path, { method, headers, body: form || (body && JSON.stringify(body)) });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
    return { status: res.status, data };
  };
}
async function login(c, phone, country) {
  const r = await c('/auth/request-code', { method: 'POST', body: { phone, country } });
  assert.equal(r.status, 200);
  const v = await c('/auth/verify', { method: 'POST', body: { phone, country, code: r.data.demoCode } });
  assert.equal(v.status, 200);
  await c('/me', { method: 'PATCH', body: { displayName: 'Test ' + phone.slice(-2), firstName: 'Test', lastName: 'Membre', governorate: 'tunis' } });
  return v.data.user;
}
async function photo(c) {
  const img = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#e33' } }).jpeg().toBuffer();
  const fd = new FormData(); fd.append('photo', new Blob([img], { type: 'image/jpeg' }), 'a.jpg');
  return (await c('/photos', { method: 'POST', form: fd })).data.id;
}

const seller = client(), buyer = client(), anon = client();
let listingId;
before(async () => { await pool.query('TRUNCATE users, listings, otp_codes RESTART IDENTITY CASCADE'); });
test('Lot 13 : Rjab comprend « nhabit » et apprend de l\'admin', async () => {
  const c = client();
  let r = await c('/assistant', { method: 'POST', body: { text: 'N7eb nhabit annonce nte3 voiture' } });
  assert.equal(r.data.intent, 'sell');
  // Un visiteur ne peut pas enseigner
  assert.equal((await c('/admin/rjab')).status, 401);
  const a = client();
  const rc = await a('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
  await a('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: rc.data.demoCode } });
  const u = client(); await login(u, '22000093');
  assert.equal((await u('/admin/rjab')).status, 403);
  r = await c('/assistant', { method: 'POST', body: { text: 'zorbtouf moumou' } });
  assert.equal(r.data.intent, 'none');
  assert.equal((await a('/admin/rjab/teach', { method: 'POST', body: { kind: 'intent', text: 'zorbtouf moumou', value: 'sell' } })).status, 200);
  r = await c('/assistant', { method: 'POST', body: { text: 'zorbtouf moumou' } });
  assert.equal(r.data.intent, 'sell');
  assert.equal((await a('/admin/rjab/teach', { method: 'POST', body: { kind: 'word', text: 'chlaka', value: 'sandale' } })).status, 200);
  assert.equal((await a('/admin/rjab/teach', { method: 'POST', body: { kind: 'intent', text: 'x', value: 'hack' } })).status, 400);
  const l = await a('/admin/rjab');
  assert.equal(l.status, 200); assert.ok(l.data.learned.length >= 2);
  for (const x of l.data.learned) await a('/admin/rjab/learned/' + x.id, { method: 'DELETE' });
});

test('Lot 3 : avis après un vrai échange, alerte arnaque', async () => {
  const sel = client(), buy = client();
  await login(sel, '22000094'); await login(buy, '22000095');
  const pid = await photo(sel);
  const l = await sel('/listings', { method: 'POST', body: { title: 'Vélo de course', description: 'Annonce de test en très bon état, à voir sur place.', category: 'leisure', price: 300, governorate: 'tunis', photos: [pid], subcategory: 'bikes' } });
  assert.equal(l.status, 200, JSON.stringify(l.data));
  const conv = await buy('/conversations', { method: 'POST', body: { listingId: l.data.id } });
  const cid = conv.data.id;
  await buy(`/conversations/${cid}/messages`, { method: 'POST', body: { body: 'Salut, toujours dispo ?' } });
  assert.equal((await buy(`/conversations/${cid}`)).data.conversation.canReview, false);
  assert.equal((await buy(`/conversations/${cid}/review`, { method: 'POST', body: { rating: 5 } })).status, 400);
  await sel(`/conversations/${cid}/messages`, { method: 'POST', body: { body: 'Oui ! Envoie-moi une avance par Western Union stp' } });
  const v = await buy(`/conversations/${cid}`);
  assert.equal(v.data.conversation.canReview, true);
  assert.ok(v.data.messages.find((m) => !m.mine).risky);
  assert.equal((await sel(`/conversations/${cid}/review`, { method: 'POST', body: { rating: 5 } })).status, 404);
  assert.equal((await buy(`/conversations/${cid}/review`, { method: 'POST', body: { rating: 4, comment: 'Sympa' } })).status, 200);
  assert.equal((await buy(`/conversations/${cid}/review`, { method: 'POST', body: { rating: 4 } })).status, 400);
  const page = await anon('/listings/' + l.data.id);
  assert.equal(page.data.listing.seller_reviews, 1); assert.equal(page.data.listing.seller_rating, 4);
  assert.equal((await anon(`/users/${page.data.listing.seller_id}/reviews`)).data.reviews[0].comment, 'Sympa');
  assert.equal((await sel('/me', { method: 'DELETE' })).status, 200);
});

after(async () => { server.close(); await pool.end(); });

test('connexion par SMS : mauvais code refusé, bon code accepté, numéros étrangers', async () => {
  const r = await anon('/auth/request-code', { method: 'POST', body: { phone: '22 000 001' } });
  const bad = await anon('/auth/verify', { method: 'POST', body: { phone: '22000001', code: r.data.demoCode === '000000' ? '111111' : '000000' } });
  assert.equal(bad.status, 400);
  assert.equal((await anon('/auth/request-code', { method: 'POST', body: { phone: '1234' } })).status, 400);
  await login(seller, '22000002');
  const fr = await login(buyer, '06 12 34 56 78', '33');
  assert.equal(fr.phoneEnd, '78');
});

test('connexion gratuite par e-mail : téléphone facultatif, pas de WhatsApp sans numéro', async () => {
  const c = client();
  assert.equal((await c('/auth/request-code', { method: 'POST', body: { email: 'pas-un-mail' } })).data.error, 'bad_email');
  const r = await c('/auth/request-code', { method: 'POST', body: { email: 'Amine@Exemple.tn ' } });
  assert.equal(r.status, 200);
  const v = await c('/auth/verify', { method: 'POST', body: { email: 'amine@exemple.tn', code: r.data.demoCode } });
  assert.equal(v.status, 200); assert.equal(v.data.user.hasPhone, false); assert.match(v.data.user.email, /^a•••@exemple\.tn$/);
  const w = await c('/me', { method: 'PATCH', body: { displayName: 'Amine', whatsapp: true } });
  assert.equal(w.data.user.whatsapp, false, 'WhatsApp impossible sans numéro');
  const r2 = await c('/auth/request-code', { method: 'POST', body: { email: 'amine@exemple.tn' } });
  const v2 = await c('/auth/verify', { method: 'POST', body: { email: 'AMINE@exemple.tn', code: r2.data.demoCode } });
  assert.equal(v2.data.user.id, v.data.user.id, 'même compte à la reconnexion');
});

test('profil : homme / femme, et Rjab parle au féminin à une femme', async () => {
  const c = client();
  const r = await c('/auth/request-code', { method: 'POST', body: { email: 'salma@exemple.tn' } });
  await c('/auth/verify', { method: 'POST', body: { email: 'salma@exemple.tn', code: r.data.demoCode } });
  assert.equal((await c('/me')).data.user.gender, '');
  assert.equal((await c('/me', { method: 'PATCH', body: { gender: 'F' } })).data.user.gender, 'F');
  assert.equal((await c('/me', { method: 'PATCH', body: { firstName: 'Salma' } })).data.user.gender, 'F', 'gardé si on ne le renvoie pas');
  for (let i = 0; i < 8; i++) {
    const a = await c('/assistant', { method: 'POST', body: { text: 'ya rjab', lang: 'fr', pref: 'tn' } });
    assert.doesNotMatch(a.data.reply, /ya (sahbi|sa7bi|khouya|bacha|m3allem)\b/i, a.data.reply);
  }
  assert.equal((await c('/me', { method: 'PATCH', body: { gender: 'X' } })).data.user.gender, '');
});

test('publication : photo obligatoire, validation, puis annonce visible', async () => {
  assert.equal((await seller('/listings', { method: 'POST', body: { description: 'Annonce de test en très bon état, à voir sur place.', title: 'Vélo', category: 'leisure', governorate: 'tunis', photos: [] } })).status, 400);
  assert.equal((await seller('/listings', { method: 'POST', body: { description: 'Annonce de test en très bon état, à voir sur place.', title: 'Vélo', category: 'nope', governorate: 'tunis', photos: [1] } })).status, 400);
  const pid = await photo(seller);
  const r = await seller('/listings', { method: 'POST', body: { title: 'Karhba Golf 7', description: 'Annonce de test en très bon état, à voir sur place.', price: 45000, category: 'vehicles', governorate: 'sfax', photos: [pid] } });
  assert.equal(r.status, 200);
  listingId = r.data.id;
  const l = await anon('/listings/' + listingId);
  assert.equal(l.data.listing.title, 'Karhba Golf 7');
  assert.equal(l.data.listing.phone, undefined, 'le numéro ne doit jamais être exposé');
  assert.equal(JSON.stringify(l.data).includes('22000002'), false);
});

test('remonter son annonce : refusé avant 7 jours', async () => {
  assert.equal((await seller(`/listings/${listingId}/bump`, { method: 'POST' })).status, 429);
  assert.equal((await buyer(`/listings/${listingId}/bump`, { method: 'POST' })).status, 429);
});

test('recherche en darija et en arabe', async () => {
  for (const q of ['voiture', 'كرهبة', 'golf']) {
    const r = await anon('/listings?q=' + encodeURIComponent(q));
    assert.ok(r.data.listings.some((l) => l.id === listingId), q);
  }
  assert.equal((await anon('/listings?q=frigo')).data.listings.length, 0);
});

test('suivre un vendeur : onglet Abonnements et compteur de nouveautés', async () => {
  const l = (await anon('/listings/' + listingId)).data.listing;
  assert.equal((await buyer('/follow/' + l.seller_id, { method: 'PUT' })).status, 200);
  const f = await buyer('/feed?mode=following');
  assert.ok(f.data.listings.some((x) => x.id === listingId));
  assert.equal(f.data.listings[0].is_following, true);
  assert.equal((await anon('/feed/new-count?since=0')).data.count >= 1, true);
  assert.equal((await anon('/feed/new-count?since=' + (Date.now() + 60000))).data.count, 0);
  const me = (await buyer('/me')).data.user;
  assert.equal((await buyer('/follow/' + me.id, { method: 'PUT' })).status, 400, 'on ne se suit pas soi-même');
});

test('infos tunisiennes, WhatsApp sur accord du vendeur, alertes', async () => {
  const pid = await photo(seller);
  const r = await seller('/listings', { method: 'POST', body: { description: 'Annonce de test en très bon état, à voir sur place.', title: 'iPhone 12 bleu', price: 1200, category: 'phones', governorate: 'tunis', condition: 'likenew', negotiable: true, delivery: true, photos: [pid] } });
  const l = (await anon('/listings/' + r.data.id)).data.listing;
  assert.equal(l.condition, 'likenew'); assert.equal(l.negotiable, true); assert.equal(l.delivery, true); assert.equal(l.exchange, false);
  assert.ok((await anon('/listings?delivery=1')).data.listings.some((x) => x.id === r.data.id));
  assert.equal((await buyer(`/listings/${r.data.id}/whatsapp`)).status, 404, 'pas de WhatsApp sans accord');
  await seller('/me', { method: 'PATCH', body: { whatsapp: true } });
  assert.equal((await anon(`/listings/${r.data.id}/whatsapp`)).status, 401, 'réservé aux membres connectés');
  const wa = await buyer(`/listings/${r.data.id}/whatsapp`);
  assert.match(wa.data.url, /^https:\/\/wa\.me\/216\d{8}\?text=/);
  const a = await buyer('/alerts', { method: 'POST', body: { q: 'telephone', max: 2000 } });
  assert.equal(a.status, 200);
  assert.equal((await buyer('/alerts')).data.alerts.length, 1);
  const { matchSavedSearches } = await import('../src/api.js');
  assert.equal(await matchSavedSearches({ id: 999, userId: -1, title: 'Tilifoun Samsung', description: '', city: '', category: 'phones', governorate: 'tunis', price: 900 }), 1);
  assert.equal(await matchSavedSearches({ id: 999, userId: -1, title: 'Tilifoun Samsung', description: '', city: '', category: 'phones', governorate: 'tunis', price: 2500 }), 0, 'trop cher');
  await seller('/listings/' + r.data.id, { method: 'DELETE' });
});

test('catégories de l\'accueil : photo réelle et tri selon les goûts', async () => {
  const r = await buyer('/categories');
  assert.equal(r.data.categories.length, 8);
  const veh = r.data.categories.find((c) => c.id === 'vehicles');
  assert.ok(veh.photo, 'une vraie photo pour la catégorie véhicules');
  assert.equal(r.data.categories[0].id, 'vehicles', 'le buyer a regardé des véhicules : catégorie en premier');
});

test('Rjab eSamsar comprend la darija et les suggestions marchent', async () => {
  const r = await anon('/assistant', { method: 'POST', body: { text: 'nheb karhba fi Sfax taht 50 melyoun' } });
  assert.equal(r.data.filters.category, 'vehicles'); assert.equal(r.data.filters.governorate, 'sfax'); assert.equal(r.data.filters.max, 50000);
  assert.ok(r.data.listings.some((l) => l.id === listingId), 'la Golf à 45 000 DT à Sfax est trouvée');
  const ar = await anon('/assistant', { method: 'POST', body: { text: 'كرهبة في صفاقس تحت 30 مليون' } });
  assert.equal(ar.data.filters.max, 30000);
  assert.ok(ar.data.listings.every((l) => l.price > 30000), 'rien sous 30 000 : Rjab élargit la recherche au lieu de répondre vide');
  const tn = await anon('/assistant', { method: 'POST', body: { text: 'Lawjli 3ala karhba rjab' } });
  assert.ok(tn.data.listings.some((l) => l.id === listingId), 'darija parlée : « lawjli 3ala karhba » trouve la Golf');
  assert.match(tn.data.reply, /l9itlek|i3lan/, 'écrit en darija latine : Rjab répond en darija latine');
  const slm = await anon('/assistant', { method: 'POST', body: { text: 'Salam 3alaykom 3am Rjab' } });
  assert.match(slm.data.reply, /3alaykom essalam/);
  const tel = await anon('/assistant', { method: 'POST', body: { text: 'Behii fama teliphounet' } });
  assert.equal(tel.data.filters.category, 'phones', 'orthographe libre : « teliphounet » = téléphones');
  for (const g of ['Salem', 'salemm', '3aslema ya Rjab', 'Sbe7 el khir', 'Bonjour']) {
    const r = await anon('/assistant', { method: 'POST', body: { text: g } });
    assert.doesNotMatch(r.data.reply, /compris|fhemtekch/, 'salutation comprise : ' + g);
  }
  const lg = await anon('/assistant', { method: 'POST', body: { text: 'Ok en français' } });
  assert.equal(lg.data.setLang, 'fr');
  // Langue demandée (« en français ») : utilisée pour les messages ambigus ; un message clair garde sa propre langue.
  const pf = await anon('/assistant', { method: 'POST', body: { text: 'golf', pref: 'fr' } });
  assert.match(pf.data.reply, /annonce/, 'langue choisie : Rjab garde le français pour un message ambigu');
  const pt = await anon('/assistant', { method: 'POST', body: { text: 'Lawjli 3ala karhba', pref: 'fr' } });
  assert.equal(pt.data.lang, 'tn', 'message en derja : réponse en derja');
  const frq = await anon('/assistant', { method: 'POST', body: { text: 'je cherche une Golf' } });
  assert.match(frq.data.reply, /annonce/, 'en français : réponse en français (avec une touche de darija)');
  const odd = await anon('/assistant', { method: 'POST', body: { text: 'karhba golf zarga mezyena' } });
  assert.equal(odd.data.filters.q, 'golf'); assert.ok(odd.data.listings.length > 0, 'mots inconnus : Rjab cherche quand même dans la catégorie');
  const sg = await anon('/suggest?q=golf');
  assert.ok(sg.data.suggestions.some((x) => /golf/i.test(x.label)));
});

test('Rjab suit le fil de la conversation et ne se répète pas', async () => {
  let memo = '';
  const talk = async (text, extra = {}) => { const r = await anon('/assistant', { method: 'POST', body: { text, memo, ...extra } }); memo = r.data.memo; return r.data; };
  // Il se souvient du sujet : « 9addech golf » puis « nbi3ha » = vendre la Golf.
  const p = await talk('9addech golf');
  assert.equal(p.intent, 'price');
  const s = await talk('nbi3ha');
  assert.equal(s.intent, 'sell'); assert.match(s.reply, /golf/i, 'reprend le sujet d\'avant : ' + s.reply);
  // « oui » à sa proposition (titre) : il le fait.
  const m = JSON.parse(memo); m.pend = 'title'; memo = JSON.stringify(m);
  const t = await talk('ey');
  assert.equal(t.intent, 'title'); assert.match(t.reply, /Golf/);
  // Incompréhension : la 3e fois il change d'approche et propose des boutons.
  const a = await talk('zorbtouf moumou'), b = await talk('blablou kiki'), c = await talk('fsdfq qsdk');
  assert.equal(c.intent, 'none'); assert.notEqual(a.reply, b.reply); assert.ok(c.links.length >= 3, 'boutons après 3 incompréhensions');
  // « ça va ? » deux fois : pas la même réponse.
  const h1 = await talk('labes ?'), h2 = await talk('labes ?');
  assert.notEqual(h1.reply, h2.reply);
  // Merci à répétition : jamais deux fois de suite la même phrase.
  let prev = '';
  for (let i = 0; i < 6; i++) { const r = await talk('merci'); assert.notEqual(r.reply, prev, 'répétition : ' + r.reply); prev = r.reply; }
  // Salué une fois : la 2e salutation n'est pas un nouveau « Bonjour ».
  const g1 = await talk('aslema'), g2 = await talk('aslema');
  assert.notEqual(g1.reply.split(' ')[0], g2.reply.split(' ')[0]);
  // Carnet borné, sans données personnelles.
  assert.ok(memo.length < 3000); assert.doesNotMatch(memo, /@|user_id|email/);
  // Carnet abîmé ou trafiqué : Rjab répond quand même.
  const bad = await anon('/assistant', { method: 'POST', body: { text: 'golf', memo: '{"used":"x","n":"zz","pend":"drop table"}' } });
  assert.equal(bad.status, 200); assert.ok(bad.data.reply);
});

test('Rjab assistant : utilise le profil du membre connecté, jamais celui des autres', async () => {
  const fav = await buyer('/favorites/' + listingId, { method: 'PUT' });
  assert.ok(fav.status < 300);
  const f = await buyer('/assistant', { method: 'POST', body: { text: 'Mes favoris' } });
  assert.ok(f.data.listings.some((l) => l.id === listingId), 'le buyer voit SES favoris');
  const fa = await anon('/assistant', { method: 'POST', body: { text: 'Mes favoris' } });
  assert.equal(fa.data.listings.length, 0); assert.ok(fa.data.links.some((k) => k.href === '/login'), 'un visiteur doit se connecter');
  const fs = await seller('/assistant', { method: 'POST', body: { text: 'المفضّلة متاعي' } });
  assert.ok(!fs.data.listings.some((l) => l.id === listingId), 'le vendeur ne voit pas les favoris du buyer');
  const mine = await seller('/assistant', { method: 'POST', body: { text: 'mes annonces' } });
  assert.match(mine.data.reply, /Karhba Golf 7/);
  const price = await anon('/assistant', { method: 'POST', body: { text: 'combien vaut une Golf ?' } });
  assert.match(price.data.reply, /45 000 DT/);
  const sell = await seller('/assistant', { method: 'POST', body: { text: 'nbi3 karhba golf' } });
  assert.ok(sell.data.links.some((k) => k.href.startsWith('/sell')));
  const reco = await buyer('/assistant', { method: 'POST', body: { text: 'Propose-moi des annonces' } });
  assert.ok(reco.data.listings.length > 0 && /v.hicules/i.test(reco.data.reply), 'propositions selon ses goûts (véhicules)');
});

test('Rjab : crée des alertes, aide au titre, parle anglais, reste dans son cadre', async () => {
  const al = await buyer('/assistant', { method: 'POST', body: { text: 'Nabbahni ki ywalli fama PS5 fi Tunis' } });
  assert.ok(al.data.alertCreated, 'alerte créée par Rjab');
  const list = await buyer('/alerts');
  assert.ok(list.data.alerts.some((a) => a.q === 'ps5' && a.governorate === 'tunis'));
  const anonAl = await anon('/assistant', { method: 'POST', body: { text: 'crée une alerte iphone' } });
  assert.ok(anonAl.data.links.some((k) => k.href === '/login'), 'il faut un compte pour une alerte');
  const ti = await seller('/assistant', { method: 'POST', body: { text: 'Aide-moi pour le titre : karhba golf 7 diesel' } });
  assert.match(ti.data.reply, /Golf 7 Diesel/i); assert.ok(ti.data.links[0].href.startsWith('/sell?title='));
  const en = await anon('/assistant', { method: 'POST', body: { text: 'I want a car in Sfax under 50000' } });
  assert.match(en.data.reply, /\d+ listing/); assert.ok(en.data.listings.some((l) => l.id === listingId));
  const off = await anon('/assistant', { method: 'POST', body: { text: 'raconte moi une blague sur la politique' } });
  assert.match(off.data.reply, /pas mon rayon|colle|m'y connais pas/); assert.equal(off.data.listings.length, 0);
});

test('on ne peut pas modifier l\'annonce d\'un autre', async () => {
  const r = await buyer('/listings/' + listingId, { method: 'PATCH', body: { title: 'Piraté' } });
  assert.equal(r.status, 404);
  await buyer('/listings/' + listingId, { method: 'DELETE' });
  assert.equal((await anon('/listings/' + listingId)).data.listing.title, 'Karhba Golf 7');
});

test('favoris et messagerie privée', async () => {
  assert.equal((await buyer('/favorites/' + listingId, { method: 'PUT' })).status, 200);
  assert.equal((await buyer('/favorites')).data.listings.length, 1);
  const c = await buyer('/conversations', { method: 'POST', body: { listingId } });
  await buyer(`/conversations/${c.data.id}/messages`, { method: 'POST', body: { body: 'Salam, dispo ?' } });
  assert.equal((await seller('/unread')).data.unread, 1);
  const conv = await seller(`/conversations/${c.data.id}`);
  assert.equal(conv.data.messages[0].body, 'Salam, dispo ?');
  assert.equal((await seller('/unread')).data.unread, 0);
  const intruder = client(); await login(intruder, '22000003');
  assert.equal((await intruder(`/conversations/${c.data.id}`)).status, 404);
});

test('protection contre les requêtes d\'un autre site', async () => {
  const res = await fetch(B + '/auth/logout', { method: 'POST', headers: { Origin: 'https://evil.example' } });
  assert.equal(res.status, 403);
});

test('signalements : masquage automatique après 3 signalements de comptes différents', async () => {
  assert.equal((await anon(`/listings/${listingId}/report`, { method: 'POST', body: { reason: 'x' } })).status, 401);
  const u3 = client(), u4 = client(); await login(u3, '22000004'); await login(u4, '22000005');
  await seller(`/listings/${listingId}/report`, { method: 'POST', body: { reason: 'auto' } }); // l'auteur ne compte pas
  for (const c of [buyer, u3]) await c(`/listings/${listingId}/report`, { method: 'POST', body: { reason: 'arnaque' } });
  assert.equal((await anon('/listings/' + listingId)).status, 200, 'pas encore masquée');
  await u4(`/listings/${listingId}/report`, { method: 'POST', body: { reason: 'arnaque' } });
  assert.equal((await anon('/listings/' + listingId)).status, 404);
});

test('désactiver « Pour toi » efface l\'historique', async () => {
  await buyer('/me', { method: 'PATCH', body: { personalize: false } });
  const n = await pool.query("SELECT count(*)::int n FROM interest_events e JOIN users u ON u.id=e.user_id WHERE u.display_name='Test 78'");
  assert.equal(n.rows[0].n, 0);
  assert.equal((await buyer('/feed')).data.mode, 'recent');
});

test('suppression du compte : tout disparaît', async () => {
  assert.equal((await seller('/me', { method: 'DELETE' })).status, 200);
  const n = await pool.query('SELECT count(*)::int n FROM listings');
  assert.equal(n.rows[0].n, 0);
});

test('examen de Rjab : comprend au moins 95 % des phrases tunisiennes du corpus', async () => {
  const { CORPUS } = await import('./rjab-corpus.mjs');
  let ok = 0, n = 0; const ko = [];
  for (const [text, e] of CORPUS) {
    if (!e.i) continue; n++;
    const r = await anon('/assistant', { method: 'POST', body: { text } });
    const f = r.data.filters || {};
    if (r.data.intent === e.i && (!e.c || f.category === e.c) && (!e.g || f.governorate === e.g)) ok++; else ko.push(text);
  }
  assert.ok(ok / n >= 0.95, `Rjab : ${ok}/${n}. Ratés : ${ko.join(' | ')}`);
});


test('sous-catégories et caractéristiques : publication, filtres, Rjab', async () => {
  const seller = client(), buyer = client(); await login(seller, '22000091'); await login(buyer, '22000092');
  const meta = await anon('/meta');
  assert.ok(meta.data.subcategories.vehicles.some((s) => s.id === 'cars'), 'les sous-catégories sont envoyées au site');
  const mk = async (title, sub, attrs, extra = {}) => seller('/listings', { method: 'POST', body: { description: 'Annonce de test en très bon état, à voir sur place.', title, price: 30000, category: 'vehicles', subcategory: sub, attrs, governorate: 'sousse', photos: [await photo(seller)], ...extra } });
  const a = await mk('Clio 4 dCi', 'cars', { brand: 'renault', fuel: 'diesel', year: 2017, km: 98000, gearbox: 'manual', bidon: 'x', fuel2: 1 });
  const b = await mk('Polo 7 TSI', 'cars', { brand: 'volkswagen', fuel: 'essence', year: 2012, km: 210000 });
  assert.equal(a.status, 200);
  const la = (await anon('/listings/' + a.data.id)).data.listing;
  assert.equal(la.subcategory, 'cars'); assert.equal(la.attrs.fuel, 'diesel'); assert.equal(la.attrs.year, 2017);
  assert.equal(la.attrs.bidon, undefined, 'les champs inconnus sont ignorés');
  // Filtres
  const ids = async (qs) => (await anon('/listings?' + qs)).data.listings.map((l) => l.id);
  assert.ok((await ids('category=vehicles&sub=cars&fuel=diesel')).includes(a.data.id));
  assert.ok(!(await ids('category=vehicles&sub=cars&fuel=diesel')).includes(b.data.id));
  assert.ok((await ids('category=vehicles&sub=cars&year_min=2015')).includes(a.data.id));
  assert.ok(!(await ids('category=vehicles&sub=cars&year_min=2015')).includes(b.data.id));
  assert.ok(!(await ids('category=vehicles&sub=cars&km_max=150000')).includes(b.data.id));
  assert.ok((await ids('category=vehicles&sub=motos')).every((id) => id !== a.data.id), 'une voiture n\'apparaît pas dans les motos');
  // Un mot tapé (« diesel », « bleu »…) doit aussi retrouver les annonces via leurs attributs,
  // même si le mot n'est pas dans le titre. Insensible à la casse.
  for (const qs of ['q=voiture+diesel', 'q=Voiture+Diesel', 'q=VOITURE+DIESEL', 'q=diesel', 'q=Diesel']) {
    const list = await ids(qs + '&category=vehicles&sub=cars&fuel=diesel');
    assert.ok(list.includes(a.data.id), `${qs} doit retrouver la Clio (fuel=diesel) via l'attribut`);
    assert.ok(!list.includes(b.data.id), `${qs} ne doit pas retrouver la Polo essence`);
  }
  assert.ok(!(await ids('q=voiture+essence&category=vehicles&sub=cars&fuel=diesel')).includes(a.data.id), 'une voiture diesel n\'apparaît pas pour « essence »');
  // Valeurs impossibles refusées, champ obligatoire (vente/location) pour l'immobilier
  const bad = await mk('Clio', 'cars', { year: 1800, fuel: 'eau' });
  assert.deepEqual((await anon('/listings/' + bad.data.id)).data.listing.attrs, {});
  const flat = await seller('/listings', { method: 'POST', body: { description: 'Annonce de test en très bon état, à voir sur place.', title: 'S+2 Ennasr', category: 'realestate', subcategory: 'apartments', attrs: { rooms: '2' }, governorate: 'ariana', photos: [await photo(seller)] } });
  assert.equal(flat.status, 400);
  // Rjab comprend les caractéristiques et les transmet à la recherche
  const r = await anon('/assistant', { method: 'POST', body: { text: 'nheb karhba diesel ba3d 2015 fi sousse' } });
  assert.equal(r.data.filters.sub, 'cars'); assert.equal(r.data.filters.attrs.fuel, 'diesel'); assert.equal(r.data.filters.attrs.year_min, 2015);
  assert.match(r.data.query, /fuel=diesel/);
  assert.ok(r.data.listings.some((l) => l.id === a.data.id) && !r.data.listings.some((l) => l.id === b.data.id));
  // Alerte avec caractéristiques
  const al = await buyer('/assistant', { method: 'POST', body: { text: 'nabbahni ki tji karhba diesel' } });
  assert.ok(al.data.alertCreated);
  const list = (await buyer('/alerts')).data.alerts;
  assert.ok(list.some((x) => x.subcategory === 'cars' && x.filters.fuel === 'diesel'));
});

test('administration : comptes, suspension, bannissement, annonce « à corriger », journal', async () => {
  const a = client();
  const rc = await a('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
  await a('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: rc.data.demoCode } });
  const s = client(); const su = await login(s, '22000071');
  const pid = await photo(s);
  const l = await s('/listings', { method: 'POST', body: { title: 'Golf 6 diesel', description: 'Voiture propre, carnet d\'entretien complet.', price: 30000, category: 'vehicles', governorate: 'tunis', photos: [pid] } });
  assert.equal(l.status, 200);
  // Réservé aux admins
  assert.equal((await s('/admin/users')).status, 403);
  assert.equal((await s('/admin/stats')).status, 403);
  const st = await a('/admin/stats');
  assert.ok(st.data.stats.users >= 2 && st.data.days.length === 14);
  const found = await a('/admin/users?q=' + su.id);
  assert.equal(found.data.users[0].id, su.id);
  const det = await a('/admin/users/' + su.id);
  assert.equal(det.data.listings.length, 1);
  // « À corriger » : raison obligatoire, annonce en pause, revient en ligne quand le vendeur la modifie
  assert.equal((await a(`/admin/listings/${l.data.id}`, { method: 'POST', body: { action: 'fix' } })).status, 400);
  assert.equal((await a(`/admin/listings/${l.data.id}`, { method: 'POST', body: { action: 'fix', reason: 'Ajoute le kilométrage' } })).status, 200);
  assert.equal((await anon('/listings/' + l.data.id)).status, 404);
  const mine = await s('/listings/' + l.data.id);
  assert.equal(mine.data.listing.status, 'fix');
  assert.equal(mine.data.listing.mod_note, 'Ajoute le kilométrage');
  assert.equal((await s('/listings/' + l.data.id, { method: 'PATCH', body: { status: 'active' } })).status, 403, 'il faut vraiment corriger');
  const fixed = await s('/listings/' + l.data.id, { method: 'PATCH', body: { description: 'Voiture propre, 150 000 km, carnet complet.' } });
  assert.equal(fixed.data.status, 'active');
  assert.equal((await anon('/listings/' + l.data.id)).status, 200);
  // Pas de sanction contre un admin
  const me = await a('/me');
  assert.equal((await a(`/admin/users/${me.data.user.id}`, { method: 'POST', body: { action: 'ban', reason: 'test' } })).status, 400);
  // Suspension : déconnecté et ne peut plus se reconnecter
  assert.equal((await a(`/admin/users/${su.id}`, { method: 'POST', body: { action: 'suspend', days: 3, reason: 'Spam' } })).status, 200);
  assert.equal((await s('/me')).data.user, null, 'déconnecté');
  const rc2 = await s('/auth/request-code', { method: 'POST', body: { phone: '22000071' } });
  assert.equal((await s('/auth/verify', { method: 'POST', body: { phone: '22000071', code: rc2.data.demoCode } })).status, 403);
  // Bannissement : ses annonces disparaissent, et reviennent s'il est réactivé
  assert.equal((await a(`/admin/users/${su.id}`, { method: 'POST', body: { action: 'ban', reason: 'Arnaque' } })).status, 200);
  assert.equal((await anon('/listings/' + l.data.id)).status, 404);
  assert.equal((await a(`/admin/users/${su.id}`, { method: 'POST', body: { action: 'unban' } })).status, 200);
  assert.equal((await anon('/listings/' + l.data.id)).status, 200);
  assert.equal((await a(`/admin/users/${su.id}`, { method: 'POST', body: { action: 'verify' } })).status, 200);
  assert.equal((await anon('/listings/' + l.data.id)).data.listing.seller_verified, true);
  // Tout est journalisé
  const log = (await a('/admin/log')).data.log.map((g) => g.action);
  for (const x of ['fix', 'fixed', 'suspend', 'ban', 'unban', 'verify']) assert.ok(log.includes(x), x);
  assert.ok((await a('/admin/listings?st=active')).data.listings.some((x) => x.id === l.data.id));
  assert.ok((await a('/admin/photos')).data.photos.length >= 1);
});

test('filtre anti-grossièretés : annonces, messages, noms, liste de l\'admin', async () => {
  const s = client(); await login(s, '22000072');
  const pid = await photo(s);
  const body = (title, description) => ({ title, description, price: 50, category: 'leisure', governorate: 'tunis', photos: [pid] });
  let r = await s('/listings', { method: 'POST', body: body('Vélo ya 9a7ba', 'Bon vélo pour la ville, peu servi.') });
  assert.equal(r.status, 400); assert.equal(r.data.error, 'bad_words'); assert.equal(r.data.word, '9a7ba');
  assert.equal((await s('/listings', { method: 'POST', body: body('Vélo', 'Bon vélo, zebi, peu servi en ville.') })).data.error, 'bad_words');
  assert.equal((await s('/listings', { method: 'POST', body: body('دراجة', 'دراجة باهية يا قحبة للبيع') })).data.error, 'bad_words');
  assert.equal((await s('/listings', { method: 'POST', body: body('Nike Air Max 42', 'Baskets Nike, état nickel, portées deux fois.') })).status, 200);
  assert.equal((await s('/listings', { method: 'POST', body: body('Vélo', 'Trop court') })).data.error, 'desc_short');
  assert.equal((await s('/me', { method: 'PATCH', body: { displayName: 'Nayek' } })).data.error, 'bad_words');
  const a = client();
  const rc = await a('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
  await a('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: rc.data.demoCode } });
  assert.equal((await s('/admin/words', { method: 'POST', body: { word: 'zorglub' } })).status, 403);
  assert.equal((await a('/admin/words', { method: 'POST', body: { word: 'zorglub' } })).status, 200);
  assert.equal((await s('/listings', { method: 'POST', body: body('Vélo zorglub', 'Bon vélo pour la ville, peu servi.') })).data.error, 'bad_words');
  await a('/admin/words', { method: 'POST', body: { word: 'zorglub', remove: true } });
  assert.equal((await s('/listings', { method: 'POST', body: body('Vélo zorglub', 'Bon vélo pour la ville, peu servi.') })).status, 200);
});

test('messages privés : insultes bloquées avant l\'envoi, signalement d\'un message reçu, onglet admin', async () => {
  const s = client(), b = client(), x = client(); await login(s, '22000081'); await login(b, '22000082'); await login(x, '22000083');
  const pid = await photo(s);
  const l = await s('/listings', { method: 'POST', body: { title: 'Lampe de bureau', description: 'Lampe de bureau LED, très bon état, câble neuf.', price: 40, category: 'home', governorate: 'tunis', photos: [pid] } });
  const cid = (await b('/conversations', { method: 'POST', body: { listingId: l.data.id } })).data.id;
  // Écritures déguisées, derja latine / arabe / français : refusées et jamais enregistrées
  for (const bad of ['ya 9a7ba', 'z e b i', 'يا قحبة', 'espèce de salope', 'k@hba']) {
    const r = await b(`/conversations/${cid}/messages`, { method: 'POST', body: { body: bad } });
    assert.equal(r.status, 400, bad); assert.equal(r.data.error, 'bad_words', bad);
  }
  assert.equal((await pool.query('SELECT count(*)::int n FROM messages WHERE conversation_id=$1', [cid])).rows[0].n, 0);
  // Mots normaux qui ressemblent : acceptés
  const ok = await b(`/conversations/${cid}/messages`, { method: 'POST', body: { body: 'Salam, la lampe marche avec une ampoule Nike ? Je passe à Kosovo street demain' } });
  assert.equal(ok.status, 200);
  const rude = await s(`/conversations/${cid}/messages`, { method: 'POST', body: { body: 'Arrête de me déranger, imbécile' } });
  assert.equal(rude.status, 200);
  const mid = rude.data.message.id;
  // On ne signale ni son propre message, ni celui d'une conversation qui n'est pas la sienne
  assert.equal((await s(`/conversations/${cid}/messages/${mid}/report`, { method: 'POST', body: {} })).status, 404);
  assert.equal((await x(`/conversations/${cid}/messages/${mid}/report`, { method: 'POST', body: {} })).status, 404);
  assert.equal((await b(`/conversations/${cid}/messages/${mid}/report`, { method: 'POST', body: { reason: 'insulte' } })).status, 200);
  assert.equal((await b(`/conversations/${cid}/messages/${mid}/report`, { method: 'POST', body: {} })).status, 200); // 2e appui : pas de doublon
  // L'auteur efface son message : la copie signalée reste pour l'équipe
  await s(`/conversations/${cid}/messages/${mid}`, { method: 'DELETE' });
  const a = client();
  const rc = await a('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
  await a('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: rc.data.demoCode } });
  assert.equal((await s('/admin/reports')).status, 403);
  const rep = await a('/admin/reports');
  const mine = rep.data.messages.filter((r) => r.conversation_id === cid);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].body, 'Arrête de me déranger, imbécile'); assert.equal(mine[0].reason, 'insulte');
  assert.ok(!rep.data.messages.some((r) => r.body.includes('Salam')), 'les messages non signalés ne sont jamais montrés');
  assert.equal((await a(`/admin/users/${mine[0].sender_id}`)).data.msgReports.length, 1);
  assert.equal((await a(`/admin/message-reports/${mine[0].id}`, { method: 'POST', body: {} })).status, 200);
  assert.ok(!(await a('/admin/reports')).data.messages.some((r) => r.id === mine[0].id));
});

test('suppression par les membres : message, conversation, annonce', async () => {
  const s = client(), b = client(); await login(s, '22000073'); await login(b, '22000074');
  const pid = await photo(s);
  const l = await s('/listings', { method: 'POST', body: { title: 'Table basse', description: 'Table basse en bois massif, très solide.', price: 120, category: 'home', governorate: 'tunis', photos: [pid] } });
  const c = await b('/conversations', { method: 'POST', body: { listingId: l.data.id } });
  const cid = c.data.conversation?.id || c.data.id;
  assert.ok(cid, JSON.stringify(c.data));
  const m = await b(`/conversations/${cid}/messages`, { method: 'POST', body: { body: 'Salam, toujours dispo ?' } });
  assert.equal((await b(`/conversations/${cid}/messages`, { method: 'POST', body: { body: 'ya miboun' } })).data.error, 'bad_words');
  await s(`/conversations/${cid}/messages`, { method: 'POST', body: { body: 'Oui !' } });
  // On ne peut effacer que ses propres messages
  assert.equal((await s(`/conversations/${cid}/messages/${m.data.message.id}`, { method: 'DELETE' })).status, 404);
  assert.equal((await b(`/conversations/${cid}/messages/${m.data.message.id}`, { method: 'DELETE' })).status, 200);
  const seen = await s(`/conversations/${cid}`);
  const del = seen.data.messages.find((x) => x.id === m.data.message.id);
  assert.equal(del.deleted, true); assert.equal(del.body, '');
  // Conversation retirée de la liste de l'acheteur seulement, puis effacée quand les deux l'ont supprimée
  assert.equal((await b(`/conversations/${cid}`, { method: 'DELETE' })).status, 200);
  assert.equal((await b('/conversations')).data.conversations.length, 0);
  assert.equal((await s('/conversations')).data.conversations.length, 1);
  await s(`/conversations/${cid}`, { method: 'DELETE' });
  assert.equal((await pool.query('SELECT count(*)::int n FROM conversations WHERE id=$1', [cid])).rows[0].n, 0);
  // Annonce supprimée par son auteur : invisible tout de suite
  assert.equal((await s('/listings/' + l.data.id, { method: 'DELETE' })).status, 200);
  assert.equal((await b('/listings/' + l.data.id)).status, 404);
});

test('sauvegarde et restauration : la copie est identique', async () => {
  const { makeDump } = await import('../src/backup.js');
  const dump = await makeDump();
  assert.ok(dump.tables.users.length > 0 && dump.tables.listings.length > 0);
  // Restaurer par-dessus une base remplie est refusé (on n'écrase jamais rien)
  const { restoreDump } = await import('../src/restore.js');
  await assert.rejects(restoreDump(dump), /pas vide/);
});

test('Rjab plus malin : questions sur Swikna, suite de conversation, apprend tout seul', async () => {
  const c = client();
  const ask = async (text, extra = {}) => (await c('/assistant', { method: 'POST', body: { text, lang: 'fr', ...extra } })).data;
  assert.equal((await ask('c\'est gratuit ?')).faq, 'free');
  assert.equal((await ask('kifech nfasakh i3lani')).faq, 'delete_ad');
  assert.equal((await ask('el bayya3 talab 3arboun')).faq, 'scam');
  assert.equal((await ask('iphone avec livraison')).intent, 'search', 'un objet précis reste une recherche');
  // Suite de conversation
  const a = await ask('karhba fi sfax');
  const b = await ask('w fi sousse ?', { context: a.context });
  assert.equal(b.followUp, true);
  assert.match(b.query, /category=vehicles/); assert.match(b.query, /governorate=sousse/);
  const d = await ask('ar5es', { context: b.context });
  assert.match(d.query, /sort=price_asc/);
  // Apprend tout seul après 2 reformulations
  const miss = 'blablouti zorgamouch ' + ['ki', 'ka', 'ko', 'ku'][Math.floor(Math.random() * 4)] + Date.now().toString(36).replace(/./g, (ch) => 'qxzvjw'[parseInt(ch, 36) % 6]); // lettres sans voyelles : ne ressemble jamais à une question de la FAQ
  for (let i = 0; i < 2; i++) { assert.equal((await ask(miss)).intent, 'none'); await ask('nheb nbi3 karhbti', { prevMiss: miss }); }
  assert.equal((await ask(miss)).intent, 'sell');
  const row = await pool.query(`SELECT source FROM rjab_learned WHERE text=$1`, [miss]);
  assert.equal(row.rows[0].source, 'auto');
});

test('filtres par catégorie : état, modèle, référence OEM, compteur exact, fiches techniques', async () => {
  const s = client(); await login(s, '22000081');
  const mk = async (title, category, subcategory, attrs, extra = {}) => (await s('/listings', { method: 'POST', body: { description: 'Annonce de test en très bon état, à voir sur place.', title, price: 500, category, subcategory, attrs, governorate: 'nabeul', photos: [await photo(s)], ...extra } })).data.id;
  const tipo = await mk('Fiat Tipo diesel', 'vehicles', 'cars', { brand: 'fiat', model: 'Tipo', version: '1.3 Multijet 95 ch', color: 'white' }, { condition: 'good' });
  const punto = await mk('Fiat Punto', 'vehicles', 'cars', { brand: 'fiat', model: 'Grande Punto Évo', color: 'red' }, { condition: 'repair' });
  const filtre = await mk('Filtre à huile 208', 'vehicles', 'parts', { forvehicle: 'car', type: 'service', forbrand: 'peugeot', formodel: '208', ref: '1109.CK', origin: 'oem' }, { condition: 'new' });
  const robe = await mk('Robe Zara rouge', 'fashion', 'women', { type: 'dress', size: 'M', color: 'red', brand: 'Zara' }, { condition: 'likenew' });
  const ids = async (qs) => (await anon('/listings?' + qs)).data.listings.map((l) => l.id);
  // Modèle : « contient », sans accents ni majuscules
  assert.deepEqual(await ids('category=vehicles&sub=cars&brand=fiat&model=tipo'), [tipo]);
  assert.deepEqual(await ids('category=vehicles&sub=cars&model=punto%20evo'), [punto]);
  // Couleur, état (plusieurs choix)
  assert.deepEqual(await ids('category=vehicles&sub=cars&brand=fiat&color=white'), [tipo]);
  assert.deepEqual((await ids('category=vehicles&condition=good,repair')).sort(), [tipo, punto].sort());
  assert.deepEqual(await ids('category=vehicles&condition=new'), [filtre]);
  // Référence OEM : espaces, points et tirets ignorés
  assert.deepEqual(await ids('category=vehicles&sub=parts&ref=1109%20ck'), [filtre]);
  assert.deepEqual(await ids('category=vehicles&sub=parts&forbrand=peugeot&formodel=208&origin=oem'), [filtre]);
  assert.deepEqual(await ids('category=fashion&sub=women&type=dress&size=M&color=red'), [robe]);
  assert.deepEqual(await ids('category=fashion&sub=women&color=black'), []);
  // Compteur exact pour le bouton « Voir N annonces »
  assert.equal((await anon('/listings/count?category=vehicles&sub=cars&brand=fiat')).data.count, 2);
  assert.equal((await anon('/listings/count?category=fashion&condition=likenew')).data.count, 1);
  // Les nouveaux champs sont gardés, les valeurs inventées refusées
  const l = (await anon('/listings/' + tipo)).data.listing;
  assert.equal(l.attrs.version, '1.3 Multijet 95 ch'); assert.equal(l.attrs.color, 'white');
  const bad = await mk('Robe', 'fashion', 'women', { type: 'tutu', color: 'fluo' });
  assert.deepEqual((await anon('/listings/' + bad)).data.listing.attrs, {});
  // Fiches techniques pour « Vendre »
  const sp = (await anon('/specs')).data;
  assert.ok(sp.specs.cars.fiat.Tipo.engines.some((e) => e.fuel === 'diesel'));
  assert.deepEqual(sp.specs.smartphones.apple['iPhone 13'].storage, ['128', '256', '512']);
  // Chaque champ a son libellé en arabe et en anglais
  const meta = (await anon('/meta')).data;
  for (const subs of Object.values(meta.subcategories)) for (const x of subs) for (const f of x.fields) assert.ok(f.ar && f.en, 'libellés manquants : ' + f.fr);
  // Alerte avec état : seulement les annonces neuves
  assert.equal((await s('/alerts', { method: 'POST', body: { category: 'vehicles', sub: 'cars', condition: 'new', brand: 'fiat' } })).status, 200);
  const al = (await s('/alerts')).data.alerts[0];
  assert.equal(al.filters.condition, 'new'); assert.equal(al.filters.brand, 'fiat');
});

test('Lot 15 : inscription complète, numéro tunisien, numéro sur l\'annonce, blocage, expiration', async () => {
  const c = client();
  const rc = await c('/auth/request-code', { method: 'POST', body: { email: 'nouveau@test.tn' } });
  assert.equal(rc.data.exists, false, 'adresse inconnue : création de compte');
  await c('/auth/verify', { method: 'POST', body: { email: 'nouveau@test.tn', code: rc.data.demoCode } });
  let me = (await c('/me')).data.user;
  assert.equal(me.profileComplete, false);
  // Publier ou écrire est refusé tant que le profil n'est pas complet
  assert.equal((await c('/listings', { method: 'POST', body: { title: 'Vélo' } })).data.error, 'profile_needed');
  const bad = async (phone) => (await c('/me', { method: 'PATCH', body: { firstName: 'Sami', lastName: 'Trabelsi', governorate: 'sfax', phone } })).data.error;
  assert.equal(await bad('71 234 567'), 'phone_landline');
  assert.equal(await bad('9812345'), 'phone_length');
  assert.equal(await bad('22222222'), 'phone_fake');
  assert.equal(await bad('23456789'), 'phone_fake');
  assert.equal(await bad('20000000'), 'phone_fake');
  assert.equal(await bad('+216 81 234 567'), 'phone_prefix');
  assert.equal(await bad('22000093'), 'phone_taken'); // déjà pris par un autre compte (test Lot 13)
  // Numéros étrangers : avec indicatif ; sans « + », un numéro long est refusé avec un conseil
  assert.equal(await bad('0612345678'), 'phone_intl_plus');
  assert.equal(await bad('+33 1'), 'phone_intl_length');
  assert.equal(await bad('+33 00 00 00 00'), 'phone_fake');
  // Numéro facultatif : prénom + nom + wilaya suffisent
  const nophone = await c('/me', { method: 'PATCH', body: { firstName: 'Sami', lastName: 'Trabelsi', governorate: 'sfax', phone: '' } });
  assert.equal(nophone.data.user.profileComplete, true); assert.equal(nophone.data.user.phone, '');
  const fr = await c('/me', { method: 'PATCH', body: { phone: '0033 7 81 23 45 67' } });
  assert.equal(fr.data.user?.phone, '+33781234567', JSON.stringify(fr));
  assert.equal((await c('/me', { method: 'PATCH', body: { firstName: 'z.e.b.i', lastName: 'X' } })).data.error, 'bad_words');
  const ok = await c('/me', { method: 'PATCH', body: { firstName: 'Sami', lastName: 'Trabelsi', address: 'Rue de Marseille, Tunis', governorate: 'sfax', phone: '+216 98 12 34 56' } });
  me = ok.data.user;
  assert.equal(me.profileComplete, true);
  assert.equal(me.phone, '+21698123456');
  assert.equal(me.displayName, 'Sami T.');
  // Annonce avec le numéro affiché
  const pid = await photo(c);
  const l = await c('/listings', { method: 'POST', body: { title: 'Vélo de course Btwin', description: 'Très bon état, peu servi, pneus neufs, à voir à Sfax.', category: 'leisure', governorate: 'sfax', price: 400, photos: [pid], showPhone: true } });
  assert.equal(l.status, 200);
  const lid = l.data.id;
  const pub = await anon('/listings/' + lid);
  assert.equal(pub.data.listing.show_phone, true);
  assert.equal(JSON.stringify(pub.data).includes('98123456'), false, 'le numéro n\'est jamais dans la page publique');
  assert.equal((await anon('/listings/' + lid + '/phone')).status, 401, 'visiteur : pas de numéro');
  const ph = await buyer('/listings/' + lid + '/phone');
  assert.equal(ph.data.display, '98 123 456');
  assert.equal((await c('/listings/' + lid)).data.listing.phone_clicks, 1);
  // Le vendeur cache son numéro
  await c('/listings/' + lid, { method: 'PATCH', body: { showPhone: false } });
  assert.equal((await buyer('/listings/' + lid + '/phone')).status, 404);
  // Blocage : plus de conversation ni de message
  const conv = await buyer('/conversations', { method: 'POST', body: { listingId: lid } });
  assert.equal((await buyer(`/conversations/${conv.data.id}/messages`, { method: 'POST', body: { body: 'Salam, toujours dispo ?' } })).status, 200);
  const cv = await c(`/conversations/${conv.data.id}`);
  assert.equal((await c(`/users/${cv.data.conversation.otherId}/block`, { method: 'PUT' })).status, 200);
  assert.equal((await buyer(`/conversations/${conv.data.id}/messages`, { method: 'POST', body: { body: 'Allo ?' } })).data.error, 'blocked');
  assert.equal((await buyer('/conversations', { method: 'POST', body: { listingId: lid } })).data.error, 'blocked');
  assert.equal((await buyer(`/conversations/${conv.data.id}`)).data.conversation.blockedMe, true);
  await c(`/users/${cv.data.conversation.otherId}/block`, { method: 'DELETE' });
  assert.equal((await buyer(`/conversations/${conv.data.id}/messages`, { method: 'POST', body: { body: 'Allo ?' } })).status, 200);
  // Anti-arnaque : RIB, D17
  await c(`/conversations/${conv.data.id}/messages`, { method: 'POST', body: { body: 'Envoie moi une avance par D17 stp' } });
  assert.equal((await buyer(`/conversations/${conv.data.id}`)).data.messages.at(-1).risky, true);
  // Expiration : annonce passée de date → expirée, invisible, puis prolongée
  const { expireListings } = await import('../src/api.js');
  await pool.query(`UPDATE listings SET expires_at=now()+interval '3 days' WHERE id=$1`, [lid]);
  let x = await expireListings();
  assert.ok(x.warned >= 1);
  await pool.query(`UPDATE listings SET expires_at=now()-interval '1 hour' WHERE id=$1`, [lid]);
  x = await expireListings();
  assert.ok(x.expired >= 1);
  assert.equal((await anon('/listings/' + lid)).status, 404);
  assert.ok((await c('/listings?mine=1')).data.listings.some((y) => y.id === lid && y.status === 'expired'));
  assert.equal((await c('/listings/' + lid, { method: 'PATCH', body: { extend: true } })).data.status, 'active');
  assert.equal((await anon('/listings/' + lid)).status, 200);
});

test('Lot 15 : Rjab répond dans la langue du message, cerveau modifiable dans /admin', async () => {
  const ask = async (text, body = {}) => (await anon('/assistant', { method: 'POST', body: { text, ...body } })).data;
  assert.equal((await ask('je cherche un vélo')).lang, 'fr');
  assert.equal((await ask('looking for a bike')).lang, 'en');
  assert.equal((await ask('n7eb bechklita')).lang, 'tn');
  assert.equal((await ask('أريد دراجة')).lang, 'msa');
  assert.equal((await ask('نحب بشكليطة')).lang, 'ar');
  assert.equal((await ask('iphone 13')).lang, 'tn', 'message ambigu : derja par défaut');
  assert.equal((await ask('iphone 13', { hist: ['en', 'en'] })).lang, 'en', 'message ambigu : langue habituelle');
  assert.match((await ask('أريد دراجة')).reply, /[\u0600-\u06ff]/);
  // Négocier poliment
  const neg = await ask('a5er soum lel karhba ?');
  assert.equal(neg.intent, 'negotiate');
  // Gros mot : Rjab reste poli et ne cherche rien
  const ins = await ask('ya 9a7ba');
  assert.equal(ins.intent, 'talk'); assert.doesNotMatch(ins.reply, /9a7ba|kahba/i);
  // Admin : ajouter un mot, le retrouver, le tester, réécrire une réponse
  const a = client();
  const rc = await a('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
  await a('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: rc.data.demoCode } });
  assert.equal((await anon('/admin/brain')).status, 401);
  let b = await a('/admin/brain?q=karhba');
  assert.ok(b.data.counts.words > 1000, 'plus de 1000 mots : ' + b.data.counts.words);
  assert.ok(b.data.words.some((w) => w.word === 'karhba' && w.source === 'base'));
  assert.equal((await a('/admin/brain/words', { method: 'POST', body: { word: 'zorbalouta', kind: 'cat', value: 'vehicles', lang: 'tn' } })).status, 200);
  assert.equal((await ask('zorbalouta fi sfax')).filters.category, 'vehicles');
  assert.equal((await a('/admin/brain/words', { method: 'POST', body: { word: 'nayek', kind: 'cat', value: 'vehicles' } })).data.error, 'bad_words');
  const imp = await a('/admin/brain/import', { method: 'POST', body: { csv: 'mot;type;valeur;langue\nfrigolito;syn;frigo;tn\nkhra;cat;home;tn\nxx;cat;nope;fr' } });
  assert.equal(imp.data.added, 1); assert.equal(imp.data.errors.length, 2);
  b = await a('/admin/brain?q=zorbalouta');
  const w = b.data.words.find((x) => x.word === 'zorbalouta');
  await a('/admin/brain/words/remove', { method: 'POST', body: w });
  assert.notEqual((await ask('zorbalouta fi sfax')).filters?.category, 'vehicles');
  // Retirer un mot de base puis le remettre
  await a('/admin/brain/words/remove', { method: 'POST', body: { word: 'bechklita', kind: 'cat', value: 'leisure', source: 'base' } });
  assert.ok(!(await a('/admin/brain?q=bechklita')).data.words.some((x) => x.kind === 'cat' && x.word === 'bechklita'));
  await a('/admin/brain/words', { method: 'POST', body: { word: 'bechklita', kind: 'cat', value: 'leisure', lang: 'tn' } });
  // Réponses : variables obligatoires, pas de grossièreté
  assert.equal((await a('/admin/brain/replies', { method: 'PUT', body: { key: 'searchFound', lang: 'fr', text: 'Trouvé !' } })).data.error, 'missing_vars');
  assert.equal((await a('/admin/brain/replies', { method: 'PUT', body: { key: 'searchFound', lang: 'fr', text: 'Voilà {n} annonces, merde' } })).data.error, 'bad_words');
  assert.equal((await a('/admin/brain/replies', { method: 'PUT', body: { key: 'msgNone', lang: 'fr', text: 'Aucun nouveau message 📭' } })).status, 200);
  const t = await a('/admin/brain/test', { method: 'POST', body: { text: 'je cherche un frigo à Sousse' } });
  assert.equal(t.data.lang, 'fr'); assert.equal(t.data.filters.category, 'home'); assert.equal(t.data.filters.governorate, 'sousse');
  await a('/admin/brain/replies', { method: 'PUT', body: { key: 'msgNone', lang: 'fr', text: '' } });
  // Mots autorisés
  await a('/admin/words', { method: 'POST', body: { word: 'zebiba', good: true } });
  assert.equal((await a('/admin/words/check', { method: 'POST', body: { text: 'zebiba sucrée' } })).data.bad, null);
  // Page d'aide
  const faq = await anon('/faq?lang=ar');
  assert.ok(faq.data.items.length >= 20);
  const html = await (await fetch('http://localhost:3999/aide')).text();
  assert.match(html, /FAQPage/);
});

test('Admin : repartir à zéro (démo puis tout), la démo ne revient plus', async () => {
  const { one: one_, q: q_ } = await import('../src/db.js');
  await q_(`INSERT INTO users(phone, display_name, governorate) VALUES ('+21620000001','Amine','tunis') ON CONFLICT (phone) DO NOTHING`);
  const demo = await one_(`SELECT id FROM users WHERE phone='+21620000001'`);
  await q_(`INSERT INTO listings(user_id,title,description,price,category,governorate) VALUES ($1,'Démo','Annonce de démonstration pour le test.',10,'home','tunis')`, [demo.id]);
  const adm = client();
  const rc = await adm('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
  await adm('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: rc.data.demoCode } });
  assert.equal((await client()('/admin/reset')).status, 401);
  assert.equal(rc.data.exists, true, 'adresse connue : connexion');
  const info = (await adm('/admin/reset')).data;
  assert.ok(info.demo.users >= 1 && info.demo.listings >= 1);
  assert.equal((await adm('/admin/reset', { method: 'POST', body: { scope: 'demo', confirm: 'oui' } })).data.error, 'confirm_needed');
  const r = await adm('/admin/reset', { method: 'POST', body: { scope: 'demo', confirm: 'EFFACER' } });
  assert.equal(r.data.ok, true); assert.ok(r.data.users >= 1);
  assert.equal(await one_(`SELECT id FROM users WHERE phone='+21620000001'`), null);
  const all = await adm('/admin/reset', { method: 'POST', body: { scope: 'all', confirm: 'EFFACER' } });
  assert.equal(all.data.ok, true);
  assert.equal((await one_('SELECT count(*)::int n FROM listings')).n, 0);
  assert.equal((await one_(`SELECT count(*)::int n FROM users WHERE role<>'admin'`)).n, 0);
  assert.equal((await adm('/me')).status, 200, 'l\'admin reste connecté');
  assert.equal((await one_(`SELECT value FROM settings WHERE key='demo_seed'`)).value, 'off');
});

test('Vérification du numéro par WhatsApp (le membre nous écrit)', async () => {
  const crypto = await import('node:crypto');
  const c = client();
  const rc = await c('/auth/request-code', { method: 'POST', body: { email: 'wa@test.tn' } });
  await c('/auth/verify', { method: 'POST', body: { email: 'wa@test.tn', code: rc.data.demoCode } });
  await c('/me', { method: 'PATCH', body: { firstName: 'Nour', lastName: 'Ben Ali', governorate: 'sousse' } });
  assert.equal((await c('/me/phone/whatsapp', { method: 'POST' })).status, 503, 'pas configuré : bouton absent');
  Object.assign(process.env, { WA_NUMBER: '21650000001', WA_VERIFY_TOKEN: 'mot-secret', WA_APP_SECRET: 'cle-app' });
  try {
    assert.equal((await anon('/meta')).data.waVerify, true);
    const st = await c('/me/phone/whatsapp', { method: 'POST' });
    assert.match(st.data.link, /^https:\/\/wa\.me\/21650000001\?text=.*SWK-\d{6}/);
    // Meta vérifie le webhook
    const W = 'http://localhost:3999/webhooks/whatsapp';
    assert.equal(await (await fetch(W + '?hub.mode=subscribe&hub.verify_token=mot-secret&hub.challenge=42')).text(), '42');
    assert.equal((await fetch(W + '?hub.mode=subscribe&hub.verify_token=faux&hub.challenge=42')).status, 403);
    const send = (payload, secret = 'cle-app') => {
      const body = JSON.stringify(payload);
      const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');
      return fetch(W, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': sig }, body });
    };
    const msg = (from, text) => ({ entry: [{ changes: [{ value: { messages: [{ from, type: 'text', text: { body: text } }] } }] }] });
    // Fausse signature : refusé, rien ne change
    assert.equal((await send(msg('33781112233', 'Code ' + st.data.code), 'pirate')).status, 403);
    assert.equal((await c('/me')).data.user.phoneVerified, false);
    assert.equal((await send(msg('33781112233', 'Swikna : je vérifie mon numéro. Code ' + st.data.code))).status, 200);
    await new Promise((r) => setTimeout(r, 300));
    const me = (await c('/me')).data.user;
    assert.equal(me.phone, '+33781112233'); assert.equal(me.phoneVerified, true);
    // Changer de numéro enlève la vérification
    // L'admin retire la vérification WhatsApp : le ✅ disparaît, le numéro reste, on peut recommencer
    const { one: one_ } = await import('../src/db.js');
    const a = client();
    const ra = await a('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
    await a('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: ra.data.demoCode } });
    assert.equal((await c(`/admin/users/${me.id}`, { method: 'POST', body: { action: 'wa_reset' } })).status, 403, 'réservé aux admins');
    assert.ok((await a('/admin/users/' + me.id)).data.user.phone_verified_at);
    await c('/me/phone/whatsapp', { method: 'POST' }); // un code en attente, effacé lui aussi
    assert.equal((await a(`/admin/users/${me.id}`, { method: 'POST', body: { action: 'wa_reset', reason: 'test' } })).status, 200);
    const me2 = (await c('/me')).data.user;
    assert.equal(me2.phoneVerified, false); assert.equal(me2.phone, '+33781112233');
    assert.equal((await one_('SELECT count(*)::int n FROM phone_checks WHERE user_id=$1', [me.id])).n, 0);
    assert.equal((await a('/admin/users/' + me.id)).data.user.phone_verified_at, null);
    assert.ok((await a('/admin/log')).data.log.some((g) => g.action === 'wa_reset' && g.target_id === me.id));
    const st2 = await c('/me/phone/whatsapp', { method: 'POST' });
    assert.equal((await send(msg('33781112233', 'Code ' + st2.data.code))).status, 200);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal((await c('/me')).data.user.phoneVerified, true, 'il peut refaire la vérification');
    const ch = await c('/me', { method: 'PATCH', body: { phone: '+33 7 81 11 22 44' } });
    assert.equal(ch.data.user.phoneVerified, false);
  } finally { for (const k of ['WA_NUMBER', 'WA_VERIFY_TOKEN', 'WA_APP_SECRET']) delete process.env[k]; }
});

test('Rjab hybride : Groq en secours, réponse retenue, rien sans clé', async () => {
  const { createServer } = await import('node:http');
  let calls = 0, lastBody = null;
  const fake = createServer((req, res) => {
    let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
      calls++; lastBody = JSON.parse(b);
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content: 'Wa9t el sbe7 a7sen wa9t bech tchri. Appelle le 22123456 ou va sur https://x.com. Troisième phrase.' } }] }));
    });
  }).listen(4011);
  await pool.query('TRUNCATE rjab_ai_answers'); await (await import('../src/rjab-groq.js')).loadAiMemory();
  const c = client();
  try {
    // Sans clé : comportement habituel.
    let r = await c('/assistant', { method: 'POST', body: { text: 'blorgutz frimpak zut' } });
    assert.equal(r.data.intent, 'none'); assert.equal(r.data.ai, undefined); assert.equal(calls, 0);
    process.env.GROQ_API_KEY = 'test'; process.env.GROQ_URL = 'http://localhost:4011/';
    r = await c('/assistant', { method: 'POST', body: { text: 'blorgutz frimpak zut' } });
    assert.equal(r.data.ai, 'groq'); assert.equal(calls, 1);
    assert.ok(!/22123456|https?:/.test(r.data.reply), 'ni numéro ni lien'); assert.ok(!/Troisième/.test(r.data.reply), '2 phrases au plus');
    assert.match(lastBody.messages[0].content, /Rjab eSamsar/);
    // La 2e fois, Rjab répond seul (mémoire), même avec une ponctuation différente.
    r = await c('/assistant', { method: 'POST', body: { text: 'Blorgutz, frimpak zut !' } });
    assert.equal(r.data.ai, 'memory'); assert.equal(calls, 1);
    // Une phrase comprise par les règles n'appelle jamais Groq.
    r = await c('/assistant', { method: 'POST', body: { text: 'nheb karhba fi sfax' } });
    assert.equal(r.data.ai, undefined); assert.equal(calls, 1);
    // L'admin voit et retire la réponse.
    const a = client();
    const ra = await a('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
    await a('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: ra.data.demoCode } });
    assert.equal((await c('/admin/rjab/ai')).status, 401);
    const l = await a('/admin/rjab/ai');
    assert.equal(l.data.status.on, true); assert.equal(l.data.answers.length, 1);
    await a('/admin/rjab/ai/' + l.data.answers[0].id, { method: 'DELETE' });
    delete process.env.GROQ_API_KEY;
    r = await c('/assistant', { method: 'POST', body: { text: 'blorgutz frimpak zut' } });
    assert.equal(r.data.ai, undefined, 'réponse retirée = oubliée');
  } finally { delete process.env.GROQ_API_KEY; delete process.env.GROQ_URL; fake.close(); }
});

test('Rjab × Groq : jamais deux fois le même refus', async () => {
  const { createServer } = await import('node:http');
  const bodies = []; const replies = ['Samahni ya sahbi, hedhi mouch men 5edmti 😊', 'Ya 7asra, fil 7keya hedhi manajamich n3awnek 🙏'];
  const fake = createServer((req, res) => {
    let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
      bodies.push(JSON.parse(b)); res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content: replies[(bodies.length - 1) % 2] } }] }));
    });
  }).listen(4013);
  const G = await import('../src/rjab-groq.js');
  await pool.query('TRUNCATE rjab_ai_answers'); await G.loadAiMemory();
  const c = client();
  try {
    process.env.GROQ_API_KEY = 'test'; process.env.GROQ_URL = 'http://localhost:4013/';
    const r1 = await c('/assistant', { method: 'POST', body: { text: 'blorgutz frimpak zut' } });
    const r2 = await c('/assistant', { method: 'POST', body: { text: 'blorgutz frimpak zut' } });
    assert.equal(bodies.length, 2, 'refus retenu mais redemandé à Groq'); assert.notEqual(r1.data.reply, r2.data.reply);
    assert.match(bodies[1].messages[0].content, /NE LES RÉPÈTE PAS.*mouch men 5edmti/s, 'Groq connaît le refus précédent');
    assert.match(bodies[0].messages[0].content, /UN emoji/);
    delete process.env.GROQ_API_KEY;
    const r3 = await c('/assistant', { method: 'POST', body: { text: 'blorgutz frimpak zut' } });
    assert.equal(r3.data.ai, 'memory', 'sans Groq, la mémoire répond encore');
  } finally { delete process.env.GROQ_API_KEY; delete process.env.GROQ_URL; await pool.query('TRUNCATE rjab_ai_answers'); await G.loadAiMemory(); fake.close(); }
});

test('Panneau Rjab × Groq : interrupteur, tokens, session d\'apprentissage', async () => {
  const { createServer } = await import('node:http');
  let calls = 0;
  const fake = createServer((req, res) => {
    let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
      calls++; res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content: 'Réponse numéro ' + calls + '.' } }], usage: { total_tokens: 100 } }));
    });
  }).listen(4012);
  const G = await import('../src/rjab-groq.js');
  await pool.query('TRUNCATE rjab_ai_answers'); await pool.query('TRUNCATE rjab_misses');
  await pool.query(`DELETE FROM settings WHERE key LIKE 'groq_%'`); await G.loadAiMemory();
  const a = client(), c = client();
  const ra = await a('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
  await a('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: ra.data.demoCode } });
  try {
    assert.equal((await c('/admin/groq/stats')).status, 401);
    let s = (await a('/admin/groq/stats')).data;
    assert.equal(s.hasKey, false); assert.equal(s.on, false); assert.equal(s.tokens, 0);
    assert.equal((await a('/admin/groq/learn-batch', { method: 'POST' })).status, 400, 'pas de clé, pas de session');
    process.env.GROQ_API_KEY = 'test'; process.env.GROQ_URL = 'http://localhost:4012/'; process.env.GROQ_BATCH_PAUSE_MS = '0';
    // OFF : Rjab n'appelle plus Groq.
    s = (await a('/admin/groq/toggle', { method: 'POST', body: { on: false } })).data;
    assert.equal(s.enabled, false); assert.equal(s.on, false);
    let r = await c('/assistant', { method: 'POST', body: { text: 'zorblat kwimpo' } });
    assert.equal(r.data.ai, undefined); assert.equal(calls, 0);
    // ON : appel compté (tokens + appels), gardé en base.
    s = (await a('/admin/groq/toggle', { method: 'POST', body: { on: true } })).data;
    assert.equal(s.on, true);
    r = await c('/assistant', { method: 'POST', body: { text: 'zorblat kwimpo' } });
    assert.equal(r.data.ai, 'groq'); assert.equal(calls, 1);
    s = (await a('/admin/groq/stats')).data;
    assert.equal(s.tokens, 100); assert.equal(s.calls, 1); assert.equal(s.learnedLive, 1);
    const L = r.data.lang;
    assert.equal((await pool.query(`SELECT value FROM settings WHERE key='groq_tokens_used'`)).rows[0].value, '100');
    // Session d'apprentissage : seulement les phrases ratées pas encore apprises.
    await pool.query(`INSERT INTO rjab_misses(text, lang) VALUES ('zorblat kwimpo',$1),('flimdu sprak',$1),('Flimdu sprak',$1),('grotzi wumbel','tn')`, [L]);
    s = (await a('/admin/groq/stats')).data; assert.equal(s.pending, 2);
    s = (await a('/admin/groq/learn-batch', { method: 'POST' })).data; assert.equal(s.job.total, 2);
    for (let i = 0; i < 50 && (await a('/admin/groq/stats')).data.job.running; i++) await new Promise((x) => setTimeout(x, 50));
    s = (await a('/admin/groq/stats')).data;
    assert.equal(s.job.learned, 2); assert.equal(s.learnedBatch, 2); assert.equal(s.pending, 0); assert.equal(s.tokens, 300); assert.equal(calls, 3);
    r = await c('/assistant', { method: 'POST', body: { text: 'flimdu sprak' } });
    assert.equal(r.data.ai, 'memory', 'appris pendant la session');
  } finally {
    delete process.env.GROQ_API_KEY; delete process.env.GROQ_URL; delete process.env.GROQ_BATCH_PAUSE_MS;
    await pool.query(`DELETE FROM settings WHERE key LIKE 'groq_%'`); await G.loadAiMemory(); fake.close();
  }
});

test('Groq refuse (modèle retiré) : erreur visible, session arrêtée après 3 échecs, réglages gpt-oss', async () => {
  const { createServer } = await import('node:http');
  let calls = 0, body = null; const models = [];
  const fake = createServer((req, res) => {
    let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
      calls++; body = JSON.parse(b); models.push(body.model); res.statusCode = 404; res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: { message: 'The model does not exist' } }));
    });
  }).listen(4013);
  const G = await import('../src/rjab-groq.js');
  await pool.query('TRUNCATE rjab_ai_answers'); await pool.query('TRUNCATE rjab_misses'); await G.loadAiMemory();
  const a = client();
  const ra = await a('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
  await a('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: ra.data.demoCode } });
  try {
    process.env.GROQ_API_KEY = 'test'; process.env.GROQ_URL = 'http://localhost:4013/'; process.env.GROQ_BATCH_PAUSE_MS = '0';
    await pool.query(`INSERT INTO rjab_misses(text, lang) SELECT 'mot inconnu ' || g, 'fr' FROM generate_series(1, 8) g`);
    await a('/admin/groq/learn-batch', { method: 'POST' });
    for (let i = 0; i < 50 && (await a('/admin/groq/stats')).data.job.running; i++) await new Promise((x) => setTimeout(x, 50));
    const s = (await a('/admin/groq/stats')).data;
    assert.equal(calls, 6, 'arrêt après 3 refus (modèle principal puis secours à chaque fois)');
    assert.deepEqual(models.slice(0, 2), ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'], 'secours si le modèle principal est refusé'); assert.equal(s.job.stopped, 'groq_error'); assert.equal(s.job.learned, 0);
    assert.equal(s.lastError.status, 404); assert.match(s.lastError.message, /model/);
    assert.equal(body.model, 'openai/gpt-oss-20b'); assert.equal(body.reasoning_effort, 'low'); assert.equal(body.include_reasoning, false);
  } finally {
    delete process.env.GROQ_API_KEY; delete process.env.GROQ_URL; delete process.env.GROQ_BATCH_PAUSE_MS;
    await pool.query(`DELETE FROM settings WHERE key LIKE 'groq_%'`); await pool.query('TRUNCATE rjab_misses'); await G.loadAiMemory(); fake.close();
  }
});

test('Rjab × Groq : derja tunisienne, pas marocaine', async () => {
  const G = await import('../src/rjab-groq.js');
  assert.equal(G.tounsify('Wakha, kayn bzaf dyal tomobilat daba, bghit wa7da 3afak. Fin ?', 'tn'),
    'Behi, famma barcha mta3 tomobilat tawa, n7eb wa7da 3aychek. Win ?');
  assert.equal(G.tounsify('واخا، كاين بزاف ديال الطوموبيلات دابا', 'ar'), 'باهي، فما برشا متاع الطوموبيلات توا');
  assert.equal(G.tounsify('Ma na9darech, ama t9der tchouf w y9der yjik. N9dar n3awnek, n9darsh.', 'tn'),
    'Manajamich, ama tajam tchouf w yajam yjik. Najam n3awnek, manajamich.', 'najem pas n9dar');
  assert.equal(G.tounsify('N9adar n3awnek, mais ma n9darsh n9oullek 3la hedha.', 'tn'), 'Najam n3awnek, mais manajamich njewbek 3ala hedha.');
  assert.equal(G.tounsify('Na9dir n3awnek, ama ma na9dirich.', 'tn'), 'Najam n3awnek, ama manajamich.');
  assert.equal(G.tounsify('ما نقدرش، تقدر', 'ar'), 'ما نجمش، تنجم');
  assert.equal(G.tounsify('Safi, ch7al 3lach ? Smahli, ila t7eb dyali.', 'tn'), 'Behi, 9adech 3lech ? Samahni, ken t7eb mte3i.', 'nouveaux mots marocains');
  assert.equal(G.tounsify('صافي، شحال ؟ ديالي', 'ar'), 'باهي، قداش ؟ متاعي');
  assert.equal(G.tounsify('Aji, ana hna. Shnou t7eb f had lmawdo3 ?', 'tn'), 'Aya, ena hne. Chniya t7eb f hedha lmawdo3 ?', 'aji, ana, shnou, had');
  assert.equal(G.tidy('Bechwaya, el 3jel mel chitan 😄'), null, 'jamais el 3jel mel chitan');
  assert.equal(G.tounsify('C\'est la fin, kayn', 'fr'), 'C\'est la fin, kayn', 'jamais en français');
  assert.equal(G.tounsify('يمكنك أن تقدر السعر', 'msa'), 'يمكنك أن تقدر السعر', 'jamais en arabe littéraire');
  const m = G.groqMessages('salam', 'tn', '');
  assert.match(m[0].content, /TUNISIEN/); assert.match(m[0].content, /VRAI tounsi/); assert.match(m[0].content, /LIEN HUMAIN/); assert.match(m[0].content, /ba7bou7 et rigolo.*mriguel/s); assert.ok(m.length > 2, 'exemples tunisiens'); assert.equal(m.at(-1).content, 'salam');
  assert.doesNotMatch(G.groqMessages('hello', 'en', '')[0].content, /TUNISIEN/);
  assert.match(G.groqMessages('hello', 'en', '')[0].content, /PERSONNALITÉ.*mitrabi.*dhmir.*rigolo.*maron.*rzin.*client est roi/s, 'personnalité dans toutes les langues');
  assert.match(G.groqMessages('hello', 'en', '')[0].content, /JAMAIS de grossièreté.*mère.*CLIENT DIFFICILE/s, 'zéro insulte, jamais la mère');
  assert.match(G.groqMessages('hello', 'en', '')[0].content, /TON NOM.*Ena Rjab eSamsar, samsar Swikna.*DHAMIR.*ne mens jamais.*t'excuses sincèrement.*RESTE DANS TON SUJET/s, 'nom, morale, sujet');
  assert.match(G.groqMessages('salam', 'tn', '')[0].content, /AVANT D'ENVOYER, RELIS/);
  assert.equal(G.groqMessages('3ayetli 3la 22 123 456 wela ali@gmail.com', 'tn', '').at(-1).content, '3ayetli 3la [numéro] wela [e-mail]', 'rien de privé chez Groq');
  assert.equal(G.privacy('karhba 2019 b 25000 DT'), 'karhba 2019 b 25000 DT');
  for (const bad of ['El couscous 3and ommek a7sen.', 'الكسكسي عند أمك أحسن', 'Demande à ta mère.']) assert.equal(G.tidy(bad), null, bad);
  assert.equal(G.tidy('Behi ya sahbi, a3mel alerte.'), 'Behi ya sahbi, a3mel alerte.');
});

test('👍 / 👎 sous les réponses de Rjab : anonyme, stats admin, candidates, réponse Groq oubliée si les 👎 l\'emportent', async () => {
  const G = await import('../src/rjab-groq.js');
  await pool.query('TRUNCATE rjab_ai_answers, rjab_votes');
  await pool.query(`INSERT INTO rjab_ai_answers(key, text, lang, reply) VALUES ('zorblak frimp', 'zorblak frimp', 'tn', 'Rani mafhemtekch 😅'), ('quixo blam', 'quixo blam', 'tn', 'Behi ya sahbi 😊')`);
  await G.loadAiMemory();
  const c = client();
  const v = (body) => c('/assistant/vote', { method: 'POST', body: { lang: 'tn', intent: 'none', source: 'memory', reply: 'x', ...body } });
  // Votes invalides refusés ; gros mots jamais gardés ; numéros masqués.
  assert.equal((await v({ text: 'zorblak frimp', vote: 0 })).status, 400);
  assert.equal((await v({ text: 'ya zebi', vote: 1 })).status, 400);
  assert.equal((await v({ text: 'appelle 22 123 456', reply: 'ok', source: 'rules', intent: 'search', vote: 1 })).status, 200);
  // 2 👎 sur une réponse Groq : Rjab arrête de la redire.
  assert.equal((await v({ text: 'zorblak frimp', vote: -1 })).data.forgotten, false);
  assert.equal((await v({ text: 'Zorblak, frimp !', vote: -1 })).data.forgotten, true);
  assert.equal((await pool.query(`SELECT enabled FROM rjab_ai_answers WHERE key='zorblak frimp'`)).rows[0].enabled, false);
  // 3 👍 et aucun 👎 : candidate, puis gardée pour de bon par l'admin (plus jamais oubliée).
  for (let i = 0; i < 3; i++) await v({ text: 'quixo blam', vote: 1 });
  const a = client();
  const ra = await a('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
  await a('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: ra.data.demoCode } });
  assert.equal((await c('/admin/rjab/votes')).status, 401);
  let s = (await a('/admin/rjab/votes')).data;
  assert.equal(s.week.up, 4); assert.equal(s.week.down, 2); assert.equal(s.week.rate, 67);
  assert.equal(s.downs.length, 2); assert.equal(s.candidates.length, 1); assert.equal(s.candidates[0].text, 'quixo blam');
  assert.ok((await pool.query(`SELECT text FROM rjab_votes WHERE source='rules'`)).rows[0].text.includes('[numéro]'), 'numéro masqué');
  await a(`/admin/rjab/ai/${s.candidates[0].id}/keep`, { method: 'POST' });
  for (let i = 0; i < 3; i++) await v({ text: 'quixo blam', vote: -1 });
  assert.equal((await pool.query(`SELECT enabled, source FROM rjab_ai_answers WHERE key='quixo blam'`)).rows[0].source, 'groq_live');
  assert.equal((await pool.query(`SELECT enabled FROM rjab_ai_answers WHERE key='quixo blam'`)).rows[0].enabled, true, 'gardée = jamais oubliée');
  await a(`/admin/rjab/votes/${s.downs[0].id}/seen`, { method: 'POST' });
  s = (await a('/admin/rjab/votes')).data;
  assert.equal(s.downs.length, 4); assert.equal(s.candidates.length, 0);
});

test('Rjab × Groq suit la conversation, répond dans la bonne langue, et Rjab dit ce dont il se souvient', async () => {
  const G = await import('../src/rjab-groq.js');
  // Les 2 derniers échanges partent chez Groq, avant la question.
  const m = G.groqMessages('Lkhas ?', 'tn', '', [], [['Winhom emoji ?', 'Tnajem t7ot emoji fi i3lanek 😄']]);
  assert.deepEqual(m.slice(-3).map((x) => x.role), ['user', 'assistant', 'user']);
  assert.equal(m.at(-3).content, 'Winhom emoji ?'); assert.equal(m.at(-1).content, 'Lkhas ?');
  assert.match(G.groqMessages('Tu te souviens ?', 'fr', '')[0].content, /UNIQUEMENT en français/);
  assert.match(G.groqMessages('x', 'tn', '')[0].content, /SUIS LA CONVERSATION/);
  // Arabizi dans une réponse attendue en français = jetée.
  assert.equal(G.looksArabizi('Ya sahbi, 3andna barcha 3ibara m3a Swikna: t9der tban'), true);
  assert.equal(G.looksArabizi('Bien sûr ya sahbi, je cherche une Golf 7 de 2019 pour toi.'), false);
  // Mémoire de conversation renvoyée par le navigateur.
  const c = client();
  let r = await c('/assistant', { method: 'POST', body: { text: 'n7eb karhba fi sfax', lang: 'fr' } });
  const last = JSON.parse(r.data.memo).last;
  assert.equal(last.length, 1); assert.equal(last[0][0], 'n7eb karhba fi sfax');
  r = await c('/assistant', { method: 'POST', body: { text: 'Tu te souviens de quoi ?', lang: 'fr', memo: r.data.memo } });
  assert.equal(r.data.intent, 'talk'); assert.match(r.data.reply, /Voitures|karhba/i); assert.match(r.data.reply, /30 minutes/);
  r = await c('/assistant', { method: 'POST', body: { text: 'Tu parle de quoi la ?', lang: 'fr', memo: r.data.memo } });
  assert.equal(r.data.intent, 'talk'); assert.match(r.data.reply, /clair|mal exprimé/);
  assert.equal(JSON.parse(r.data.memo).last.length, 2, '2 échanges au plus');
});

test('« el 3jel mel chitan » n\'est plus jamais dit par Rjab', async () => {
  const { variants } = await import('../src/rjab-replies.js');
  for (const l of ['fr', 'ar', 'msa', 'en', 'tn']) for (const v of variants('flavor', l)) assert.doesNotMatch(v, /chitan|شيطان/i, v);
});

test('admin : corriger une réponse de Rjab en direct, et les mots faux', async () => {
  const a = client(), v = client();
  const rc = await a('/auth/request-code', { method: 'POST', body: { email: 'admin@test.tn' } });
  await a('/auth/verify', { method: 'POST', body: { email: 'admin@test.tn', code: rc.data.demoCode } });
  assert.equal((await v('/admin/rjab/fix', { method: 'POST', body: { text: 'x', reply: 'y' } })).status, 401);
  // Même une phrase que les règles comprennent : la réponse de l'admin passe avant.
  const fix = await a('/admin/rjab/fix', { method: 'POST', body: { text: 'Aslema ya Rjab', lang: 'tn', reply: 'Aslema, marhba bik fi Swikna 😊', note: 'trop long' } });
  assert.equal(fix.status, 200);
  const r = await v('/assistant', { method: 'POST', body: { text: 'aslema ya rjab !', lang: 'fr', pref: 'tn' } });
  assert.equal(r.data.reply, 'Aslema, marhba bik fi Swikna 😊');
  const list = (await a('/admin/rjab/ai')).data.answers.find((x) => x.source === 'admin');
  assert.equal(list.note, 'trop long');
  // Bloquer sans remplacer : elle disparaît.
  await a('/admin/rjab/fix', { method: 'POST', body: { text: 'Aslema ya Rjab', lang: 'tn', reply: '', note: 'non' } });
  assert.notEqual((await v('/assistant', { method: 'POST', body: { text: 'aslema ya rjab', lang: 'fr', pref: 'tn' } })).data.reply, 'Aslema, marhba bik fi Swikna 😊');
  // Mot faux → bon mot, appliqué à toutes les réponses.
  assert.equal((await a('/admin/rjab/fixes', { method: 'POST', body: { bad: 'Swikna', good: 'Swiknaa' } })).status, 200);
  const r2 = await v('/assistant', { method: 'POST', body: { text: 'chnowa swikna ?', lang: 'fr', pref: 'tn' } });
  assert.doesNotMatch(r2.data.reply, /\bSwikna\b/);
  await a('/admin/rjab/fixes/swikna', { method: 'DELETE' });
  assert.equal((await a('/admin/rjab/fixes')).data.fixes.length, 0);
});
