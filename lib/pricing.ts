// Calcul du prix d'un séjour. Utilisé côté client (aperçu) ET côté serveur (montant officiel).
import { addDays, addMonths, diffDays, parseISO } from "./dates";
import { fcfa as fcfaFr } from "./format";

/** Règles de prix de l'entreprise (Paramètres → Tarifs et promos). */
export type PricingRules = {
  weekendPct: number;        // nuits du vendredi et du samedi
  weekDiscountPct: number;   // à partir de 7 nuits
  monthDiscountPct: number;  // à partir de 28 nuits
  periods: { name: string; start: string; end: string; pct: number }[]; // fêtes, haute saison… (l'appartement d'abord)
};
export const NO_RULES: PricingRules = { weekendPct: 0, weekDiscountPct: 0, monthDiscountPct: 0, periods: [] };

export type Promo = { code: string; pct: number | null; amount: number | null; minNights: number; stays: "TOUS" | "NUIT" | "MOIS" };

export type PriceLine = { label: string; amount: number };

export type PricedApartment = {
  nightly_price: number | null;
  monthly_price: number | null;
  cleaning_fee: number;
  deposit: number;
  advance_months: number;
  min_nights: number;
  allow_short: boolean;
  allow_monthly: boolean;
};

export type StayMode = "nuit" | "mois";

export type Quote = {
  ok: true;
  stayType: "COURT" | "MOYEN" | "LONG";
  startDate: string;
  endDate: string;
  nights: number | null;
  months: number | null;
  unitPrice: number;
  subtotal: number;
  cleaningFee: number;
  deposit: number;
  advanceMonths: number;
  total: number;
  dueNow: number;
  schedule: { dueDate: string; amount: number; label: string }[];
  /** détail affiché au client : nuits par tarif, remises */
  lines: PriceLine[];
  gross: number;      // avant remises
  discount: number;   // total des remises
  promo: string | null;
  promoNote: string | null; // pourquoi le code ne s'applique pas
};

export type QuoteError = { ok: false; error: string };

export const LONG_FROM_MONTHS = 6;

const round100 = (n: number) => Math.round(n / 100) * 100;

type L = "fr" | "en";
const W = {
  fr: {
    noStart: "Choisissez une date d'arrivée.", noNight: "Cet appartement ne se loue pas à la nuit.", noEnd: "Choisissez une date de départ.",
    endAfter: "La date de départ doit être après l'arrivée.", minN: (n: number) => `Séjour minimum : ${n} nuits.`, tooLong: "Pour plus d'un an, choisissez la location au mois.",
    noMonth: "Cet appartement ne se loue pas au mois.", oneMonth: "Choisissez une durée d'au moins 1 mois.", max36: "Pour plus de 36 mois, contactez-nous.",
    nights: (n: number) => `${n} nuit${n > 1 ? "s" : ""}`, weekend: "week-end", longDisc: (k: string, p: number) => `Remise ${k} nuits et plus (−${p} %)`,
    cleaning: "Frais de ménage", months: (n: number) => `${n} mois`, perMonth: (p: number) => `(−${p} % sur chaque loyer)`, firstMonth: "(sur le 1er loyer)",
    deposit: "Caution (remboursable)", onlyNight: "Ce code ne s'applique qu'aux séjours à la nuit.", onlyMonth: "Ce code ne s'applique qu'aux locations au mois.",
    minCode: (n: number) => `Ce code demande au moins ${n} nuits.`,
  },
  en: {
    noStart: "Choose a check-in date.", noNight: "This apartment isn't rented by the night.", noEnd: "Choose a check-out date.",
    endAfter: "Check-out must be after check-in.", minN: (n: number) => `Minimum stay: ${n} nights.`, tooLong: "For more than a year, choose the monthly option.",
    noMonth: "This apartment isn't rented by the month.", oneMonth: "Choose at least 1 month.", max36: "For more than 36 months, please contact us.",
    nights: (n: number) => `${n} night${n > 1 ? "s" : ""}`, weekend: "weekend", longDisc: (k: string, p: number) => `${k}+ nights discount (−${p}%)`,
    cleaning: "Cleaning fee", months: (n: number) => `${n} month${n > 1 ? "s" : ""}`, perMonth: (p: number) => `(−${p}% on each month)`, firstMonth: "(on the 1st month)",
    deposit: "Security deposit (refundable)", onlyNight: "This code only applies to nightly stays.", onlyMonth: "This code only applies to monthly stays.",
    minCode: (n: number) => `This code requires at least ${n} nights.`,
  },
};

function promoProblem(p: Promo, mode: StayMode, nights: number | null, w: typeof W.fr): string | null {
  if (p.stays === "NUIT" && mode !== "nuit") return w.onlyNight;
  if (p.stays === "MOIS" && mode !== "mois") return w.onlyMonth;
  if (mode === "nuit" && nights !== null && nights < p.minNights) return w.minCode(p.minNights);
  return null;
}

