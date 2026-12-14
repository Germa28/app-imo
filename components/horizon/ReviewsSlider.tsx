"use client";
// Avis vérifiés : une grande citation à la fois, en fondu, qui avance seule ; flèches et points pour garder la main.
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Star } from "lucide-react";

type R = { author: string; rating: number; comment: string; apt: string; slug: string };

export default function ReviewsSlider({ items, about, prev, next }: { items: R[]; about: string; prev: string; next: string }) {
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const n = items.length;
  useEffect(() => {
    if (n < 2 || hold || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 6500);
    return () => clearInterval(t);
  }, [n, hold]);
  if (!n) return null;
  return (
    <div className="rv-slider" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)}>
      <div className="rv-stage" aria-live="polite">
        {items.map((r, k) => (
          <figure key={k} className={`rv-slide${k === i ? " on" : ""}`} aria-hidden={k !== i}>
            <span className="hz-stars" role="img" aria-label={`${r.rating}/5`}>{Array.from({ length: 5 }, (_, s) => <Star key={s} aria-hidden className={s < r.rating ? "on" : ""} />)}</span>
            <blockquote>« {r.comment} »</blockquote>
            <figcaption><b>{r.author}</b><span>{about} <Link href={`/appartements/${r.slug}`} tabIndex={k === i ? 0 : -1}>{r.apt}</Link></span></figcaption>
          </figure>
        ))}
      </div>
      {n > 1 && (
        <div className="rv-nav">
          <button type="button" onClick={() => setI((x) => (x - 1 + n) % n)} aria-label={prev}><ArrowLeft aria-hidden /></button>
          <span className="rv-count"><b>{String(i + 1).padStart(2, "0")}</b> / {String(n).padStart(2, "0")}</span>
          <button type="button" onClick={() => setI((x) => (x + 1) % n)} aria-label={next}><ArrowRight aria-hidden /></button>
          <span className="rv-bar" aria-hidden><i key={i} className={hold ? "hold" : ""} /></span>
        </div>
      )}
    </div>
  );
}
