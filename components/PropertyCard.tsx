// Carte de logement « Horizon » : un tirage photo en hauteur, puis une légende éditoriale
// (quartier et résidence en petites capitales, nom en serif, faits, prix en chiffres tabulaires, 7 prochains jours).
// Les classes .pc, .pc-price, .st-pill et .pc-total sont conservées (tests de bout en bout).
import TransitionLink from "./horizon/TransitionLink";
import { Star } from "lucide-react";
import type { ApartmentCard } from "@/lib/data";
import AvailabilityStrip, { availabilityLabel } from "./AvailabilityStrip";
import CardPhotos from "./CardPhotos";
import { DICT, moneyL, type Prefs } from "@/lib/i18n";
import { HZ_DICT } from "@/lib/i18n-hz";

export default function PropertyCard({ a, query = "", busy, today, i18n, total, index }: {
  a: ApartmentCard; query?: string; busy?: boolean[]; today?: string; i18n?: { prefs: Prefs };
  total?: { label: string; amount: string }; index?: number;
}) {
  const p: Prefs = i18n?.prefs ?? { lang: "fr", eur: false };
  const t = DICT[p.lang];
  const h = HZ_DICT[p.lang];
  const money = (n: number | null) => moneyL(n, p);
  const monthlyOnly = !(a.allow_short && a.nightly_price);
  const status = busy && today ? availabilityLabel(busy, today, p.lang, monthlyOnly) : null;
  const tone = !status ? "" : status.free ? "free" : busy!.every(Boolean) ? "busy" : "soon";
  const night = a.allow_short && a.nightly_price;
  const month = a.allow_monthly && a.monthly_price;
  const photos = a.gallery?.length ? a.gallery : a.cover ? [a.cover] : [];
  const dec = (x: number) => x.toFixed(1).replace(".", p.lang === "en" ? "." : ",");
  return (
    <TransitionLink href={`/appartements/${a.slug}${query}`} className="pc">
      <div className="pc-media" data-cursor={p.lang === "en" ? "View" : "Voir"}>
        <CardPhotos photos={photos} alt={a.name} />
        {status && <span className={`st-pill ${tone}`}><i aria-hidden />{status.text}</span>}
        {index != null && <span className="pc-no" aria-hidden>{String(index + 1).padStart(2, "0")}</span>}
        <span className="pc-view" aria-hidden>{p.lang === "en" ? "Discover" : "Découvrir"}<i>→</i></span>
      </div>
      <div className="pc-body">
        <span className="pc-where">{[a.neighborhood, a.property_name].filter(Boolean).join(" · ")}</span>
        <h3>{a.name}</h3>
        <p className="pc-facts">
          <span>{a.type}</span>
          <span>{h.guests(a.capacity)}</span>
          <span>{a.bedrooms} {t.bedroomsN(a.bedrooms)}</span>
          {a.surface ? <span>{h.sqm(a.surface)}</span> : null}
          {a.rating && a.reviews ? <span className="pc-rate"><Star aria-hidden />{dec(a.rating)}</span> : null}
        </p>
        <div className="pc-foot">
          <span className="pc-price">
            {night ? <><b>{money(a.nightly_price)}</b><small>{h.perNight}</small></> : <><b>{money(a.monthly_price)}</b><small>{h.perMonth}</small></>}
          </span>
          {night && month ? <span className="pc-also">{t.alsoMonthly} <b>{money(a.monthly_price)}</b></span>
            : !night ? <span className="pc-also">{h.onlyMonthly}</span> : null}
        </div>
        {total && <p className="pc-total"><small>{total.label}</small><b>{total.amount}</b></p>}
        {busy && today && <AvailabilityStrip busy={busy} today={today} lang={p.lang} />}
      </div>
    </TransitionLink>
  );
}
