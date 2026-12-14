import { cache } from "react";
import { query, one } from "./db";
import { addDays, addMonths, todayISO } from "./dates";

export type Settings = {
  name: string; tagline: string | null; phone: string | null; whatsapp: string | null; email: string | null;
  address: string | null; currency: string; hold_hours: number; payment_note: string | null; allocation_key: string;
  brand_color: string; accent_color: string;
  require_2fa_staff: boolean; housekeeping_checklist: string; tagline_en: string | null; font_pair: string; ambiance: string; emergency_numbers: string | null; assistant_token_hint: string | null; photo_motion: boolean;
  weekend_pct: number; week_discount_pct: number; month_discount_pct: number;
};

export const getSettings = cache(async function getSettings(): Promise<Settings> {
  const s = await one<Settings>("SELECT * FROM company_settings WHERE id = 1");
  return s ?? { name: "Mon entreprise", tagline: null, phone: null, whatsapp: null, email: null, address: null, currency: "FCFA", hold_hours: 24, payment_note: null, allocation_key: "AUCUNE", brand_color: "#262A7A", accent_color: "#E2A33B",
    require_2fa_staff: false, housekeeping_checklist: "", tagline_en: null, font_pair: "jakarta", ambiance: "lumiere", emergency_numbers: null, assistant_token_hint: null, photo_motion: true, weekend_pct: 0, week_discount_pct: 0, month_discount_pct: 0 };
});

export type ApartmentCard = {
  id: number; slug: string; code: string; name: string; type: string; summary: string | null;
  surface: number | null; bedrooms: number; capacity: number;
  nightly_price: number | null; monthly_price: number | null; allow_short: boolean; allow_monthly: boolean;
  bathrooms: number; property_name: string; neighborhood: string | null; city: string; cover: string | null;
  rating?: number | null; reviews?: number; gallery?: string[];
  cleaning_fee?: number; deposit?: number; advance_months?: number; min_nights?: number;
};

export async function getPublishedApartments(): Promise<ApartmentCard[]> {
  return query<ApartmentCard>(`
    SELECT a.id, a.slug, a.code, a.name, a.type, a.summary, a.surface, a.bedrooms, a.bathrooms, a.capacity,
           a.nightly_price, a.monthly_price, a.allow_short, a.allow_monthly, a.cleaning_fee, a.deposit, a.advance_months, a.min_nights,
           p.name AS property_name, p.neighborhood, p.city,
           (SELECT COALESCE(thumb_url, url) FROM apartment_photos ph WHERE ph.apartment_id = a.id ORDER BY sort_order, id LIMIT 1) AS cover,
           (SELECT round(avg(rating)::numeric, 1)::float FROM reviews r WHERE r.apartment_id = a.id AND NOT r.hidden) AS rating,
           (SELECT count(*)::int FROM reviews r WHERE r.apartment_id = a.id AND NOT r.hidden) AS reviews,
           (SELECT COALESCE(array_agg(x.url ORDER BY x.sort_order, x.id), '{}') FROM (SELECT COALESCE(thumb_url, url) AS url, sort_order, id FROM apartment_photos ph
              WHERE ph.apartment_id = a.id ORDER BY sort_order, id LIMIT 5) x) AS gallery
    FROM apartments a JOIN buildings b ON b.id = a.building_id JOIN properties p ON p.id = b.property_id
    WHERE a.published AND NOT a.archived AND a.status = 'DISPONIBLE'
    ORDER BY p.name, a.code`);
}

export type Search = { quartier?: string; voyageurs?: number; sejour?: "nuit" | "mois"; arrivee?: string; depart?: string };

