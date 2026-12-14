"use client";
// Moteur d'animations du site (un seul composant, aucune bibliothèque) :
//  - [data-reveal]            apparition au défilement (variantes : up, clip, fade, line, words)
//  - [data-count="12"]        compteur qui monte jusqu'au chiffre réel quand il entre à l'écran
//  - [data-parallax="0.12"]   léger déplacement vertical au défilement
//  - [data-expand]            image qui s'élargit et se « dézoome » au défilement (inspiré de Scroll Reveal Image, 21st.dev)
//  - [data-cursor="Voir"]     pastille qui suit la souris sur les photos (ordinateur uniquement)
// Tout est visible sans JavaScript ; rien ne bouge si le visiteur demande moins d'animations.
import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function Reveal() {
  const path = usePathname();
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off";
    if (reduce || !("IntersectionObserver" in window)) {
      document.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => { el.textContent = el.dataset.countText ?? el.dataset.count ?? el.textContent; });
      return;
    }
    const root = document.documentElement;
    root.classList.add("hz-reveal");

    // --- apparitions + compteurs
    const count = (el: HTMLElement) => {
      const to = Number(el.dataset.count), dec = Number(el.dataset.dec ?? 0), sep = el.dataset.sep ?? ",";
      const t0 = performance.now(), dur = 1600;
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
        el.textContent = (to * e).toFixed(dec).replace(".", sep);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) {
        e.target.classList.add("is-in");
        if ((e.target as HTMLElement).dataset.count) count(e.target as HTMLElement);
        io.unobserve(e.target);
      }
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0.12 });
    document.querySelectorAll("[data-reveal]:not(.is-in), [data-count]").forEach((el) => io.observe(el));

    // --- défilement : parallaxe et images qui s'élargissent
    const par = [...document.querySelectorAll<HTMLElement>("[data-parallax]")];
    const exp = [...document.querySelectorAll<HTMLElement>("[data-expand]")];
    let raf = 0;
    const frame = () => {
      raf = 0;
      const vh = window.innerHeight;
      for (const el of par) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) continue;
        const c = (r.top + r.height / 2 - vh / 2) / vh;
        el.style.transform = `translate3d(0, ${(-c * Number(el.dataset.parallax) * 100).toFixed(2)}px, 0)`;
      }
      for (const el of exp) {
        const r = el.getBoundingClientRect();
        const p = Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.9)));
        el.style.setProperty("--p", p.toFixed(4));
      }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(frame); };
    frame();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    // --- pastille qui suit la souris
    let dot: HTMLDivElement | null = null;
    const fine = window.matchMedia("(pointer: fine)").matches;
    const move = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest?.("[data-cursor]") as HTMLElement | null;
      if (!dot) return;
      dot.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      if (t) { dot.textContent = t.dataset.cursor ?? ""; dot.classList.add("on"); } else dot.classList.remove("on");
    };
    if (fine) {
      dot = document.createElement("div");
      dot.className = "hz-cursor"; dot.setAttribute("aria-hidden", "true");
      document.body.appendChild(dot);
      window.addEventListener("pointermove", move, { passive: true });
    }

    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      dot?.remove();
    };
  }, [path]);
  return null;
}
