// « Entrez » : la visite d'un appartement, pièce par pièce. Chaque photo est une carte qui reste
// accrochée en haut de l'écran pendant que la suivante vient se poser dessus.
// Inspiré de « Scroll Stacking Cards » (21st.dev), en CSS (position sticky), sans script.
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { variant } from "@/lib/img";

export type TourStop = { src: string; label: string; title: string; text: string };

export default function RoomTour({ title, lead, stops, href, cta }: { title: string; lead: string; stops: TourStop[]; href: string; cta: string }) {
  return (
    <section className="tour" aria-labelledby="tour-title">
      <div className="container tour-head">
        <h2 id="tour-title">{title}</h2>
        <p>{lead}</p>
      </div>
      <div className="container tour-stack">
        {stops.map((s, k) => (
          <article key={s.src} className="tour-card" style={{ ["--k" as string]: k }}>
            <div className="tour-bg" aria-hidden style={{ backgroundImage: `url(${variant(s.src, "m")})` }} />
            <div className="tour-text">
              <span className="tour-label">{s.label}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              {k === stops.length - 1 && (
                <Link href={href} className="btn tour-cta">{cta} <ArrowUpRight className="ico-sm" aria-hidden /></Link>
              )}
            </div>
            <figure className="tour-photo">
              <img src={variant(s.src, "l")} alt={s.title} loading="lazy" decoding="async" />
            </figure>
          </article>
        ))}
      </div>
    </section>
  );
}
