"use client";
import { Globe } from "lucide-react";
import { useI18n } from "./Prefs";

/** Sélecteur FR / EN et affichage des euros : enregistré dans le navigateur, la page se recharge aussitôt. */
export default function LangSwitch() {
  const { lang, eur, t } = useI18n();
  function set(l: "fr" | "en", e: boolean) {
    document.cookie = `prefs=${l}.${e ? 1 : 0}; path=/; max-age=31536000; samesite=lax`;
    window.location.reload();
  }
  return (
    <div className="lang-switch">
      <Globe className="ico-sm" aria-hidden />
      <button type="button" onClick={() => set("fr", eur)} className={lang === "fr" ? "on" : ""} aria-pressed={lang === "fr"} lang="fr">FR</button>
      <button type="button" onClick={() => set("en", eur)} className={lang === "en" ? "on" : ""} aria-pressed={lang === "en"} lang="en">EN</button>
      <button type="button" onClick={() => set(lang, !eur)} className={`eur ${eur ? "on" : ""}`} title={eur ? t.hideEur : t.showEur} aria-pressed={eur}>€</button>
    </div>
  );
}
