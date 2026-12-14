// Accueil « Horizon » : sections éditoriales animées. Composants serveur, données réelles passées par la page.
// Couleurs en 60-30-10 : vert forêt dominant (fonds), ivoire (textes, panneaux, collection), bronze (accents).
// Références 21st.dev : Tilted Grid Hero (ruban courbé), Scroll Reveal Image (image qui s'élargit), Testimonials.
import Link from "next/link";
import { ArrowUpRight, ArrowRight } from "lucide-react";
import ServiceIcon from "@/components/ServiceIcon";
import type { Lang } from "@/lib/i18n";
import { hz } from "@/lib/i18n-hz";
import { srcSet, variant } from "@/lib/img";
import type { Residence } from "@/lib/residences";
import CurvedReel from "./CurvedReel";
import BlurText from "@/components/reactbits/BlurText";
import ReviewsSlider from "./ReviewsSlider";

/** Titre découpé en mots qui montent un à un depuis un masque. */
export function Words({ text, base = 0, step = 70 }: { text: string; base?: number; step?: number }) {
  const words = text.split(" ");
  return <>{words.map((w, k) => <span key={k} className="hz-wo"><span className="hz-w"><span style={{ ["--d" as string]: `${base + k * step}ms` }}>{w}</span></span>{k < words.length - 1 ? " " : ""}</span>)}</>;
}

/** Couverture : grand titre, puis le ruban courbé de toutes les photos, puis la recherche. */
export function HeroCover({ lang, photos, stats, quarters, search }: {
  lang: Lang; photos: { src: string; alt: string }[]; quarters: string[]; search: React.ReactNode;
  stats: { apts: number; residences: number; rating: number | null; reviews: number };
}) {
  const h = hz(lang);
  const en = lang === "en";
  const r = stats.rating ? stats.rating.toFixed(1).replace(".", en ? "." : ",") : "";
  return (
    <section className="hz-hero hz-dark" aria-labelledby="hz-hero-t">
      <div className="hz-hero-copy">
        <p className="hz-eyebrow hz-in" style={{ ["--d" as string]: "100ms" }}><span className="hz-rule" aria-hidden />{h.heroPlace}<span className="hz-rule" aria-hidden /></p>
        <h1 id="hz-hero-t" className="hz-hero-title">
          <BlurText as="span" text={h.heroTitleA} className="hz-line" animateBy="words" direction="bottom" delay={110} trigger="load" />
          <span className="hz-line hz-line-2">
            <BlurText as="span" text={h.heroTitleB} className="hz-bt" animateBy="words" direction="bottom" delay={110} trigger="load" />
            <em><BlurText as="span" text={h.heroTitleC} className="hz-bt" animateBy="letters" direction="bottom" delay={60} trigger="load" /></em>
          </span>
        </h1>
      </div>
      <div className="hz-hero-reel hz-in" style={{ ["--d" as string]: "450ms" }}>
        {/* un clic sur une photo du ruban ouvre la galerie en 3D */}
        <Link href="/galerie" className="hz-reel-link" aria-label={en ? "Open the gallery" : "Ouvrir la galerie"}><CurvedReel images={photos} /></Link>
      </div>
      <div className="hz-hero-foot">
        <p className="hz-hero-lead hz-in" style={{ ["--d" as string]: "800ms" }}>{h.heroLead}</p>
        <Link className="hz-link hz-hero-gal hz-in" style={{ ["--d" as string]: "900ms" }} href="/galerie">{en ? "Explore the gallery" : "Explorer la galerie"}<ArrowUpRight aria-hidden /></Link>
        <div className="hz-hero-search hz-in" style={{ ["--d" as string]: "1000ms" }}>{search}</div>
      </div>
    </section>
  );
}

