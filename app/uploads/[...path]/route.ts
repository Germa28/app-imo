import path from "node:path";
import { getFile, statFile, readRange, putFile } from "@/lib/storage";

// Tailles intermédiaires créées à la demande (puis gardées) : -m 720 px, -l 1400 px.
const SIZES: Record<string, { w: number; q: number }> = { m: { w: 720, q: 76 }, l: { w: 1400, q: 80 } };
async function makeVariant(rel: string): Promise<Buffer | null> {
  const m = /^(.*)-(m|l)\.webp$/.exec(rel);
  if (!m) return null;
  for (const ext of [".webp", ".jpg", ".jpeg", ".png"]) {
    const src = await getFile(m[1] + ext);
    if (!src) continue;
    const sharp = (await import("sharp")).default;
    const { w, q } = SIZES[m[2]];
    const out = await sharp(src).rotate().resize({ width: w, height: w, fit: "inside", withoutEnlargement: true }).webp({ quality: q }).toBuffer();
    try { await putFile(rel, out, "image/webp"); } catch { /* lecture seule : on sert quand même */ }
    return out;
  }
  return null;
}

// Sert les photos et vidéos : disque (UPLOAD_DIR) ou Supabase Storage, selon la configuration.
// Les fichiers privés (pièces d'identité…) sont sous private/ et ne sont JAMAIS servis ici.
const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif",
  ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm",
};
const CACHE = "public, max-age=604800, immutable";
const CHUNK = 2 * 1024 * 1024;

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  if (parts[0] === "private" || parts.some((p) => p === ".." || p === "." || p.includes("\\") || p.includes("\0")))
    return new Response("Introuvable", { status: 404 });
  const rel = parts.join("/");
  const type = TYPES[path.extname(rel).toLowerCase()];
  if (!type) return new Response("Introuvable", { status: 404 });

  // vidéos : lecture par morceaux (indispensable pour iPhone et pour avancer dans la vidéo)
  if (type.startsWith("video/")) {
    const size = await statFile(rel);
    if (!size) return new Response("Introuvable", { status: 404 });
    const range = req.headers.get("range");
    const m = range && /bytes=(\d*)-(\d*)/.exec(range);
    if (!m) {
      const data = await readRange(rel, 0, Math.min(size, CHUNK) - 1);
      if (size <= CHUNK && data) return new Response(data as BodyInit, { headers: { "Content-Type": type, "Content-Length": String(size), "Accept-Ranges": "bytes", "Cache-Control": CACHE } });
    }
    let start = m && m[1] ? Number(m[1]) : 0;
    let end = m && m[2] ? Number(m[2]) : Math.min(start + CHUNK, size) - 1;
    if (m && !m[1] && m[2]) { start = Math.max(0, size - Number(m[2])); end = size - 1; }
    end = Math.min(end, size - 1, start + CHUNK - 1);
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const data = await readRange(rel, start, end);
    if (!data) return new Response("Introuvable", { status: 404 });
    return new Response(data as BodyInit, { status: 206, headers: {
      "Content-Type": type, "Content-Length": String(data.length), "Content-Range": `bytes ${start}-${start + data.length - 1}/${size}`,
      "Accept-Ranges": "bytes", "Cache-Control": CACHE } });
  }

  const data = (await getFile(rel)) ?? (type === "image/webp" ? await makeVariant(rel) : null);
  if (!data) return new Response("Introuvable", { status: 404 });
  return new Response(data as BodyInit, { headers: { "Content-Type": type, "Cache-Control": CACHE } });
}
