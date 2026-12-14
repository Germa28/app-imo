"use client";
// Accueil : un éventail de photos qui tourne doucement, à côté d'un texte court.
// Les photos des appartements sont en hauteur (téléphone) : on les montre comme des tirages, pas étirées en plein écran.
// Structure inspirée de « Centered Hero with Image Fan » (21st.dev, felipemenezes098), animée en CSS.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { motionAllowed } from "@/lib/motion";
import { variant } from "@/lib/img";

export type FanPhoto = { src: string; alt: string; slug: string; name: string; where: string; price: string; room: string | null };

const STEP = 4800;

export default function NightHero({ photos, copy, search }: { photos: FanPhoto[]; copy: React.ReactNode; search: React.ReactNode }) {
  const n = photos.length;
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    if (n < 2 || hold || stopped || !motionAllowed()) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), STEP);
    return () => clearInterval(t);
  }, [n, hold, stopped]);

  // place de chaque photo dans l'éventail : 0 devant, 1 à droite, -1 à gauche, 2 en attente derrière
  const slot = (k: number) => {
    const d = (k - i + n) % n;
    if (d === 0) return "c";
    if (d === 1) return "r";
    if (d === n - 1) return "l";
    if (d === 2) return "next";
    return "off";
  };
  const cur = photos[i];

  return (
    <section className="nh" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
      <div className="nh-glow" aria-hidden />
      <div className="container nh-grid">
        <div className="nh-copy">{copy}</div>

        {n > 0 && (
          <div className="nh-stage">
            <div className="nh-fan">
              {photos.map((p, k) => {
                const s = slot(k);
                const load = s !== "off";
                return (
                  <button key={p.src + k} type="button" className={`nh-card s-${s}`} tabIndex={s === "l" || s === "r" ? 0 : -1}
                    aria-hidden={s !== "c"} aria-label={p.alt}
                    onClick={() => { if (s === "c") return; setI(k); setStopped(true); }}>
                    {load && <img src={variant(p.src, "l")} alt="" decoding="async" fetchPriority={k === 0 ? "high" : "low"} />}
                  </button>
                );
              })}
              {cur && (
                <Link href={`/appartements/${cur.slug}`} className="nh-front" aria-label={`${cur.name} — ${cur.alt}`} />
              )}
            </div>
            {cur && (
              <Link href={`/appartements/${cur.slug}`} className="nh-caption" key={cur.src + i}>
                <span className="nh-cap-where">{cur.where}</span>
                <b>{cur.name}</b>
                <span className="nh-cap-price">{cur.price}</span>
                <ArrowUpRight className="ico-sm" aria-hidden />
              </Link>
            )}
          </div>
        )}
      </div>
      <div className="container nh-search">{search}</div>
    </section>
  );
}
