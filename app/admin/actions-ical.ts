"use server";
import { revalidatePath } from "next/cache";
import { one, query } from "@/lib/db";
import { requirePerm, log } from "@/lib/auth";
import { checkFeedUrl, syncFeed, IcalUrlError } from "@/lib/ical";

type State = { error?: string; ok?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function addFeedAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("availability.manage");
  const apartmentId = Number(fd.get("apartmentId"));
  const name = (str(fd, "name") === "Autre" ? str(fd, "other") : str(fd, "name")).slice(0, 60) || "Autre plateforme";
  const url = str(fd, "url");
  try { await checkFeedUrl(url); } catch (e) { return { error: e instanceof IcalUrlError ? e.message : "Adresse invalide." }; }
  const n = await one(`SELECT count(*)::int AS n FROM ical_feeds WHERE apartment_id = $1`, [apartmentId]);
  if (n!.n >= 6) return { error: "6 calendriers maximum par appartement." };
  const r = await one<{ id: number }>(`INSERT INTO ical_feeds (apartment_id, name, url) VALUES ($1,$2,$3)
    ON CONFLICT (apartment_id, url) DO NOTHING RETURNING id`, [apartmentId, name, url]);
  if (!r) return { error: "Ce calendrier est déjà ajouté." };
  await log(u.id, "calendrier externe ajouté", "apartment", apartmentId, name);
  revalidatePath(`/admin/appartements/${apartmentId}`);
  try {
    const s = await syncFeed(r.id);
    revalidatePath(`/admin/appartements/${apartmentId}`);
    return { ok: `Calendrier ajouté et synchronisé : ${s.added} séjour(s) importé(s)${s.conflicts ? `, ${s.conflicts} conflit(s) à vérifier` : ""}.` };
  } catch (e: any) {
    return { error: `Calendrier ajouté, mais la première synchronisation a échoué : ${e?.message ?? e}. Vérifiez l'adresse.` };
  }
}

export async function syncFeedAction(_p: State, fd: FormData): Promise<State> {
  await requirePerm("availability.manage");
  const id = Number(fd.get("id"));
  const f = await one(`SELECT apartment_id FROM ical_feeds WHERE id = $1`, [id]);
  if (!f) return { error: "Calendrier introuvable." };
  try {
    const s = await syncFeed(id);
    revalidatePath(`/admin/appartements/${f.apartment_id}`); revalidatePath("/admin/planning");
    return { ok: `Synchronisé : +${s.added} · modifiés ${s.updated} · libérés ${s.removed}${s.conflicts ? ` · ${s.conflicts} conflit(s)` : ""}.` };
  } catch (e: any) {
    revalidatePath(`/admin/appartements/${f.apartment_id}`);
    return { error: `Échec : ${e?.message ?? e}` };
  }
}

export async function deleteFeedAction(fd: FormData) {
  const u = await requirePerm("availability.manage");
  const id = Number(fd.get("id"));
  // supprime aussi les dates bloquées venant de ce calendrier (ON DELETE CASCADE)
  const f = await one(`DELETE FROM ical_feeds WHERE id = $1 RETURNING apartment_id, name`, [id]);
  if (f) { await log(u.id, "calendrier externe retiré", "apartment", f.apartment_id, f.name); revalidatePath(`/admin/appartements/${f.apartment_id}`); }
}

export async function resolveConflictAction(fd: FormData) {
  await requirePerm("availability.manage");
  await query(`UPDATE ical_conflicts SET resolved = true WHERE id = $1`, [Number(fd.get("id"))]);
  revalidatePath("/admin/planning");
}

/** Nouvelle adresse d'export (l'ancienne cesse de fonctionner : à recoller dans chaque plateforme). */
export async function rotateIcalTokenAction(fd: FormData) {
  const u = await requirePerm("apartments.manage");
  const id = Number(fd.get("apartmentId"));
  await query(`UPDATE apartments SET ical_token = replace(gen_random_uuid()::text, '-', '') WHERE id = $1`, [id]);
  await log(u.id, "lien de calendrier renouvelé", "apartment", id);
  revalidatePath(`/admin/appartements/${id}`);
}