/** Recherche de l'accueil : filtre par quartier, capacité, type de séjour et dates réellement libres. */
export async function searchApartments(f: Search): Promise<ApartmentCard[]> {
  const isDate = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
  const start = isDate(f.arrivee) ? f.arrivee! : null;
  const end = isDate(f.depart) && start && f.depart! > start ? f.depart! : start ? addDays(start, 1) : null;
  return query<ApartmentCard>(`
    SELECT a.id, a.slug, a.code, a.name, a.type, a.summary, a.surface, a.bedrooms, a.bathrooms, a.capacity,
           a.nightly_price, a.monthly_price, a.allow_short, a.allow_monthly, a.cleaning_fee, a.deposit, a.advance_months, a.min_nights,
           p.name AS property_name, p.neighborhood, p.city,
           (SELECT COALESCE(thumb_url, url) FROM apartment_photos ph WHERE ph.apartment_id = a.id ORDER BY sort_order, id LIMIT 1) AS cover,
           (SELECT round(avg(rating)::numeric, 1)::float FROM reviews r WHERE r.apartment_id = a.id AND NOT r.hidden) AS rating,
           (SELECT count(*)::int FROM reviews r WHERE r.apartment_id = a.id AND NOT r.hidden) AS reviews,
           (SELECT COALESCE(array_agg(x.url ORDER BY x.sort_order, x.id), '{}') FROM (SELECT COALESCE(thumb_url, url) AS url, sort_order, id FROM apartment_photos ph
              WHERE ph.apartment_id = a.id ORDER BY sort_order, id LIMIT 5) x) AS gallery
    FROM apartments a JOIN buildings b ON b.id = a.building_id JOIN properties p ON p.id = b.property_id
    WHERE a.published AND NOT a.archived AND a.status = 'DISPONIBLE'
      AND ($1::text IS NULL OR p.neighborhood = $1)
      AND ($2::int IS NULL OR a.capacity >= $2)
      AND ($3::text IS NULL OR ($3 = 'nuit' AND a.allow_short AND a.nightly_price IS NOT NULL) OR ($3 = 'mois' AND a.allow_monthly AND a.monthly_price IS NOT NULL))
      AND ($4::date IS NULL OR NOT EXISTS (
            SELECT 1 FROM bookings bk WHERE bk.apartment_id = a.id AND bk.start_date < $5 AND bk.end_date > $4
              AND (bk.status = 'CONFIRMEE' OR (bk.status = 'EN_ATTENTE_PAIEMENT' AND bk.expires_at > now()))))
      AND ($4::date IS NULL OR NOT EXISTS (
            SELECT 1 FROM availability_blocks k WHERE k.apartment_id = a.id AND k.start_date < $5 AND k.end_date > $4))
    ORDER BY p.name, a.code`,
    [f.quartier || null, f.voyageurs && f.voyageurs > 0 ? f.voyageurs : null, f.sejour ?? null, start, end]);
}

export async function getNeighborhoods(): Promise<string[]> {
  return (await query<{ n: string }>(`SELECT DISTINCT p.neighborhood AS n FROM properties p JOIN buildings b ON b.property_id = p.id
    JOIN apartments a ON a.building_id = b.id WHERE a.published AND NOT a.archived AND p.neighborhood IS NOT NULL ORDER BY 1`)).map((r) => r.n);
}

/** Photo d'accueil : celle choisie dans les paramètres, sinon une vue de résidence, sinon la première photo. */
export async function getHeroPhoto(): Promise<string | null> {
  const r = await one<{ url: string }>(`
    SELECT ph.url FROM apartment_photos ph JOIN apartments a ON a.id = ph.apartment_id
    WHERE a.published AND NOT a.archived
    ORDER BY (ph.id = (SELECT hero_photo_id FROM company_settings WHERE id = 1)) DESC NULLS LAST,
             (ph.caption ILIKE '%résidence%') DESC, ph.sort_order, ph.id LIMIT 1`);
  return r?.url ?? null;
}

