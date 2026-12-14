// Stockage des fichiers envoyés (photos des appartements, photos de ménage).
// - Par défaut : sur le disque (UPLOAD_DIR), comme sur un VPS.
// - Si SUPABASE_URL et SUPABASE_SERVICE_KEY sont définis : dans Supabase Storage (bucket privé),
//   indispensable sur un hébergement mutualisé où le disque de l'application est remplacé à chaque déploiement.
// Les adresses publiques restent /uploads/<chemin> : l'application relaie le fichier.
import fs from "node:fs/promises";
import path from "node:path";

const BUCKET = process.env.SUPABASE_BUCKET || "photos";

export function remoteStorage(): boolean {
  return !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY);
}

function base() { return process.env.SUPABASE_URL!.replace(/\/$/, ""); }
function headers(extra: Record<string, string> = {}) {
  const k = process.env.SUPABASE_SERVICE_KEY!;
  return { Authorization: `Bearer ${k}`, apikey: k, ...extra };
}
const enc = (p: string) => p.split("/").map(encodeURIComponent).join("/");

function localRoot() { return path.resolve(process.env.UPLOAD_DIR || "./uploads"); }

function localPath(rel: string): string | null {
  const root = localRoot();
  const file = path.resolve(root, rel);
  return file.startsWith(root + path.sep) ? file : null;
}

async function ensureBucket() {
  await fetch(`${base()}/storage/v1/bucket`, {
    method: "POST", headers: headers({ "Content-Type": "application/json" }),
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }),
  }).catch(() => {});
}

/** Enregistre un fichier ; `rel` est le chemin sous /uploads (ex. apartments/3/123.jpg). */
export async function putFile(rel: string, data: Buffer, contentType: string): Promise<void> {
  if (!remoteStorage()) {
    const file = localPath(rel);
    if (!file) throw new Error("Chemin invalide.");
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, data, { mode: 0o644 });
    return;
  }
  const send = () => fetch(`${base()}/storage/v1/object/${BUCKET}/${enc(rel)}`, {
    method: "POST", headers: headers({ "Content-Type": contentType, "x-upsert": "true", "cache-control": "max-age=604800" }), body: new Uint8Array(data),
  });
  let res = await send();
  if (res.status === 404 || res.status === 400) { await ensureBucket(); res = await send(); }
  if (!res.ok) throw new Error(`Stockage des photos indisponible (${res.status}).`);
}

export async function deleteFile(rel: string): Promise<void> {
  if (!remoteStorage()) {
    const file = localPath(rel);
    if (file) await fs.rm(file, { force: true });
    return;
  }
  await fetch(`${base()}/storage/v1/object/${BUCKET}/${enc(rel)}`, { method: "DELETE", headers: headers() }).catch(() => {});
}

/** Lit un fichier : d'abord sur le disque (photos de démonstration livrées avec le code), puis dans Supabase. */
export async function getFile(rel: string): Promise<Uint8Array | null> {
  const file = localPath(rel);
  if (file) {
    try { return await fs.readFile(file); } catch { /* pas sur le disque */ }
  }
  // Photos de démonstration livrées avec le code (db/demo-media) : lues dans l'image Docker,
  // jamais masquées par le volume des fichiers envoyés.
  if (rel.startsWith("demo/vrai/") && !rel.includes("..")) {
    try { return await fs.readFile(path.resolve("db/demo-media", rel.slice(5))); } catch { /* absente */ }
  }
  if (!remoteStorage()) return null;
  const res = await fetch(`${base()}/storage/v1/object/${BUCKET}/${enc(rel)}`, { headers: headers() });
  if (!res.ok) return null;
  return new Uint8Array(await res.arrayBuffer());
}

/** Taille d'un fichier (pour les vidéos lues par morceaux). */
export async function statFile(rel: string): Promise<number | null> {
  const file = localPath(rel);
  if (file) {
    try { return (await fs.stat(file)).size; } catch { /* pas sur le disque */ }
  }
  if (!remoteStorage()) return null;
  const res = await fetch(`${base()}/storage/v1/object/${BUCKET}/${enc(rel)}`, { method: "HEAD", headers: headers() });
  if (!res.ok) return null;
  return Number(res.headers.get("content-length")) || null;
}

/** Lit un morceau de fichier [start, end] inclus. */
export async function readRange(rel: string, start: number, end: number): Promise<Uint8Array | null> {
  const file = localPath(rel);
  if (file) {
    try {
      const fh = await fs.open(file, "r");
      try {
        const buf = Buffer.alloc(end - start + 1);
        const { bytesRead } = await fh.read(buf, 0, buf.length, start);
        return buf.subarray(0, bytesRead);
      } finally { await fh.close(); }
    } catch { /* pas sur le disque */ }
  }
  if (!remoteStorage()) return null;
  const res = await fetch(`${base()}/storage/v1/object/${BUCKET}/${enc(rel)}`, { headers: headers({ Range: `bytes=${start}-${end}` }) });
  if (!res.ok) return null;
  return new Uint8Array(await res.arrayBuffer());
}
