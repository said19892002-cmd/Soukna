// Pages lisibles par Google et aperçus de liens (WhatsApp, Facebook) pour chaque annonce.
import { readFileSync } from 'node:fs';
import { one, many } from './db.js';
import { CATEGORIES, GOVERNORATES } from './catalog.js';

const TEMPLATE = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const base = (req) => process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
const price = (p) => (p == null ? 'Prix à débattre' : `${Number(p).toLocaleString('fr-FR').replace(/\s/g, ' ')} DT`);

function page({ title, description, image, url, jsonld, body }) {
  const head = `<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Soukna">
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
    const title = `${l.title} – ${price(l.price)} – ${l.city ? l.city + ', ' : ''}${gov} | Soukna`;
    const description = `${cat} à ${l.city || gov}. ${l.description}`.slice(0, 180);
    const image = l.photo ? `${base(req)}/api/photos/${l.photo}/og` : null;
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
    const urls = [`<url><loc>${b}/</loc><changefreq>hourly</changefreq></url>`,
      ...rows.map((r) => `<url><loc>${b}/annonce/${r.id}</loc><lastmod>${new Date(r.bumped_at).toISOString().slice(0, 10)}</lastmod></url>`)];
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
  } catch (e) { next(e); }
}