/** Disponibilité jour par jour (true = occupé) sur `days` jours, pour chaque appartement. */
export async function getAvailabilityStrips(ids: number[], days = 14): Promise<Record<number, boolean[]>> {
  if (ids.length === 0) return {};
  const from = todayISO(), to = addDays(from, days);
  const rows = await query<{ apartment_id: number; start: string; end: string }>(`
    SELECT apartment_id, start_date AS start, end_date AS "end" FROM bookings
    WHERE apartment_id = ANY($1) AND start_date < $3 AND end_date > $2
      AND (status = 'CONFIRMEE' OR (status = 'EN_ATTENTE_PAIEMENT' AND (expires_at IS NULL OR expires_at > now())))
    UNION ALL
    SELECT apartment_id, start_date, end_date FROM availability_blocks
    WHERE apartment_id = ANY($1) AND start_date < $3 AND end_date > $2`, [ids, from, to]);
  const out: Record<number, boolean[]> = {};
  for (const id of ids) out[id] = Array.from({ length: days }, () => false);
  for (const r of rows) for (let i = 0; i < days; i++) { const d = addDays(from, i); if (r.start <= d && r.end > d) out[r.apartment_id][i] = true; }
  return out;
}

export type ApartmentFull = ApartmentCard & {
  description: string | null; floor: number | null; status: string; published: boolean;
  cleaning_fee: number; deposit: number; advance_months: number; min_nights: number;
  building_name: string; property_address: string | null; property_description: string | null;
  photos: { id: number; url: string; thumb_url: string | null; caption: string | null; room: string | null }[];
  video_url: string | null; video_poster: string | null;
  amenities: string[];
};

export async function getApartmentBySlug(slug: string): Promise<ApartmentFull | null> {
  const a = await one<ApartmentFull>(`
    SELECT a.*, p.name AS property_name, p.neighborhood, p.city, p.address AS property_address,
           p.description AS property_description, b.name AS building_name
    FROM apartments a JOIN buildings b ON b.id = a.building_id JOIN properties p ON p.id = b.property_id
    WHERE a.slug = $1 AND NOT a.archived`, [slug]);
  if (!a) return null;
  a.photos = await query("SELECT id, url, thumb_url, caption, room FROM apartment_photos WHERE apartment_id = $1 ORDER BY sort_order, id", [a.id]);
  a.amenities = (await query<{ label: string }>("SELECT label FROM amenities WHERE apartment_id = $1 ORDER BY id", [a.id])).map((r) => r.label);
  return a;
}

/** Plages occupées [start, end[ : réservations actives + dates bloquées par le propriétaire. */
export async function getBlockedRanges(apartmentId: number, excludeBookingId?: number) {
  return query<{ start: string; end: string }>(`
    SELECT start_date AS start, end_date AS "end" FROM bookings
    WHERE apartment_id = $1 AND end_date > $2
      AND (status = 'CONFIRMEE' OR (status = 'EN_ATTENTE_PAIEMENT' AND (expires_at IS NULL OR expires_at > now())))
      AND ($3::int IS NULL OR id <> $3)
    UNION ALL
    SELECT start_date, end_date FROM availability_blocks WHERE apartment_id = $1 AND end_date > $2
    ORDER BY 1`, [apartmentId, todayISO(), excludeBookingId ?? null]);
}

export type PaymentMethod = {
  id: number; kind: string; label: string; account_name: string | null; number: string | null;
  instructions: string | null; active: boolean; sort_order: number;
};

export async function getPaymentMethods(activeOnly = true): Promise<PaymentMethod[]> {
  return query<PaymentMethod>(`SELECT * FROM payment_methods ${activeOnly ? "WHERE active" : ""} ORDER BY sort_order, id`);
}

/** Prochaine date libre (aujourd'hui ou plus tard) — affichée sur la fiche. */
export function nextFreeDate(ranges: { start: string; end: string }[]): string {
  let d = todayISO();
  const sorted = [...ranges].sort((a, b) => a.start.localeCompare(b.start));
  let moved = true;
  while (moved) {
    moved = false;
    for (const r of sorted) if (r.start <= d && r.end > d) { d = r.end; moved = true; }
  }
  return d;
}

export function horizon(): string {
  return addMonths(todayISO(), 12);
}

