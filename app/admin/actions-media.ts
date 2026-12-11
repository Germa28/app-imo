"use server";
// Photos et vidéos : légendes, pièces, ordre, vitrine, suppression.
import { revalidatePath } from "next/cache";
import { requirePerm, currentUser, can, log } from "@/lib/auth";
import { one, query, tx } from "@/lib/db";
import { removeUpload, ROOMS } from "@/lib/media";

async function guard() {
  const u = await currentUser();
  if (!u || !(can(u, "media.manage") || can(u, "apartments.manage"))) return requirePerm("media.manage");
  return u;
}
const done = () => revalidatePath("/", "layout");

export async function updatePhotoAction(id: number, patch: { room?: string | null; caption?: string | null; showcase?: boolean }) {
  await guard();
  if (patch.room !== undefined) await query(`UPDATE apartment_photos SET room = $2 WHERE id = $1`, [id, patch.room && ROOMS[patch.room] ? patch.room : null]);
  if (patch.caption !== undefined) await query(`UPDATE apartment_photos SET caption = $2 WHERE id = $1`, [id, (patch.caption ?? "").trim().slice(0, 120) || null]);
  if (patch.showcase !== undefined) await query(`UPDATE apartment_photos SET showcase = $2 WHERE id = $1`, [id, !!patch.showcase]);
  done();
  return { ok: true };
}

export async function deletePhotoAction(id: number) {
  const u = await guard();
  const p = await one(`DELETE FROM apartment_photos WHERE id = $1 RETURNING *`, [id]);
  if (p) {
    await removeUpload(p.url);
    await removeUpload(p.thumb_url);
    await log(u.id, "photo supprimée", "apartment", p.apartment_id);
  }
  done();
  return { ok: true };
}

/** Nouvel ordre complet des photos d'un appartement (la première = couverture). */
export async function reorderPhotosAction(apartmentId: number, ids: number[]) {
  await guard();
  await tx(async (c) => {
    for (let k = 0; k < ids.length; k++)
      await c.query(`UPDATE apartment_photos SET sort_order = $3 WHERE id = $1 AND apartment_id = $2`, [ids[k], apartmentId, k]);
  });
  done();
  return { ok: true };
}

export async function deleteVideoAction(apartmentId: number) {
  const u = await guard();
  const a = await one(`SELECT video_url, video_poster FROM apartments WHERE id = $1`, [apartmentId]);
  await query(`UPDATE apartments SET video_url = NULL, video_poster = NULL WHERE id = $1`, [apartmentId]);
  await removeUpload(a?.video_url);
  await removeUpload(a?.video_poster);
  await log(u.id, "vidéo supprimée", "apartment", apartmentId);
  done();
  return { ok: true };
}
