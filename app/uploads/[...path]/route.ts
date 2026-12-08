import path from "node:path";
import { getFile } from "@/lib/storage";

// Sert les photos : disque (UPLOAD_DIR) ou Supabase Storage, selon la configuration.
const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  if (parts.some((p) => p === ".." || p === "." || p.includes("\\") || p.includes("\0"))) return new Response("Introuvable", { status: 404 });
  const rel = parts.join("/");
  const type = TYPES[path.extname(rel).toLowerCase()];
  if (!type) return new Response("Introuvable", { status: 404 });
  const data = await getFile(rel);
  if (!data) return new Response("Introuvable", { status: 404 });
  return new Response(data as BodyInit, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=604800, immutable" } });
}
