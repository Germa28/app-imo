import { randomBytes } from "node:crypto";
import type pg from "pg";
import { query } from "./db";

type Db = pg.Pool | pg.PoolClient;

/** Lien personnel pour laisser un avis (un seul avis par séjour, seulement après le séjour). */
export async function reviewToken(db: Db, bookingId: number): Promise<string> {
  const { rows: [r] } = await db.query(
    `UPDATE bookings SET review_token = COALESCE(review_token, $2) WHERE id = $1 RETURNING review_token`,
    [bookingId, randomBytes(18).toString("base64url")]);
  return r.review_token;
}

export type Review = { id: number; rating: number; cleanliness: number | null; location: number | null; value: number | null;
  comment: string | null; author_name: string; reply: string | null; created_at: string };

export async function getReviews(apartmentId: number, limit = 6) {
  const [stats] = await query<{ avg: string | null; n: number; c: string | null; l: string | null; v: string | null }>(`
    SELECT round(avg(rating)::numeric, 1) AS avg, count(*)::int AS n, round(avg(cleanliness)::numeric, 1) AS c,
           round(avg(location)::numeric, 1) AS l, round(avg(value)::numeric, 1) AS v
    FROM reviews WHERE apartment_id = $1 AND NOT hidden`, [apartmentId]);
  const list = await query<Review>(`SELECT id, rating, cleanliness, location, value, comment, author_name, reply,
      to_char(created_at AT TIME ZONE 'Africa/Porto-Novo', 'YYYY-MM-DD') AS created_at
    FROM reviews WHERE apartment_id = $1 AND NOT hidden ORDER BY created_at DESC LIMIT $2`, [apartmentId, limit]);
  return { avg: stats.avg ? Number(stats.avg) : null, count: stats.n, cleanliness: Number(stats.c) || null, location: Number(stats.l) || null, value: Number(stats.v) || null, list };
}

/** « Aïcha Dossou » → « Aïcha D. » */
export function publicName(full: string): string {
  const p = full.trim().split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1].charAt(0).toUpperCase()}.` : p[0] || "Client";
}
