"use client";
// Apparitions progressives au défilement : un seul observateur pour toute la page.
// Le contenu reste visible sans JavaScript, et rien ne bouge si le visiteur a demandé moins d'animations.
import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function Reveal() {
  const path = usePathname();
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const root = document.documentElement;
    root.classList.add("hz-reveal");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    const els = document.querySelectorAll("[data-reveal]:not(.is-in)");
    els.forEach((el) => {
      // déjà à l'écran au chargement : visible tout de suite
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.95) el.classList.add("is-in"); else io.observe(el);
    });
    return () => io.disconnect();
  }, [path]);
  return null;
}
