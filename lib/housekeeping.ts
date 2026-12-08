// Ménage entre deux séjours : une tâche est créée automatiquement pour chaque départ.
import type pg from "pg";
import { addDays, todayISO } from "./dates";
import { notify } from "./notify";
import { formatDate } from "./dates";

export const HK_STATUS: Record<string, [string, string]> = {
  A_FAIRE: ["À faire", "badge-warn"], EN_COURS: ["En cours", "badge-brand"], TERMINEE: ["Terminé", "badge-ok"], VERIFIEE: ["Vérifié", "badge-neutral"],
};

export function checklistFrom(text: string) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 30).map((label) => ({ label: label.slice(0, 120), done: false }));
}

/**
 * Crée les tâches de ménage des départs à venir (aujourd'hui → +horizon jours).
 * Sans doublon : une seule tâche par séjour (contrainte UNIQUE sur booking_id).
 */
export async function ensureHousekeeping(c: pg.PoolClient | pg.Pool, horizon = 3): Promise<number> {
  const today = todayISO();
  const { rows: [s] } = await c.query(`SELECT housekeeping_checklist FROM company_settings WHERE id = 1`);
  const list = JSON.stringify(checklistFrom(s?.housekeeping_checklist ?? ""));
  const { rows } = await c.query(`
    INSERT INTO housekeeping_tasks (apartment_id, booking_id, due_date, ready_by, checklist)
    SELECT b.apartment_id, b.id, b.end_date,
           (SELECT min(n.start_date) FROM bookings n WHERE n.apartment_id = b.apartment_id AND n.id <> b.id
              AND n.status IN ('CONFIRMEE','EN_ATTENTE_PAIEMENT') AND n.start_date >= b.end_date),
           $3::jsonb
    FROM bookings b
    WHERE b.status IN ('CONFIRMEE','TERMINEE') AND b.end_date BETWEEN $1 AND $2
      AND NOT EXISTS (SELECT 1 FROM housekeeping_tasks h WHERE h.booking_id = b.id)
    ON CONFLICT (booking_id) DO NOTHING
    RETURNING id, apartment_id, due_date, ready_by`, [addDays(today, -1), addDays(today, horizon), list]);
  for (const t of rows) {
    const { rows: [a] } = await c.query(`SELECT code FROM apartments WHERE id = $1`, [t.apartment_id]);
    await notify(c, { staffWithPerm: "housekeeping.manage" }, {
      kind: "menage", link: `/admin/menage/${t.id}`, dedupe: `hk-new:${t.id}`,
      title: `Ménage à prévoir · ${a.code}`,
      body: `Départ le ${formatDate(t.due_date)}${t.ready_by ? ` · prochaine arrivée le ${formatDate(t.ready_by)}` : ""}. Confiez-le à quelqu'un.`,
      email: null, whatsapp: null,
    });
  }
  return rows.length;
}

export async function notifyHousekeeper(c: pg.PoolClient | pg.Pool, taskId: number) {
  const { rows: [t] } = await c.query(`SELECT h.id, h.assigned_to, h.due_date, h.ready_by, a.code, a.name FROM housekeeping_tasks h
    JOIN apartments a ON a.id = h.apartment_id WHERE h.id = $1`, [taskId]);
  if (!t?.assigned_to) return;
  await notify(c, { userId: t.assigned_to }, {
    kind: "menage", link: `/admin/menage/${t.id}`, dedupe: `hk-assign:${t.id}:${t.assigned_to}`,
    title: `Ménage · ${t.code} le ${formatDate(t.due_date)}`,
    body: `${t.name}${t.ready_by ? ` · à terminer avant l'arrivée du ${formatDate(t.ready_by)}` : ""}.`,
    email: null, whatsapp: null,
  });
}
