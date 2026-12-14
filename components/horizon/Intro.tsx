"use client";
// Ouverture : un rideau vert forêt se lève sur le nom de la maison, une seule fois par visite.
// Il ne bloque jamais la page (aucun clic intercepté) et disparaît en 1,6 s.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export default function Intro({ brand }: { brand: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem("hz-intro") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      sessionStorage.setItem("hz-intro", "1");
    } catch { return; }
    setShow(true);
    const t = setTimeout(() => setShow(false), 1900);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  // rendu directement dans <body> : la page est animée (transform), le rideau doit couvrir tout l'écran, en-tête compris
  return createPortal(
    <div className="hz-intro" aria-hidden>
      <span className="hz-intro-word">{brand.split("").map((c, i) => <i key={i} style={{ ["--i" as string]: i }}>{c === " " ? " " : c}</i>)}</span>
      <span className="hz-intro-line" />
    </div>, document.body);
}
