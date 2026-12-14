"use client";
import { useI18n } from "./Prefs";

/** Langue (FR / EN) et devise d'affichage (FCFA, ou FCFA avec l'équivalent en euros à parité fixe).
 *  Enregistré dans le cookie « prefs » (même mécanisme qu'avant), la page se recharge aussitôt. */
export default function LangSwitch() {
  const { lang, eur } = useI18n();
  const en = lang === "en";
  function set(l: "fr" | "en", e: boolean) {
    document.cookie = `prefs=${l}.${e ? 1 : 0}; path=/; max-age=31536000; samesite=lax`;
    window.location.reload();
  }
  return (
    <div className="lang-switch">
      <div className="seg" role="group" aria-label={en ? "Language" : "Langue"}>
        <button type="button" onClick={() => set("fr", eur)} className={!en ? "on" : ""} aria-pressed={!en} lang="fr">FR</button>
        <button type="button" onClick={() => set("en", eur)} className={en ? "on" : ""} aria-pressed={en} lang="en">EN</button>
      </div>
      <div className="seg" role="group" aria-label={en ? "Currency" : "Devise"}>
        <button type="button" onClick={() => set(lang, false)} className={!eur ? "on" : ""} aria-pressed={!eur}
          title={en ? "Prices in FCFA" : "Prix en FCFA"}>FCFA</button>
        {/* le bouton € bascule : un second appui revient aux seuls FCFA */}
        <button type="button" onClick={() => set(lang, !eur)} className={`eur ${eur ? "on" : ""}`} aria-pressed={eur}
          title={en ? "Also show the euro equivalent (fixed rate)" : "Afficher aussi l'équivalent en euros (parité fixe)"}>€<span className="sr"> EUR</span></button>
      </div>
    </div>
  );
}
