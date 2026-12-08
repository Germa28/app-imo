"use client";
// Photos d'une carte : au survol (ordinateur) elles défilent toutes seules ; sur mobile, on glisse du doigt.
// Inspiré de « Image Swiper » (21st.dev, Lukacho UI).
import { useEffect, useRef, useState } from "react";

export default function CardPhotos({ photos, alt }: { photos: string[]; alt: string }) {
  const [i, setI] = useState(0);
  const [hover, setHover] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const n = photos.length;

  useEffect(() => {
    if (!hover || n < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 1400);
    return () => clearInterval(t);
  }, [hover, n]);
  useEffect(() => { if (!hover) setI(0); }, [hover]);

  // sur écran tactile : suivre le défilement horizontal
  function onScroll() {
    const el = track.current;
    if (el) setI(Math.round(el.scrollLeft / el.clientWidth));
  }

  if (n === 0) return <div className="cp cp-empty" />;
  return (
    <div className="cp" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="cp-fade">
        {photos.map((src, k) => <img key={src} src={src} alt={k === 0 ? alt : ""} loading="lazy" className={k === i ? "on" : ""} />)}
      </div>
      <div className="cp-track" ref={track} onScroll={onScroll}>
        {photos.map((src) => <img key={src} src={src} alt="" loading="lazy" />)}
      </div>
      {n > 1 && <div className="cp-dots" aria-hidden>{photos.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>}
    </div>
  );
}
