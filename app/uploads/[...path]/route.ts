import fs from "node:fs/promises";
import path from "node:path";

// Sert les photos envoyées depuis l'administration (dossier UPLOAD_DIR).
const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  const root = path.resolve(process.env.UPLOAD_DIR || "./uploads");
  const file = path.resolve(root, ...parts);
  if (!file.startsWith(root + path.sep)) return new Response("Introuvable", { status: 404 });
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) return new Response("Introuvable", { status: 404 });
  try {
    const data = await fs.readFile(file);
    return new Response(data, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=604800" } });
  } catch {
    return new Response("Introuvable", { status: 404 });
  }
}
