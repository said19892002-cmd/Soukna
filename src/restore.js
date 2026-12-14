// Restauration d'une sauvegarde (backups/swikna-AAAA-MM-JJ.json.gz) dans une base VIDE.
// Usage : DATABASE_URL=postgres://… node src/restore.js chemin/vers/swikna-2026-12-14.json.gz
// 1) crée les tables (schema.sql), 2) recopie les lignes dans le bon ordre (parents avant enfants), 3) recale les compteurs d'id.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { migrate, q, one, many, pool } from './db.js';

export async function restoreDump(dump) {
  await migrate();
  const busy = await one(`SELECT (SELECT count(*) FROM users) + (SELECT count(*) FROM listings) n`);
  if (Number(busy.n) > 0) throw new Error('La base n\'est pas vide : restauration refusée (on n\'écrase jamais des données).');
  const deps = await many(`SELECT tc.table_name child, ccu.table_name parent FROM information_schema.table_constraints tc
    JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name=tc.constraint_name
    WHERE tc.constraint_type='FOREIGN KEY' AND tc.table_schema='public'`);
  const names = Object.keys(dump.tables), done = new Set(), order = [];
  while (order.length < names.length) {
    const next = names.find((t) => !done.has(t) && deps.filter((d) => d.child === t && d.parent !== t).every((d) => done.has(d.parent) || !names.includes(d.parent)));
    if (!next) throw new Error('Dépendances circulaires entre tables');
    done.add(next); order.push(next);
  }
  const counts = {};
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const t of order) {
      const rows = dump.tables[t];
      const cols = new Set((await client.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`, [t])).rows.map((r) => r.column_name));
      if (!cols.size) continue;
      await client.query(`DELETE FROM "${t}"`); // tables remplies par migrate() (réglages par défaut…)
      for (const r of rows) {
        const keys = Object.keys(r).filter((k) => cols.has(k));
        const vals = keys.map((k) => (r[k] !== null && typeof r[k] === 'object' && !(r[k] instanceof Date) ? JSON.stringify(r[k]) : r[k]));
        await client.query(`INSERT INTO "${t}" (${keys.map((k) => `"${k}"`).join(',')}) VALUES (${keys.map((_, i) => '$' + (i + 1)).join(',')})`, vals);
      }
      counts[t] = rows.length;
      if (cols.has('id')) await client.query(`SELECT setval(pg_get_serial_sequence('"${t}"','id'), GREATEST((SELECT max(id) FROM "${t}"), 1))`).catch(() => {});
    }
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  return counts;
}

if (process.argv[1]?.endsWith('restore.js')) {
  const file = process.argv[2];
  if (!file) { console.error('Usage : node src/restore.js sauvegarde.json.gz'); process.exit(1); }
  const dump = JSON.parse(gunzipSync(readFileSync(file)).toString());
  console.log(`Sauvegarde du ${dump.at}`);
  const counts = await restoreDump(dump);
  console.log('Restauré :', counts);
  await pool.end();
}
