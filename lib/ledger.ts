// Enregistrement d'un paiement de réservation + écritures du grand livre.
// Utilisé par : la validation manuelle, la réservation saisie par l'équipe, le paiement en ligne.
import type pg from "pg";
import { findConflicts, describeConflicts, lockApartment } from "./availability";
import { todayISO } from "./dates";
import { onBookingConfirmed } from "./notify/events";

export class LedgerError extends Error {}

export async function recordBookingPayment(c: pg.PoolClient, p: {
  bookingId: number; amount: number; method: string; reference?: string | null;
  userId?: number | null; providerTxId?: string | null;
}): Promise<{ alreadyDone: boolean }> {
  const { rows: [b] } = await c.query(`SELECT * FROM bookings WHERE id = $1 FOR UPDATE`, [p.bookingId]);
  if (!b) throw new LedgerError("Réservation introuvable.");

  if (p.providerTxId) {
    const { rows } = await c.query(`SELECT 1 FROM payments WHERE provider_tx_id = $1`, [p.providerTxId]);
    if (rows.length) return { alreadyDone: true }; // webhook reçu deux fois
  }
  if (b.status === "CONFIRMEE" && p.providerTxId) return { alreadyDone: true };
  // EXPIREE : le client a payé après le délai ; on accepte si les dates sont toujours libres
  if (b.status !== "EN_ATTENTE_PAIEMENT" && b.status !== "EXPIREE") throw new LedgerError("Cette réservation n'attend pas de paiement.");

  await lockApartment(c, b.apartment_id);
  const conflicts = await findConflicts(c, b.apartment_id, b.start_date, b.end_date, { excludeBookingId: b.id });
  // une autre réservation en attente qui n'a rien payé ne doit pas empêcher celle-ci de passer
  const blocking = conflicts.filter((x) => x.kind === "block" || !x.pending);
  if (blocking.length) throw new LedgerError(`Ces dates ne sont plus libres : ${describeConflicts(blocking)}.`);

  const { rows: [pay] } = await c.query(
    `INSERT INTO payments (booking_id, amount, method, reference, received_by, provider_tx_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [b.id, p.amount, p.method, p.reference ?? null, p.userId ?? null, p.providerTxId ?? null]);
  const cat = async (name: string) => (await c.query(`SELECT id FROM categories WHERE name = $1`, [name])).rows[0].id;
  const ledger = (category: number, amt: number, date: string, label: string) => c.query(
    `INSERT INTO transactions (direction, category_id, amount, date, label, apartment_id, payment_id, created_by)
     VALUES ('REVENU',$1,$2,$3,$4,$5,$6,$7)`, [category, amt, date, label, b.apartment_id, pay.id, p.userId ?? null]);

  // services en plus (navette, départ tardif…) : leur propre catégorie
  const svc = Math.min(p.amount, b.services_total ?? 0);
  if (svc > 0) await ledger(await cat("Services"), svc, b.start_date, `Services ${b.reference}`);
  const stayAmount = p.amount - svc;
  if (b.stay_type === "COURT") {
    const nuitees = Math.min(stayAmount, b.subtotal);
    if (nuitees > 0) await ledger(await cat("Nuitées"), nuitees, b.start_date, `Nuitées ${b.reference}`);
    if (stayAmount > nuitees) await ledger(await cat("Frais de ménage"), stayAmount - nuitees, b.start_date, `Ménage ${b.reference}`);
  } else {
    let rest = stayAmount;
    if (b.deposit > 0 && rest >= b.deposit) {
      rest -= b.deposit;
      await c.query(`UPDATE bookings SET deposit_status = 'DETENUE' WHERE id = $1`, [b.id]);
    }
    const { rows: sched } = await c.query(`SELECT * FROM rent_schedules WHERE booking_id = $1 AND NOT paid ORDER BY due_date`, [b.id]);
    const loyers = await cat("Loyers");
    for (const s of sched) {
      if (rest < s.amount) break;
      await ledger(loyers, s.amount, s.due_date, `${s.label} ${b.reference}`);
      await c.query(`UPDATE rent_schedules SET paid = true WHERE id = $1`, [s.id]);
      rest -= s.amount;
    }
    if (rest > 0) await ledger(await cat("Autres revenus"), rest, todayISO(), `Complément ${b.reference}`);
  }
  // la contrainte bookings_no_overlap de PostgreSQL refuse ici tout chevauchement résiduel
  await c.query(`UPDATE bookings SET status = 'CONFIRMEE', expires_at = NULL, updated_at = now() WHERE id = $1`, [b.id]);
  await onBookingConfirmed(c, b.id, { amount: p.amount, method: p.method, online: !!p.providerTxId });
  return { alreadyDone: false };
}
