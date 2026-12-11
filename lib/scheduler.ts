// Planificateur des rappels (comme RILS) : toutes les 5 minutes, dans le serveur Next.js.
// Chaque rappel a une clé anti-doublon : relancer la tâche ne renvoie jamais deux fois le même message.
// Un verrou PostgreSQL garantit qu'une seule exécution tourne à la fois, même avec plusieurs serveurs.
import { pool } from "./db";
import { addDays, todayISO } from "./dates";
import { processOutbox, notify } from "./notify";
import {
  onBookingExpired, onPaymentReminder, onArrivalReminder, onThankYou, onRentDue, onGuideReady,
} from "./notify/events";
import { fcfa } from "./format";
import { syncDueFeeds } from "./ical";
import { ensureHousekeeping } from "./housekeeping";
import { ensureRentCharges } from "./charges";

const LOCK = 4202;

/** Heure locale à Cotonou (UTC+1). */
function localHour(): number {
  return new Date(Date.now() + 3600 * 1000).getUTCHours();
}

export type RunReport = Record<string, number | string>;

export async function runScheduler(): Promise<RunReport> {
  const report: RunReport = {};
  const c = await pool.connect();
  try {
    const { rows: [{ ok }] } = await c.query(`SELECT pg_try_advisory_lock($1) AS ok`, [LOCK]);
    if (!ok) return { skipped: "déjà en cours" };
    try {
      const today = todayISO(), tomorrow = addDays(today, 1), hour = localHour();

      // 1. Réservations non payées dans les délais → expirées (dates libérées)
      const { rows: expired } = await c.query(
        `UPDATE bookings SET status = 'EXPIREE', updated_at = now()
         WHERE status = 'EN_ATTENTE_PAIEMENT' AND expires_at IS NOT NULL AND expires_at <= now() RETURNING id`);
      for (const r of expired) await onBookingExpired(c, r.id);
      report.expirees = expired.length;

      // 2. Rappel de paiement : moins de 6 h avant l'échéance, aucun paiement signalé
      const { rows: due } = await c.query(
        `SELECT id FROM bookings WHERE status = 'EN_ATTENTE_PAIEMENT' AND proof_sent_at IS NULL
           AND expires_at > now() AND expires_at <= now() + interval '6 hours'
           AND created_at <= now() - interval '1 hour'`);
      for (const r of due) await onPaymentReminder(c, r.id);
      report.rappels_paiement = due.length;

      // 3. Veille d'arrivée (à partir de 9 h)
      if (hour >= 9) {
        const { rows } = await c.query(`SELECT id FROM bookings WHERE status = 'CONFIRMEE' AND start_date = $1`, [tomorrow]);
        for (const r of rows) await onArrivalReminder(c, r.id);
        report.veilles_arrivee = rows.length;
      }

      // 3 bis. Guide d'arrivée disponible dans l'espace client (2 jours avant)
      if (hour >= 9) {
        const { rows } = await c.query(`SELECT id FROM bookings WHERE status = 'CONFIRMEE' AND start_date = $1`, [addDays(today, 2)]);
        for (const r of rows) await onGuideReady(c, r.id);
        report.guides = rows.length;
      }

      // 4. Remerciement le lendemain du départ (séjours courts) + passage en « terminé »
      if (hour >= 10) {
        const { rows } = await c.query(
          `UPDATE bookings SET status = 'TERMINEE', updated_at = now()
           WHERE status = 'CONFIRMEE' AND end_date < $1 RETURNING id, stay_type, end_date`, [today]);
        for (const r of rows) if (r.end_date >= addDays(today, -3)) await onThankYou(c, r.id);
        report.sejours_termines = rows.length;
      }

      // 5. Loyers : payables en ligne 7 jours avant, puis rappels J-3, jour J, retard de 3 jours (à partir de 8 h)
      if (hour >= 8) {
        report.loyers_a_payer = await ensureRentCharges(c);
        const q = (d: string) => c.query(
          `SELECT s.id FROM rent_schedules s JOIN bookings b ON b.id = s.booking_id
           WHERE NOT s.paid AND b.status = 'CONFIRMEE' AND s.due_date = $1`, [d]);
        const j3 = (await q(addDays(today, 3))).rows, j0 = (await q(today)).rows, late = (await q(addDays(today, -3))).rows;
        for (const r of j3) await onRentDue(c, r.id, "j3");
        for (const r of j0) await onRentDue(c, r.id, "j0");
        for (const r of late) await onRentDue(c, r.id, "retard");
        report.loyers = j3.length + j0.length + late.length;
      }

      // 6. Résumé du jour pour l'équipe (à partir de 7 h)
      if (hour >= 7) report.resume = await staffDigest(c, today);

      // 6 bis. Ménage des prochains départs
      report.menages = await ensureHousekeeping(c);

      // 7. Interventions prévues aujourd'hui → personne assignée
      if (hour >= 7) {
        const { rows } = await c.query(
          `SELECT m.id, m.assigned_to, m.description, a.code FROM maintenance_tasks m JOIN apartments a ON a.id = m.apartment_id
           WHERE NOT m.done AND m.planned_date = $1 AND m.assigned_to IS NOT NULL`, [today]);
        for (const t of rows) await notify(c, { userId: t.assigned_to }, {
          kind: "maintenance", link: "/admin/maintenance", dedupe: `maint-today:${t.id}`,
          title: `Aujourd'hui · intervention ${t.code}`, body: t.description, email: null, whatsapp: null,
        });
        report.maintenance = rows.length;
      }
    } finally {
      await c.query(`SELECT pg_advisory_unlock($1)`, [LOCK]);
    }
  } finally {
    c.release();
  }
  // 8. Calendriers Airbnb / Booking (toutes les 30 minutes)
  try { report.calendriers = await syncDueFeeds(); } catch (e) { console.error("[ical]", e); }
  const sent = await processOutbox(100);
  return { ...report, envois: sent.sent, echecs: sent.failed, non_configures: sent.skipped };
}

