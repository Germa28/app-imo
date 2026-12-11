import { randomInt } from "node:crypto";
import { tx } from "./db";
import { quote, type StayMode, type Quote } from "./pricing";
import { todayISO, addMonths, addDays } from "./dates";
import { findConflicts, describeConflicts, lockApartment, isOverlapError } from "./availability";
import { recordBookingPayment, LedgerError } from "./ledger";
import { onBookingCreated } from "./notify/events";
import { getPricingRules, findPromo } from "./pricing-db";
import { serviceTotal, serviceOpen, type Service } from "./services";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O, 1/I

export function newReference(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `RES-${s}`;
}

export type BookingInput = {
  apartmentId: number;
  mode: StayMode;
  startDate: string;
  endDate?: string;
  months?: number;
  guests: number;
  fullName: string;
  phone: string;
  email?: string;
  message?: string;
  paymentMethodId?: number | null;
  source?: string;
  createdBy?: number | null;
  clientIp?: string | null;
  /** Client connecté à son compte : la réservation lui est rattachée directement. */
  accountClientId?: number | null;
  promoCode?: string | null;
  /** Services en plus choisis (navette, départ tardif…) */
  services?: { id: number; qty: number }[];
  /** Réservé à l'équipe : */
  staff?: {
    unitPriceOverride?: number | null; // prix négocié
    allowPastStart?: boolean;          // enregistrer un séjour déjà commencé
    payment?: { amount: number; method: string; reference?: string | null } | null; // payé sur place
  };
};

export class BookingError extends Error {}

// Anti-abus : un visiteur ne peut pas bloquer tout le calendrier avec de fausses réservations.
const MAX_PENDING_PER_PHONE = 2;
const MAX_BOOKINGS_PER_IP_PER_HOUR = 4;

/**
 * Crée une réservation en attente de paiement (ou confirmée si l'équipe saisit un paiement).
 * Un verrou par appartement + la contrainte PostgreSQL empêchent tout chevauchement.
 */
