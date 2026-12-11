// Accueil « magazine » : grandes photos, peu de texte, de l'émotion.
// Références 21st : Cover Bleed Hero, Editorial Image Hero (flexnative), Bento Grid Features et Testimonials Marquee (shadcnspace).
import Link from "next/link";
import { KeyRound, Smartphone, Star, ArrowRight } from "lucide-react";
import { AmenityIcon } from "@/components/icons";
import { amenityL, type Lang } from "@/lib/i18n";
import type { ResidenceSpread } from "@/lib/data";
import { srcSet } from "@/lib/img";

type T = Record<string, any>;

/** Une ligne de faits sous le grand titre, sur la photo. */
export function CoverFacts({ t, apts, residences, rating, reviews, lang }: { t: T; apts: number; residences: number; rating: number | null; reviews: number; lang: Lang }) {
  const dec = (x: number) => x.toFixed(1).replace(".", lang === "en" ? "." : ",");
  return (
    <p className="cover-facts">
      <span>{t.coverApts(apts)}</span>
      <span>{t.coverRes(residences)}</span>
      {rating && reviews ? <span><Star aria-hidden className="cf-star" /> {dec(rating)} / 5</span> : null}
    </p>
  );
}

/** Une double page par résidence : la photo en grand, le quartier raconté en deux phrases. */
export function ResidenceSpreads({ t, lang, items, money }: { t: T; lang: Lang; items: ResidenceSpread[]; money: (n: number) => string }) {
  if (!items.length) return null;
  return (
    <section className="spreads" aria-label={t.ourResidences}>
      {items.map((r, k) => (
        <article key={r.id} className={`spread${k % 2 ? " alt" : ""}`}>
          <div className="spread-photo">
            {r.photo ? <img src={r.photo} srcSet={srcSet(r.photo)} sizes="100vw" alt="" loading="lazy" decoding="async" /> : <span className="spread-ph" aria-hidden />}
          </div>
          <div className="spread-copy">
            <span className="spread-where">{[r.neighborhood, r.city].filter(Boolean).join(" · ")}</span>
            <h2>{r.name}</h2>
            {(lang === "en" ? r.intro_en ?? r.intro : r.intro) && <p>{lang === "en" ? r.intro_en ?? r.intro : r.intro}</p>}
            <Link className="spread-cta" href={`/?lieu=${encodeURIComponent(r.name)}#appartements`}>
              {t.spreadCta(r.n)}{r.from ? <small> · {t.fromN(money(r.from))}</small> : null} <ArrowRight aria-hidden />
            </Link>
          </div>
        </article>
      ))}
    </section>
  );
}

/** Bande sombre : ce qui est prévu à l'arrivée. */
export function ReadyBand({ t, lang, total, amenities, photo }: { t: T; lang: Lang; total: number; amenities: { label: string; n: number }[]; photo: string | null }) {
  return (
    <section className="ready-band" aria-labelledby="ready-t">
      <div className="container ready-in">
        <div className="ready-photo">
          {photo ? <img src={photo} srcSet={srcSet(photo)} sizes="100vw" alt="" loading="lazy" decoding="async" /> : <span className="spread-ph" aria-hidden />}
          <div className="ready-quote"><KeyRound aria-hidden /><b>{t.bentoGuideT}</b><span>{t.bentoGuideB}</span></div>
        </div>
        <div className="ready-copy">
          <h2 id="ready-t">{t.bentoTitle}</h2>
          <p className="ready-lead">{t.bentoLead}</p>
          <ul>
            {amenities.slice(0, 5).map((a) => (
              <li key={a.label}><span className="ready-ico"><AmenityIcon label={a.label} /></span><b>{amenityL(a.label, lang)}</b><small>{a.n >= total ? t.bentoAll : t.bentoSome(a.n, total)}</small></li>
            ))}
            <li><span className="ready-ico"><Smartphone aria-hidden /></span><b>{t.bentoPayT}</b><small>{t.bentoPayB}</small></li>
          </ul>
        </div>
      </div>
    </section>
  );
}

/** Avis vérifiés : de grandes citations qui défilent lentement. */
export function ReviewsMarquee({ t, items }: { t: T; items: { author: string; rating: number; comment: string; apt: string }[] }) {
  if (items.length < 3) return null;
  const Quote = ({ r, dup }: { r: (typeof items)[number]; dup?: boolean }) => (
    <figure className="rq" aria-hidden={dup || undefined}>
      <span className="rq-stars" aria-label={`${r.rating}/5`}>{"★".repeat(r.rating)}<i>{"★".repeat(5 - r.rating)}</i></span>
      <blockquote>« {r.comment} »</blockquote>
      <figcaption><b>{r.author}</b> · {t.revOn} {r.apt}</figcaption>
    </figure>
  );
  return (
    <section className="reviews-mag" aria-labelledby="rv-t">
      <h2 id="rv-t">{t.revTitle}</h2>
      <p className="sec-lead">{t.revLead}</p>
      <div className="rq-marquee">
        <div className="rq-track">
          {[...items, ...items].map((r, i) => <Quote key={i} r={r} dup={i >= items.length} />)}
        </div>
      </div>
    </section>
  );
}
