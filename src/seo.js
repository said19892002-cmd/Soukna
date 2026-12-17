// Pages lisibles par Google et aperçus de liens (WhatsApp, Facebook) pour chaque annonce.
import { readFileSync } from 'node:fs';
import { one, many } from './db.js';
import { CATEGORIES, GOVERNORATES } from './catalog.js';
import { SUBCATEGORIES } from './taxonomy.js';
import { searchListings } from './api.js';
import sharp from 'sharp';
import { helpList } from './help.js';

const TEMPLATE = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const base = (req) => process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
const price = (p) => (p == null ? 'Prix à débattre' : `${Number(p).toLocaleString('fr-FR').replace(/\s/g, ' ')} DT`);

function page({ title, description, image, url, jsonld, body }) {
  const head = `<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Swikna">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image">` : ''}
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}`;
  return TEMPLATE
    .replace(/<title>[\s\S]*?<meta name="description"[^>]*>/, head)
    .replace('<div id="app"></div>', `<div id="app"><noscript>${body}</noscript></div>`);
}

export async function listingPage(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id)) return next();
    const l = await one(`SELECT l.*, (SELECT p.id FROM photos p WHERE p.listing_id=l.id ORDER BY p.position LIMIT 1) AS photo
      FROM listings l WHERE l.id=$1 AND l.status IN ('active','sold')`, [id]);
    if (!l) return next();
    const gov = GOVERNORATES.find((g) => g.id === l.governorate)?.fr || '';
    const cat = CATEGORIES.find((c) => c.id === l.category)?.fr || '';
    const url = `${base(req)}/annonce/${l.id}`;
    const title = `${l.title} – ${price(l.price)} – ${l.city ? l.city + ', ' : ''}${gov} | Swikna`;
    const description = `${cat} à ${l.city || gov}. ${l.description}`.slice(0, 180);
    const image = l.photo ? `${base(req)}/og/annonce/${l.id}.jpg` : null;
    const jsonld = {
      '@context': 'https://schema.org', '@type': 'Product', name: l.title, description: l.description.slice(0, 500), image: image ? [image] : undefined,
      offers: { '@type': 'Offer', priceCurrency: 'TND', price: l.price ?? undefined, availability: l.status === 'sold' ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock', url },
    };
    const body = `<h1>${esc(l.title)}</h1><p>${esc(price(l.price))} · ${esc(l.city)} ${esc(gov)} · ${esc(cat)}</p><p>${esc(l.description)}</p>`;
    res.set('Cache-Control', 'no-cache').send(page({ title, description, image, url, jsonld, body }));
  } catch (e) { next(e); }
}

export function robots(req, res) {
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /messages\nDisallow: /c/\nDisallow: /me\nDisallow: /admin\nSitemap: ${base(req)}/sitemap.xml\n`);
}

export async function sitemap(req, res, next) {
  try {
    const rows = await many(`SELECT id, bumped_at FROM listings WHERE status='active' ORDER BY bumped_at DESC LIMIT 45000`);
    const b = base(req);
    const combos = await many(`SELECT category, subcategory, governorate, count(*)::int n FROM listings WHERE status='active' GROUP BY GROUPING SETS ((category), (category, governorate), (category, subcategory), (category, subcategory, governorate))`);
    const urls = [`<url><loc>${b}/</loc><changefreq>hourly</changefreq></url>`, `<url><loc>${b}/aide</loc><changefreq>monthly</changefreq></url>`,
      ...combos.map((c) => seoPath(c.category, c.subcategory, c.governorate)).filter(Boolean).map((u) => `<url><loc>${b}${u}</loc><changefreq>daily</changefreq></url>`),
      ...rows.map((r) => `<url><loc>${b}/annonce/${r.id}</loc><lastmod>${new Date(r.bumped_at).toISOString().slice(0, 10)}</lastmod></url>`)];
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
  } catch (e) { next(e); }
}

