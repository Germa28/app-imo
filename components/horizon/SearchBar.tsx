"use client";
// Moteur de recherche Horizon : une bande blanche à filets fins (adresse, arrivée, départ, voyageurs, type de séjour).
// Il envoie les mêmes paramètres qu'avant (quartier, arrivee, depart, voyageurs, sejour) : la recherche serveur ne change pas.
// Sur téléphone, les champs restent visibles en grille compacte (deux colonnes), le bouton sur toute la largeur.
import { Search } from "lucide-react";
import DateRangeField from "@/components/DateRangeField";
import { useI18n } from "@/components/Prefs";
import { hz } from "@/lib/i18n-hz";

export type Place = { value: string; label: string };

export default function SearchBar({ action, places, today, maxDate, initial, variant = "hero" }: {
  action: string; places: Place[]; today: string; maxDate: string; variant?: "hero" | "inline";
  initial: { quartier?: string; arrivee?: string; depart?: string; voyageurs?: string; sejour?: string };
}) {
  const { t, lang } = useI18n();
  const h = hz(lang);
  return (
    <form className={`hz-search hz-search-${variant}`} action={action} role="search" aria-label={h.sOpen}>
      <div className="hz-search-fields">
        <div className="sf hz-f-where">
          <label htmlFor={`q-quartier-${variant}`}>{h.sWhere}</label>
          <select id={`q-quartier-${variant}`} name="quartier" defaultValue={initial.quartier ?? ""}>
            <option value="">{h.sAnywhere}</option>
            {places.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </div>
        <DateRangeField today={today} maxDate={maxDate} initialStart={initial.arrivee} initialEnd={initial.depart} />
        <div className="sf">
          <label htmlFor={`q-voy-${variant}`}>{t.sGuests}</label>
          <select id={`q-voy-${variant}`} name="voyageurs" defaultValue={initial.voyageurs ?? ""}>
            <option value="">{t.sAll}</option>
            {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}{n === 6 ? "+" : ""}</option>)}
          </select>
        </div>
        <div className="sf">
          <label htmlFor={`q-sejour-${variant}`}>{h.sStayType}</label>
          <select id={`q-sejour-${variant}`} name="sejour" defaultValue={initial.sejour ?? ""}>
            <option value="">{h.sAnyStay}</option><option value="nuit">{t.sNight}</option><option value="mois">{t.sMonth}</option>
          </select>
        </div>
        <button className="hz-btn hz-btn-solid hz-search-go"><Search aria-hidden /><span>{t.sSearch}</span></button>
      </div>
    </form>
  );
}
