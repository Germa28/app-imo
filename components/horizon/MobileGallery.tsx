"use client";
// Galerie pour téléphone : grille de vignettes arrondies, puis visionneuse plein écran
// (balayer à gauche / à droite, flèches, compteur, fermer). Aucune 3D : léger et fiable.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, X } from "lucide-react";

type Img = { src: string; full?: string; alt: string };

export default function MobileGallery({ images, labels }: { images: Img[]; labels: { close: string; prev: string; next: string } }) {
  const [open, setOpen] = useState<number | null>(null);
  const n = images.length;
  const sx = useRef(0);
  const go = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + n) % n)), [n]);

  useEffect(() => {
    if (open === null) return;
    const html = document.documentElement;
    html.classList.add("hz-lock");
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
    window.addEventListener("keydown", key);
    return () => { html.classList.remove("hz-lock"); window.removeEventListener("keydown", key); };
  }, [open, go]);

  const cur = open === null ? null : images[open];
  return (
    <>
      <ul className="mg-grid">
        {images.map((im, k) => (
          <li key={k} style={{ ["--k" as string]: k % 12 }}>
            <button type="button" onClick={() => setOpen(k)} aria-label={im.alt}>
              <img src={im.src} alt="" loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
      </ul>
      {cur && createPortal(
        <div className="mg-view" role="dialog" aria-modal="true" aria-label={cur.alt}
          onTouchStart={(e) => { sx.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - sx.current; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
          <img key={open} src={cur.full ?? cur.src} alt={cur.alt} className="mg-img" />
          <p className="mg-cap"><span>{cur.alt}</span><b>{(open ?? 0) + 1} / {n}</b></p>
          <button type="button" className="mg-x" onClick={() => setOpen(null)} aria-label={labels.close}><X aria-hidden /></button>
          {n > 1 && <>
            <button type="button" className="mg-nav prev" onClick={() => go(-1)} aria-label={labels.prev}><ArrowLeft aria-hidden /></button>
            <button type="button" className="mg-nav next" onClick={() => go(1)} aria-label={labels.next}><ArrowRight aria-hidden /></button>
          </>}
        </div>, document.body)}
    </>
  );
}
