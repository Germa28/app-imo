"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, query, tx } from "@/lib/db";
import { requirePerm, requireOwner, log } from "@/lib/auth";
import { findConflicts, describeConflicts, lockApartment, isOverlapError } from "@/lib/availability";
import { createBooking, BookingError } from "@/lib/bookings";
import { encrypt, hasEncKey } from "@/lib/crypto";
import { todayISO, addDays } from "@/lib/dates";
import { onMaintenanceAssigned } from "@/lib/notify/events";
import { kickOutbox } from "@/lib/notify/kick";

type State = { error?: string; ok?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const int = (fd: FormData, k: string) => { const v = str(fd, k).replace(/\s/g, ""); return v === "" ? null : Math.round(Number(v)); };
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

// ---------- Blocage de dates ----------

export async function addBlockAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("availability.manage");
  const aptId = int(fd, "apartmentId");
  const start = str(fd, "start"), end = str(fd, "end");
  if (!aptId) return { error: "Choisissez l'appartement." };
  if (!isDate(start) || !isDate(end) || end <= start) return { error: "La date de fin doit être après la date de début." };
  const reason = ["TRAVAUX", "ENTRETIEN", "USAGE_PERSONNEL", "AUTRE"].includes(str(fd, "reason")) ? str(fd, "reason") : "AUTRE";
  try {
    const id = await tx(async (c) => {
      await lockApartment(c, aptId);
      const conflicts = await findConflicts(c, aptId, start, end);
      if (conflicts.length) throw new BookingError(`Impossible : ${describeConflicts(conflicts)}.`);
      const { rows: [r] } = await c.query(
        `INSERT INTO availability_blocks (apartment_id, start_date, end_date, reason, note, created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [aptId, start, end, reason, str(fd, "note").slice(0, 300) || null, u.id]);
      return r.id;
    });
    await log(u.id, "dates bloquées", "apartment", aptId, `${start} → ${end}`);
    void id;
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    if (isOverlapError(e)) return { error: "Ces dates sont déjà bloquées." };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: "Dates bloquées. Elles n'apparaissent plus comme libres sur le site." };
}

export async function deleteBlockAction(fd: FormData) {
  const u = await requirePerm("availability.manage");
  const id = int(fd, "blockId")!;
  const b = await one(`DELETE FROM availability_blocks WHERE id = $1 RETURNING apartment_id`, [id]);
  if (b) await log(u.id, "dates débloquées", "apartment", b.apartment_id);
  revalidatePath("/", "layout");
}

// ---------- Réservation saisie par l'équipe ----------

export async function staffBookingAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("bookings.manage");
  const mode = str(fd, "mode") === "mois" ? "mois" : "nuit";
  const paid = fd.get("paid") === "on";
  let id: number;
  try {
    const r = await createBooking({
      apartmentId: int(fd, "apartmentId") ?? 0,
      mode,
      startDate: str(fd, "start"),
      endDate: mode === "nuit" ? str(fd, "end") : undefined,
      months: mode === "mois" ? int(fd, "months") ?? 0 : undefined,
      guests: int(fd, "guests") ?? 1,
      fullName: str(fd, "fullName"),
      phone: str(fd, "phone"),
      email: str(fd, "email"),
      message: str(fd, "message"),
      source: str(fd, "source") || "agence",
      createdBy: u.id,
      staff: {
        unitPriceOverride: int(fd, "unitPrice"),
        allowPastStart: true,
        payment: paid ? { amount: int(fd, "paidAmount") ?? 0, method: str(fd, "paidMethod") || "Espèces", reference: str(fd, "paidRef") || null } : null,
      },
    });
    id = r.id;
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  await log(u.id, "réservation saisie", "booking", id, paid ? "avec paiement" : "en attente de paiement");
  kickOutbox();
  revalidatePath("/", "layout");
  redirect(`/admin/reservations/${id}?nouvelle=1`);
}


/** « 6.3654, 2.4183 » → [6.3654, 2.4183] ; vide → [null, null] ; invalide → "erreur". */
function parseGps(v: string): [number | null, number | null] | "erreur" {
  if (!v.trim()) return [null, null];
  const m = v.replace(/[()°]/g, "").match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (!m) return "erreur";
  const lat = Number(m[1]), lng = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return "erreur";
  return [Math.round(lat * 1e6) / 1e6, Math.round(lng * 1e6) / 1e6];
}

// ---------- Résidences et bâtiments ----------

export async function updatePropertyAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("apartments.manage");
  const id = int(fd, "id")!;
  if (!str(fd, "name")) return { error: "Le nom est obligatoire." };
  const gps = parseGps(str(fd, "gps"));
  if (gps === "erreur") return { error: "Position invalide. Format attendu : 6.3654, 2.4183" };
  await query(`UPDATE properties SET name=$2, type=$3, address=$4, city=$5, neighborhood=$6, description=$7, latitude=$8, longitude=$9 WHERE id=$1`,
    [id, str(fd, "name"), str(fd, "type") || "RESIDENCE", str(fd, "address") || null, str(fd, "city") || "Cotonou",
     str(fd, "neighborhood") || null, str(fd, "description") || null, gps[0], gps[1]]);
  await log(u.id, "résidence modifiée", "property", id);
  revalidatePath("/", "layout");
  return { ok: "Résidence enregistrée." };
}

export async function updateBuildingAction(fd: FormData) {
  await requirePerm("apartments.manage");
  if (!str(fd, "name")) return;
  await query(`UPDATE buildings SET name = $2, floors = $3 WHERE id = $1`, [int(fd, "id"), str(fd, "name"), int(fd, "floors")]);
  revalidatePath("/admin", "layout");
}

export async function archiveApartmentAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("apartments.manage");
  const id = int(fd, "id")!;
  const restore = fd.get("restore") === "1";
  if (!restore) {
    const future = await one(`SELECT count(*)::int AS n FROM bookings WHERE apartment_id = $1 AND end_date > $2 AND status IN ('CONFIRMEE','EN_ATTENTE_PAIEMENT')`, [id, todayISO()]);
    if (future!.n > 0) return { error: `Impossible d'archiver : ${future!.n} réservation(s) en cours ou à venir.` };
  }
  await query(`UPDATE apartments SET archived = $2, published = CASE WHEN $2 THEN false ELSE published END, updated_at = now() WHERE id = $1`, [id, !restore]);
  await log(u.id, restore ? "appartement restauré" : "appartement archivé", "apartment", id);
  revalidatePath("/", "layout");
  return { ok: restore ? "Appartement restauré (masqué du site : cochez « Visible sur le site » pour le republier)." : "Appartement archivé : il n'apparaît plus nulle part, son historique est conservé." };
}

// ---------- Maintenance ----------

export async function addMaintenanceAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("maintenance.manage");
  const aptId = int(fd, "apartmentId");
  const description = str(fd, "description");
  if (!aptId || !description) return { error: "Choisissez l'appartement et décrivez l'intervention." };
  const planned = str(fd, "planned") || null;
  const blockDays = int(fd, "blockDays") ?? 0;
  try {
    await tx(async (c) => {
      let blockId: number | null = null;
      if (planned && blockDays > 0) {
        await lockApartment(c, aptId);
        const end = addDays(planned, blockDays);
        const conflicts = await findConflicts(c, aptId, planned, end);
        if (conflicts.length) throw new BookingError(`Impossible de bloquer l'appartement : ${describeConflicts(conflicts)}.`);
        const { rows: [b] } = await c.query(`INSERT INTO availability_blocks (apartment_id, start_date, end_date, reason, note, created_by)
          VALUES ($1,$2,$3,'TRAVAUX',$4,$5) RETURNING id`, [aptId, planned, end, description.slice(0, 300), u.id]);
        blockId = b.id;
      }
      const { rows: [t] } = await c.query(`INSERT INTO maintenance_tasks (apartment_id, assigned_to, description, cost, planned_date, block_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [aptId, int(fd, "assignedTo"), description.slice(0, 1000), int(fd, "cost") ?? 0, planned, blockId]);
      await onMaintenanceAssigned(c, t.id);
    });
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  await log(u.id, "intervention créée", "apartment", aptId);
  kickOutbox();
  revalidatePath("/", "layout");
  return { ok: "Intervention enregistrée." };
}

/** Clôture une intervention : son coût réel devient une dépense de l'appartement. */
export async function completeMaintenanceAction(fd: FormData) {
  const u = await requirePerm("maintenance.manage");
  const id = int(fd, "id")!;
  const cost = int(fd, "cost") ?? 0;
  await tx(async (c) => {
    const { rows: [m] } = await c.query(`SELECT * FROM maintenance_tasks WHERE id = $1 AND NOT done FOR UPDATE`, [id]);
    if (!m) return;
    await c.query(`UPDATE maintenance_tasks SET done = true, done_at = now(), cost = $2 WHERE id = $1`, [id, cost]);
    if (cost > 0) {
      await c.query(`INSERT INTO transactions (direction, category_id, amount, date, label, apartment_id, maintenance_id, created_by)
        VALUES ('DEPENSE', (SELECT id FROM categories WHERE name = 'Entretien et réparations'), $1, $2, $3, $4, $5, $6)`,
        [cost, todayISO(), `Maintenance : ${String(m.description).slice(0, 80)}`, m.apartment_id, id, u.id]);
    }
  });
  await log(u.id, "intervention terminée", "maintenance", id, `${cost} FCFA`);
  revalidatePath("/admin", "layout");
}

// ---------- Paiement en ligne (propriétaire uniquement) ----------

export async function saveGatewayAction(_p: State, fd: FormData): Promise<State> {
  const u = await requireOwner();
  const secret = str(fd, "secret_key"), webhook = str(fd, "webhook_secret");
  const environment = str(fd, "environment") === "live" ? "live" : "sandbox";
  const enabled = fd.get("enabled") === "on";
  if ((secret || webhook) && !hasEncKey()) return { error: "Ajoutez d'abord PAYMENT_ENC_KEY dans le fichier .env du serveur." };
  if (secret && !/^sk_(sandbox|live)_/.test(secret)) return { error: "La clé secrète FedaPay commence par sk_sandbox_ ou sk_live_." };
  if (secret && !secret.startsWith(`sk_${environment}_`)) return { error: `Cette clé ne correspond pas à l'environnement « ${environment} ».` };
  const g = await one(`SELECT secret_key_enc, webhook_secret_enc FROM payment_gateway WHERE id = 1`);
  if (enabled && !secret && !g?.secret_key_enc) return { error: "Renseignez la clé secrète avant d'activer le paiement en ligne." };
  if (enabled && !webhook && !g?.webhook_secret_enc) return { error: "Renseignez le secret du webhook avant d'activer le paiement en ligne." };
  if (enabled && !process.env.SITE_URL) return { error: "Ajoutez SITE_URL (adresse publique du site) dans le fichier .env du serveur." };
  await query(`UPDATE payment_gateway SET environment = $1, enabled = $2,
      secret_key_enc = COALESCE($3, secret_key_enc), webhook_secret_enc = COALESCE($4, webhook_secret_enc), updated_at = now() WHERE id = 1`,
    [environment, enabled, secret ? encrypt(secret) : null, webhook ? encrypt(webhook) : null]);
  await log(u.id, enabled ? "paiement en ligne activé" : "paiement en ligne désactivé", "settings", 1, environment);
  revalidatePath("/", "layout");
  return { ok: enabled ? "Paiement en ligne activé." : "Réglages enregistrés. Le paiement en ligne reste désactivé." };
}
