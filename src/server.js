import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { fileURLToPath } from 'node:url';
import { migrate, q, many, pool } from './db.js';
import { loadUser, sameOrigin } from './auth.js';
import { api } from './api.js';
import { bookmarklet } from './bookmarklet.js';
import { extension } from './extension.js';
import { listingPage, robots, sitemap, categoryPage, ogImage, helpPage } from './seo.js';
import { initPush } from './push.js';
import { whatsappHook } from './whatsapp.js';

const app = express();
const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"], imgSrc: ["'self'", 'data:', 'blob:'], styleSrc: ["'self'", 'https://fonts.googleapis.com'], styleSrcAttr: ["'unsafe-inline'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'], scriptSrc: ["'self'"], connectSrc: ["'self'"],
      objectSrc: ["'none'"], frameAncestors: ["'none'"], upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
}));
// Le corps brut est gardé pour le webhook WhatsApp (vérification de la signature de Meta).
app.use(express.json({ limit: '100kb', verify: (req, _res, buf) => { if (req.originalUrl.startsWith('/webhooks/')) req.rawBody = buf; } }));
app.use(cookieParser());
app.get('/healthz', (_req, res) => res.send('ok'));
// Adresse principale : swikna.fr, www.swikna.com… renvoient vers CANONICAL_HOST (ex. swikna.com).
// L'adresse technique onrender.com reste accessible.
app.use((req, res, next) => {
  const main = process.env.CANONICAL_HOST;
  const host = (req.hostname || '').toLowerCase();
  if (main && host !== main && /(^|\.)swikna\.[a-z]+$/.test(host)) return res.redirect(301, `https://${main}${req.originalUrl}`);
  next();
});
app.use('/webhooks/whatsapp', whatsappHook);
// Bookmarklet : POST cross-origin depuis facebook.com, auth par jeton, corps
// pouvant atteindre 60 MB (photos base64). Monté AVANT /api et sa limite 100kb.
app.use('/bookmarklet', bookmarklet);
// Extension Chrome (02/01/2027) : reçoit des POST cross-origin de
// chrome-extension://..., auth par jeton dans le corps. Monté avant /api pour
// la même raison que le bookmarklet (sameOrigin + limite 100kb).
app.use('/extension', extension);
app.use('/api', sameOrigin, loadUser, api);
app.get('/robots.txt', robots);
app.get('/sitemap.xml', sitemap);
app.get('/annonce/:id', listingPage);
app.get('/aide', helpPage);
app.get('/annonces/:what', categoryPage);
app.get('/annonces/:what/:where', categoryPage);
app.get('/og/annonce/:id.jpg', ogImage);
app.use(express.static(PUBLIC, {
  setHeaders(res, path) {
    // sw.js et HTML : jamais en cache (mise à jour immédiate quand on déploie).
    if (path.endsWith('sw.js') || path.endsWith('.html')) return res.set('Cache-Control', 'no-cache');
    // Icônes, polices, images statiques : 1 an immuables (leur contenu ne change pas).
    if (/\/icons\//.test(path) || /\.(webp|png|jpg|jpeg|svg|ico|woff2?)$/.test(path)) return res.set('Cache-Control', 'public, max-age=31536000, immutable');
    // App JS/CSS/i18n/manifest : 1 heure. Le service worker gère la fraîcheur au déploiement.
    if (/\.(js|css|webmanifest)$/.test(path)) return res.set('Cache-Control', 'public, max-age=3600');
  },
}));
app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(PUBLIC + '/index.html'));
app.use((err, _req, res, _next) => {
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'file_too_big' });
  console.error(err);
  res.status(500).json({ error: 'server_error' });
});

