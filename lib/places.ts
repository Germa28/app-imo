// Quartier : lieux utiles autour d'une résidence (gérés dans l'admin).
export const PLACE_CATS: Record<string, { fr: string; en: string; icon: string }> = {
  RESTAURANT: { fr: "Restaurant", en: "Restaurant", icon: "utensils" },
  SUPERMARCHE: { fr: "Supermarché", en: "Supermarket", icon: "cart" },
  PHARMACIE: { fr: "Pharmacie", en: "Pharmacy", icon: "pill" },
  PLAGE: { fr: "Plage", en: "Beach", icon: "waves" },
  BANQUE: { fr: "Banque / DAB", en: "Bank / ATM", icon: "bank" },
  CAFE: { fr: "Café / bar", en: "Café / bar", icon: "coffee" },
  SANTE: { fr: "Clinique / hôpital", en: "Clinic / hospital", icon: "cross" },
  SPORT: { fr: "Sport", en: "Sport", icon: "dumbbell" },
  CULTURE: { fr: "Culture / sortie", en: "Culture / going out", icon: "ticket" },
  TRANSPORT: { fr: "Transport", en: "Transport", icon: "bus" },
  AUTRE: { fr: "Autre", en: "Other", icon: "pin" },
};
export type Place = { id: number; name: string; category: string; walk_minutes: number | null; drive_minutes: number | null; note: string | null; note_en: string | null };
