import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";

/** Reconnaît une image d'après son contenu (et non son nom). */
export function imageKind(buf: Buffer): ".jpg" | ".png" | ".webp" | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ".jpg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ".png";
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return ".webp";
  return null;
}

export class UploadError extends Error {}

/** Enregistre une image dans UPLOAD_DIR/<sub>/ et renvoie son adresse publique. */
export async function saveImage(f: File, sub: string, maxMb = 10): Promise<string> {
  if (f.size > maxMb * 1024 * 1024) throw new UploadError(`« ${f.name} » dépasse ${maxMb} Mo.`);
  const buf = Buffer.from(await f.arrayBuffer());
  const ext = imageKind(buf);
  if (!ext) throw new UploadError(`« ${f.name} » n'est pas une image JPG, PNG ou WebP.`);
  if (!/^[a-z0-9/_-]+$/.test(sub)) throw new UploadError("Dossier invalide.");
  const dir = path.join(path.resolve(process.env.UPLOAD_DIR || "./uploads"), sub);
  await fs.mkdir(dir, { recursive: true });
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}${ext}`;
  await fs.writeFile(path.join(dir, name), buf, { mode: 0o644 });
  return `/uploads/${sub}/${name}`;
}
