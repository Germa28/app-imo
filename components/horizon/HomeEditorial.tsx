// Accueil « Horizon » : sections éditoriales. Composants serveur, données réelles passées par la page.
// Références de structure (21st.dev) : Editorial Image Hero, Split Feature, Testimonials, Steps.
import Link from "next/link";
import { ArrowUpRight, ArrowRight, Star } from "lucide-react";
import { AmenityIcon } from "@/components/icons";
import { amenityL, type Lang } from "@/lib/i18n";
import { hz } from "@/lib/i18n-hz";
import { srcSet, variant } from "@/lib/img";
import type { Residence } from "@/lib/residences";

type Photo = { src: string; alt: string; caption: string; href: string };

/** Couverture : la photo est le sujet. Titre en grand corps serif, tirages en hauteur décalés, recherche en bas. */
export function HeroCover({ lang, photos, index, quarters, search }: {
  lang: Lang; photos: Photo[]; index: string; quarters: string[]; search: React.ReactNode;
}) {
  const h = hz(lang);
  const [main, second, third] = photos;
  return (
    <section className="hz-hero" aria-labelledby="hz-hero-t">
      <div className="hz-hero-grid">
        <div className="hz-hero-copy">
          <p className="hz-eyebrow hz-in" style={{ ["--d" as string]: "0ms" }}><span className="hz-rule" aria-hidden />{h.heroPlace}</p>
          <h1 id="hz-hero-t" className="hz-hero-title">
            <span className="hz-in" style={{ ["--d" as string]: "80ms" }}>{h.heroTitleA}</span>{" "}
            <span className="hz-in" style={{ ["--d" as string]: "160ms" }}>{h.heroTitleB}</span>{" "}
            <em className="hz-in" style={{ ["--d" as string]: "240ms" }}>{h.heroTitleC}</em>
          </h1>
          <p className="hz-hero-lead hz-in" style={{ ["--d" as string]: "320ms" }}>{h.heroLead}</p>
          <p className="hz-hero-index hz-in" style={{ ["--d" as string]: "380ms" }}>
            <span>{index}</span>{quarters.map((q) => <span key={q}>{q}</span>)}
          </p>
        </div>
        <div className="hz-hero-stage">
          {main && (
            <Link href={main.href} className="hz-print hz-print-main hz-in-img" aria-label={main.caption}>
              <img src={variant(main.src, "l")} srcSet={srcSet(main.src)} sizes="(max-width: 860px) 92vw, 40vw" alt={main.alt} fetchPriority="high" decoding="async" />
              <span className="hz-print-cap">{main.caption}</span>
            </Link>
          )}
          {second && (
            <Link href={second.href} className="hz-print hz-print-second hz-in-img" style={{ ["--d" as string]: "220ms" }} aria-label={second.caption}>
              <img src={variant(second.src, "m")} srcSet={srcSet(second.src)} sizes="(max-width: 860px) 46vw, 18vw" alt={second.alt} decoding="async" />
            </Link>
          )}
          {third && (
            <Link href={third.href} className="hz-print hz-print-third hz-in-img" style={{ ["--d" as string]: "360ms" }} aria-label={third.caption}>
              <img src={variant(third.src, "m")} srcSet={srcSet(third.src)} sizes="12vw" alt={third.alt} decoding="async" />
            </Link>
          )}
          <span className="hz-hero-vert" aria-hidden>{h.heroPlace}</span>
        </div>
      </div>
      <div className="hz-hero-search hz-in" style={{ ["--d" as string]: "460ms" }}>{search}</div>
    </section>
  );
}

