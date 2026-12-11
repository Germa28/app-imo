"use client";
// Photos d'une carte : elles se succèdent toutes seules en fondu lent quand la carte est visible.
// Dès que le visiteur touche ou clique une photo, le défilement s'arrête et il garde la main.
// Inspiré de « Image Swiper » (21st.dev, Lukacho UI).
import { useEffect, useRef, useState } from "react";
import { motionAllowed } from "@/lib/motion";
import { variant } from "@/lib/img";
import { useTapStop } from "@/lib/useTapStop";

const STEP = 4200;

export default function CardPhotos({ photos: raw, alt }: { photos: string[]; alt: string }) {
  const photos = raw.map((u) => variant(u, "m"));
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
        // fondu sur place, même sur téléphone : la photo ne glisse jamais hors du cadre pendant qu'on fait défiler la page
        return (x + 1) % n;
      });
      tick();
      t = setInterval(tick, hover ? 1600 : STEP);
    }, hover ? 300 : 1200 + Math.random() * 2600);
    return () => { clearTimeout(d); clearInterval(t); };
  }, [n, seen, hover, stopped]);

  function onScroll() {
    const el = track.current;
    if (!el || !stopped) return;
    setI(Math.round(el.scrollLeft / el.clientWidth));
  }
  const tap = useTapStop(() => {
    // le visiteur prend la main : le ruban glissable reprend exactement la photo affichée
    const el = track.current;
    if (el) el.scrollLeft = i * el.clientWidth;
    setStopped(true);
  });
  // fondu : seulement la photo affichée et la suivante sont chargées
  const [ready, setReady] = useState<Set<number>>(() => new Set([0]));
  useEffect(() => { if (seen || hover) setReady((r) => (r.has(i) && r.has((i + 1) % n) ? r : new Set([...r, i, (i + 1) % n]))); }, [i, n, seen, hover]);

  if (n === 0) return <div className="cp cp-empty" />;
  return (
    <div className={`cp ${stopped ? "" : "cp-auto"}`} ref={box}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      {...tap}>
      <div className="cp-fade">
        {photos.map((src, k) => (ready.has(k) || k === i) && <img key={src} src={src} alt={k === 0 ? alt : ""} loading="lazy" decoding="async" className={k === i ? "on" : ""} />)}
      </div>
      <div className="cp-track" ref={track} onScroll={onScroll}>
        {photos.map((src) => <img key={src} src={src} alt="" loading="lazy" decoding="async" />)}
      </div>
      {n > 1 && <div className="cp-dots" aria-hidden>{photos.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>}
    </div>
  );
}