// Ménage quotidien : codes expirés, sessions expirées, historique de personnalisation > 90 jours, photos orphelines.
async function cleanup() {
  await q(`DELETE FROM otp_codes WHERE expires_at < now() - interval '1 day'`);
  await q(`DELETE FROM sessions WHERE expires_at < now()`);
  await q(`DELETE FROM interest_events WHERE created_at < now() - interval '90 days'`);
  await q(`DELETE FROM message_reports WHERE status='done' AND done_at < now() - interval '90 days'`);
  // Visiteurs anonymes : on garde 30 jours (assez pour comparer semaine passée vs semaine en cours).
  await q(`DELETE FROM page_views WHERE created_at < now() - interval '30 days'`);
  const { dropPhotoFiles } = await import('./storage.js');
  await dropPhotoFiles(await many(`SELECT storage_key FROM photos WHERE listing_id IS NULL AND created_at < now() - interval '1 day'`));
  await q(`DELETE FROM photos WHERE listing_id IS NULL AND created_at < now() - interval '1 day'`);
  // Annonces supprimées depuis plus de 30 jours : effacées pour de bon, avec leurs photos et conversations.
  const old = `SELECT id FROM listings WHERE status='deleted' AND coalesce(deleted_at, created_at) < now() - interval '30 days'`;
  await dropPhotoFiles(await many(`SELECT storage_key FROM photos WHERE listing_id IN (${old})`));
  await q(`DELETE FROM listings WHERE id IN (${old})`);
}

await migrate();
{ const c = await many(`SELECT current_database() db, to_regclass('public.admin_log') IS NOT NULL adm, (SELECT count(*)::int FROM listings) n`); console.log(`Base à jour : ${c[0].db}, administration ${c[0].adm ? 'OK' : 'MANQUANTE'}, ${c[0].n} annonces`); }
if (process.env.NODE_ENV !== 'test') import('./seed-test-gifts.js').then((m) => m.seedTestGifts(pool)).catch((e) => console.error('seed-test-gifts', e.message));
await import('./rjab-learn.js').then((m) => m.loadLearned());
await import('./profanity.js').then((m) => m.loadBadWords());
await import('./rjab-groq.js').then((m) => m.loadAiMemory());
await import('./rjab-replies.js').then((m) => m.loadReplies());
import('./move-photos.js').then((m) => m.movePhotosToR2()).catch((e) => console.error('R2', e.message));
import('./backup.js').then((m) => m.startBackups());
// Bureau virtuel : cron nocturne 3h-6h (heure Tunis). Si Rjab a déjà beaucoup servi, la session saute.
import('./bureau.js').then((m) => m.startBureauCron()).catch((e) => console.error('bureau cron', e.message));
await import('./backfill.js').then((m) => m.backfillSubcategories()).catch((e) => console.error('backfill', e.message));
await initPush().catch((e) => console.error('Notifications désactivées', e.message));
setInterval(() => cleanup().catch(console.error), 6 * 3600e3).unref();
// Annonces de plus de 60 jours : rappel 5 jours avant, puis « expirée » (prolongeable). Toutes les heures.
if (process.env.NODE_ENV !== 'test') {
  const exp = () => import('./api.js').then((m) => m.expireListings()).catch((e) => console.error('expiration', e.message));
  setTimeout(exp, 60e3).unref(); setInterval(exp, 3600e3).unref();
}
// Render gratuit endort le site après 15 min sans visite : il s'appelle lui-même toutes les 14 min (RENDER_EXTERNAL_URL est fourni par Render).
// /healthz ne touche pas la base. KEEP_AWAKE=0 pour désactiver.
if (process.env.RENDER_EXTERNAL_URL && process.env.KEEP_AWAKE !== '0') {
  setInterval(() => fetch(process.env.RENDER_EXTERNAL_URL + '/healthz', { signal: AbortSignal.timeout(30e3) })
    .then((r) => { if (!r.ok) console.error('keep-awake', r.status); })
    .catch((e) => console.error('keep-awake', e.message)), 14 * 60e3).unref();
}
const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, () => console.log(`Swikna en ligne sur http://localhost:${port}`));
process.on('unhandledRejection', (e) => console.error('Erreur non gérée', e));
// Arrêt propre lors d'une mise à jour : on finit les requêtes en cours.
process.on('SIGTERM', () => server.close(() => pool.end().then(() => process.exit(0))));
export { app, server };