/** Les résidences : une double page chacune, composition décalée (jamais deux fois la même). */
export function ResidencesEditorial({ lang, kicker, items, money }: { lang: Lang; kicker: string; items: Residence[]; money: (n: number) => string }) {
  const h = hz(lang);
  if (!items.length) return null;
  return (
    <section className="hz-sec hz-res" id="residences" aria-labelledby="hz-res-t">
      <header className="hz-sec-head" data-reveal>
        <p className="hz-kicker">{kicker}</p>
        <h2 id="hz-res-t" className="hz-display">{h.resTitle}</h2>
      </header>
      <div className="hz-res-list">
        {items.map((r, k) => {
          const intro = lang === "en" ? r.intro_en ?? r.intro ?? r.description : r.intro ?? r.description;
          const [p1, p2] = r.photos;
          return (
            <article key={r.id} className={`hz-res-item v${k % 2}`} data-reveal>
              <Link href={`/residences/${r.slug}`} className="hz-res-photo" aria-label={`${h.resDiscover} — ${r.name}`}>
                {p1 && <img src={variant(p1.url, "l")} srcSet={srcSet(p1.url)} sizes="(max-width: 860px) 92vw, 46vw" alt={p1.caption ?? r.name} loading="lazy" decoding="async" />}
              </Link>
              {p2 && <div className="hz-res-photo2" aria-hidden><img src={variant(p2.url, "m")} alt="" loading="lazy" decoding="async" /></div>}
              <div className="hz-res-copy">
                <span className="hz-res-no" aria-hidden>{String(k + 1).padStart(2, "0")}</span>
                <p className="hz-caps">{[r.neighborhood, r.city].filter(Boolean).join(" · ")}</p>
                <h3 className="hz-res-name">{r.name}</h3>
                {intro && <p className="hz-res-intro">{intro}</p>}
                <ul className="hz-res-facts">
                  <li>{h.resApts(r.n)}</li>
                  {r.from_night ? <li>{h.resFrom(money(r.from_night))}</li> : r.from_month ? <li>{money(r.from_month)} {h.perMonth}</li> : null}
                  {r.airport_minutes ? <li>{h.airport(r.airport_minutes)}</li> : null}
                </ul>
                <div className="hz-res-ctas">
                  <Link className="hz-link" href={`/residences/${r.slug}`}>{h.resDiscover}<ArrowUpRight aria-hidden /></Link>
                  <Link className="hz-link hz-link-quiet" href={`/appartements?lieu=${encodeURIComponent(r.name)}`}>{h.resApts(r.n)}<ArrowRight aria-hidden /></Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

/** Prestations : équipements réellement présents, avec leur couverture exacte (tous / x sur y). */
export function ServicesEditorial({ lang, total, amenities, payments, photo }: {
  lang: Lang; total: number; amenities: { label: string; n: number }[]; payments: { labels: string[]; online: boolean }; photo: string | null;
}) {
  const h = hz(lang);
  return (
    <section className="hz-band hz-svc" id="experience" aria-labelledby="hz-svc-t">
      <div className="hz-wrap hz-svc-grid">
        <div className="hz-svc-head" data-reveal>
          <p className="hz-kicker">{h.svcKicker}</p>
          <h2 id="hz-svc-t" className="hz-display">{h.svcTitle}</h2>
          <p className="hz-lead">{h.svcLead}</p>
          {photo && <figure className="hz-svc-photo"><img src={variant(photo, "l")} srcSet={srcSet(photo)} sizes="(max-width: 860px) 92vw, 30vw" alt="" loading="lazy" decoding="async" /></figure>}
        </div>
        <div className="hz-svc-body">
          <ol className="hz-svc-list">
            {amenities.map((a, k) => (
              <li key={a.label} data-reveal>
                <span className="hz-svc-no" aria-hidden>{String(k + 1).padStart(2, "0")}</span>
                <span className="hz-svc-ico" aria-hidden><AmenityIcon label={a.label} /></span>
                <b>{amenityL(a.label, lang)}</b>
                <small className={a.n >= total ? "all" : ""}>{a.n >= total ? h.svcAll(total) : h.svcSome(a.n, total)}</small>
              </li>
            ))}
          </ol>
          {(payments.labels.length > 0 || payments.online) && (
            <div className="hz-pay" data-reveal>
              <p className="hz-caps">{h.payTitle}</p>
              <p>{h.payLead}</p>
              <ul>
                {payments.online && <li>{h.payOnline}</li>}
                {payments.labels.map((l) => <li key={l}>{l}</li>)}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** Avis vérifiés : une grande citation, puis les autres en colonne. Aucun doublon, aucune répétition visuelle. */
export function ReviewsEditorial({ lang, items, avg, n }: {
  lang: Lang; items: { author: string; rating: number; comment: string; apt: string; slug: string }[]; avg: number | null; n: number;
}) {
  const h = hz(lang);
  if (!items.length) return null;
  const [lead, ...rest] = items;
  const dec = (x: number) => x.toFixed(1).replace(".", lang === "en" ? "." : ",");
  return (
    <section className="hz-sec hz-rev" aria-labelledby="hz-rev-t">
      <header className="hz-sec-head hz-rev-head" data-reveal>
        <p className="hz-kicker">{h.revKicker}</p>
        <h2 id="hz-rev-t" className="hz-display">{h.revTitle}</h2>
        {avg && n ? <p className="hz-rev-score"><b>{dec(avg)}</b><span>/ 5</span><small>{h.revAvg(n)}</small></p> : null}
        <p className="hz-lead">{h.revLead}</p>
      </header>
      <div className="hz-rev-grid">
        <figure className="hz-rev-lead" data-reveal>
          <span className="hz-stars" role="img" aria-label={`${lead.rating}/5`}>{Array.from({ length: 5 }, (_, i) => <Star key={i} aria-hidden className={i < lead.rating ? "on" : ""} />)}</span>
          <blockquote>« {lead.comment} »</blockquote>
          <figcaption><b>{lead.author}</b><span>{h.revAbout} <Link href={`/appartements/${lead.slug}`}>{lead.apt}</Link></span></figcaption>
        </figure>
        {rest.length > 0 && (
          <ul className="hz-rev-list">
            {rest.map((r, k) => (
              <li key={k} data-reveal>
                <span className="hz-stars" role="img" aria-label={`${r.rating}/5`}>{Array.from({ length: 5 }, (_, i) => <Star key={i} aria-hidden className={i < r.rating ? "on" : ""} />)}</span>
                <blockquote>« {r.comment} »</blockquote>
                <p><b>{r.author}</b> — {h.revAbout} <Link href={`/appartements/${r.slug}`}>{r.apt}</Link></p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** Comment fonctionne la réservation : trois temps, grands numéros. */
export function StepsEditorial({ lang, kicker, children }: { lang: Lang; kicker?: string; children?: React.ReactNode }) {
  const h = hz(lang);
  return (
    <section className="hz-band hz-steps" id="comment" aria-labelledby="hz-steps-t">
      <div className="hz-wrap">
        <header className="hz-sec-head" data-reveal>
          <p className="hz-kicker">{kicker ?? h.howKicker}</p>
          <h2 id="hz-steps-t" className="hz-display">{h.howTitle}</h2>
        </header>
        <ol className="hz-steps-list">
          {h.how.map(([title, text], k) => (
            <li key={k} data-reveal style={{ ["--k" as string]: k }}>
              <span className="hz-step-no" aria-hidden>{String(k + 1).padStart(2, "0")}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
        {children}
      </div>
    </section>
  );
}