async function staffDigest(c: import("pg").PoolClient, today: string): Promise<number> {
  const { rows: [d] } = await c.query(`
    SELECT
      (SELECT count(*) FROM bookings WHERE status = 'CONFIRMEE' AND start_date = $1)::int AS arrivals,
      (SELECT count(*) FROM bookings WHERE status IN ('CONFIRMEE','TERMINEE') AND end_date = $1)::int AS departures,
      (SELECT count(*) FROM bookings WHERE status = 'EN_ATTENTE_PAIEMENT' AND proof_sent_at IS NOT NULL)::int AS to_check,
      (SELECT COALESCE(sum(s.amount), 0) FROM rent_schedules s JOIN bookings b ON b.id = s.booking_id
         WHERE NOT s.paid AND b.status = 'CONFIRMEE' AND s.due_date < $1)::int AS late_rent`, [today]);
  if (!d.arrivals && !d.departures && !d.to_check && !d.late_rent) return 0;
  const parts = [
    d.arrivals && `${d.arrivals} arrivée(s)`, d.departures && `${d.departures} départ(s)`,
    d.to_check && `${d.to_check} paiement(s) à vérifier`, d.late_rent && `${fcfa(d.late_rent)} de loyers en retard`,
  ].filter(Boolean).join(" · ");
  return notify(c, { staffWithPerm: "bookings.view" }, {
    kind: "resume", link: "/admin", dedupe: `digest:${today}`,
    title: "Votre journée", body: parts, email: null, whatsapp: null,
  });
}

let started = false;
export function startScheduler() {
  if (started || process.env.SCHEDULER === "off") return;
  started = true;
  const every = Math.max(1, Number(process.env.SCHEDULER_MINUTES) || 5) * 60_000;
  const tick = () => runScheduler().catch((e) => console.error("[planificateur]", e));
  setTimeout(tick, 20_000);
  setInterval(tick, every).unref();
  console.log(`[planificateur] rappels toutes les ${every / 60_000} min`);
}
