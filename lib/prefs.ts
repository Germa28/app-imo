// Préférences d'affichage du visiteur (langue, euros) : cookie « prefs », sinon langue du navigateur.
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { DICT, moneyL, fmtDate, type Lang, type Prefs } from "./i18n";

export const PREFS_COOKIE = "prefs";

export const getPrefs = cache(async (): Promise<Prefs> => {
  const raw = (await cookies()).get(PREFS_COOKIE)?.value ?? "";
  const m = raw.match(/^(fr|en)\.(0|1)$/);
  if (m) return { lang: m[1] as Lang, eur: m[2] === "1" };
  const al = ((await headers()).get("accept-language") ?? "").toLowerCase();
  const en = al.startsWith("en");
  return { lang: en ? "en" : "fr", eur: en };
});

/** Tout ce qu'une page serveur du site public utilise pour s'afficher dans la bonne langue. */
export async function getI18n() {
  const p = await getPrefs();
  return {
    ...p, prefs: p, t: DICT[p.lang],
    money: (n: number | null | undefined) => moneyL(n, p),
    date: (d: string, o?: { day?: boolean; year?: boolean }) => fmtDate(d, p.lang, o),
  };
}
