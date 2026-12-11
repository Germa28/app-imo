"use server";
// Côté équipe : sommes demandées après réservation, services livrés, états des lieux, signalements.
import { revalidatePath } from "next/cache";
import { requirePerm, log } from "@/lib/auth";
import { one, query, tx, pool } from "@/lib/db";
import { recordChargePayment, cancelCharge } from "@/lib/charges";
import { LedgerError } from "@/lib/ledger";
import { savePhoto, removeUpload, ROOMS } from "@/lib/media";
import { UploadError } from "@/lib/uploads";
import { onInspectionReady, onIssueResolved } from "@/lib/notify/events-sejour";
import { kickOutbox } from "@/lib/notify/kick";

type State = { ok?: string; error?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const done = () => revalidatePath("/admin", "layout");

export async function confirmChargeAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("payments.confirm");
  const id = Number(fd.get("chargeId"));
  const ch = await one(`SELECT amount, booking_id FROM charges WHERE id = $1`, [id]);
  if (!ch) return { error: "Introuvable." };
  try {
    await tx((c) => recordChargePayment(c, { chargeId: id, amount: ch.amount, method: str(fd, "method") || "Mobile Money", reference: str(fd, "reference") || null, userId: u.id }));
  } catch (e) {
    if (e instanceof LedgerError) return { error: e.message };
    throw e;
  }
  await log(u.id, "paiement encaissé", "booking", ch.booking_id, `${ch.amount} FCFA`);
  kickOutbox();
  done();
  return { ok: "Paiement enregistré." };
}

export async function cancelChargeAdminAction(fd: FormData) {
  const u = await requirePerm("bookings.manage");
  const id = Number(fd.get("chargeId"));
  await cancelCharge(id);
  await log(u.id, "demande annulée", "charge", id);
  done();
}

export async function toggleServiceDoneAction(fd: FormData) {
  await requirePerm("bookings.manage");
  await query(`UPDATE booking_services SET done = NOT done WHERE id = $1`, [Number(fd.get("id"))]);
  done();
}

export async function resolveIssueAction(fd: FormData) {
  const u = await requirePerm("maintenance.manage");
  const id = Number(fd.get("id"));
  const r = await query(`UPDATE maintenance_tasks SET done = true, done_at = now() WHERE id = $1 AND NOT done RETURNING id`, [id]);
  if (r.length) { await onIssueResolved(pool, id); kickOutbox(); }
  await log(u.id, "signalement réglé", "maintenance", id);
  done();
}

/** Crée ou complète un état des lieux (photos ajoutées par lot, une pièce pour le lot). */
export async function saveInspectionAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("bookings.manage");
  const bookingId = Number(fd.get("bookingId"));
  const kind = str(fd, "kind") === "SORTIE" ? "SORTIE" : "ENTREE";
  const insp = await one(`INSERT INTO inspections (booking_id, kind, notes, meters, keys_count, done_by)
    VALUES ($1,$2,$3,$4,$5,$6)
    ON CONFLICT (booking_id, kind) DO UPDATE SET notes = EXCLUDED.notes, meters = EXCLUDED.meters, keys_count = EXCLUDED.keys_count
    RETURNING id, client_signed_at`, [bookingId, kind, str(fd, "notes").slice(0, 2000) || null, str(fd, "meters").slice(0, 300) || null,
    Number(fd.get("keys_count")) || null, u.id]);
  if (insp.client_signed_at) return { error: "Déjà validé par le client : il ne peut plus être modifié." };
  const room = ROOMS[str(fd, "room")] ? str(fd, "room") : null;
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 30);
  try {
    for (const f of files) {
      const p = await savePhoto(Buffer.from(await f.arrayBuffer()), `inspections/${insp.id}`);
      await removeUpload(p.thumbUrl);
      await query(`INSERT INTO inspection_photos (inspection_id, url, room, note) VALUES ($1,$2,$3,$4)`, [insp.id, p.url, room, str(fd, "note").slice(0, 120) || null]);
    }
  } catch (e) {
    if (e instanceof UploadError) return { error: e.message };
    throw e;
  }
  if (fd.get("send") === "1") { await onInspectionReady(pool, insp.id); kickOutbox(); }
  await log(u.id, `état des lieux ${kind === "ENTREE" ? "d'entrée" : "de sortie"}`, "booking", bookingId, `${files.length} photo(s)`);
  done();
  return { ok: fd.get("send") === "1" ? "Enregistré et envoyé au client pour validation." : `Enregistré${files.length ? ` (${files.length} photo${files.length > 1 ? "s" : ""})` : ""}.` };
}

export async function deleteInspectionPhotoAction(fd: FormData) {
  await requirePerm("bookings.manage");
  const p = await one(`DELETE FROM inspection_photos p USING inspections i WHERE p.id = $1 AND i.id = p.inspection_id AND i.client_signed_at IS NULL RETURNING p.url`, [Number(fd.get("id"))]);
  if (p) await removeUpload(p.url);
  done();
}
