"use server";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requirePerm, log } from "@/lib/auth";
import { normalizeCode } from "@/lib/pricing-db";

type State = { error?: string; ok?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const int = (fd: FormData, k: string) => { const v = str(fd, k).replace(/\s/g, ""); return v === "" ? null : Math.round(Number(v)); };
const date = (fd: FormData, k: string) => { const v = str(fd, k); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };
const done = () => { revalidatePath("/admin/tarifs"); revalidatePath("/", "layout"); };

export async function saveRulesAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("pricing.manage");
  const w = int(fd, "weekend") ?? 0, d7 = int(fd, "week") ?? 0, d28 = int(fd, "month") ?? 0;
  if (w < -50 || w > 100) return { error: "Week-end : entre −50 % et +100 %." };
  if (d7 < 0 || d7 > 60 || d28 < 0 || d28 > 60) return { error: "Les remises vont de 0 à 60 %." };
  await query(`UPDATE company_settings SET weekend_pct = $1, week_discount_pct = $2, month_discount_pct = $3 WHERE id = 1`, [w, d7, d28]);
  await log(u.id, "règles de prix modifiées", "settings", 1, `week-end ${w} %, 7 nuits −${d7} %, 28 nuits −${d28} %`);
  done();
  return { ok: "Enregistré. Les nouveaux prix s'appliquent aux prochaines réservations." };
}

export async function addPeriodAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("pricing.manage");
  const name = str(fd, "name").slice(0, 60), start = date(fd, "start"), end = date(fd, "end");
  const pct = int(fd, "pct") ?? 0, apt = int(fd, "apartmentId");
  if (!name || !start || !end) return { error: "Indiquez le nom et les dates." };
  if (end <= start) return { error: "La date de fin doit être après le début." };
  if (pct === 0 || pct < -80 || pct > 300) return { error: "Indiquez une variation entre −80 % et +300 % (hors 0)." };
  // la date de fin saisie est le dernier jour inclus : on stocke le lendemain (fin non comprise)
  const endEx = new Date(Date.parse(end) + 86400000).toISOString().slice(0, 10);
  await query(`INSERT INTO price_rules (apartment_id, name, start_date, end_date, pct) VALUES ($1,$2,$3,$4,$5)`, [apt || null, name, start, endEx, pct]);
  await log(u.id, "période de prix ajoutée", "pricing", null, `${name} ${pct} %`);
  done();
  return { ok: "Période ajoutée." };
}

export async function deletePeriodAction(fd: FormData) {
  const u = await requirePerm("pricing.manage");
  await query(`DELETE FROM price_rules WHERE id = $1`, [Number(fd.get("id"))]);
  await log(u.id, "période de prix supprimée", "pricing", Number(fd.get("id")));
  done();
}

export async function addPromoAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("pricing.manage");
  const code = normalizeCode(str(fd, "code"));
  if (code.length < 3) return { error: "Le code doit faire au moins 3 caractères (lettres, chiffres, tiret)." };
  const kind = str(fd, "kind"), value = int(fd, "value") ?? 0;
  if (kind === "pct" && (value < 1 || value > 90)) return { error: "Le pourcentage va de 1 à 90 %." };
  if (kind === "amount" && value < 100) return { error: "Indiquez un montant en FCFA." };
  const from = date(fd, "from"), to = date(fd, "to");
  if (from && to && to < from) return { error: "La date de fin doit être après le début." };
  const stays = ["TOUS", "NUIT", "MOIS"].includes(str(fd, "stays")) ? str(fd, "stays") : "TOUS";
  try {
    await query(`INSERT INTO promo_codes (code, pct, amount, valid_from, valid_to, max_uses, min_nights, stays, note)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [code, kind === "pct" ? value : null, kind === "amount" ? value : null, from, to, int(fd, "max") || null, Math.max(1, int(fd, "minNights") ?? 1), stays, str(fd, "note").slice(0, 200) || null]);
  } catch (e: any) {
    if (e?.code === "23505") return { error: "Ce code existe déjà." };
    throw e;
  }
  await log(u.id, "code promo créé", "pricing", null, code);
  done();
  return { ok: `Code ${code} créé.` };
}

export async function togglePromoAction(fd: FormData) {
  const u = await requirePerm("pricing.manage");
  const r = await query(`UPDATE promo_codes SET active = NOT active WHERE id = $1 RETURNING code, active`, [Number(fd.get("id"))]);
  if (r[0]) await log(u.id, r[0].active ? "code promo réactivé" : "code promo désactivé", "pricing", null, r[0].code);
  done();
}
