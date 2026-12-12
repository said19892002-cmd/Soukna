import sharp from 'sharp';

// Compresse les photos en WebP et supprime toutes les métadonnées (dont la position GPS).
export async function processPhoto(buffer) {
  const base = sharp(buffer, { failOn: 'error', limitInputPixels: 50e6 }).rotate();
  const full = await base.clone().resize(1080, 1440, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  const thumb = await base.clone().resize(480, 640, { fit: 'cover' }).webp({ quality: 70 }).toBuffer();
  return { full, thumb };
}
