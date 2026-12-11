// Photos et vidéos des appartements : redimensionnement, miniatures, vidéo de visite.
// Les photos des photographes (souvent 8–20 Mo) deviennent des WebP légers : 2400 px + miniature 720 px.
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { putFile, deleteFile } from "./storage";
import { imageKind, UploadError } from "./uploads";

export const ROOMS: Record<string, { fr: string; en: string }> = {
  salon: { fr: "Salon", en: "Living room" },
  chambre: { fr: "Chambre", en: "Bedroom" },
  cuisine: { fr: "Cuisine", en: "Kitchen" },
  sdb: { fr: "Salle de bain", en: "Bathroom" },
  bureau: { fr: "Bureau", en: "Office" },
  exterieur: { fr: "Extérieur", en: "Outside" },
  vue: { fr: "Vue", en: "View" },
  residence: { fr: "Résidence", en: "Building" },
  details: { fr: "Détails", en: "Details" },
};
export const roomLabel = (r: string | null | undefined, lang: "fr" | "en" = "fr") => (r && ROOMS[r] ? ROOMS[r][lang] : null);

const MAX_IMAGE_MB = 40;
const MAX_VIDEO_MB = 250;
const id = () => `${Date.now()}-${randomBytes(5).toString("hex")}`;

export type SavedPhoto = { url: string; thumbUrl: string; width: number; height: number };

/** Redimensionne, corrige l'orientation, convertit en WebP et enregistre photo + miniature. */
export async function savePhoto(buf: Buffer, sub: string): Promise<SavedPhoto> {
  if (buf.length > MAX_IMAGE_MB * 1024 * 1024) throw new UploadError(`Photo trop lourde (${MAX_IMAGE_MB} Mo maximum).`);
  if (!imageKind(buf) && !isHeic(buf)) throw new UploadError("Ce fichier n'est pas une photo JPG, PNG, WebP ou HEIC.");
  if (!/^[a-z0-9/_-]+$/.test(sub)) throw new UploadError("Dossier invalide.");
  let main: { data: Buffer; info: { width: number; height: number } }, thumb: Buffer, large: Buffer;
  try {
    const img = sharp(buf, { failOn: "none" }).rotate();
    main = await img.clone().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
    thumb = await img.clone().resize({ width: 720, height: 720, fit: "inside", withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
    large = await img.clone().resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  } catch {
    throw new UploadError("Cette photo n'a pas pu être lue. Exportez-la en JPG et réessayez.");
  }
  const name = id();
  await putFile(`${sub}/${name}.webp`, main.data, "image/webp");
  await putFile(`${sub}/${name}-m.webp`, thumb, "image/webp");
  await putFile(`${sub}/${name}-l.webp`, large, "image/webp");
  return { url: `/uploads/${sub}/${name}.webp`, thumbUrl: `/uploads/${sub}/${name}-m.webp`, width: main.info.width, height: main.info.height };
}

function isHeic(b: Buffer) {
  return b.length > 12 && b.toString("ascii", 4, 8) === "ftyp" && /^(heic|heix|hevc|mif1|msf1)/.test(b.toString("ascii", 8, 12));
}

/** Vidéo de visite : MP4/MOV (H.264) ou WebM, vérifiés sur leur contenu. */
export async function saveVideo(buf: Buffer, sub: string): Promise<string> {
  if (buf.length > MAX_VIDEO_MB * 1024 * 1024) throw new UploadError(`Vidéo trop lourde (${MAX_VIDEO_MB} Mo maximum). Exportez-la en 1080p.`);
  let ext: string | null = null;
  if (buf.length > 12 && buf.toString("ascii", 4, 8) === "ftyp") ext = /^qt/.test(buf.toString("ascii", 8, 10)) ? ".mov" : ".mp4";
  else if (buf.length > 4 && buf.readUInt32BE(0) === 0x1a45dfa3) ext = ".webm";
  if (!ext) throw new UploadError("Format vidéo non reconnu : envoyez un fichier MP4, MOV ou WebM.");
  const rel = `${sub}/${id()}${ext}`;
  await putFile(rel, buf, ext === ".webm" ? "video/webm" : ext === ".mov" ? "video/quicktime" : "video/mp4");
  return `/uploads/${rel}`;
}

/** Fichier privé (pièce d'identité…) : rangé sous private/, jamais servi par /uploads. */
export async function savePrivateImage(buf: Buffer, sub: string): Promise<string> {
  if (buf.length > 15 * 1024 * 1024) throw new UploadError("Fichier trop lourd (15 Mo maximum).");
  const pdf = buf.toString("ascii", 0, 5) === "%PDF-";
  if (!pdf && !imageKind(buf) && !isHeic(buf)) throw new UploadError("Envoyez une photo (JPG, PNG, HEIC) ou un PDF.");
  if (pdf) {
    const rel = `private/${sub}/${id()}.pdf`;
    await putFile(rel, buf, "application/pdf");
    return rel;
  }
  const data = await sharp(buf, { failOn: "none" }).rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()
    .catch(() => { throw new UploadError("Cette photo n'a pas pu être lue."); });
  const rel = `private/${sub}/${id()}.jpg`;
  await putFile(rel, data, "image/jpeg");
  return rel;
}

export async function removeUpload(url: string | null | undefined) {
  if (!url || !url.startsWith("/uploads/")) return;
  const rel = url.replace("/uploads/", "");
  if (rel.startsWith("demo/")) return; // photos de démonstration livrées avec le code
  await deleteFile(rel);
  if (/\.(webp|jpe?g|png)$/i.test(rel) && !/-(m|l)\.webp$/i.test(rel))
    await deleteFile(rel.replace(/\.(webp|jpe?g|png)$/i, "-l.webp")).catch(() => {}); // taille intermédiaire
}
