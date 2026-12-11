"use server";
import { revalidatePath } from "next/cache";
import { query, one } from "@/lib/db";
import { requirePerm, log } from "@/lib/auth";
import { SERVICE_ICONS } from "@/lib/services";

type State = { error?: string; ok?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const int = (fd: FormData, k: string) => { const v = str(fd, k).replace(/\s/g, ""); return v === "" ? null : Math.round(Number(v)); };
const done = () => { revalidatePath("/admin/services"); revalidatePath("/", "layout"); };

export async function saveServiceAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("services.manage");
  const id = int(fd, "id");
  const name = str(fd, "name").slice(0, 80);
  const price = int(fd, "price");
  const unit = str(fd, "unit");
  if (!name) return { error: "Indiquez le nom du service." };
  if (price === null || price < 0 || price > 5_000_000) return { error: "Indiquez un prix valide." };
  if (!["SEJOUR", "NUIT", "PERSONNE", "UNITE"].includes(unit)) return { error: "Unité inconnue." };
  const icon = (SERVICE_ICONS as readonly string[]).includes(str(fd, "icon")) ? str(fd, "icon") : "sparkles";
  const maxQty = Math.max(1, Math.min(30, int(fd, "max_qty") ?? 1));
  const notice = Math.max(0, Math.min(720, int(fd, "notice_hours") ?? 24));
  const vals = [name, str(fd, "name_en").slice(0, 80) || null, str(fd, "description").slice(0, 240) || null, str(fd, "description_en").slice(0, 240) || null,
    icon, price, unit, unit === "UNITE" ? maxQty : 1, notice, fd.get("bookable") === "on", fd.get("during_stay") === "on", fd.get("active") === "on"];
  if (id) {
    await query(`UPDATE services SET name=$2, name_en=$3, description=$4, description_en=$5, icon=$6, price=$7, unit=$8, max_qty=$9, notice_hours=$10,
      bookable=$11, during_stay=$12, active=$13 WHERE id=$1`, [id, ...vals]);
    await log(u.id, "service modifié", "service", id, name);
  } else {
    const r = await one(`INSERT INTO services (name, name_en, description, description_en, icon, price, unit, max_qty, notice_hours, bookable, during_stay, active, sort_order)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, (SELECT COALESCE(MAX(sort_order),0)+1 FROM services)) RETURNING id`, vals);
    await log(u.id, "service ajouté", "service", r.id, name);
  }
  done();
  return { ok: id ? "Service enregistré." : "Service ajouté." };
}

export async function deleteServiceAction(fd: FormData) {
  const u = await requirePerm("services.manage");
  const id = int(fd, "id")!;
  // déjà vendu : on le retire de la vente au lieu de l'effacer (l'historique des réservations reste juste)
  const used = await one(`SELECT 1 FROM booking_services WHERE service_id = $1 LIMIT 1`, [id]);
  if (used) await query(`UPDATE services SET active = false WHERE id = $1`, [id]);
  else await query(`DELETE FROM services WHERE id = $1`, [id]);
  await log(u.id, used ? "service retiré de la vente" : "service supprimé", "service", id);
  done();
}

export async function markServiceDoneAction(fd: FormData) {
  const u = await requirePerm("bookings.manage");
  const id = int(fd, "id")!;
  await query(`UPDATE booking_services SET done = NOT done WHERE id = $1`, [id]);
  await log(u.id, "service livré", "booking_service", id);
  revalidatePath("/admin", "layout");
}
