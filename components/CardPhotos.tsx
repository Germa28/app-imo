"use client";
// Photos d'une carte : elles se succèdent toutes seules en fondu lent quand la carte est visible.
// Dès que le visiteur touche ou clique une photo, le défilement s'arrête et il garde la main.
// Inspiré de « Image Swiper » (21st.dev, Lukacho UI).
import { useEffect, useRef, useState } from "react";
import { motionAllowed } from "@/lib/motion";

const STEP = 4200;

export default function CardPhotos({ photos, alt }: { photos: string[]; alt: string }) {
  const [i, setI] = useState(0);
  const [seen, setSeen] = useState(false);
  const [hover, setHover] = useState(false);
  const [stopped, setStopped] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const n = photos.length;

  // ne défile que lorsque la carte est à l'écran
  useEffect(() => {
    const el = box.current;
    if (!el || n < 2) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [n]);

  useEffect(() => {
    if (n < 2 || stopped || !(seen || hover) || !motionAllowed()) return;
    let t: ReturnType<typeof setInterval>;
    // départ décalé : les cartes ne changent pas toutes en même temps
    const d = setTimeout(() => {
      const tick = () => setI((x) => {
        const nx = (x + 1) % n;
        const el = track.current;
        if (el && el.offsetParent !== null) { el.scrollTo({ left: nx * el.clientWidth, behavior: "smooth" }); }
        return nx;
      });
      tick();
      t = setInterval(tick, hover ? 1600 : STEP);
    }, hover ? 300 : 1200 + Math.random() * 2600);
    return () => { clearTimeout(d); clearInterval(t); };
  }, [n, seen, hover, stopped]);

  function onScroll() {
    const el = track.current;
    if (!el) return;
    setI(Math.round(el.scrollLeft / el.clientWidth));
  }
  const stop = () => setStopped(true);

  if (n === 0) return <div className="cp cp-empty" />;
  return (
    <div className={`cp ${stopped ? "" : "cp-auto"}`} ref={box}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onPointerDown={stop} onTouchStart={stop}>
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
