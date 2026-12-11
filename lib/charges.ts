// Paiements APRÈS la réservation : services demandés pendant le séjour, prolongation, loyers mensuels.
// Même règle que pour la réservation : un paiement en ligne n'est enregistré qu'après vérification chez FedaPay.
import type pg from "pg";
import { tx, one, query } from "./db";
import { findConflicts, describeConflicts, lockApartment } from "./availability";
import { LedgerError } from "./ledger";
import { addDays, todayISO, formatDate } from "./dates";
import { serviceTotal, type Service } from "./services";
import { checklistFrom } from "./housekeeping";
import { onChargeCreated, onChargePaid } from "./notify/events-sejour";

type Db = pg.Pool | pg.PoolClient;

export type Charge = {
  id: number; booking_id: number; kind: "SERVICE" | "PROLONGATION" | "LOYER"; label: string; amount: number;
  status: "A_PAYER" | "DECLAREE" | "PAYEE" | "ANNULEE"; schedule_id: number | null; booking_service_id: number | null;
  new_end_date: string | null; due_date: string | null; proof_reference: string | null; proof_sent_at: string | null; paid_at: string | null;
};

/** Demande d'un service pendant le séjour (ménage en plus, départ tardif…) : crée la ligne et la somme à payer. */
export async function requestStayService(bookingId: number, serviceId: number, qty: number, forDate: string | null): Promise<Charge> {
  return tx(async (c) => {
    const { rows: [b] } = await c.query(`SELECT * FROM bookings WHERE id = $1 FOR UPDATE`, [bookingId]);
    if (!b || b.status !== "CONFIRMEE") throw new LedgerError("Ce séjour n'est pas confirmé.");
    if (b.end_date < todayISO()) throw new LedgerError("Ce séjour est terminé.");
    const { rows: [s] } = await c.query<Service & { is_cleaning: boolean }>(`SELECT * FROM services WHERE id = $1 AND active AND during_stay`, [serviceId]);
    if (!s) throw new LedgerError("Ce service n'est pas disponible.");
    const day = forDate && forDate >= todayISO() && forDate >= b.start_date && forDate < b.end_date ? forDate : null;
    if (s.is_cleaning && !day) throw new LedgerError("Choisissez le jour du ménage, pendant votre séjour.");
    const nights = b.nights ?? Math.round((Date.parse(b.end_date) - Date.parse(b.start_date)) / 864e5);
    const n = s.unit === "UNITE" ? Math.max(1, Math.min(s.max_qty, qty)) : 1;
    const total = serviceTotal(s, n, nights, b.guests);
    const { rows: [bs] } = await c.query(`INSERT INTO booking_services (booking_id, service_id, label, qty, unit_price, total, for_date)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [b.id, s.id, s.name, n, s.price, total, day]);
    const label = `${s.name}${n > 1 ? ` × ${n}` : ""}${day ? ` · ${formatDate(day)}` : ""}`;
    const { rows: [ch] } = await c.query<Charge>(`INSERT INTO charges (booking_id, kind, label, amount, booking_service_id, due_date)
      VALUES ($1,'SERVICE',$2,$3,$4,$5) RETURNING *`, [b.id, label, total, bs.id, day ?? todayISO()]);
    await onChargeCreated(c, ch.id);
    return ch;
  });
}

/** Prix d'une prolongation : mêmes nuits/mois qu'à la réservation, dates libres vérifiées. */
export async function quoteExtension(bookingId: number, newEnd: string): Promise<{ ok: true; amount: number; nights: number; label: string } | { ok: false; error: string }> {
  const b = await one(`SELECT b.*, a.nightly_price, a.monthly_price FROM bookings b JOIN apartments a ON a.id = b.apartment_id WHERE b.id = $1`, [bookingId]);
  if (!b || b.status !== "CONFIRMEE") return { ok: false, error: "Ce séjour n'est pas confirmé." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(newEnd) || newEnd <= b.end_date) return { ok: false, error: "Choisissez une date après votre départ actuel." };
  if (newEnd > addDays(b.end_date, b.stay_type === "COURT" ? 60 : 366)) return { ok: false, error: "Prolongation trop longue : contactez-nous." };
  const nights = Math.round((Date.parse(newEnd) - Date.parse(b.end_date)) / 864e5);
  const conflicts = await tx((c) => findConflicts(c, b.apartment_id, b.end_date, newEnd, { excludeBookingId: b.id }));
  if (conflicts.length) return { ok: false, error: `L'appartement est déjà pris à partir du ${formatDate(conflicts[0].start)}.` };
  // tarif du séjour en cours (prix négocié compris), à la nuit ou au prorata du mois
  const amount = b.stay_type === "COURT" ? nights * b.unit_price : Math.round((b.unit_price * nights) / 30);
  return { ok: true, amount, nights, label: `Prolongation jusqu'au ${formatDate(newEnd)} (${nights} nuit${nights > 1 ? "s" : ""})` };
}

export async function requestExtension(bookingId: number, newEnd: string): Promise<Charge> {
  const qx = await quoteExtension(bookingId, newEnd);
  if (!qx.ok) throw new LedgerError(qx.error);
  return tx(async (c) => {
    // une seule demande de prolongation en attente à la fois
    await c.query(`UPDATE charges SET status = 'ANNULEE' WHERE booking_id = $1 AND kind = 'PROLONGATION' AND status = 'A_PAYER'`, [bookingId]);
    const { rows: [ch] } = await c.query<Charge>(`INSERT INTO charges (booking_id, kind, label, amount, new_end_date, due_date)
      VALUES ($1,'PROLONGATION',$2,$3,$4,CURRENT_DATE) RETURNING *`, [bookingId, qx.label, qx.amount, newEnd]);
    await onChargeCreated(c, ch.id);
    return ch;
  });
}

/** Une somme à payer pour chaque loyer qui arrive (créée 7 jours avant l'échéance). */
export async function ensureRentCharges(db: Db, horizonDays = 7): Promise<number> {
  const { rows } = await db.query(`
    INSERT INTO charges (booking_id, kind, label, amount, schedule_id, due_date)
    SELECT s.booking_id, 'LOYER', s.label, s.amount, s.id, s.due_date
    FROM rent_schedules s JOIN bookings b ON b.id = s.booking_id
    WHERE NOT s.paid AND b.status = 'CONFIRMEE' AND s.due_date <= CURRENT_DATE + $1::int
      AND NOT EXISTS (SELECT 1 FROM charges c WHERE c.schedule_id = s.id AND c.status <> 'ANNULEE')
    RETURNING id`, [horizonDays]);
  for (const r of rows) await onChargeCreated(db, r.id);
  return rows.length;
}

/** Le client annonce avoir payé par Mobile Money / virement : l'équipe vérifie. */
export async function declareChargePayment(chargeId: number, methodId: number, proof: string) {
  const r = await query(`UPDATE charges SET status = 'DECLAREE', method_id = $2, proof_reference = $3, proof_sent_at = now()
    WHERE id = $1 AND status IN ('A_PAYER','DECLAREE') RETURNING id`, [chargeId, methodId, proof.slice(0, 80)]);
  return r.length > 0;
}

/** Enregistre le paiement d'une somme (équipe ou paiement en ligne vérifié). Idempotent. */
export async function recordChargePayment(c: pg.PoolClient, p: {
  chargeId: number; amount: number; method: string; reference?: string | null; userId?: number | null; providerTxId?: string | null;
}): Promise<{ alreadyDone: boolean }> {
  const { rows: [ch] } = await c.query<Charge>(`SELECT * FROM charges WHERE id = $1 FOR UPDATE`, [p.chargeId]);
  if (!ch) throw new LedgerError("Paiement introuvable.");
  if (ch.status === "PAYEE") return { alreadyDone: true };
  if (ch.status === "ANNULEE") throw new LedgerError("Cette demande a été annulée.");
  if (p.providerTxId) {
    const { rows } = await c.query(`SELECT 1 FROM payments WHERE provider_tx_id = $1`, [p.providerTxId]);
    if (rows.length) return { alreadyDone: true };
  }
  const { rows: [b] } = await c.query(`SELECT * FROM bookings WHERE id = $1 FOR UPDATE`, [ch.booking_id]);

  if (ch.kind === "PROLONGATION") {
    await lockApartment(c, b.apartment_id);
    const conflicts = await findConflicts(c, b.apartment_id, b.end_date, ch.new_end_date!, { excludeBookingId: b.id });
    const blocking = conflicts.filter((x) => x.kind === "block" || !x.pending);
    if (blocking.length) throw new LedgerError(`Ces dates ne sont plus libres : ${describeConflicts(blocking)}.`);
    const added = Math.round((Date.parse(ch.new_end_date!) - Date.parse(b.end_date)) / 864e5);
    await c.query(`UPDATE bookings SET end_date = $2, nights = CASE WHEN nights IS NULL THEN NULL ELSE nights + $3 END,
      subtotal = subtotal + $4, total = total + $4, updated_at = now() WHERE id = $1`, [b.id, ch.new_end_date, added, ch.amount]);
    // le ménage de fin de séjour suit la nouvelle date de départ
    await c.query(`UPDATE housekeeping_tasks SET due_date = $2 WHERE booking_id = $1 AND status = 'A_FAIRE'`, [b.id, ch.new_end_date]);
  }

  const { rows: [pay] } = await c.query(
    `INSERT INTO payments (booking_id, schedule_id, amount, method, reference, received_by, provider_tx_id) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [b.id, ch.schedule_id, p.amount, p.method, p.reference ?? null, p.userId ?? null, p.providerTxId ?? null]);
  const category = ch.kind === "LOYER" ? "Loyers" : ch.kind === "SERVICE" ? "Services" : b.stay_type === "COURT" ? "Nuitées" : "Loyers";
  await c.query(`INSERT INTO transactions (direction, category_id, amount, date, label, apartment_id, payment_id, created_by)
    VALUES ('REVENU', (SELECT id FROM categories WHERE name = $1), $2, $3, $4, $5, $6, $7)`,
    [category, p.amount, ch.kind === "LOYER" && ch.due_date ? ch.due_date : todayISO(), `${ch.label} ${b.reference}`, b.apartment_id, pay.id, p.userId ?? null]);
  if (ch.schedule_id) await c.query(`UPDATE rent_schedules SET paid = true WHERE id = $1`, [ch.schedule_id]);
  if (ch.kind === "SERVICE" && ch.booking_service_id) {
    await c.query(`UPDATE bookings SET services_total = services_total + $2, total = total + $2 WHERE id = $1`, [b.id, ch.amount]);
    // ménage en plus : la tâche apparaît dans Ménage une fois payé
    const { rows: [x] } = await c.query(`SELECT bs.for_date, s.is_cleaning FROM booking_services bs LEFT JOIN services s ON s.id = bs.service_id WHERE bs.id = $1`, [ch.booking_service_id]);
    if (x?.is_cleaning && x.for_date) {
      const { rows: [st] } = await c.query(`SELECT housekeeping_checklist FROM company_settings WHERE id = 1`);
      await c.query(`INSERT INTO housekeeping_tasks (apartment_id, extra_booking_id, booking_service_id, due_date, notes, checklist) VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
        [b.apartment_id, b.id, ch.booking_service_id, x.for_date, `Ménage demandé par le client pendant son séjour (${b.reference}).`, JSON.stringify(checklistFrom(st?.housekeeping_checklist ?? ""))]);
    }
  }
  await c.query(`UPDATE charges SET status = 'PAYEE', payment_id = $2, paid_at = now(), provider_tx_id = COALESCE($3, provider_tx_id) WHERE id = $1`, [ch.id, pay.id, p.providerTxId ?? null]);
  await onChargePaid(c, ch.id, p.method);
  return { alreadyDone: false };
}

export async function cancelCharge(chargeId: number) {
  await tx(async (c) => {
    const { rows: [ch] } = await c.query(`UPDATE charges SET status = 'ANNULEE' WHERE id = $1 AND status IN ('A_PAYER','DECLAREE') RETURNING *`, [chargeId]);
    if (ch?.booking_service_id) {
      await c.query(`DELETE FROM housekeeping_tasks WHERE booking_service_id = $1 AND status = 'A_FAIRE'`, [ch.booking_service_id]);
      await c.query(`DELETE FROM booking_services WHERE id = $1`, [ch.booking_service_id]);
    }
  });
}
