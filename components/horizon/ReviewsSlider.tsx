"use client";
// Avis vérifiés en pile de cartes (idée « Card Stack », Aceternity UI, MIT, réécrite en CSS) :
// la carte de devant glisse et passe derrière, la suivante avance. Défilement automatique doux,
// flèches pour garder la main, glisser au doigt sur téléphone. Les avis affichés sont les vrais avis publiés.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Star } from "lucide-react";

type R = { author: string; rating: number; comment: string; apt: string; slug: string };

export default function ReviewsSlider({ items, about, prev, next }: { items: R[]; about: string; prev: string; next: string }) {
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const [leaving, setLeaving] = useState<number | null>(null);
  const sx = useRef(0);
  const n = items.length;
  const go = (d: 1 | -1) => { if (d === 1) { setLeaving(i); setTimeout(() => setLeaving(null), 650); } setI((x) => (x + d + n) % n); };
  useEffect(() => {
    if (n < 2 || hold || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => go(1), 6500);
    return () => clearInterval(t);
  });
  if (!n) return null;
  return (
    <div className="rv-slider" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)}>
      <div className="rv-stack" aria-live="polite"
        onTouchStart={(e) => { sx.current = e.touches[0].clientX; setHold(true); }}
        onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - sx.current; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); }}>
        {items.map((r, k) => {
          const d = (k - i + n) % n;
          const out = leaving === k;
          return (
            <figure key={k} className={`rv-slide${d === 0 ? " on" : ""}${out ? " out" : ""}`} aria-hidden={d !== 0}
              style={{ ["--d" as string]: out ? 0 : Math.min(d, 3), zIndex: out ? n + 1 : n - d }}>
              <span className="rv-av" aria-hidden>{r.author.trim().charAt(0).toUpperCase()}</span>
              <span className="hz-stars" role="img" aria-label={`${r.rating}/5`}>{Array.from({ length: 5 }, (_, s) => <Star key={s} aria-hidden className={s < r.rating ? "on" : ""} />)}</span>
              <blockquote>« {r.comment} »</blockquote>
              <figcaption><b>{r.author}</b><span>{about} <Link href={`/appartements/${r.slug}`} tabIndex={d === 0 ? 0 : -1}>{r.apt}</Link></span></figcaption>
            </figure>
          );
        })}
      </div>
      {n > 1 && (
        <div className="rv-nav">
          <button type="button" onClick={() => go(-1)} aria-label={prev}><ArrowLeft aria-hidden /></button>
          <span className="rv-dots" aria-hidden>{items.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</span>
          <button type="button" onClick={() => go(1)} aria-label={next}><ArrowRight aria-hidden /></button>
        </div>
      )}
    </div>
  );
}
