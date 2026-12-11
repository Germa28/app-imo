// Services en plus (navette, départ tardif, ménage…) : calcul commun au navigateur et au serveur.
export type ServiceUnit = "SEJOUR" | "NUIT" | "PERSONNE" | "UNITE";
export type Service = {
  id: number; name: string; name_en: string | null; description: string | null; description_en: string | null;
  icon: string; price: number; unit: ServiceUnit; max_qty: number; notice_hours: number; bookable: boolean; during_stay: boolean;
};
export type ServicePick = { id: number; qty: number };

export const SERVICE_ICONS = ["car", "basket", "clock", "sunrise", "sparkles", "coffee", "baby", "shirt", "utensils", "flower", "plane", "key"] as const;

export const UNIT_LABEL: Record<ServiceUnit, { fr: string; en: string }> = {
  SEJOUR: { fr: "par séjour", en: "per stay" },
  NUIT: { fr: "par nuit", en: "per night" },
  PERSONNE: { fr: "par personne", en: "per guest" },
  UNITE: { fr: "l'unité", en: "each" },
};

/** Prix total d'un service pour un séjour donné. */
export function serviceTotal(s: Pick<Service, "price" | "unit" | "max_qty">, qty: number, nights: number, guests: number): number {
  const q = Math.max(1, Math.min(s.unit === "UNITE" ? s.max_qty : 1, Math.floor(qty) || 1));
  const mult = s.unit === "NUIT" ? Math.max(1, nights) : s.unit === "PERSONNE" ? Math.max(1, guests) : q;
  return s.price * mult;
}

/** Le service peut-il encore être demandé pour une arrivée à cette date (arrivée à 14 h, heure de Cotonou) ? */
export function serviceOpen(s: Pick<Service, "notice_hours">, startDate: string, now = Date.now()): boolean {
  const arrival = Date.parse(`${startDate}T14:00:00+01:00`);
  return arrival - now >= s.notice_hours * 3600_000;
}

export const serviceName = (s: Pick<Service, "name" | "name_en">, lang: "fr" | "en") => (lang === "en" && s.name_en) || s.name;
export const serviceDesc = (s: Pick<Service, "description" | "description_en">, lang: "fr" | "en") => (lang === "en" && s.description_en) || s.description;

export function parsePicks(raw: string | null | undefined): ServicePick[] {
  try {
    const v = JSON.parse(raw || "[]");
    if (!Array.isArray(v)) return [];
    return v.slice(0, 20).map((x) => ({ id: Number(x.id), qty: Number(x.qty) || 1 })).filter((x) => Number.isInteger(x.id) && x.id > 0);
  } catch { return []; }
}
