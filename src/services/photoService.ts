// Extrait la date de prise de vue et les coordonnées GPS depuis les
// métadonnées EXIF d'une photo, quand elles existent (core.txt : "Les
// données EXIF servent uniquement à pré-remplir les champs. Toutes
// les informations restent modifiables.").
export interface PhotoMetadata {
  date?: string; // ISO
  latitude?: number;
  longitude?: number;
}

export async function extractPhotoMetadata(file: File): Promise<PhotoMetadata> {
  try {
    const exifr = await import('exifr');
    // Important : ne pas combiner "pick" avec "gps" — latitude/longitude
    // sont des propriétés calculées par exifr (pas des tags EXIF bruts),
    // et "pick" les filtrait avant qu'elles ne soient calculées.
    const tags = await exifr.parse(file, { gps: true });
    if (!tags) return {};
    const rawDate: Date | undefined = tags.DateTimeOriginal || tags.CreateDate;
    return {
      date: rawDate instanceof Date && !isNaN(rawDate.getTime()) ? rawDate.toISOString() : undefined,
      latitude: typeof tags.latitude === 'number' ? tags.latitude : undefined,
      longitude: typeof tags.longitude === 'number' ? tags.longitude : undefined,
    };
  } catch {
    // Pas de métadonnées, ou format non lisible (ex: capture d'écran) : silencieux.
    return {};
  }
}

// Convertit des coordonnées GPS en nom de ville via OpenStreetMap
// (Nominatim, gratuit, sans clé). Best-effort : renvoie undefined en
// cas d'échec plutôt que de bloquer la création de l'instant.
export async function reverseGeocodeCity(latitude: number, longitude: number): Promise<string | undefined> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10&addressdetails=1&accept-language=fr`
    );
    if (!res.ok) return undefined;
    const data = await res.json();
    const addr = data?.address || {};
    return addr.city || addr.town || addr.village || addr.municipality || addr.county || undefined;
  } catch {
    return undefined;
  }
}

// Compresse une photo côté client avant envoi : largeur max ~1920px,
// format WebP, qualité 80-85 %. ⚠️ Le bucket Supabase "photo_moment"
// doit autoriser le type MIME "image/webp" (Storage → bucket → Edit →
// Allowed MIME types), sinon l'upload échouera.
//
// Effet de bord volontaire : passer par un <canvas> pour redessiner
// l'image supprime TOUTES les métadonnées EXIF (le Canvas API ne les
// préserve jamais). La photo envoyée à Supabase ne contient donc plus
// ni GPS, ni date, ni aucune autre métadonnée d'origine — même si ces
// informations ont été lues juste avant (extractPhotoMetadata) pour
// préremplir la date et le lieu de l'instant.
const MAX_WIDTH = 1600;
const QUALITY = 0.8;

export async function compressPhoto(file: File): Promise<File> {
  // Les GIF/SVG ne se prêtent pas à cette compression, on les laisse tels quels.
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return file;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_WIDTH / bitmap.width);
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);

    let blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', QUALITY));
    // Safari (iPhone) ne sait pas produire de WebP : il renvoie alors un PNG
    // de plusieurs Mo, très long à envoyer. On repasse en JPEG dans ce cas.
    if (!blob || blob.type !== 'image/webp') {
      blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
    }
    if (!blob) return file;
    if (blob.size > file.size && file.type === 'image/jpeg') return file;

    const ext = blob.type === 'image/webp' ? '.webp' : '.jpg';
    const newName = file.name.replace(/\.[^.]+$/, '') + ext;
    return new File([blob], newName, { type: blob.type });
  } catch {
    // En cas d'échec (navigateur non compatible, etc.), on envoie l'original.
    return file;
  }
}
