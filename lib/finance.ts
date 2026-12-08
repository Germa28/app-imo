import { query, one } from "./db";
import { diffDays } from "./dates";

export type ApartmentPerf = {
  id: number; code: string; name: string; surface: number | null; acquisition_cost: number | null;
  revenue: number; direct: number; allocated: number; net: number; nights: number; occupancy: number;
};

/**
 * Rentabilité sur la période [from, to[ :
 * - entreprise : somme du grand livre
 * - appartement : ses écritures + sa part des charges générales selon la clé choisie dans les paramètres
 */
export async function performance(from: string, to: string) {
  const days = diffDays(from, to);
  const { allocation_key } = (await one<{ allocation_key: string }>("SELECT allocation_key FROM company_settings WHERE id = 1")) ?? { allocation_key: "AUCUNE" };

  const rows = await query<ApartmentPerf>(`
    SELECT a.id, a.code, a.name, a.surface, a.acquisition_cost,
      COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.apartment_id = a.id AND t.direction = 'REVENU' AND t.date >= $1 AND t.date < $2), 0) AS revenue,
      COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.apartment_id = a.id AND t.direction = 'DEPENSE' AND t.date >= $1 AND t.date < $2), 0) AS direct,
      COALESCE((SELECT SUM(GREATEST(0, LEAST(b.end_date, $2::date) - GREATEST(b.start_date, $1::date)))
                FROM bookings b WHERE b.apartment_id = a.id AND b.status IN ('CONFIRMEE','TERMINEE')
                AND b.start_date < $2 AND b.end_date > $1), 0) AS nights
    FROM apartments a ORDER BY a.code`, [from, to]);

  const totals = (await one<{ revenue: number; expenses: number; general: number }>(`
    SELECT COALESCE(SUM(amount) FILTER (WHERE direction = 'REVENU'), 0) AS revenue,
           COALESCE(SUM(amount) FILTER (WHERE direction = 'DEPENSE'), 0) AS expenses,
           COALESCE(SUM(amount) FILTER (WHERE direction = 'DEPENSE' AND apartment_id IS NULL), 0) AS general
    FROM transactions WHERE date >= $1 AND date < $2`, [from, to]))!;

  const totalRevenue = rows.reduce((s, r) => s + r.revenue, 0);
  const totalSurface = rows.reduce((s, r) => s + (r.surface ?? 0), 0);
  for (const r of rows) {
    let share = 0;
    if (allocation_key === "EGALE" && rows.length) share = 1 / rows.length;
    if (allocation_key === "CA" && totalRevenue > 0) share = r.revenue / totalRevenue;
    if (allocation_key === "SURFACE" && totalSurface > 0) share = (r.surface ?? 0) / totalSurface;
    r.allocated = Math.round(totals.general * share);
    r.net = r.revenue - r.direct - r.allocated;
    r.occupancy = days > 0 ? r.nights / days : 0;
  }
  const nights = rows.reduce((s, r) => s + r.nights, 0);
  return {
    rows,
    allocationKey: allocation_key,
    totals: {
      revenue: totals.revenue, expenses: totals.expenses, general: totals.general,
      net: totals.revenue - totals.expenses,
      occupancy: rows.length && days ? nights / (rows.length * days) : 0,
    },
  };
}