// ---------- Pages Google « Voitures à Sfax », « Appartements à Sousse »… ----------
export const slug = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const SLUGS = new Map();
for (const c of CATEGORIES) SLUGS.set(slug(c.fr), { category: c.id, label: c.fr });
for (const [cat, subs] of Object.entries(SUBCATEGORIES)) for (const x of subs) SLUGS.set(slug(x.fr), { category: cat, sub: x.id, label: x.fr });
const GOV_SLUGS = new Map(GOVERNORATES.map((g) => [slug(g.fr), g]));
export function seoPath(category, sub, gov) {
  const c = CATEGORIES.find((x) => x.id === category); if (!c) return null;
  const x = sub ? SUBCATEGORIES[category]?.find((y) => y.id === sub) : null;
  if (sub && !x) return null;
  const g = gov ? GOVERNORATES.find((y) => y.id === gov) : null;
  if (gov && !g) return null;
  return `/annonces/${slug(x ? x.fr : c.fr)}${g ? '/' + slug(g.fr) : ''}`;
}
export async function categoryPage(req, res, next) {
  try {
    const hit = SLUGS.get(req.params.what);
    const g = req.params.where ? GOV_SLUGS.get(req.params.where) : null;
    if (!hit || (req.params.where && !g)) return next();
    const rows = await searchListings({ category: hit.category, sub: hit.sub || '', governorate: g?.id || '' }, null);
    const where = g ? ` à ${g.fr}` : ' en Tunisie';
    const title = `${hit.label}${where} : ${rows.length ? rows.length + ' annonce' + (rows.length > 1 ? 's' : '') : 'annonces'} entre particuliers | Swikna`;
    const description = `${hit.label}${where} : achète et vends entre particuliers sur Swikna. Annonces vérifiées, messagerie sécurisée, numéro masqué. Gratuit.`;
    const url = `${base(req)}${seoPath(hit.category, hit.sub, g?.id)}`;
    const others = GOVERNORATES.filter((x) => x.id !== g?.id).map((x) => `<a href="${esc(seoPath(hit.category, hit.sub, x.id))}">${esc(hit.label)} à ${esc(x.fr)}</a>`).join(' · ');
    const body = `<h1>${esc(hit.label)}${esc(where)}</h1><ul>${rows.slice(0, 40).map((l) => `<li><a href="/annonce/${l.id}">${esc(l.title)}</a> – ${esc(price(l.price))}</li>`).join('')}</ul><p>${others}</p>`;
    const jsonld = { '@context': 'https://schema.org', '@type': 'ItemList', name: `${hit.label}${where}`, itemListElement: rows.slice(0, 20).map((l, i) => ({ '@type': 'ListItem', position: i + 1, url: `${base(req)}/annonce/${l.id}` })) };
    res.set('Cache-Control', 'no-cache').send(page({ title, description, url, jsonld, body }));
  } catch (e) { next(e); }
}

// ---------- Image d'aperçu WhatsApp / Facebook : photo + prix + logo Swikna ----------
const xml = (t) => String(t).replace(/[&<>"']/g, (c) => ESC[c]);
export async function ogImage(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id)) return next();
    const l = await one(`SELECT l.title, l.price, l.city, l.governorate, p.full_data, p.storage_key FROM listings l
      JOIN photos p ON p.listing_id=l.id AND p.position=0 WHERE l.id=$1 AND l.status IN ('active','sold')`, [id]);
    if (!l) return next();
    let img = l.full_data;
    if (!img && l.storage_key) img = await (await import('./storage.js')).getPhoto(l.storage_key + '/full.webp');
    if (!img) return next();
    const gov = GOVERNORATES.find((g) => g.id === l.governorate)?.fr || '';
    const title = l.title.length > 42 ? l.title.slice(0, 40) + '…' : l.title;
    const svg = `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0.45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.75"/></linearGradient></defs>
      <rect width="1200" height="630" fill="url(#g)"/>
      <rect x="40" y="36" rx="14" width="210" height="64" fill="#E30613"/><text x="145" y="80" font-family="DejaVu Sans, Arial, sans-serif" font-size="36" font-weight="700" fill="#fff" text-anchor="middle">Swikna</text>
      <text x="48" y="520" font-family="DejaVu Sans, Arial, sans-serif" font-size="46" font-weight="700" fill="#fff">${xml(title)}</text>
      <text x="48" y="580" font-family="DejaVu Sans, Arial, sans-serif" font-size="32" fill="#eee">${xml([l.city, gov].filter(Boolean).join(', '))}</text>
      <rect x="${1160 - (price(l.price).length * 28 + 56)}" y="30" rx="38" width="${price(l.price).length * 28 + 56}" height="76" fill="#fff"/>
      <text x="${1160 - 28}" y="82" font-family="DejaVu Sans, Arial, sans-serif" font-size="40" font-weight="700" fill="#111" text-anchor="end">${xml(price(l.price))}</text></svg>`;
    const out = await sharp(img).resize(1200, 630, { fit: 'cover' }).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 82 }).toBuffer();
    res.set('Cache-Control', 'public, max-age=3600').type('image/jpeg').send(out);
  } catch (e) { next(e); }
}

// Page d'aide /aide : questions fréquentes (FAQPage pour Google), la version interactive est affichée par l'appli.
export function helpPage(req, res) {
  const items = helpList('fr');
  const url = `${base(req)}/aide`;
  const jsonld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })) };
  const body = `<h1>Aide Swikna</h1>${items.map((x) => `<h2>${esc(x.q)}</h2><p>${esc(x.a)}</p>`).join('')}`;
  res.set('Cache-Control', 'no-cache').send(page({ title: 'Aide et questions fréquentes | Swikna', description: 'Comment publier, modifier, supprimer une annonce, éviter les arnaques, contacter un vendeur : toutes les réponses sur Swikna, le site d\'annonces tunisien gratuit.', url, jsonld, body }));
}
