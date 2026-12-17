// Données de démonstration : quelques vendeurs et annonces fictives pour tester l'app.
// Usage : npm run seed   (ne fait rien si des annonces existent déjà, sauf avec --force)
import sharp from 'sharp';
import { pool, one, q, migrate } from './db.js';

const DEMO = [
  ['iPhone 13 128 Go, comme neuf', 'phones', 'tunis', 'La Marsa', 1650, 'Acheté il y a un an, toujours sous coque. Batterie 89 %. Boîte et câble fournis.', ['#1E4FD8', '#0B0B0F']],
  ['Samsung Galaxy A54', 'phones', 'sfax', 'Sfax Ville', 890, 'Très bon état, double SIM, 256 Go.', ['#334155', '#0F172A']],
  ['Kia Picanto 2019, 62 000 km', 'vehicles', 'sousse', 'Sahloul', 32500, 'Première main, entretien chez le concessionnaire. Vignette payée.', ['#E70013', '#3B0006']],
  ['Moto Peugeot Kisbee 50cc', 'vehicles', 'ariana', 'Ennasr', 3200, 'Idéale pour la ville, papiers en règle.', ['#F59E0B', '#451A03']],
  ['Appartement S+2 à louer, Lac 2', 'realestate', 'tunis', 'Les Berges du Lac', 1400, 'Meublé, climatisé, parking. 3e étage avec ascenseur. Libre en janvier.', ['#0EA5E9', '#082F49']],
  ['Dar S+3 à vendre à Hammamet', 'realestate', 'nabeul', 'Hammamet Nord', 420000, 'Maison avec jardin à 800 m de la plage.', ['#22C55E', '#052E16']],
  ['Salon marocain 6 places', 'home', 'monastir', 'Monastir', 950, 'Tissu neuf, très peu servi.', ['#A855F7', '#2E1065']],
  ['Frigo Samsung No Frost 400 L', 'home', 'benarous', 'Mégrine', 1100, 'Fonctionne parfaitement, cause déménagement.', ['#64748B', '#0F172A']],
  ['Veste en cuir homme taille L', 'fashion', 'tunis', 'Centre-ville', 180, 'Cuir véritable, portée deux fois.', ['#92400E', '#1C0A00']],
  ['Cours particuliers de maths (bac)', 'jobs', 'sfax', 'Route de Tunis', 30, 'Professeur expérimenté, prix par séance d\'une heure.', ['#14B8A6', '#042F2E']],
  ['Vélo VTT Rockrider 27,5"', 'leisure', 'bizerte', 'Bizerte', 600, 'Freins à disque, révisé récemment.', ['#EF4444', '#1F2937']],
  ['PlayStation 5 + 2 manettes', 'phones', 'ariana', 'La Soukra', 1750, 'Version lecteur, avec FIFA et GTA.', ['#2563EB', '#020617']],
  ['Climatiseur 12000 BTU inverter', 'home', 'sousse', 'Khezama', 1300, 'Installé il y a 2 ans, garantie restante.', ['#06B6D4', '#083344']],
  ['Laptop HP i5 16 Go RAM', 'phones', 'kairouan', 'Kairouan', 1450, 'SSD 512 Go, idéal étudiant.', ['#6366F1', '#1E1B4B']],
];

const svg = (title, [a, b], n) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <rect width="1080" height="1440" fill="url(#g)"/>
  <circle cx="${300 + n * 200}" cy="520" r="260" fill="#fff" opacity=".12"/>
  <rect x="140" y="760" width="800" height="16" rx="8" fill="#fff" opacity=".25"/>
  <text x="540" y="640" font-family="sans-serif" font-size="64" font-weight="700" fill="#fff" text-anchor="middle">${title.split(',')[0].replace(/&/g, '&amp;').replace(/</g, '&lt;').slice(0, 26)}</text>
  <text x="540" y="860" font-family="sans-serif" font-size="36" fill="#fff" opacity=".7" text-anchor="middle">Photo de démonstration ${n + 1}</text></svg>`);

await migrate();
// Après « Repartir à zéro » dans l'admin, on ne recrée plus jamais la démo (sauf --force).
const off = await one(`SELECT 1 FROM settings WHERE key='demo_seed' AND value='off'`);
if (off && !process.argv.includes('--force')) { console.log('Démo désactivée (site en production), rien à faire.'); process.exit(0); }
const existing = await one('SELECT count(*)::int n FROM listings');
if (existing.n > 0 && !process.argv.includes('--force')) { console.log('Des annonces existent déjà, rien à faire.'); process.exit(0); }
const sellers = [];
for (const [i, name] of ['Amine', 'Salma', 'Yassine', 'Ines'].entries()) {
  sellers.push(await one(`INSERT INTO users(phone, display_name, governorate) VALUES ($1,$2,'tunis')
    ON CONFLICT (phone) DO UPDATE SET display_name=EXCLUDED.display_name RETURNING id`, ['+2162000000' + i, name]));
}
for (const [i, [title, cat, gov, city, price, desc, colors]] of DEMO.entries()) {
  const s = sellers[i % sellers.length];
  const cond = ['jobs', 'realestate'].includes(cat) ? null : ['likenew', 'good', 'new'][i % 3];
  const l = await one(`INSERT INTO listings(user_id,title,description,price,category,governorate,city,bumped_at,condition,negotiable,exchange,delivery)
    VALUES ($1,$2,$3,$4,$5,$6,$7, now() - ($8 || ' hours')::interval, $9, $10, $11, $12) RETURNING id`,
    [s.id, title, desc, price, cat, gov, city, String(i * 5), cond, i % 2 === 0, i % 4 === 1, ['phones', 'fashion', 'home'].includes(cat)]);
  for (let n = 0; n < 2; n++) {
    const img = sharp(svg(title, colors, n));
    const full = await img.clone().webp({ quality: 75 }).toBuffer();
    const thumb = await img.clone().resize(480, 640).webp({ quality: 70 }).toBuffer();
    await q('INSERT INTO photos(listing_id,user_id,position,full_data,thumb_data) VALUES ($1,$2,$3,$4,$5)', [l.id, s.id, n, full, thumb]);
  }
}
console.log(`${DEMO.length} annonces de démonstration créées.`);
await pool.end();
