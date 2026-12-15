"use client";
// Moteur d'animations du site (un seul composant, aucune bibliothèque) :
//  - [data-reveal]            apparition au défilement (variantes : up, clip, fade, line, words)
//  - [data-count="12"]        compteur qui monte jusqu'au chiffre réel quand il entre à l'écran
//  - [data-parallax="0.12"]   léger déplacement vertical au défilement
//  - [data-expand]            image qui s'élargit et se « dézoome » au défilement (inspiré de Scroll Reveal Image, 21st.dev)
//  - [data-cursor="Voir"]     pastille qui suit la souris sur les photos (ordinateur uniquement)
//  - [data-spot]              halo lumineux qui suit la souris sur les cartes (idée « Magic Card », Magic UI, MIT)
//  - apparition automatique   sur toutes les pages : titres, cartes, panneaux, photos (hors premier écran)
// Tout est visible sans JavaScript. Si le visiteur demande moins d'animations (iPhone : « Réduire les animations »),
// on passe en mode doux : fondus, compteurs et anneaux restent ; glissements, parallaxe et pastille sont retirés.
import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function Reveal() {
  const path = usePathname();
  useEffect(() => {
    const off = document.documentElement.dataset.motion === "off";
    const gentle = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (off || !("IntersectionObserver" in window)) {
      document.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => { el.textContent = el.dataset.countText ?? el.dataset.count ?? el.textContent; });
      return;
    }
    const root = document.documentElement;
    root.classList.add("hz-reveal");
    root.classList.toggle("hz-gentle", gentle);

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
    // apparition automatique des blocs de toutes les pages (sauf ce qui est déjà visible au chargement : pas de clignotement)
    const AUTO = ["main h1", "main h2", "main .hz-lead", "main .card", "main .pc", "main .book-box", "main .me-card", "main .auth-card",
      "main .trip", "main .pass", "main .stay-tile", "main .res-tile", "main .mgal", "main .fact", "main .amenities", "main .review-item",
      "main .hz-res-card", "main .living-list", "main .places-map", "main .stay-sec", "main .facts", "main .price-table"].join(",");
    const vh0 = window.innerHeight;
    document.querySelectorAll<HTMLElement>(AUTO).forEach((el) => {
      if (el.hasAttribute("data-reveal") || el.closest("[data-reveal], [data-no-reveal], .hz-hero, .rs-track, .lbx, .drp, dialog")) return;
      if (el.getBoundingClientRect().top < vh0 * 0.92) return;
      // un bloc animé (déplacé) décalerait ce qui y est fixé à l'écran : barre « Réserver », fenêtres
      if (el.querySelector(".mobile-book, .lbx, [role=dialog], [aria-modal=true], .drp")) return;
      el.setAttribute("data-reveal", "auto");
    });
    document.querySelectorAll<HTMLElement>("main .card, main .book-box, main .me-card, main .trip, main .stay-tile, main .res-tile").forEach((el) => el.setAttribute("data-spot", ""));
    document.querySelectorAll("[data-reveal]:not(.is-in), [data-count]").forEach((el) => io.observe(el));

    // --- défilement : parallaxe et images qui s'élargissent
    const par = gentle ? [] : [...document.querySelectorAll<HTMLElement>("[data-parallax]")];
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
        const p = gentle ? 1 : Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.9)));
        el.style.setProperty("--p", p.toFixed(4));
      }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(frame); };
    frame();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    // --- pastille qui suit la souris
    let dot: HTMLDivElement | null = null;
    const fine = window.matchMedia("(pointer: fine)").matches && !gentle;
    const move = (e: PointerEvent) => {
      const sp = (e.target as HTMLElement).closest?.("[data-spot]") as HTMLElement | null;
      if (sp) { const r = sp.getBoundingClientRect(); sp.style.setProperty("--mx", `${e.clientX - r.left}px`); sp.style.setProperty("--my", `${e.clientY - r.top}px`); }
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
