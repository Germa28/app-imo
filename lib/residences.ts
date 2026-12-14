// Résidences pour le site public (pages /residences). Aucune colonne ajoutée : l'adresse web
// d'une résidence est tirée de son nom (« Immeuble Le Belvédère » → immeuble-le-belvedere).
import { query, one } from "./db";
import { addDays, todayISO } from "./dates";
import { onlinePaymentReady } from "./gateway";

export function residenceSlug(name: string): string {
  return name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export type Residence = {
  id: number; name: string; slug: string; type: string; neighborhood: string | null; city: string; address: string | null;
  description: string | null; intro: string | null; intro_en: string | null; airport_minutes: number | null;
  lat: number | null; lng: number | null; n: number; from_night: number | null; from_month: number | null;
  photos: { url: string; room: string | null; caption: string | null; apartment_id: number }[];
};

/** Résidences qui ont au moins un appartement publié, avec leurs photos (vitrine d'abord). */
export async function getResidenceList(): Promise<Residence[]> {
  const rows = await query<Omit<Residence, "slug" | "photos">>(`
    SELECT p.id, p.name, p.type, p.neighborhood, p.city, p.address, p.description, p.area_intro AS intro, p.area_intro_en AS intro_en,
      p.airport_minutes, p.latitude::float AS lat, p.longitude::float AS lng, count(DISTINCT a.id)::int AS n,
      min(a.nightly_price) FILTER (WHERE a.allow_short AND a.nightly_price IS NOT NULL) AS from_night,
      min(a.monthly_price) FILTER (WHERE a.allow_monthly AND a.monthly_price IS NOT NULL) AS from_month
    FROM properties p JOIN buildings b ON b.property_id = p.id
    JOIN apartments a ON a.building_id = b.id AND a.published AND NOT a.archived AND a.status = 'DISPONIBLE'
    GROUP BY p.id ORDER BY p.name`);
  if (!rows.length) return [];
  const photos = await query<{ property_id: number; url: string; room: string | null; caption: string | null; apartment_id: number }>(`
    SELECT b.property_id, ph.url, ph.room, ph.caption, ph.apartment_id
    FROM apartment_photos ph JOIN apartments a ON a.id = ph.apartment_id JOIN buildings b ON b.id = a.building_id
    WHERE a.published AND NOT a.archived AND b.property_id = ANY($1)
    ORDER BY ph.showcase DESC, (ph.room IN ('residence','exterieur','vue')) DESC NULLS LAST, ph.sort_order, ph.id`, [rows.map((r) => r.id)]);
  return rows.map((r) => ({ ...r, slug: residenceSlug(r.name), photos: photos.filter((p) => p.property_id === r.id).map(({ property_id: _p, ...x }) => x) }));
}

export async function getResidenceBySlug(slug: string): Promise<Residence | null> {
  return (await getResidenceList()).find((r) => r.slug === slug) ?? null;
}

/** Équipements présents dans tous les appartements publiés d'une résidence (services communs réels). */
export async function getCommonAmenities(propertyId: number): Promise<string[]> {
  return (await query<{ label: string }>(`
    WITH apts AS (SELECT a.id FROM apartments a JOIN buildings b ON b.id = a.building_id
      WHERE b.property_id = $1 AND a.published AND NOT a.archived AND a.status = 'DISPONIBLE')
    SELECT m.label FROM amenities m WHERE m.apartment_id IN (SELECT id FROM apts)
    GROUP BY m.label HAVING count(DISTINCT m.apartment_id) = (SELECT count(*) FROM apts) ORDER BY min(m.id)`, [propertyId])).map((r) => r.label);
}

export async function getPlaces(propertyId: number) {
  return query<{ id: number; name: string; category: string; walk_minutes: number | null; drive_minutes: number | null; note: string | null; note_en: string | null }>(
    `SELECT id, name, category, walk_minutes, drive_minutes, note, note_en FROM places WHERE property_id = $1 ORDER BY sort_order, id`, [propertyId]);
}

export type DayState = "free" | "booked" | "blocked";

/** Les `days` prochains jours, jour par jour : libre, réservé (réservation active) ou indisponible (dates bloquées).
 *  Mêmes règles que le reste du site : réservation confirmée, ou en attente de paiement non expirée. */
export async function getWeekBoard(ids: number[], days = 7): Promise<Record<number, DayState[]>> {
  if (!ids.length) return {};
  const from = todayISO(), to = addDays(from, days);
  const rows = await query<{ apartment_id: number; start: string; end: string; kind: "booked" | "blocked" }>(`
    SELECT apartment_id, start_date AS start, end_date AS "end", 'booked' AS kind FROM bookings
    WHERE apartment_id = ANY($1) AND start_date < $3 AND end_date > $2
      AND (status = 'CONFIRMEE' OR (status = 'EN_ATTENTE_PAIEMENT' AND (expires_at IS NULL OR expires_at > now())))
    UNION ALL
    SELECT apartment_id, start_date, end_date, 'blocked' FROM availability_blocks
    WHERE apartment_id = ANY($1) AND start_date < $3 AND end_date > $2`, [ids, from, to]);
  const out: Record<number, DayState[]> = {};
  for (const id of ids) out[id] = Array.from({ length: days }, () => "free" as DayState);
  for (const r of rows) for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    if (r.start <= d && r.end > d && out[r.apartment_id][i] !== "booked") out[r.apartment_id][i] = r.kind;
  }
  return out;
}

/** Avis publiés, sans doublons (même auteur et même texte), les plus récents d'abord. */
export async function getPublicReviews(limit = 8) {
  const rows = await query<{ author: string; rating: number; comment: string; apt: string; slug: string; created_at: string }>(`
    SELECT r.author_name AS author, r.rating, r.comment, a.name AS apt, a.slug, r.created_at::text
    FROM reviews r JOIN apartments a ON a.id = r.apartment_id
    WHERE NOT r.hidden AND a.published AND r.comment IS NOT NULL AND length(trim(r.comment)) > 20
    ORDER BY r.rating DESC, r.created_at DESC`);
  const seen = new Set<string>();
  const out = [];
  for (const r of rows) {
    const k = `${r.author.trim().toLowerCase()}|${r.comment.trim().toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k); out.push(r);
    if (out.length >= limit) break;
  }
  return out;
}

export async function reviewStats() {
  return one<{ avg: number | null; n: number }>(`SELECT avg(r.rating)::float AS avg, count(*)::int AS n FROM reviews r JOIN apartments a ON a.id = r.apartment_id WHERE NOT r.hidden AND a.published`);
}

/** Moyens de paiement réellement actifs (Paramètres), et paiement en ligne s'il est configuré. */
export async function getPublicPayments(): Promise<{ labels: string[]; online: boolean }> {
  const labels = (await query<{ label: string }>(`SELECT label FROM payment_methods WHERE active ORDER BY sort_order, id`)).map((r) => r.label);
  return { labels, online: await onlinePaymentReady() };
}
