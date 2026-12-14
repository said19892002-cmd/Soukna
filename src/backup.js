// Sauvegarde quotidienne de la base dans le même stockage que les photos (R2 / S3), gardée 14 jours.
// Format : un fichier JSON compressé par jour (toutes les tables, sans les octets des photos qui sont déjà sur le stockage).
// Lancée au démarrage puis toutes les heures : elle ne fait quelque chose que si la dernière a plus de 24 h.
import { gzipSync } from 'node:zlib';
import { q, one, many } from './db.js';
import { r2On, putObject, listObjects, delObject } from './storage.js';

// Photographie complète de la base (sans les octets des photos), réutilisée par restore.js.
export async function makeDump() {
  const tables = (await many(`SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`)).map((r) => r.tablename);
  const dump = { at: new Date().toISOString(), tables: {} };
  for (const t of tables) {
    const cols = (await many(`SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, [t]))
      .filter((c) => c.data_type !== 'bytea').map((c) => `"${c.column_name}"`);
    dump.tables[t] = await many(`SELECT ${cols.join(', ')} FROM "${t}"`);
  }
  return dump;
}

export async function backupIfDue() {
  if (!r2On()) return;
  const last = await one(`SELECT value FROM settings WHERE key='last_backup'`);
  if (last && Date.now() - Number(last.value) < 23 * 3600e3) return;
  const dump = await makeDump();
  const day = dump.at.slice(0, 10);
  await putObject(`backups/swikna-${day}.json.gz`, gzipSync(JSON.stringify(dump)), 'application/gzip');
  await q(`INSERT INTO settings(key, value) VALUES ('last_backup', $1) ON CONFLICT (key) DO UPDATE SET value=$1`, [String(Date.now())]);
  const old = (await listObjects('backups/')).filter((k) => k < `backups/swikna-${new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10)}`);
  for (const k of old) await delObject(k);
  console.log(`Sauvegarde faite : backups/swikna-${day}.json.gz`);
}
export function startBackups() {
  const run = () => backupIfDue().catch((e) => console.error('sauvegarde', e.message));
  setTimeout(run, 60e3); setInterval(run, 3600e3).unref();
}
