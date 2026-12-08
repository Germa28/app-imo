// Sections de l'accueil qui donnent envie : preuves chiffrées, « tout est prévu », avis qui défilent.
// Références 21st : Bento Grid Features (shadcnspace), Testimonials Marquee (shadcnspace).
import { KeyRound, Smartphone, Star } from "lucide-react";
import { AmenityIcon } from "@/components/icons";
import { amenityL, type Lang } from "@/lib/i18n";

type T = Record<string, any>;

export function ProofBand({ t, apts, residences, rating, reviews, hold, lang }: { t: T; apts: number; residences: number; rating: number | null; reviews: number; hold: number; lang: Lang }) {
  const dec = (x: number) => x.toFixed(1).replace(".", lang === "en" ? "." : ",");
  return (
    <div className="proof">
      <div><b>{apts}</b><span>{t.proofApts(apts)}</span></div>
      <div><b>{residences}</b><span>{t.proofRes(residences)}</span></div>
      {rating && reviews ? <div><b>{dec(rating)}<Star className="proof-star" aria-hidden /></b><span>{t.proofRating}</span></div> : null}
      <div><b>{t.proofHoldV(hold)}</b><span>{t.proofHold(hold)}</span></div>
    </div>
  );
}

export function ReadyBento({ t, lang, total, amenities, photo }: { t: T; lang: Lang; total: number; amenities: { label: string; n: number }[]; photo: string | null }) {
  const top = amenities.slice(0, 3);
  return (
    <section className="ready" aria-labelledby="ready-t">
      <h2 id="ready-t">{t.bentoTitle}</h2>
      <p className="sec-lead">{t.bentoLead}</p>
      <div className="bento">
        <div className="bento-photo">
          {photo ? <img src={photo} alt="" loading="lazy" /> : <span className="bento-ph" aria-hidden />}
          <div className="bento-over">
            <KeyRound aria-hidden />
            <b>{t.bentoGuideT}</b>
            <span>{t.bentoGuideB}</span>
          </div>
        </div>
        {top.map((a) => (
          <div key={a.label} className="bento-tile">
            <span className="bento-ico"><AmenityIcon label={a.label} /></span>
            <b>{amenityL(a.label, lang)}</b>
            <span>{a.n >= total ? t.bentoAll : t.bentoSome(a.n, total)}</span>
          </div>
        ))}
        <div className="bento-tile bento-pay">
          <span className="bento-ico"><Smartphone aria-hidden /></span>
          <b>{t.bentoPayT}</b>
          <span>{t.bentoPayB}</span>
        </div>
      </div>
    </section>
  );
}

export function ReviewsMarquee({ t, items }: { t: T; items: { author: string; rating: number; comment: string; apt: string }[] }) {
  if (items.length < 3) return null;
  const half = Math.ceil(items.length / 2);
  const rows = [items.slice(0, half), items.slice(half).length ? items.slice(half) : items.slice(0, half)];
  const Card = ({ r, dup }: { r: (typeof items)[number]; dup?: boolean }) => (
    <figure className="rv" aria-hidden={dup || undefined}>
      <span className="rv-stars" aria-label={`${r.rating}/5`}>{"★".repeat(r.rating)}<i>{"★".repeat(5 - r.rating)}</i></span>
      <blockquote>« {r.comment} »</blockquote>
      <figcaption><span className="rv-av" aria-hidden>{r.author.charAt(0)}</span><b>{r.author}</b><small>{t.revOn} {r.apt}</small></figcaption>
    </figure>
  );
  return (
    <section className="reviews-home" aria-labelledby="rv-t">
      <h2 id="rv-t">{t.revTitle}</h2>
      <p className="sec-lead">{t.revLead}</p>
      <div className="marquee">
        {rows.map((row, k) => (
          <div key={k} className={`mq-row ${k ? "rev" : ""}`}>
            <div className="mq-track">
              {[...row, ...row, ...row].map((r, i) => <Card key={i} r={r} dup={i >= row.length} />)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
