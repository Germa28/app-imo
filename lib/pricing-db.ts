import type pg from "pg";
import { query, one } from "./db";
import { todayISO } from "./dates";
import type { PricingRules, Promo } from "./pricing";

/** Règles de prix applicables à un appartement (périodes propres à l'appartement en premier). */
export async function getPricingRules(apartmentId: number, db: pg.PoolClient | null = null): Promise<PricingRules> {
  const run = <T,>(sql: string, p: unknown[]) => db ? db.query(sql, p).then((r) => r.rows as T[]) : query<T>(sql, p);
  const [s] = await run<{ weekend_pct: number; week_discount_pct: number; month_discount_pct: number }>(
    `SELECT weekend_pct, week_discount_pct, month_discount_pct FROM company_settings WHERE id = 1`, []);
  const periods = await run<{ name: string; start: string; end: string; pct: number }>(
    `SELECT name, start_date AS start, end_date AS end, pct FROM price_rules
     WHERE active AND end_date > $2 AND (apartment_id = $1 OR apartment_id IS NULL)
     ORDER BY (apartment_id IS NULL), start_date`, [apartmentId, todayISO()]);
  return { weekendPct: s?.weekend_pct ?? 0, weekDiscountPct: s?.week_discount_pct ?? 0, monthDiscountPct: s?.month_discount_pct ?? 0, periods };
}

export const normalizeCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20);

/** Code promo valide aujourd'hui (ou un message expliquant pourquoi il ne l'est pas). */
export async function findPromo(raw: string, db: pg.PoolClient | null = null): Promise<{ promo: Promo; id: number } | { error: string }> {
  const code = normalizeCode(raw);
  if (code.length < 3) return { error: "Code promo invalide." };
  const sql = `SELECT * FROM promo_codes WHERE code = $1`;
  const p = db ? (await db.query(sql, [code])).rows[0] : await one(sql, [code]);
  const today = todayISO();
  if (!p || !p.active) return { error: "Ce code promo n'existe pas." };
  if (p.valid_from && today < p.valid_from) return { error: "Ce code n'est pas encore valable." };
  if (p.valid_to && today > p.valid_to) return { error: "Ce code a expiré." };
  if (p.max_uses && p.used_count >= p.max_uses) return { error: "Ce code a déjà été utilisé le nombre de fois prévu." };
  return { id: p.id, promo: { code: p.code, pct: p.pct, amount: p.amount, minNights: p.min_nights, stays: p.stays } };
}