export function quote(
  a: PricedApartment,
  mode: StayMode,
  startDate: string,
  opts: { endDate?: string; months?: number; rules?: PricingRules; promo?: Promo | null; lang?: L; money?: (n: number) => string }
): Quote | QuoteError {
  const rules = opts.rules ?? NO_RULES;
  const w = W[opts.lang ?? "fr"];
  const fcfa = opts.money ?? fcfaFr;
  if (!startDate) return { ok: false, error: w.noStart };

  if (mode === "nuit") {
    if (!a.allow_short || !a.nightly_price) return { ok: false, error: w.noNight };
    if (!opts.endDate) return { ok: false, error: w.noEnd };
    const nights = diffDays(startDate, opts.endDate);
    if (nights <= 0) return { ok: false, error: w.endAfter };
    if (nights < a.min_nights) return { ok: false, error: w.minN(a.min_nights) };
    if (nights > 366) return { ok: false, error: w.tooLong };

    // prix de chaque nuit : week-end et périodes spéciales
    const groups = new Map<string, { label: string; price: number; n: number }>();
    let gross = 0;
    for (let d = startDate; d < opts.endDate; d = addDays(d, 1)) {
      const dow = parseISO(d).getUTCDay();
      const weekend = rules.weekendPct !== 0 && (dow === 5 || dow === 6);
      const period = rules.periods.find((p) => p.start <= d && d < p.end);
      const pct = (weekend ? rules.weekendPct : 0) + (period?.pct ?? 0);
      const price = pct === 0 ? a.nightly_price : Math.max(0, round100(a.nightly_price * (1 + pct / 100)));
      const label = period ? period.name : weekend ? w.weekend : "";
      const key = `${label}|${price}`;
      const g = groups.get(key) ?? { label, price, n: 0 };
      g.n++; groups.set(key, g); gross += price;
    }
    const lines: PriceLine[] = [...groups.values()].map((g) =>
      ({ label: `${fcfa(g.price)} × ${w.nights(g.n)}${g.label ? ` (${g.label})` : ""}`, amount: g.price * g.n }));

    let discount = 0;
    const long = nights >= 28 && rules.monthDiscountPct > 0 ? rules.monthDiscountPct : nights >= 7 && rules.weekDiscountPct > 0 ? rules.weekDiscountPct : 0;
    if (long) {
      const d = Math.round((gross * long) / 100);
      lines.push({ label: w.longDisc(nights >= 28 && rules.monthDiscountPct > 0 ? "28" : "7", long), amount: -d });
      discount += d;
    }
    let promo: string | null = null, promoNote: string | null = null;
    if (opts.promo) {
      promoNote = promoProblem(opts.promo, mode, nights, w);
      if (!promoNote) {
        const base = gross - discount;
        const d = opts.promo.pct ? Math.round((base * opts.promo.pct) / 100) : Math.min(opts.promo.amount ?? 0, base);
        lines.push({ label: `Code ${opts.promo.code}${opts.promo.pct ? ` (−${opts.promo.pct} %)` : ""}`, amount: -d });
        discount += d; promo = opts.promo.code;
      }
    }
    const subtotal = gross - discount;
    if (a.cleaning_fee > 0) lines.push({ label: w.cleaning, amount: a.cleaning_fee });
    const total = subtotal + a.cleaning_fee;
    return {
      ok: true, stayType: "COURT", startDate, endDate: opts.endDate, nights, months: null,
      unitPrice: Math.round(gross / nights), subtotal, cleaningFee: a.cleaning_fee, deposit: 0, advanceMonths: 0,
      total, dueNow: total, schedule: [], lines, gross, discount, promo, promoNote,
    };
  }

  if (!a.allow_monthly || !a.monthly_price) return { ok: false, error: w.noMonth };
  const months = Math.floor(opts.months ?? 0);
  if (months < 1) return { ok: false, error: w.oneMonth };
  if (months > 36) return { ok: false, error: w.max36 };
  const endDate = addMonths(startDate, months);
  const advance = Math.min(Math.max(a.advance_months, 1), months);
  const gross = months * a.monthly_price;
  let rent = a.monthly_price;
  let promo: string | null = null, promoNote: string | null = null;
  const lines: PriceLine[] = [{ label: `${fcfa(a.monthly_price)} × ${w.months(months)}`, amount: gross }];
  if (opts.promo) {
    promoNote = promoProblem(opts.promo, mode, null, w);
    if (!promoNote) { promo = opts.promo.code; if (opts.promo.pct) rent = Math.max(0, round100(a.monthly_price * (1 - opts.promo.pct / 100))); }
  }
  const schedule = Array.from({ length: months }, (_, i) => ({
    dueDate: addMonths(startDate, i),
    amount: rent,
    label: `Loyer mois ${i + 1}`,
  }));
  if (promo && opts.promo?.amount) schedule[0].amount = Math.max(0, rent - opts.promo.amount);
  const subtotal = schedule.reduce((t, x) => t + x.amount, 0);
  const discount = gross - subtotal;
  if (discount > 0) lines.push({ label: `Code ${promo} ${opts.promo?.pct ? w.perMonth(opts.promo.pct) : w.firstMonth}`, amount: -discount });
  if (a.deposit > 0) lines.push({ label: w.deposit, amount: a.deposit });
  return {
    ok: true,
    stayType: months >= LONG_FROM_MONTHS ? "LONG" : "MOYEN",
    startDate, endDate, nights: null, months,
    unitPrice: rent, subtotal, cleaningFee: 0, deposit: a.deposit, advanceMonths: advance,
    total: subtotal + a.deposit,
    dueNow: schedule.slice(0, advance).reduce((t, x) => t + x.amount, 0) + a.deposit,
    schedule, lines, gross, discount, promo, promoNote,
  };
}
