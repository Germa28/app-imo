// Carte de logement : la photo d'abord, l'état bien visible, le prix en évidence.
import Link from "next/link";
import { BedDouble, Bath, Maximize2, MapPin, Users, Star } from "lucide-react";
import type { ApartmentCard } from "@/lib/data";
import AvailabilityStrip, { availabilityLabel } from "./AvailabilityStrip";
import CardPhotos from "./CardPhotos";
import { DICT, moneyL, type Prefs } from "@/lib/i18n";

export default function PropertyCard({ a, query = "", busy, today, i18n }: { a: ApartmentCard; query?: string; busy?: boolean[]; today?: string; i18n?: { prefs: Prefs } }) {
  const p: Prefs = i18n?.prefs ?? { lang: "fr", eur: false };
  const t = DICT[p.lang];
  const fcfa = (n: number | null) => moneyL(n, p);
  const monthlyOnly = !(a.allow_short && a.nightly_price);
  const status = busy && today ? availabilityLabel(busy, today, p.lang, monthlyOnly) : null;
  const tone = !status ? "" : status.free ? "free" : busy!.every(Boolean) ? "busy" : "soon";
  const night = a.allow_short && a.nightly_price;
  const month = a.allow_monthly && a.monthly_price;
  const photos = a.gallery?.length ? a.gallery : a.cover ? [a.cover] : [];
  return (
    <Link href={`/appartements/${a.slug}${query}`} className="pc">
      <div className="pc-media">
        <CardPhotos photos={photos} alt={a.name} />
        {status && <span className={`st-pill ${tone}`}><i />{status.text}</span>}
        {a.rating && a.reviews ? <span className="pc-rate"><Star aria-hidden />{a.rating.toFixed(1).replace(".", p.lang === "en" ? "." : ",")}</span> : null}
        <span className="pc-price">
          {night ? <><b>{fcfa(a.nightly_price)}</b><small>/ {t.night}</small></> : <><b>{fcfa(a.monthly_price)}</b><small>{t.perMonth}</small></>}
        </span>
      </div>
      <div className="pc-body">
        <div className="pc-head">
          <h3>{a.name}</h3>
          <span className="pc-where"><MapPin className="ico-sm" aria-hidden />{a.neighborhood ? `${a.neighborhood}, ` : ""}{a.city}</span>
        </div>
        <div className="pc-facts">
          <span><Users aria-hidden /><b>{a.capacity}</b><small>{t.pers}</small></span>
          <span><BedDouble aria-hidden /><b>{a.bedrooms}</b><small>{t.bedroomsN(a.bedrooms)}</small></span>
          <span><Bath aria-hidden /><b>{a.bathrooms}</b><small>{t.bathN}</small></span>
          {a.surface ? <span><Maximize2 aria-hidden /><b>{a.surface}</b><small>m²</small></span> : null}
        </div>
        {night && month && <div className="pc-also">{t.alsoMonthly} {fcfa(a.monthly_price)}</div>}
        {busy && today && <AvailabilityStrip busy={busy} today={today} lang={p.lang} />}
      </div>
    </Link>
  );
}