export async function createBooking(input: BookingInput): Promise<{ reference: string; quote: Quote; id: number }> {
  const staff = input.staff;
  if (!input.fullName.trim()) throw new BookingError("Indiquez le nom du client.");
  if (input.fullName.length > 120 || (input.message ?? "").length > 1000) throw new BookingError("Texte trop long.");
  if (input.phone.replace(/\D/g, "").length < 8) throw new BookingError("Indiquez un numéro de téléphone valide.");
  const minStart = staff?.allowPastStart ? addDays(todayISO(), -60) : todayISO();
  if (!input.startDate || input.startDate < minStart) throw new BookingError("La date d'arrivée est déjà passée.");
  if (input.startDate > addMonths(todayISO(), 12)) throw new BookingError("Les réservations sont ouvertes sur 12 mois.");

  try {
    return await tx(async (c) => {
      if (!staff) {
        const phoneDigits = input.phone.replace(/\D/g, "").slice(-8);
        const { rows: [abuse] } = await c.query(
          `SELECT
             (SELECT count(*) FROM bookings b JOIN clients cl ON cl.id = b.client_id
              WHERE right(regexp_replace(cl.phone, '\\D', '', 'g'), 8) = $1
                AND b.status = 'EN_ATTENTE_PAIEMENT' AND b.expires_at > now()) AS by_phone,
             (SELECT count(*) FROM bookings WHERE client_ip = $2 AND created_at > now() - interval '1 hour') AS by_ip`,
          [phoneDigits, input.clientIp ?? "?"]);
        if (abuse.by_phone >= MAX_PENDING_PER_PHONE)
          throw new BookingError("Vous avez déjà des réservations en attente de paiement. Réglez-les ou contactez-nous sur WhatsApp.");
        if (input.clientIp && abuse.by_ip >= MAX_BOOKINGS_PER_IP_PER_HOUR)
          throw new BookingError("Trop de réservations en peu de temps. Réessayez plus tard ou contactez-nous.");
      }

      await lockApartment(c, input.apartmentId);
      const { rows: [apt] } = await c.query(
        `SELECT a.*, s.hold_hours FROM apartments a, company_settings s
         WHERE a.id = $1 AND s.id = 1 AND NOT a.archived ${staff ? "" : "AND a.published AND a.status = 'DISPONIBLE'"}`,
        [input.apartmentId]);
      if (!apt) throw new BookingError("Cet appartement n'est pas disponible à la réservation.");
      if (!Number.isInteger(input.guests) || input.guests < 1 || input.guests > apt.capacity)
        throw new BookingError(`Cet appartement accueille ${apt.capacity} personne(s) au maximum.`);

      // Prix négocié par l'équipe : on l'applique au bon tarif et on autorise les deux modes.
      const priced = staff?.unitPriceOverride
        ? { ...apt, allow_short: true, allow_monthly: true, min_nights: 1,
            nightly_price: input.mode === "nuit" ? staff.unitPriceOverride : apt.nightly_price,
            monthly_price: input.mode === "mois" ? staff.unitPriceOverride : apt.monthly_price }
        : apt;
      if (staff && !staff.unitPriceOverride && !(input.mode === "nuit" ? apt.nightly_price : apt.monthly_price))
        throw new BookingError(`Cet appartement n'a pas de tarif ${input.mode === "nuit" ? "à la nuit" : "au mois"} : indiquez un prix dans le champ « Prix ».`);
      // prix variables (week-end, périodes, longue durée) : pas pour un prix négocié par l'équipe
      const rules = staff?.unitPriceOverride ? undefined : await getPricingRules(apt.id, c);
      let promoId: number | null = null, promo = null;
      if (input.promoCode?.trim()) {
        const f = await findPromo(input.promoCode, c);
        if ("error" in f) throw new BookingError(f.error);
        promoId = f.id; promo = f.promo;
      }
      const q = quote(priced, input.mode, input.startDate, { endDate: input.endDate, months: input.months, rules, promo });
      if (!q.ok) throw new BookingError(q.error);
      if (promo && !q.promo) throw new BookingError(q.promoNote ?? "Ce code promo ne s'applique pas à ce séjour.");
      if (promoId) {
        // compte l'utilisation ; refusé si le plafond vient d'être atteint par quelqu'un d'autre
        const { rowCount } = await c.query(`UPDATE promo_codes SET used_count = used_count + 1
          WHERE id = $1 AND (max_uses IS NULL OR used_count < max_uses)`, [promoId]);
        if (!rowCount) throw new BookingError("Ce code a déjà été utilisé le nombre de fois prévu.");
      }

      const conflicts = await findConflicts(c, apt.id, q.startDate, q.endDate);
      if (conflicts.length) {
        throw new BookingError(staff
          ? `Dates indisponibles : ${describeConflicts(conflicts)}.`
          : "Ces dates ne sont plus disponibles. Choisissez d'autres dates.");
      }

      const client = input.accountClientId
        ? { id: input.accountClientId }
        : (await c.query(`INSERT INTO clients (full_name, phone, email) VALUES ($1, $2, $3) RETURNING id`,
            [input.fullName.trim(), input.phone.trim(), input.email?.trim() || null])).rows[0];

      // services en plus : prix relus en base (jamais ceux envoyés par le navigateur)
      const picked: { s: Service; qty: number; total: number }[] = [];
      if (input.services?.length) {
        const ids = [...new Set(input.services.map((x) => x.id))];
        const { rows: cat } = await c.query(`SELECT * FROM services WHERE id = ANY($1) AND active AND (bookable OR $2)`, [ids, !!staff]);
        for (const p of input.services) {
          const sv = cat.find((x: Service) => x.id === p.id);
          if (!sv) continue;
          if (!staff && !serviceOpen(sv, q.startDate)) throw new BookingError(`« ${sv.name} » doit être demandé au moins ${sv.notice_hours} h avant l'arrivée.`);
          const nights = q.nights ?? Math.round((Date.parse(q.endDate) - Date.parse(q.startDate)) / 864e5);
          picked.push({ s: sv, qty: sv.unit === "UNITE" ? Math.max(1, Math.min(sv.max_qty, p.qty)) : 1, total: serviceTotal(sv, p.qty, nights, input.guests) });
        }
      }
      const servicesTotal = picked.reduce((n, x) => n + x.total, 0);
      const lines = [...q.lines, ...picked.map((x) => ({ label: x.qty > 1 ? `${x.s.name} × ${x.qty}` : x.s.name, amount: x.total }))];

      const reference = newReference();
      const { rows: [b] } = await c.query(
        `INSERT INTO bookings (reference, apartment_id, client_id, stay_type, start_date, end_date, nights, months, guests,
           unit_price, subtotal, cleaning_fee, deposit, total, due_now, message, payment_method_id, source, created_by,
           client_ip, expires_at, promo_code_id, discount, price_detail, services_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20, now() + make_interval(hours => $21), $22, $23, $24, $25)
         RETURNING id`,
        [reference, apt.id, client.id, q.stayType, q.startDate, q.endDate, q.nights, q.months, input.guests,
         q.unitPrice, q.subtotal, q.cleaningFee, q.deposit, q.total + servicesTotal, q.dueNow + servicesTotal, input.message?.trim() || null,
         input.paymentMethodId ?? null, input.source ?? "site", input.createdBy ?? null, input.clientIp ?? null, apt.hold_hours,
         promoId, q.discount, JSON.stringify(lines), servicesTotal]);
      for (const x of picked) {
        await c.query(`INSERT INTO booking_services (booking_id, service_id, label, qty, unit_price, total) VALUES ($1,$2,$3,$4,$5,$6)`,
          [b.id, x.s.id, x.s.name, x.qty, x.s.price, x.total]);
      }

      for (const s of q.schedule) {
        await c.query(`INSERT INTO rent_schedules (booking_id, due_date, amount, label) VALUES ($1,$2,$3,$4)`, [b.id, s.dueDate, s.amount, s.label]);
      }
      if (staff?.payment && staff.payment.amount > 0) {
        // la confirmation (et son reçu) est notifiée par recordBookingPayment
        await recordBookingPayment(c, { bookingId: b.id, amount: staff.payment.amount, method: staff.payment.method,
          reference: staff.payment.reference, userId: input.createdBy });
      } else {
        await onBookingCreated(c, b.id);
      }
      return { reference, quote: q, id: b.id };
    });
  } catch (e) {
    if (isOverlapError(e)) throw new BookingError("Ces dates ne sont plus disponibles. Choisissez d'autres dates.");
    if (e instanceof LedgerError) throw new BookingError(e.message);
    throw e;
  }
}
