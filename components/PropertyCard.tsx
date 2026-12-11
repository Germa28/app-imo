// Carte de logement : la photo d'abord, l'état bien visible, le prix en évidence.
import Link from "next/link";
import { BedDouble, Bath, Maximize2, Users, Star } from "lucide-react";
import type { ApartmentCard } from "@/lib/data";
import AvailabilityStrip, { availabilityLabel } from "./AvailabilityStrip";
import CardPhotos from "./CardPhotos";
import { DICT, moneyL, type Prefs } from "@/lib/i18n";

export default function PropertyCard({ a, query = "", busy, today, i18n, total }: { a: ApartmentCard; query?: string; busy?: boolean[]; today?: string; i18n?: { prefs: Prefs }; total?: { label: string; amount: string } }) {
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
        <span className="pc-where">{a.neighborhood ? `${a.neighborhood} · ` : ""}{a.property_name}</span>
        <h3>{a.name}</h3>
        <p className="pc-facts">
          <span><Users aria-hidden />{a.capacity} {t.pers}</span>
          <span><BedDouble aria-hidden />{a.bedrooms} {t.bedroomsN(a.bedrooms)}</span>
          {a.surface ? <span><Maximize2 aria-hidden />{a.surface} m²</span> : <span><Bath aria-hidden />{a.bathrooms} {t.bathN}</span>}
        </p>
        {total ? (
          <p className="pc-total"><small>{total.label}</small><b>{total.amount}</b></p>
        ) : night && month ? <p className="pc-also">{t.alsoMonthly} {fcfa(a.monthly_price)}</p> : null}
        {busy && today && <AvailabilityStrip busy={busy} today={today} lang={p.lang} />}
      </div>
    </Link>
  );
}