/** Les résidences : l'image s'élargit en défilant, le nom passe au premier plan, puis la galerie défile. */
export function ResidencesEditorial({ lang, kicker, items, money }: { lang: Lang; kicker: string; items: Residence[]; money: (n: number) => string }) {
  const h = hz(lang);
  if (!items.length) return null;
  const en = lang === "en";
  return (
    <section className="hz-sec hz-res hz-dark" id="residences" aria-labelledby="hz-res-t">
      <header className="hz-sec-head hz-center" data-reveal>
        <p className="hz-kicker">{kicker}</p>
        <h2 id="hz-res-t" className="hz-display"><Words text={h.resTitle} step={50} /></h2>
      </header>
      <div className="hz-res-list">
        {items.map((r, k) => {
          const intro = en ? r.intro_en ?? r.intro ?? r.description : r.intro ?? r.description;
          const [p1, ...rest] = r.photos;
          const strip = rest.length ? [...rest, ...rest, ...rest].slice(0, 10) : [];
          return (
            <article key={r.id} className={`hz-res-item v${k % 2}`}>
              <Link href={`/residences/${r.slug}`} className="hz-res-photo" data-expand data-cursor={h.resDiscover} aria-label={`${h.resDiscover} — ${r.name}`}>
                {p1 && <img src={variant(p1.url, "l")} srcSet={srcSet(p1.url)} sizes="(max-width: 860px) 92vw, 70vw" alt={p1.caption ?? r.name} loading="lazy" decoding="async" />}
                <span className="hz-res-over">
                  <span className="hz-res-name">{r.name}</span>
                </span>
              </Link>
              <div className="hz-res-copy" data-reveal>
                {intro && <p className="hz-res-intro">{intro}</p>}
                <ul className="hz-res-facts">
                  {r.from_night ? <li><b>{money(r.from_night)}</b>{en ? "from, per night" : "dès, la nuit"}</li> : r.from_month ? <li><b>{money(r.from_month)}</b>{h.perMonth}</li> : null}
                  {r.airport_minutes ? <li><b>{r.airport_minutes} min</b>{en ? "to the airport" : "de l'aéroport"}</li> : null}
                </ul>
                <div className="hz-res-ctas">
                  <Link className="hz-btn hz-btn-solid" href={`/residences/${r.slug}`}>{h.resDiscover}<ArrowUpRight aria-hidden /></Link>
                  <Link className="hz-link" href={`/appartements?lieu=${encodeURIComponent(r.name)}`}>{h.resApts(r.n)}<ArrowRight aria-hidden /></Link>
                </div>
              </div>
              {strip.length > 2 && (
                <div className="hz-res-strip" aria-hidden>
                  <div className={`hz-res-strip-track${k % 2 ? " rev" : ""}`}>
                    {[...strip, ...strip].map((p, i) => <img key={i} src={variant(p.url, "m")} alt="" loading="lazy" decoding="async" />)}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

/** Services à la carte : ce qu'on peut ajouter en réservant (navette, courses, arrivée anticipée…), avec le vrai prix. */
export type Extra = { id: number; icon: string; name: string; text: string | null; price: string; unit: string };
export function ServicesEditorial({ lang, extras, payments, photo }: {
  lang: Lang; extras: Extra[]; payments: { labels: string[]; online: boolean }; photo: string | null;
}) {
  const h = hz(lang);
  // la mosaïque (4 colonnes) tombe juste : la photo prend 2 ou 3 rangées, le règlement complète la dernière ligne
  const n = extras.length;
  const photoRows = photo ? (n % 4 === 3 ? 3 : 2) : 0;
  const r = (2 * photoRows + n) % 4;
  const paySpan = r === 0 ? 4 : 4 - r;
  return (
    <section className="hz-sec sv hz-dark" id="experience" aria-labelledby="hz-svc-t">
      <div className="hz-wrap">
        <header className="hz-sec-head hz-split-head" data-reveal>
          <div><p className="hz-kicker">{h.svcKicker}</p><h2 id="hz-svc-t" className="hz-display"><Words text={h.svcTitle} step={60} /></h2></div>
          <p className="hz-lead">{h.svcLead}</p>
        </header>
        <div className="sv-bento">
          {photo && (
            <figure className="sv-tile sv-photo" data-reveal style={{ ["--k" as string]: 0, ["--rows" as string]: photoRows }}>
              <img src={variant(photo, "l")} srcSet={srcSet(photo)} sizes="(max-width: 860px) 92vw, 46vw" alt="" loading="lazy" decoding="async" />
            </figure>
          )}
          {extras.map((x, k) => (
            <div key={x.id} className="sv-tile sv-am" data-reveal data-spot style={{ ["--k" as string]: k + 1 }}>
              <span className="sv-ico" aria-hidden><ServiceIcon name={x.icon} /></span>
              <div>
                <b>{x.name}</b>
                <small className="sv-price"><em>{x.price}</em> {x.unit}</small>
              </div>
            </div>
          ))}
          {(payments.labels.length > 0 || payments.online) && (
            <div className="sv-tile sv-pay" data-reveal data-spot style={{ ["--k" as string]: extras.length + 1, ["--span" as string]: paySpan }}>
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

/** Avis vérifiés : une grande carte ivoire arrondie, l'anneau de la note moyenne qui se remplit, la citation en fondu. */
export function ReviewsEditorial({ lang, items, avg, n }: {
  lang: Lang; items: { author: string; rating: number; comment: string; apt: string; slug: string }[]; avg: number | null; n: number;
}) {
  const h = hz(lang);
  if (!items.length) return null;
  const en = lang === "en";
  const dec = (x: number) => x.toFixed(1).replace(".", en ? "." : ",");
  const C = 2 * Math.PI * 54;
  return (
    <section className="hz-sec rv2 hz-dark" aria-labelledby="hz-rev-t">
      <div className="hz-wrap">
        <div className="rv-wrap" data-reveal>
          <header className="rv-head">
            <p className="hz-kicker">{h.revKicker}</p>
            <h2 id="hz-rev-t" className="hz-display"><Words text={h.revTitle} step={60} /></h2>
            {avg && n ? (
              <div className="rv-score">
                <svg viewBox="0 0 120 120" aria-hidden>
                  <circle cx="60" cy="60" r="54" className="rv-ring-bg" />
                  <circle cx="60" cy="60" r="54" className="rv-ring" style={{ strokeDasharray: C, ["--off" as string]: C * (1 - avg / 5), ["--c" as string]: C }} />
                </svg>
                <p><b data-count={avg.toFixed(1)} data-dec="1" data-sep={en ? "." : ","} data-count-text={dec(avg)}>{dec(avg)}</b><span>/ 5</span></p>
                <small>{h.revAvg(n)}</small>
              </div>
            ) : null}
            <p className="hz-lead">{h.revLead}</p>
          </header>
          <ReviewsSlider items={items} about={h.revAbout} prev={en ? "Previous review" : "Avis précédent"} next={en ? "Next review" : "Avis suivant"} />
        </div>
      </div>
    </section>
  );
}

/** Comment fonctionne la réservation : trois cartes reliées par un fil bronze qui se dessine. */
export function StepsEditorial({ lang, kicker, children }: { lang: Lang; kicker?: string; children?: React.ReactNode }) {
  const h = hz(lang);
  return (
    <section className="hz-sec st2 hz-dark" id="comment" aria-labelledby="hz-steps-t">
      <div className="hz-wrap">
        <header className="hz-sec-head hz-center" data-reveal>
          <p className="hz-kicker">{kicker ?? h.howKicker}</p>
          <h2 id="hz-steps-t" className="hz-display"><Words text={h.howTitle} step={60} /></h2>
        </header>
        <ol className="st-list" data-reveal>
          {h.how.map(([title, text], k) => (
            <li key={k} className="st-card" data-spot style={{ ["--k" as string]: k }}>
              <span className="st-no" aria-hidden>{k + 1}</span>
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

/** Dernier écran : une grande carte arrondie sur une vraie photo, pour passer à l'action. */
export function FinalCta({ photo, title, lead, primary, secondary }: {
  photo: string | null; title: string; lead: string; primary: { href: string; label: string }; secondary?: { href: string; label: string };
}) {
  return (
    <section className="hz-sec fc hz-dark" aria-labelledby="fc-t">
      <div className="hz-wrap">
        <div className="fc-card" data-reveal>
          {photo && <img className="fc-img" src={variant(photo, "l")} srcSet={srcSet(photo)} sizes="92vw" alt="" loading="lazy" decoding="async" data-parallax="0.08" />}
          <div className="fc-in">
            <h2 id="fc-t" className="hz-display"><Words text={title} step={70} /></h2>
            <p className="hz-lead">{lead}</p>
            <div className="fc-ctas">
              <Link className="hz-btn hz-btn-solid" href={primary.href}>{primary.label}<ArrowUpRight aria-hidden /></Link>
              {secondary && <Link className="hz-link" href={secondary.href}>{secondary.label}<ArrowRight aria-hidden /></Link>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
