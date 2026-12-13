// Annonces publiées avant les sous-catégories : on devine la sous-catégorie et les caractéristiques
// à partir du titre et de la description (avec le même moteur que Rjab). Ne touche que les annonces sans sous-catégorie.
import { many, q } from './db.js';
import { norm } from './assistant.js';
import { extractAttrs } from './attrs-nlp.js';
import { SUBCATEGORIES, cleanAttrs, subOf } from './taxonomy.js';

const prep = (t) => ' ' + norm(t).replace(/[^\p{L}\p{N}+\s]/gu, ' ').replace(/\s+/g, ' ') + ' ';
export function guessAttrs(category, text, title = '') {
  // La sous-catégorie se lit d'abord dans le titre (« iPhone 13… câble fourni » reste un téléphone).
  const fromTitle = title ? extractAttrs(prep(title), category, SUBCATEGORIES).sub : null;
  const ex = extractAttrs(prep(text), category, SUBCATEGORIES, fromTitle ? fromTitle.split(',')[0] : null);
  const sub = ex.sub ? ex.sub.split(',')[0] : null;
  if (!sub) return { sub: null, attrs: {} };
  const raw = {};
  for (const [k, v] of Object.entries(ex.attrs)) {
    const base = k.replace(/_(min|max)$/, '');
    if (raw[base] == null) raw[base] = base === 'features' ? String(v).split(',') : v;
  }
  // Marque citée dans le titre (« Kia Picanto », « Laptop HP ») → champ Marque.
  const bf = subOf(category, sub)?.fields.find((f) => f.id === 'brand' && f.type === 'select');
  const t = ' ' + norm(text).replace(/[^\p{L}\p{N}\s]/gu, ' ') + ' ';
  const b = bf?.options.find((o) => o.id !== 'other' && t.includes(' ' + norm(o.fr) + ' '));
  if (b) raw.brand = b.id;
  else if (bf && /iphone|ipad|macbook/.test(t)) raw.brand = 'apple';
  return { sub, attrs: cleanAttrs(category, sub, raw) };
}

export async function backfillSubcategories() {
  const rows = await many(`SELECT id, category, title, description FROM listings WHERE subcategory IS NULL AND status<>'deleted' LIMIT 2000`);
  let n = 0;
  for (const r of rows) {
    const g = guessAttrs(r.category, r.title + ' ' + r.description, r.title);
    if (!g.sub) continue;
    await q('UPDATE listings SET subcategory=$2, attrs=$3 WHERE id=$1 AND subcategory IS NULL', [r.id, g.sub, JSON.stringify(g.attrs)]);
    n++;
  }
  if (n) console.log(`Sous-catégories ajoutées à ${n} annonce(s) existante(s).`);
}
