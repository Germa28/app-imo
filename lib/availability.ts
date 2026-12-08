// Contrôle unique des disponibilités : réservations ET dates bloquées.
// À appeler dans une transaction, après lockApartment(), pour éviter toute course entre deux demandes.
import type pg from "pg";
import { formatDate } from "./dates";

export const ACTIVE_BOOKING_SQL =
  "(status = 'CONFIRMEE' OR (status = 'EN_ATTENTE_PAIEMENT' AND (expires_at IS NULL OR expires_at > now())))";

export const BLOCK_REASON: Record<string, string> = {
  TRAVAUX: "Travaux", ENTRETIEN: "Entretien", USAGE_PERSONNEL: "Usage personnel", AUTRE: "Indisponible", EXTERNE: "Réservé ailleurs",
};

/** Verrou par appartement, libéré automatiquement à la fin de la transaction. */
export async function lockApartment(c: pg.PoolClient, apartmentId: number) {
  await c.query("SELECT pg_advisory_xact_lock(4201, $1)", [apartmentId]);
}

export type Conflict = { kind: "booking" | "block"; label: string; start: string; end: string; pending?: boolean };

export async function findConflicts(
  c: pg.PoolClient | pg.Pool,
  apartmentId: number, start: string, end: string,
  opts: { excludeBookingId?: number; excludeBlockId?: number; confirmedOnly?: boolean } = {}
): Promise<Conflict[]> {
  const { rows: b } = await c.query(
    `SELECT reference, start_date, end_date, status FROM bookings
     WHERE apartment_id = $1 AND start_date < $3 AND end_date > $2
       AND ${opts.confirmedOnly ? "status = 'CONFIRMEE'" : ACTIVE_BOOKING_SQL}
       AND ($4::int IS NULL OR id <> $4)`,
    [apartmentId, start, end, opts.excludeBookingId ?? null]);
  const { rows: k } = await c.query(
    `SELECT reason, start_date, end_date FROM availability_blocks
     WHERE apartment_id = $1 AND start_date < $3 AND end_date > $2 AND ($4::int IS NULL OR id <> $4)`,
    [apartmentId, start, end, opts.excludeBlockId ?? null]);
  return [
    ...b.map((r) => ({ kind: "booking" as const, label: `réservation ${r.reference}${r.status === "CONFIRMEE" ? "" : " (en attente de paiement)"}`, start: r.start_date, end: r.end_date, pending: r.status !== "CONFIRMEE" })),
    ...k.map((r) => ({ kind: "block" as const, label: `dates bloquées (${BLOCK_REASON[r.reason] ?? r.reason})`, start: r.start_date, end: r.end_date })),
  ];
}

export function describeConflicts(list: Conflict[]): string {
  return list.map((x) => `${x.label} du ${formatDate(x.start)} au ${formatDate(x.end)}`).join(" ; ");
}

/** Convertit l'erreur PostgreSQL de la contrainte anti-chevauchement en message lisible. */
export function isOverlapError(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as any).code === "23P01";
}