/** Photos de la vitrine (étoile dans la photothèque), sinon la plus belle photo de chaque appartement. Taille pleine. */
export async function getShowcase(limit = 6): Promise<{ url: string; apartment_id: number; room: string | null }[]> {
  const star = await query<{ url: string; apartment_id: number; room: string | null }>(`
    SELECT ph.url, ph.apartment_id, ph.room FROM apartment_photos ph JOIN apartments a ON a.id = ph.apartment_id
    WHERE ph.showcase AND a.published AND NOT a.archived ORDER BY random() LIMIT $1`, [limit]);
  if (star.length >= 2) return star;
  return query(`SELECT DISTINCT ON (a.id) ph.url, a.id AS apartment_id, ph.room FROM apartments a JOIN apartment_photos ph ON ph.apartment_id = a.id
    WHERE a.published AND NOT a.archived ORDER BY a.id, (ph.room = 'salon') DESC NULLS LAST, ph.sort_order, ph.id LIMIT $1`, [limit]);
}

export type ResidenceSpread = { id: number; name: string; neighborhood: string | null; city: string; intro: string | null; intro_en: string | null; photo: string | null; n: number; from: number | null };

/** Les résidences, chacune avec sa plus belle photo (en grand sur l'accueil). */
export async function getResidences(): Promise<ResidenceSpread[]> {
  return query<ResidenceSpread>(`
    SELECT p.id, p.name, p.neighborhood, p.city, p.area_intro AS intro, p.area_intro_en AS intro_en, count(DISTINCT a.id)::int AS n,
      min(a.nightly_price) FILTER (WHERE a.allow_short) AS "from",
      (SELECT ph.url FROM apartment_photos ph JOIN apartments a2 ON a2.id = ph.apartment_id JOIN buildings b2 ON b2.id = a2.building_id
        WHERE b2.property_id = p.id AND a2.published AND NOT a2.archived
        ORDER BY ph.showcase DESC, (ph.room IN ('residence','exterieur','vue')) DESC NULLS LAST, (ph.caption ILIKE '%résidence%') DESC, ph.sort_order, ph.id LIMIT 1) AS photo
    FROM properties p JOIN buildings b ON b.property_id = p.id JOIN apartments a ON a.building_id = b.id
    WHERE a.published AND NOT a.archived AND a.status = 'DISPONIBLE'
    GROUP BY p.id ORDER BY p.name`);
}

export type HomePhoto = { url: string; room: string | null; caption: string | null; apartment_id: number; showcase: boolean };

/** Photos pour l'accueil : un peu de chaque appartement, mises en vitrine d'abord, alternées d'un appartement à l'autre. */
export async function getHomePhotos(limit = 10): Promise<HomePhoto[]> {
  const rows = await query<HomePhoto & { rk: number }>(`
    SELECT ph.url, ph.room, ph.caption, ph.apartment_id, ph.showcase,
      row_number() OVER (PARTITION BY ph.apartment_id ORDER BY ph.showcase DESC, ph.sort_order, ph.id)::int AS rk
    FROM apartment_photos ph JOIN apartments a ON a.id = ph.apartment_id
    WHERE a.published AND NOT a.archived ORDER BY rk, ph.apartment_id`);
  return rows.slice(0, limit).map(({ rk: _rk, ...p }) => p);
}

/** Visite pièce par pièce : l'appartement qui a le plus de photos, une photo par pièce. */
export async function getRoomTour(limit = 6): Promise<{ apartment_id: number; photos: HomePhoto[] } | null> {
  const best = (await query<{ id: number }>(`SELECT a.id FROM apartments a JOIN apartment_photos ph ON ph.apartment_id = a.id
    WHERE a.published AND NOT a.archived GROUP BY a.id ORDER BY count(*) DESC, a.id LIMIT 1`))[0];
  if (!best) return null;
  const photos = await query<HomePhoto>(`
    SELECT url, room, caption, apartment_id, showcase FROM (
      SELECT DISTINCT ON (COALESCE(room, id::text)) url, room, caption, apartment_id, showcase, sort_order, id
      FROM apartment_photos WHERE apartment_id = $1 ORDER BY COALESCE(room, id::text), showcase DESC, sort_order, id) x
    ORDER BY showcase DESC, sort_order, id LIMIT $2`, [best.id, limit]);
  return photos.length >= 3 ? { apartment_id: best.id, photos } : null;
}
