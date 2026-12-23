// 5 annonces TEST de dons, injectees automatiquement au boot si elles manquent.
// Idempotent : chaque annonce est inseree une seule fois (verifie par titre + user_id + is_gift).
// Photos : telechargees depuis Unsplash, redimensionnees via sharp, stockees en bytea.
import https from 'node:https';

const USER_ID = 11;
const WARN = '\u26A0\uFE0F ANNONCE TEST - Version b\u00EAta Swikna. Cette annonce est fictive, cr\u00E9\u00E9e pour la phase de test.\n\n';

const GIFTS = [
  { title: 'Chatons \u00E0 donner (2 mois) - TEST', cat: 'leisure', sub: 'animals',
    attrs: { type: 'cat', age: 'baby', sex: 'f', vaccinated: 'no' }, gov: 'ariana', city: 'Ennasr',
    desc: WARN + "N7ebbou nhadiw 3 qtatiss z5ar (9tatiss) n\u00E9 il y a 2 mois, en pleine forme, habitu\u00E9s \u00E0 la liti\u00E8re. Maman persane crois\u00E9e, bien portants. On cherche une famille qui s'en occupe bien, inchallah. Possible de venir les voir avant adoption. Rien \u00E0 payer, m3a el mahabba.",
    photo: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=1200&h=1500&fit=crop' },
  { title: 'Chiot crois\u00E9 3 mois \u00E0 donner - TEST', cat: 'leisure', sub: 'animals',
    attrs: { type: 'dog', age: 'baby', sex: 'm', vaccinated: 'no' }, gov: 'sousse', city: 'Hammam Sousse',
    desc: WARN + "Chiot m\u00E2le 3 mois, crois\u00E9 berger, b'lech pour une famille qui peut lui donner de l'espace et beaucoup d'affection. D\u00E9j\u00E0 sevr\u00E9, mange tout. Son fr\u00E8re a d\u00E9j\u00E0 trouv\u00E9 une famille. N'3ayet li barbi li 3andou dar b jardin.",
    photo: 'https://images.unsplash.com/photo-1583337130417-3346a1be7dee?w=1200&h=1500&fit=crop' },
  { title: 'Lot v\u00EAtements b\u00E9b\u00E9 0-3 mois - TEST', cat: 'fashion', sub: 'kids',
    attrs: { gender: 'unisex', size: '0-3 mois' }, gov: 'tunis', city: 'La Marsa',
    desc: WARN + "Mahabba : lot de bodies, pyjamas et petits habits b\u00E9b\u00E9 0-3 mois, mixte (jaune, blanc, vert). Tr\u00E8s peu port\u00E9s, lav\u00E9s et pli\u00E9s. Walad el3am kber, donc bilesh li taht 7ajtou. R\u00E9cup\u00E9ration sur place \u00E0 La Marsa.",
    photo: 'https://images.unsplash.com/photo-1522771930-78848d9293e8?w=1200&h=1500&fit=crop' },
  { title: 'Jouets en bois pour tout-petits - TEST', cat: 'leisure', sub: 'toys',
    attrs: { age: '0' }, gov: 'tunis', city: 'El Manar',
    desc: WARN + "Nhadi lot de jouets en bois pour moins de 3 ans : cubes, formes \u00E0 encastrer, petit xylophone. Propres et sans pi\u00E8ces manquantes, d\u00E9sinfect\u00E9s. Wlidi kber w ma 3adhach yel3ab bihom. Cadeau pour une maman qui en a besoin.",
    photo: 'https://images.unsplash.com/photo-1558877385-81a1c7e67d72?w=1200&h=1500&fit=crop' },
  { title: 'Peluches pour enfants \u00E0 donner - TEST', cat: 'leisure', sub: 'toys',
    attrs: { age: '0' }, gov: 'sfax', city: 'Sfax Ville',
    desc: WARN + "T'atih bel mahabba : sac de peluches en tr\u00E8s bon \u00E9tat (ours, lapins, petits personnages). Lav\u00E9es. Sghiri kber, chouf 7ad li 7ajtou. Ramassage \u00E0 Sfax ville.",
    photo: 'https://images.unsplash.com/photo-1515488764276-beab7607c1e6?w=1200&h=1500&fit=crop' },
];

const fetchImg = (url) => new Promise((resolve, reject) => {
  https.get(url, { headers: { 'User-Agent': 'swikna-seed' } }, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) return resolve(fetchImg(res.headers.location));
    if (res.statusCode !== 200) return reject(new Error('HTTP ' + res.statusCode + ' for ' + url));
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => resolve(Buffer.concat(chunks)));
    res.on('error', reject);
  }).on('error', reject);
});

export async function seedTestGifts(pool) {
  let inserted = 0, skipped = 0;
  const sharpMod = await import('sharp').then((m) => m.default).catch(() => null);
  if (!sharpMod) { console.error('seed-test-gifts: sharp indisponible, abandon'); return; }
  for (const g of GIFTS) {
    const existing = await pool.query('SELECT id FROM listings WHERE user_id=$1 AND title=$2 AND is_gift LIMIT 1', [USER_ID, g.title]);
    if (existing.rows.length) { skipped++; continue; }
    try {
      const img = await fetchImg(g.photo);
      const full = await sharpMod(img).resize(720, 900, { fit: 'cover' }).webp({ quality: 62 }).toBuffer();
      const thumb = await sharpMod(img).resize(360, 450, { fit: 'cover' }).webp({ quality: 55 }).toBuffer();
      const { rows: [{ id }] } = await pool.query(
        `INSERT INTO listings(user_id,title,description,price,category,subcategory,attrs,governorate,city,bumped_at,condition,negotiable,exchange,delivery,is_gift,show_phone)
         VALUES ($1,$2,$3,NULL,$4,$5,$6::jsonb,$7,$8,now(),'good',false,false,true,true,false) RETURNING id`,
        [USER_ID, g.title, g.desc, g.cat, g.sub, JSON.stringify(g.attrs), g.gov, g.city],
      );
      await pool.query(
        `INSERT INTO photos(listing_id,user_id,position,full_data,thumb_data) VALUES ($1,$2,0,$3,$4)`,
        [id, USER_ID, full, thumb],
      );
      inserted++;
      console.log('seed-test-gifts: insere', g.title);
    } catch (e) {
      console.error('seed-test-gifts:', g.title, '->', e.message);
    }
  }
  console.log(`seed-test-gifts: ${inserted} insere(s), ${skipped} deja presents`);
}
