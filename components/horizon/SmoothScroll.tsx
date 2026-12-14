"use client";
// Défilement fluide du site public avec Lenis (MIT, gratuit). Désactivé si le visiteur demande moins d'animations
// ou utilise un écran tactile (le défilement natif du téléphone reste plus naturel).
// Mis en pause quand un plein écran est ouvert (menu, galerie, photo agrandie).
import { useEffect } from "react";
import Lenis from "lenis";

export default function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(pointer: fine)").matches) return;
    const lenis = new Lenis({
      duration: 1.15, easing: (t) => 1 - Math.pow(1 - t, 4), smoothWheel: true,
      // les zones qui défilent seules (calendrier, plein écran, listes) gardent leur défilement natif
      prevent: (node) => !!node.closest?.(".lbx, .hz-menu, .drp, .bell-panel, .wb, .sphere-root, [data-lenis-prevent]"),
      anchors: true,
    });
    let raf = requestAnimationFrame(function loop(t) { lenis.raf(t); raf = requestAnimationFrame(loop); });
    const html = document.documentElement, body = document.body;
    const sync = () => (html.classList.contains("hz-lock") || body.classList.contains("dg-scroll-lock") ? lenis.stop() : lenis.start());
    const mo = new MutationObserver(sync);
    mo.observe(html, { attributes: true, attributeFilter: ["class"] });
    mo.observe(body, { attributes: true, attributeFilter: ["class"] });
    return () => { cancelAnimationFrame(raf); mo.disconnect(); lenis.destroy(); };
  }, []);
  return null;
}
