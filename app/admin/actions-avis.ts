"use server";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requirePerm, log } from "@/lib/auth";

type State = { error?: string; ok?: string } | undefined;

export async function replyReviewAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("reviews.manage");
  const id = Number(fd.get("id"));
  const reply = String(fd.get("reply") ?? "").trim().slice(0, 1000) || null;
  await query(`UPDATE reviews SET reply = $2 WHERE id = $1`, [id, reply]);
  await log(u.id, reply ? "réponse à un avis" : "réponse à un avis retirée", "review", id);
  revalidatePath("/admin/avis"); revalidatePath("/", "layout");
  return { ok: reply ? "Réponse publiée." : "Réponse retirée." };
}

export async function hideReviewAction(fd: FormData) {
  const u = await requirePerm("reviews.manage");
  const id = Number(fd.get("id"));
  const r = await query(`UPDATE reviews SET hidden = NOT hidden WHERE id = $1 RETURNING hidden`, [id]);
  await log(u.id, r[0]?.hidden ? "avis masqué" : "avis republié", "review", id);
  revalidatePath("/admin/avis"); revalidatePath("/", "layout");
}
