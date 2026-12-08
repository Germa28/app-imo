// Carte de logement — structure du composant 21st « Property Preview Card » (shadcnspace/card-02).
import Link from "next/link";
import { ArrowRight, BedDouble, Bath, Maximize2, MapPin, Users, Star } from "lucide-react";
import type { ApartmentCard } from "@/lib/data";
import AvailabilityStrip, { availabilityLabel } from "./AvailabilityStrip";
import { DICT, moneyL, type Prefs } from "@/lib/i18n";

export default function PropertyCard({ a, query = "", busy, today, i18n }: { a: ApartmentCard; query?: string; busy?: boolean[]; today?: string; i18n?: { prefs: Prefs } }) {
  const p: Prefs = i18n?.prefs ?? { lang: "fr", eur: false };
  const t = DICT[p.lang];
  const fcfa = (n: number | null) => moneyL(n, p);
  const status = busy && today ? availabilityLabel(busy, today, p.lang) : null;
  const night = a.allow_short && a.nightly_price;
  const month = a.allow_monthly && a.monthly_price;
  return (
    <Link href={`/appartements/${a.slug}${query}`} className="pcard">
      <div className="pcard-media">
        {a.cover && <img src={a.cover} alt={a.name} loading="lazy" />}
        <span className="pcard-tag"><Users className="ico-sm" aria-hidden /> {a.capacity} {t.pers} · {a.type}</span>
        {status && <span className={`pcard-avail ${status.free ? "free" : ""}`}><i />{status.text}</span>}
        <span className="pcard-arrow" aria-hidden><ArrowRight className="ico" /></span>
      </div>
      <div className="pcard-body">
        <div className="pcard-top">
          <div style={{ minWidth: 0 }}>
            <h3>{a.name}</h3>
            <div className="pcard-where"><MapPin className="ico-sm" aria-hidden />{a.neighborhood ? `${a.neighborhood}, ` : ""}{a.city}
              {a.rating && a.reviews ? <span className="rating-chip" style={{ marginLeft: 8 }}><Star aria-hidden />{a.rating.toFixed(1).replace(".", ",")} <span className="muted" style={{ fontWeight: 400 }}>({a.reviews})</span></span> : null}</div>
          </div>
          <div className="price-badge">
            {night ? <>{fcfa(a.nightly_price)}<small>{t.perNight}</small></> : <>{fcfa(a.monthly_price)}<small>{t.perMonth}</small></>}
          </div>
        </div>
        {night && month && <div className="tiny" style={{ marginTop: -8 }}>{t.alsoMonthly} {fcfa(a.monthly_price)}</div>}
        {busy && today && <AvailabilityStrip busy={busy} today={today} lang={p.lang} />}
        <div className="pcard-stats">
          <div><BedDouble className="ico" aria-hidden /><span><b>{a.bedrooms}</b> {t.bedroomsN(a.bedrooms)}</span></div>
          <div><Bath className="ico" aria-hidden /><span><b>{a.bathrooms}</b> {t.bathN}</span></div>
          <div><Maximize2 className="ico" aria-hidden /><span><b>{a.surface ?? "—"}</b>{a.surface ? " m²" : ""}</span></div>
        </div>
      </div>
    </Link>
  );
}
