// Envoi de photos / vidéos depuis l'administration, un fichier par requête (barre de progression côté navigateur).
import { revalidatePath } from "next/cache";
import { currentUser, can, log } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { savePhoto, saveVideo, removeUpload, ROOMS } from "@/lib/media";
import { UploadError } from "@/lib/uploads";

export const runtime = "nodejs";
export const maxDuration = 300;
const MAX_PHOTOS = 40;

function sameOrigin(req: Request) {
  const o = req.headers.get("origin");
  if (!o) return true;
  try { return new URL(o).host === req.headers.get("host"); } catch { return false; }
}

export async function POST(req: Request) {
  const u = await currentUser();
  if (!u || !(can(u, "media.manage") || can(u, "apartments.manage"))) return Response.json({ error: "Accès refusé." }, { status: 403 });
  if (!sameOrigin(req)) return Response.json({ error: "Origine refusée." }, { status: 403 });
  let fd: FormData;
  try { fd = await req.formData(); } catch { return Response.json({ error: "Envoi interrompu. Réessayez." }, { status: 400 }); }
  const op = String(fd.get("op") ?? "photo");
  const aptId = Number(fd.get("apartmentId"));
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return Response.json({ error: "Aucun fichier reçu." }, { status: 400 });
  const apt = await one<{ id: number; video_url: string | null; video_poster: string | null }>(`SELECT id, video_url, video_poster FROM apartments WHERE id = $1`, [aptId]);
  if (!apt) return Response.json({ error: "Appartement introuvable." }, { status: 404 });
  const buf = Buffer.from(await file.arrayBuffer());

  try {
    if (op === "photo") {
      const [{ n }] = await query<{ n: number }>(`SELECT count(*)::int AS n FROM apartment_photos WHERE apartment_id = $1`, [aptId]);
      if (n >= MAX_PHOTOS) return Response.json({ error: `${MAX_PHOTOS} photos maximum par appartement.` }, { status: 400 });
      const room = String(fd.get("room") ?? "");
      const p = await savePhoto(buf, `apartments/${aptId}`);
      const row = await one(`INSERT INTO apartment_photos (apartment_id, url, thumb_url, width, height, room, sort_order)
        VALUES ($1,$2,$3,$4,$5,$6, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM apartment_photos WHERE apartment_id = $1))
        RETURNING id, url, thumb_url, room, caption, showcase, sort_order`,
        [aptId, p.url, p.thumbUrl, p.width, p.height, ROOMS[room] ? room : null]);
      revalidatePath("/", "layout");
      return Response.json({ ok: true, photo: row });
    }
    if (op === "video") {
      const url = await saveVideo(buf, `apartments/${aptId}`);
      await query(`UPDATE apartments SET video_url = $2 WHERE id = $1`, [aptId, url]);
      await removeUpload(apt.video_url);
      await log(u.id, "vidéo de visite ajoutée", "apartment", aptId);
      revalidatePath("/", "layout");
      return Response.json({ ok: true, url });
    }
    if (op === "poster") {
      const p = await savePhoto(buf, `apartments/${aptId}`);
      await query(`UPDATE apartments SET video_poster = $2 WHERE id = $1`, [aptId, p.url]);
      await removeUpload(apt.video_poster);
      await removeUpload(p.thumbUrl);
      revalidatePath("/", "layout");
      return Response.json({ ok: true, url: p.url });
    }
  } catch (e) {
    if (e instanceof UploadError) return Response.json({ error: e.message }, { status: 400 });
    console.error("media upload", e);
    return Response.json({ error: "Erreur pendant l'enregistrement. Réessayez." }, { status: 500 });
  }
  return Response.json({ error: "Opération inconnue." }, { status: 400 });
}
