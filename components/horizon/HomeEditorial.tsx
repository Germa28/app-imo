// Accueil « Horizon » : sections éditoriales animées. Composants serveur, données réelles passées par la page.
// Couleurs en 60-30-10 : vert forêt dominant (fonds), ivoire (textes, panneaux, collection), bronze (accents).
// Références 21st.dev : Tilted Grid Hero (ruban courbé), Scroll Reveal Image (image qui s'élargit), Testimonials.
import Link from "next/link";
import { ArrowUpRight, ArrowRight } from "lucide-react";
import { AmenityIcon } from "@/components/icons";
import { amenityL, type Lang } from "@/lib/i18n";
import { hz } from "@/lib/i18n-hz";
import { srcSet, variant } from "@/lib/img";
import type { Residence } from "@/lib/residences";
import HeroDome from "./HeroDome";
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
      <div className="hz-hero-dome hz-in" style={{ ["--d" as string]: "300ms" }}>
        <HeroDome images={photos} />
        <p className="hz-dome-hint" aria-hidden>{en ? "Drag to explore · click a photo" : "Faites tourner · cliquez une photo"}</p>
      </div>
      <div className="hz-hero-foot">
        <p className="hz-hero-lead hz-in" style={{ ["--d" as string]: "800ms" }}>{h.heroLead}</p>
        <dl className="hz-stats hz-in" style={{ ["--d" as string]: "900ms" }}>
          <div><dt>{en ? "Apartments" : "Appartements"}</dt><dd data-count={stats.apts}>{stats.apts}</dd></div>
          <div><dt>{en ? "Residences" : "Résidences"}</dt><dd data-count={stats.residences}>{stats.residences}</dd></div>
          {stats.rating && stats.reviews ? <div><dt>{en ? "Guest rating" : "Note des voyageurs"}</dt><dd><span data-count={stats.rating.toFixed(1)} data-dec="1" data-sep={en ? "." : ","} data-count-text={r}>{r}</span><small>/5</small></dd></div> : null}
          <div><dt>{en ? "Neighbourhoods" : "Quartiers"}</dt><dd className="hz-stats-q">{quarters.join(" · ")}</dd></div>
        </dl>
        <div className="hz-hero-search hz-in" style={{ ["--d" as string]: "1000ms" }}>{search}</div>
      </div>
    </section>
  );
}

/** Bandeau qui défile : les quartiers et les façons de séjourner, en grand serif. */
export function MarqueeBand({ words }: { words: string[] }) {
  const row = [...words, ...words];
  return (
    <div className="hz-marquee" aria-hidden>
      <div className="hz-marquee-track">
        {[0, 1].map((k) => <span key={k}>{row.map((w, i) => <b key={i}>{w}<i>✦</i></b>)}</span>)}
      </div>
    </div>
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
                  <span className="hz-res-no" aria-hidden>{String(k + 1).padStart(2, "0")}</span>
                  <span className="hz-caps">{[r.neighborhood, r.city].filter(Boolean).join(" · ")}</span>
                  <span className="hz-res-name">{r.name}</span>
                </span>
              </Link>
              <div className="hz-res-copy" data-reveal>
                {intro && <p className="hz-res-intro">{intro}</p>}
                <ul className="hz-res-facts">
                  <li><b>{r.n}</b>{en ? (r.n > 1 ? "apartments" : "apartment") : (r.n > 1 ? "appartements" : "appartement")}</li>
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

/** Prestations : équipements réellement présents, avec leur couverture exacte (tous / x sur y). */
export function ServicesEditorial({ lang, total, amenities, payments, photo }: {
  lang: Lang; total: number; amenities: { label: string; n: number }[]; payments: { labels: string[]; online: boolean }; photo: string | null;
}) {
  const h = hz(lang);
  return (
    <section className="hz-band hz-svc hz-dark" id="experience" aria-labelledby="hz-svc-t">
      <div className="hz-wrap hz-svc-grid">
        <div className="hz-svc-head">
          <p className="hz-kicker" data-reveal>{h.svcKicker}</p>
          <h2 id="hz-svc-t" className="hz-display" data-reveal><Words text={h.svcTitle} step={60} /></h2>
          <p className="hz-lead" data-reveal>{h.svcLead}</p>
          {photo && <figure className="hz-svc-photo" data-reveal="clip"><img src={variant(photo, "l")} srcSet={srcSet(photo)} sizes="(max-width: 860px) 92vw, 30vw" alt="" loading="lazy" decoding="async" data-parallax="0.18" /></figure>}
        </div>
        <div className="hz-svc-body">
          <ol className="hz-svc-list">
            {amenities.map((a, k) => (
              <li key={a.label} data-reveal style={{ ["--k" as string]: k }}>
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

/** Avis vérifiés : grande citation en fondu, note moyenne qui se compte. Aucun doublon. */
export function ReviewsEditorial({ lang, items, avg, n }: {
  lang: Lang; items: { author: string; rating: number; comment: string; apt: string; slug: string }[]; avg: number | null; n: number;
}) {
  const h = hz(lang);
  if (!items.length) return null;
  const en = lang === "en";
  const dec = (x: number) => x.toFixed(1).replace(".", en ? "." : ",");
  return (
    <section className="hz-rev hz-light-sec" aria-labelledby="hz-rev-t">
      <div className="hz-wrap hz-rev-grid">
        <header className="hz-rev-head" data-reveal>
          <p className="hz-kicker">{h.revKicker}</p>
          <h2 id="hz-rev-t" className="hz-display">{h.revTitle}</h2>
          {avg && n ? <p className="hz-rev-score"><b data-count={avg.toFixed(1)} data-dec="1" data-sep={en ? "." : ","} data-count-text={dec(avg)}>{dec(avg)}</b><span>/ 5</span><small>{h.revAvg(n)}</small></p> : null}
          <p className="hz-lead">{h.revLead}</p>
        </header>
        <div data-reveal><ReviewsSlider items={items} about={h.revAbout} prev={en ? "Previous review" : "Avis précédent"} next={en ? "Next review" : "Avis suivant"} /></div>
      </div>
    </section>
  );
}

/** Comment fonctionne la réservation : trois temps, un fil bronze qui se dessine. */
export function StepsEditorial({ lang, kicker, children }: { lang: Lang; kicker?: string; children?: React.ReactNode }) {
  const h = hz(lang);
  return (
    <section className="hz-band hz-steps hz-dark" id="comment" aria-labelledby="hz-steps-t">
      <div className="hz-wrap">
        <header className="hz-sec-head" data-reveal>
          <p className="hz-kicker">{kicker ?? h.howKicker}</p>
          <h2 id="hz-steps-t" className="hz-display"><Words text={h.howTitle} step={60} /></h2>
        </header>
        <ol className="hz-steps-list" data-reveal="line">
          {h.how.map(([title, text], k) => (
            <li key={k} style={{ ["--k" as string]: k }}>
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
