"use client";
// « Pièce par pièce » : en descendant la page, les photos défilent à l'horizontale, comme les pages d'un livre d'architecture.
// Section épinglée pendant le défilement (Motion : useScroll + useTransform), sans bibliothèque payante.
// Sur téléphone et si le visiteur demande moins d'animations : simple bande qu'on fait glisser au doigt.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, useScroll, useTransform, useSpring, useReducedMotion } from "motion/react";

export type RoomItem = { src: string; room: string; apt: string; href: string };

export default function RoomScroll({ items, kicker, title, lead, cta }: { items: RoomItem[]; kicker: string; title: string; lead: string; cta: string }) {
  const wrap = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [pinned, setPinned] = useState(false);
  const [dist, setDist] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px) and (pointer: fine)");
    const measure = () => {
      const on = mq.matches && !reduce;
      setPinned(on);
      if (track.current) setDist(Math.max(0, track.current.scrollWidth - window.innerWidth + 80));
    };
    measure();
    window.addEventListener("resize", measure);
    mq.addEventListener("change", measure);
    return () => { window.removeEventListener("resize", measure); mq.removeEventListener("change", measure); };
  }, [reduce, items.length]);

  const { scrollYProgress } = useScroll({ target: wrap, offset: ["start start", "end end"] });
  const x = useSpring(useTransform(scrollYProgress, [0, 1], [0, -dist]), { stiffness: 120, damping: 30, mass: 0.4 });
  const bar = useTransform(scrollYProgress, [0, 1], ["0%", "100%"]);

  return (
    <section ref={wrap} className={`rs hz-dark${pinned ? " is-pinned" : ""}`} style={pinned ? { height: `calc(100vh + ${dist}px)` } : undefined} aria-label={title}>
      <div className="rs-stick">
        <header className="rs-head">
          <p className="hz-kicker">{kicker}</p>
          <h2 className="hz-display">{title}</h2>
          <p className="hz-lead">{lead}</p>
        </header>
        <motion.div ref={track} className="rs-track" style={pinned ? { x } : undefined}>
          {items.map((it, k) => (
            <Link key={k} href={it.href} className={`rs-card v${k % 3}`} data-cursor={cta}>
              <span className="rs-photo"><img src={it.src} alt={`${it.room} — ${it.apt}`} loading="lazy" decoding="async" /></span>
              <span className="rs-cap"><small>{String(k + 1).padStart(2, "0")} · {it.room}</small><b>{it.apt}</b></span>
            </Link>
          ))}
        </motion.div>
        {pinned && <div className="rs-bar" aria-hidden><motion.i style={{ width: bar }} /></div>}
      </div>
    </section>
  );
}
