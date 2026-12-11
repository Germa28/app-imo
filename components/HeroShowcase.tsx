"use client";
// Accueil plein écran : les photos des appartements se succèdent en fondu avec un zoom lent.
// Structure inspirée de « Radiant Hero » (21st.dev, shadcnblocks), réalisée en CSS sans dépendance.
import { useEffect, useState } from "react";
import { motionAllowed } from "@/lib/motion";
import { srcSet } from "@/lib/img";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export type Slide = { src: string; name: string; slug: string; where: string; price: string; status: { text: string; free: boolean } };

export default function HeroShowcase({ slides, children }: { slides: Slide[]; children: React.ReactNode }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const n = slides.length;

  useEffect(() => {
    if (n < 2 || paused || stopped || !motionAllowed()) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 6500);
    return () => clearInterval(t);
  }, [n, paused, stopped]);

  // on ne charge que la photo affichée et la suivante (les autres attendent leur tour)
  const [ready, setReady] = useState<Set<number>>(() => new Set([0]));
  useEffect(() => {
    const t = setTimeout(() => setReady((r) => (r.has(i) && r.has((i + 1) % n) ? r : new Set([...r, i, (i + 1) % n]))), i === 0 ? 2500 : 0);
    return () => clearTimeout(t);
  }, [i, n]);
  const cur = slides[i];
  return (
    <section className="show" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="show-stage" aria-hidden>
        {slides.map((s, k) => (
          <div key={s.src + k} className={`show-slide ${k === i ? "on" : ""}`}>
            {(ready.has(k) || k === i) && <img src={s.src} srcSet={srcSet(s.src)} sizes="100vw" alt="" fetchPriority={k === 0 ? "high" : "low"} decoding="async" />}
          </div>
        ))}
        <div className="show-veil" />
      </div>

      <div className="container show-inner">
        <div className="show-copy">{children}</div>

        {cur && (
          <div className="show-foot">
            <Link href={`/appartements/${cur.slug}`} className="show-caption" key={cur.slug + i}>
              <span className={`st-dot ${cur.status.free ? "free" : "busy"}`}>{cur.status.text}</span>
              <b>{cur.name}</b>
              <span>{cur.where} · {cur.price}</span>
              <ArrowUpRight className="ico-sm" aria-hidden />
            </Link>
            {n > 1 && (
              <div className="show-dots" role="tablist" aria-label="Photos">
                {slides.map((s, k) => (
                  <button key={k} role="tab" aria-selected={k === i} aria-label={s.name} className={k === i ? "on" : ""} onClick={() => { setI(k); setStopped(true); }}>
                    <i style={k === i && !paused && !stopped ? { animationDuration: "6.5s" } : undefined} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
