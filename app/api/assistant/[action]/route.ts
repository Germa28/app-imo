// GET /api/assistant/catalogue
// GET /api/assistant/disponibilites?arrivee=2026-12-20&depart=2026-12-23&voyageurs=2   (ou &mois=3 sans départ)
// GET /api/assistant/reservation?reference=RES-XXXXXX&telephone=0196000000
import { query, one, tx } from "@/lib/db";
import { checkAssistantToken, site } from "@/lib/assistant";
import { getSettings } from "@/lib/data";
import { quote } from "@/lib/pricing";
import { getPricingRules } from "@/lib/pricing-db";
import { findConflicts } from "@/lib/availability";
import { todayISO, addMonths, formatDate } from "@/lib/dates";
import { fcfa } from "@/lib/format";
import { UNIT_LABEL } from "@/lib/services";

export const dynamic = "force-dynamic";
const ISO = /^\d{4}-\d{2}-\d{2}$/;

async function apartments() {
  return query(`
    SELECT a.id, a.slug, a.name, a.type, a.capacity, a.bedrooms, a.bathrooms, a.surface, a.nightly_price, a.monthly_price, a.cleaning_fee, a.deposit,
           a.advance_months, a.min_nights, a.allow_short, a.allow_monthly, a.summary, p.name AS residence, p.neighborhood, p.city,
           (SELECT string_agg(m.label, ', ' ORDER BY m.label) FROM amenities m WHERE m.apartment_id = a.id) AS equipements
    FROM apartments a JOIN buildings b ON b.id = a.building_id JOIN properties p ON p.id = b.property_id
    WHERE a.published AND NOT a.archived AND a.status = 'DISPONIBLE' ORDER BY a.nightly_price NULLS LAST, a.monthly_price`);
}

