"use client";
// « Pièce par pièce » : une bande de photos libre. On la fait glisser (souris, doigt, flèches)
// si on veut regarder, sinon on continue simplement à descendre la page : rien n'est imposé.
// La photo la plus proche du centre est mise en avant (légère mise à l'échelle), une barre bronze suit la position.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

export type RoomItem = { src: string; room: string; apt: string; href: string };

export default function RoomScroll({ items, kicker, title, lead, cta, prev = "Photo précédente", next = "Photo suivante" }: {
  items: RoomItem[]; kicker: string; title: string; lead: string; cta: string; prev?: string; next?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(0);
  const [ends, setEnds] = useState({ start: true, end: false });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = el.scrollWidth - el.clientWidth;
      setPos(max > 0 ? el.scrollLeft / max : 0);
      setEnds({ start: el.scrollLeft < 8, end: el.scrollLeft > max - 8 });
      const mid = el.getBoundingClientRect().left + el.clientWidth / 2;
      el.querySelectorAll<HTMLElement>(".rs-card").forEach((c) => {
        const r = c.getBoundingClientRect();
        const d = Math.min(1, Math.abs(r.left + r.width / 2 - mid) / (el.clientWidth * 0.6));
        c.style.setProperty("--d", d.toFixed(3));
      });
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    el.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);

    // glisser à la souris (sur téléphone le doigt fait déjà défiler la bande)
    let down = false, sx = 0, sl = 0, moved = false;
    const pd = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; down = true; moved = false; sx = e.clientX; sl = el.scrollLeft; el.classList.add("is-drag"); };
    const pm = (e: PointerEvent) => { if (!down) return; const dx = e.clientX - sx; if (Math.abs(dx) > 4) moved = true; el.scrollLeft = sl - dx; };
    const pu = () => { down = false; el.classList.remove("is-drag"); };
    const click = (e: MouseEvent) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } };
    el.addEventListener("pointerdown", pd);
    window.addEventListener("pointermove", pm);
    window.addEventListener("pointerup", pu);
    el.addEventListener("click", click, true);
    return () => {
      el.removeEventListener("scroll", on); window.removeEventListener("resize", on);
      el.removeEventListener("pointerdown", pd); window.removeEventListener("pointermove", pm); window.removeEventListener("pointerup", pu);
      el.removeEventListener("click", click, true);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [items.length]);

  const go = (dir: 1 | -1) => {
    const el = track.current; if (!el) return;
    const card = el.querySelector<HTMLElement>(".rs-card");
    el.scrollBy({ left: dir * ((card?.offsetWidth ?? 320) + 24) * 2, behavior: "smooth" });
  };

  return (
    <section className="rs hz-dark" aria-label={title}>
      <header className="rs-head" data-reveal>
        <div>
          <p className="hz-kicker">{kicker}</p>
          <h2 className="hz-display">{title}</h2>
        </div>
        <div className="rs-side">
          <p className="hz-lead">{lead}</p>
          <div className="rs-nav">
            <button type="button" onClick={() => go(-1)} disabled={ends.start} aria-label={prev}><ArrowLeft aria-hidden /></button>
            <button type="button" onClick={() => go(1)} disabled={ends.end} aria-label={next}><ArrowRight aria-hidden /></button>
          </div>
        </div>
      </header>
      <div ref={track} className="rs-track" data-reveal>
        {items.map((it, k) => (
          <Link key={k} href={it.href} className={`rs-card v${k % 3}`} data-cursor={cta} draggable={false} style={{ ["--k" as string]: k }}>
            <span className="rs-photo"><img src={it.src} alt={`${it.room} — ${it.apt}`} loading="lazy" decoding="async" draggable={false} /></span>
            <span className="rs-cap"><small>{String(k + 1).padStart(2, "0")} · {it.room}</small><b>{it.apt}</b></span>
          </Link>
        ))}
      </div>
      <div className="rs-bar" aria-hidden><i style={{ transform: `scaleX(${Math.max(0.06, pos)})` }} /></div>
    </section>
  );
}
