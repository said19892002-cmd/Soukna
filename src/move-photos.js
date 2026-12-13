// Au démarrage, si R2 est configuré : déplace petit à petit les photos encore stockées dans la base vers R2.
// Une photo n'est effacée de la base qu'après avoir été bien envoyée sur R2.
import { q, many } from './db.js';
import { r2On, putPhoto } from './storage.js';
import crypto from 'node:crypto';

export async function movePhotosToR2() {
  if (!r2On()) return;
  let moved = 0;
  for (;;) {
    const rows = await many(`SELECT id, full_data, thumb_data FROM photos WHERE storage_key IS NULL AND full_data IS NOT NULL ORDER BY id LIMIT 20`);
    if (!rows.length) break;
    for (const r of rows) {
      const key = `p/${crypto.randomUUID()}`;
      await putPhoto(key + '/full.webp', r.full_data);
      await putPhoto(key + '/thumb.webp', r.thumb_data || r.full_data);
      await q(`UPDATE photos SET storage_key=$1, full_data=NULL, thumb_data=NULL WHERE id=$2`, [key, r.id]);
      moved++;
    }
  }
  if (moved) console.log(`Photos déplacées vers R2 : ${moved}`);
}