export async function GET(req: Request, { params }: { params: Promise<{ action: string }> }) {
  if (!(await checkAssistantToken(req))) return Response.json({ erreur: "Jeton invalide." }, { status: 401 });
  const action = (await params).action;
  const u = new URL(req.url).searchParams;

  if (action === "catalogue") {
    const [s, apts, services, methods] = await Promise.all([
      getSettings(), apartments(),
      query(`SELECT name, description, price, unit FROM services WHERE active AND bookable ORDER BY sort_order`),
      query(`SELECT label FROM payment_methods WHERE active ORDER BY sort_order`),
    ]);
    return Response.json({
      entreprise: { nom: s.name, telephone: s.phone, adresse: s.address, site: site("/"), delai_paiement_heures: s.hold_hours },
      regles: "Réservation en ligne sans compte. Les dates sont bloquées pendant le délai de paiement. Paiement par Mobile Money (MTN, Moov, Celtiis), virement ou à l'agence. Arrivée en général à partir de 14 h, départ avant 11 h.",
      moyens_de_paiement: methods.map((m) => m.label),
      appartements: apts.map((a) => ({
        nom: a.name, type: a.type, residence: a.residence, quartier: a.neighborhood, ville: a.city,
        personnes_max: a.capacity, chambres: a.bedrooms, salles_de_bain: a.bathrooms, surface_m2: a.surface,
        prix_nuit: a.allow_short && a.nightly_price ? fcfa(a.nightly_price) : null, sejour_minimum_nuits: a.min_nights,
        prix_mois: a.allow_monthly && a.monthly_price ? fcfa(a.monthly_price) : null,
        frais_menage: a.cleaning_fee ? fcfa(a.cleaning_fee) : null, caution: a.deposit ? fcfa(a.deposit) : null,
        resume: a.summary, equipements: a.equipements, lien: site(`/appartements/${a.slug}`),
      })),
      services_en_plus: services.map((x) => ({ nom: x.name, description: x.description, prix: `${fcfa(x.price)} ${UNIT_LABEL[x.unit as keyof typeof UNIT_LABEL].fr}` })),
    });
  }

  if (action === "disponibilites") {
    const start = u.get("arrivee") ?? "", end = u.get("depart") ?? "", months = Number(u.get("mois") ?? 0), guests = Number(u.get("voyageurs") ?? 1) || 1;
    if (!ISO.test(start) || start < todayISO() || start > addMonths(todayISO(), 12))
      return Response.json({ erreur: "Date d'arrivée invalide (format AAAA-MM-JJ, dans les 12 prochains mois)." }, { status: 400 });
    const mode = ISO.test(end) ? "nuit" : months > 0 ? "mois" : null;
    if (!mode) return Response.json({ erreur: "Indiquez une date de départ (depart=AAAA-MM-JJ) ou un nombre de mois (mois=3)." }, { status: 400 });
    const out = [];
    for (const a of await apartments()) {
      if (a.capacity < guests) continue;
      const q = quote(a, mode, start, { endDate: mode === "nuit" ? end : undefined, months: mode === "mois" ? months : undefined, rules: await getPricingRules(a.id) });
      if (!q.ok) continue;
      const conflicts = await tx((c) => findConflicts(c, a.id, q.startDate, q.endDate));
      if (conflicts.length) continue;
      out.push({
        nom: a.name, type: a.type, quartier: a.neighborhood, personnes_max: a.capacity,
        sejour: mode === "nuit" ? `${q.nights} nuit(s), du ${formatDate(q.startDate)} au ${formatDate(q.endDate)}` : `${months} mois à partir du ${formatDate(q.startDate)}`,
        total: fcfa(q.total), a_payer_pour_confirmer: fcfa(q.dueNow),
        detail: q.lines.map((l) => `${l.label} : ${fcfa(l.amount)}`).join(" · "),
        lien_reservation: site(`/appartements/${a.slug}?arrivee=${q.startDate}${mode === "nuit" ? `&depart=${q.endDate}` : ""}#reserver`),
      });
    }
    return Response.json({ voyageurs: guests, disponibles: out, nombre: out.length, voir_le_site: site(`/?arrivee=${start}${mode === "nuit" ? `&depart=${end}` : ""}`) });
  }

  if (action === "reservation") {
    const ref = (u.get("reference") ?? "").toUpperCase().trim(), tel = (u.get("telephone") ?? "").replace(/\D/g, "").slice(-8);
    if (!/^RES-[A-Z0-9]{6}$/.test(ref) || tel.length < 8)
      return Response.json({ erreur: "Indiquez la référence (RES-XXXXXX) et le téléphone utilisé pour réserver." }, { status: 400 });
    const b = await one(`SELECT b.reference, b.status, b.start_date, b.end_date, b.due_now, a.name AS apt, c.phone
      FROM bookings b JOIN apartments a ON a.id = b.apartment_id JOIN clients c ON c.id = b.client_id WHERE b.reference = $1`, [ref]);
    if (!b || String(b.phone).replace(/\D/g, "").slice(-8) !== tel)
      return Response.json({ erreur: "Aucune réservation avec cette référence et ce téléphone." }, { status: 404 });
    const label: Record<string, string> = { EN_ATTENTE_PAIEMENT: "en attente de paiement", CONFIRMEE: "confirmée", TERMINEE: "séjour terminé", ANNULEE: "annulée", EXPIREE: "expirée (non payée à temps)" };
    return Response.json({
      reference: b.reference, appartement: b.apt, statut: label[b.status] ?? b.status,
      arrivee: formatDate(b.start_date), depart: formatDate(b.end_date),
      a_payer: b.status === "EN_ATTENTE_PAIEMENT" ? fcfa(b.due_now) : null,
      lien: site(b.status === "CONFIRMEE" ? `/compte/sejour/${b.reference}` : `/reservation/${b.reference}`),
    });
  }

  return Response.json({ erreur: "Action inconnue : catalogue, disponibilites ou reservation." }, { status: 404 });
}
