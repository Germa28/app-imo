"use client";
import { createContext, useContext } from "react";
import { DICT, moneyL, fmtDate, type Prefs } from "@/lib/i18n";

const Ctx = createContext<Prefs>({ lang: "fr", eur: false });

export function PrefsProvider({ value, children }: { value: Prefs; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Langue et format des montants dans les composants client du site public. */
export function useI18n() {
  const p = useContext(Ctx);
  return {
    ...p, prefs: p, t: DICT[p.lang],
    money: (n: number | null | undefined) => moneyL(n, p),
    date: (d: string, o?: { day?: boolean; year?: boolean }) => fmtDate(d, p.lang, o),
  };
}
