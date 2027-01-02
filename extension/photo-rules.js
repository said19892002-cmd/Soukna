// Règles photos pour les reprises Facebook (décisions PDG 02/01/2027).
//
// Appliquées côté extension AVANT d'envoyer les images au serveur : ça évite
// d'envoyer 30 MB de base64 pour des photos qui seront jetées de toute façon.
// Les mêmes règles sont re-vérifiées côté serveur (defense en profondeur).
//
// Règles :
//   1. Pas de doublon. aHash 8x8 perceptuel, distance de Hamming <= 8 = doublon.
//   2. Pas de photo noire. Luminance moyenne < 20 OU variance < 5 : jetée.
//   3. Pas de capture vidéo avec carte titre. Détection par ratio texte/image
//      approximatif (gros aplat uniforme en haut ou en bas) : jetée.
//   4. Jamais de mélange entre annonces. C'est l'appelant qui garantit qu'une
//      photo vient d'UN post précis (DOM parent unique) : pas dans ce fichier.
//   5. Max 6, min 1. Si moins de 2, le brouillon est marqué "à relire".
//   6. Taille raisonnable : redim 900 px large, JPEG 0.72, ~70-120 KB.
//
// Les règles retournent un verdict {ok, reason} pour que le popup puisse
// expliquer pourquoi une photo a été écartée (utile en debug pour le PDG).

export const MAX_PHOTOS = 6;
export const MIN_PHOTOS = 1;
export const RESIZE_WIDTH = 900;
export const JPEG_QUALITY = 0.72;
export const BLACK_MEAN = 20;
export const BLACK_VAR = 5;
export const HASH_SIZE = 8;     // 8x8 = 64 bits
export const DUP_DISTANCE = 8;  // bits différents tolérés

// aHash perceptuel : redim 8x8 en niveaux de gris, seuil = moyenne, 1 bit / pixel.
// Retourne un Uint8Array de 8 octets (64 bits).
export function perceptualHash(imageData) {
  const { data, width, height } = imageData;
  // On projette sur une grille 8x8 : moyenne des pixels dans chaque cellule.
  const cell = new Float32Array(HASH_SIZE * HASH_SIZE);
  const cellCount = new Int32Array(HASH_SIZE * HASH_SIZE);
  for (let y = 0; y < height; y++) {
    const cy = Math.min(HASH_SIZE - 1, Math.floor((y * HASH_SIZE) / height));
    for (let x = 0; x < width; x++) {
      const cx = Math.min(HASH_SIZE - 1, Math.floor((x * HASH_SIZE) / width));
      const i = (y * width + x) * 4;
      // Luminance pondérée (BT.601).
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      cell[cy * HASH_SIZE + cx] += lum;
      cellCount[cy * HASH_SIZE + cx]++;
    }
  }
  let sum = 0;
  for (let i = 0; i < cell.length; i++) { cell[i] /= cellCount[i] || 1; sum += cell[i]; }
  const mean = sum / cell.length;
  const out = new Uint8Array(HASH_SIZE);
  for (let i = 0; i < cell.length; i++) {
    if (cell[i] > mean) out[i >> 3] |= 1 << (i & 7);
  }
  return out;
}

export function hammingDistance(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let v = a[i] ^ b[i];
    v = v - ((v >> 1) & 0x55);
    v = (v & 0x33) + ((v >> 2) & 0x33);
    d += (((v + (v >> 4)) & 0x0f) * 0x01) & 0xff;
  }
  return d;
}

// Photo noire : luminance moyenne < BLACK_MEAN OU variance < BLACK_VAR.
// Une variance basse veut dire "image toute uniforme" (noire, blanche, ou
// carte vide), qu'on ne veut pas non plus.
export function blackVerdict(imageData) {
  const { data } = imageData;
  let sum = 0, sumSq = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sum += lum; sumSq += lum * lum; n++;
  }
  const mean = sum / n;
  const variance = sumSq / n - mean * mean;
  if (mean < BLACK_MEAN) return { ok: false, reason: 'noire' };
  if (variance < BLACK_VAR) return { ok: false, reason: 'uniforme' };
  return { ok: true, mean, variance };
}

// Capture vidéo avec carte titre : heuristique simple. On regarde les 12% du
// haut et du bas de l'image. Si la variance y est très basse (aplat uni) ET
// la moyenne est loin de celle du centre, c'est probablement un bandeau
// titre ou un sous-titre : à écarter. Ne prétend pas être parfait mais
// attrape les cas évidents (posters Reels YASS AUTO).
export function titleCardVerdict(imageData) {
  const { data, width, height } = imageData;
  const band = Math.max(8, Math.floor(height * 0.12));
  function stats(y0, y1) {
    let sum = 0, sumSq = 0, n = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        sum += lum; sumSq += lum * lum; n++;
      }
    }
    const mean = sum / n;
    return { mean, variance: sumSq / n - mean * mean };
  }
  const top = stats(0, band);
  const bot = stats(height - band, height);
  const mid = stats(Math.floor(height * 0.4), Math.floor(height * 0.6));
  const suspect = (s) => s.variance < 40 && Math.abs(s.mean - mid.mean) > 60;
  if (suspect(top) && suspect(bot)) return { ok: false, reason: 'bandeau titre' };
  if (suspect(top) && top.mean < 30) return { ok: false, reason: 'titre noir' };
  return { ok: true };
}

// Filtre complet : reçoit une liste de {blob, imageData} et renvoie la liste
// des photos à garder, ordonnée, au plus MAX_PHOTOS. Marque les doublons et
// les photos jetées avec leur raison.
export function filterPhotos(candidates) {
  const kept = [];
  const dropped = [];
  for (const cand of candidates) {
    if (kept.length >= MAX_PHOTOS) { dropped.push({ ...cand, reason: 'max atteint' }); continue; }
    const black = blackVerdict(cand.imageData);
    if (!black.ok) { dropped.push({ ...cand, reason: black.reason }); continue; }
    const title = titleCardVerdict(cand.imageData);
    if (!title.ok) { dropped.push({ ...cand, reason: title.reason }); continue; }
    const hash = perceptualHash(cand.imageData);
    let dup = false;
    for (const k of kept) {
      if (hammingDistance(hash, k.hash) <= DUP_DISTANCE) { dup = true; break; }
    }
    if (dup) { dropped.push({ ...cand, reason: 'doublon' }); continue; }
    kept.push({ ...cand, hash });
  }
  return { kept, dropped };
}

// Recadre/encode une ImageBitmap en data URL JPEG, 900 px large, 0.72.
// Fonctionne en service worker et en content script (OffscreenCanvas).
export async function resizeToDataURL(bitmap) {
  const ratio = bitmap.width > RESIZE_WIDTH ? RESIZE_WIDTH / bitmap.width : 1;
  const w = Math.round(bitmap.width * ratio);
  const h = Math.round(bitmap.height * ratio);
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, w, h);
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: JPEG_QUALITY });
  const buf = await blob.arrayBuffer();
  let s = ''; const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return 'data:image/jpeg;base64,' + btoa(s);
}
