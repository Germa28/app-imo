"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { Globe } from "lucide-react";
import { useI18n } from "./Prefs";

/** Sélecteur FR / EN et affichage des euros, dans l'en-tête du site. */
export default function LangSwitch() {
  const { lang, eur, t } = useI18n();
  const path = usePathname();
  const qs = useSearchParams().toString();
  const back = encodeURIComponent(path + (qs ? `?${qs}` : ""));
  return (
    <div className="lang-switch">
      <Globe className="ico-sm" aria-hidden />
      <a href={`/prefs?lang=fr&retour=${back}`} className={lang === "fr" ? "on" : ""} hrefLang="fr" aria-label="Français">FR</a>
      <a href={`/prefs?lang=en&retour=${back}`} className={lang === "en" ? "on" : ""} hrefLang="en" aria-label="English">EN</a>
      <a href={`/prefs?eur=${eur ? 0 : 1}&retour=${back}`} className={`eur ${eur ? "on" : ""}`} title={eur ? t.hideEur : t.showEur} aria-pressed={eur}>€</a>
    </div>
  );
}
