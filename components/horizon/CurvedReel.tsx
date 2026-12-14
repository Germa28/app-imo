"use client";
// Ruban de photos courbé qui défile sans fin, comme sur un cylindre : les bords viennent vers le visiteur.
// Adapté de « Tilted Grid Hero » (21st.dev, ruixen.ui) : même principe (tuiles découpées en lamelles,
// une seule animation CSS par tuile, aucune bibliothèque), réécrit sans Tailwind pour le projet.
// Tuiles en hauteur (3/4) pour les vraies photos des appartements ; arrêt si le visiteur demande moins d'animations.
import { useEffect, useId, useRef, useState } from "react";

const SLICES = 14;
const CAMERA = 1.6;
const MAX_WIDTH = 34; // une tuile ne dépasse jamais 34 % de la largeur (téléphone)

function arc(bend: number) {
  return (CAMERA - 1 + Math.cos(bend)) / (2 * CAMERA * Math.sin(bend));
}

function measure(width: number, height: number, tile: number, aspect: number, gap: number, bend: number) {
  const h = Math.min((tile / 100) * height, ((MAX_WIDTH / 100) * width) / aspect);
  const radius = width * arc(bend);
  if (!(h > 0) || !(radius > 0)) return { columns: 2, sweep: 0, unit: 0, limit: 0 };
  const deg = (rad: number) => (rad * 180) / Math.PI;
  const unit = deg(h / radius);
  const pitch = (aspect + gap / 100) * unit;
  const limit = deg(bend) + (aspect * unit) / 2;
  const columns = Math.min(40, Math.max(2, Math.ceil((2 * limit) / pitch)));
  const round = (n: number) => +n.toFixed(4);
  const sweep = round((columns * pitch) / 2);
  return { columns, sweep, unit: round(unit), limit: round(Math.min(sweep, limit)) };
}

export type ReelImage = { src: string; alt?: string };

export default function CurvedReel({ images, speed = 3.6, tileHeight = 62, aspectRatio = 3 / 4, gap = 7, axis = 50, curve = 70, fade = 10 }: {
  images: ReelImage[]; speed?: number; tileHeight?: number; aspectRatio?: number; gap?: number; axis?: number; curve?: number; fade?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const orbit = `reel-o-${id}`, tile = `reel-t-${id}`, zoom = `reel-z-${id}`;
  const bend = (Math.min(85, Math.max(5, curve)) * Math.PI) / 180;
  const [layout, setLayout] = useState<ReturnType<typeof measure> | null>(null);
  const [shown, setShown] = useState<Record<number, number>>({});

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const next = measure(e.contentRect.width, e.contentRect.height, tileHeight, aspectRatio, gap, bend);
      setLayout((p) => (p && p.columns === next.columns && p.sweep === next.sweep && p.unit === next.unit ? p : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [tileHeight, aspectRatio, gap, bend]);

  useEffect(() => { for (const { src } of images) new Image().src = src; }, [images]);

  const { columns, sweep, unit, limit } = layout ?? measure(1200, 600, tileHeight, aspectRatio, gap, bend);
  const u = (n: number) => `calc(${+n.toFixed(4)} * min(${tileHeight}cqh, ${+(MAX_WIDTH / aspectRatio).toFixed(4)}cqw))`;
  const r = 100 * arc(bend);
  const radius = `${+r.toFixed(3)}cqw`;
  const turn = (deg: number) => `translateZ(${radius}) rotateY(${+deg.toFixed(4)}deg) translateZ(-${radius})`;
  const hide = +(((sweep - limit) / (2 * sweep || 1)) * 100).toFixed(4);
  const css = `@keyframes ${orbit}{from{transform:${turn(-sweep)}}to{transform:${turn(sweep)}}` +
    `0%,${hide}%,${100 - hide}%,100%{visibility:hidden}${hide + 0.001}%,${100 - hide - 0.001}%{visibility:visible}}` +
    // Horizon : la photo grossit et s'éclaire en passant au centre (même durée et même décalage que le défilement)
    `@keyframes ${zoom}{0%,34%{transform:scale(1)}50%{transform:scale(1.22)}66%,100%{transform:scale(1)}}` +
    `@media(prefers-reduced-motion:reduce){.${tile},.${tile} img{animation-play-state:paused}}` +
    `html[data-motion="off"] .${tile},html[data-motion="off"] .${tile} img{animation-play-state:paused}`;
  const share = aspectRatio / SLICES;
  const duration = columns * speed;
  const mask = `linear-gradient(90deg,transparent,#000 ${fade}%,#000 ${100 - fade}%,transparent)`;

  return (
    <div ref={ref} className="reel" style={{ containerType: "size" }}>
      <style>{css}</style>
      <div aria-hidden className="reel-band" style={{ opacity: layout ? 1 : 0, perspective: `${+(r * CAMERA).toFixed(3)}cqw`, perspectiveOrigin: `50% ${axis}%`, maskImage: mask, WebkitMaskImage: mask }}>
        {images.length > 0 && Array.from({ length: columns }, (_, t) => {
          const first = columns - 1 - t;
          const img = images[(shown[t] ?? first) % images.length];
          return (
            <div key={t} className={`${tile} reel-tile`}
              style={{ left: `calc(50% - ${u(aspectRatio / 2)})`, top: `calc(${axis}% - ${u(0.5)})`, width: u(aspectRatio), height: u(1),
                animation: `${orbit} ${duration}s linear ${-t * speed}s infinite` }}
              onAnimationIteration={(e) => {
                const lap = Math.round(e.elapsedTime / duration);
                setShown((p) => { const n = lap * columns + first; return p[t] === n ? p : { ...p, [t]: n }; });
              }}>
              {Array.from({ length: SLICES }, (_, k) => (
                <div key={k} className="reel-slice" style={{ left: u((aspectRatio - share) / 2), width: k === SLICES - 1 ? u(share) : `calc(${u(share)} + 1px)`, height: u(1),
                  transform: turn((aspectRatio / 2 - (k + 0.5) * share) * unit) }}>
                  <img src={img.src} alt="" draggable={false} style={{ left: u(-k * share), width: u(aspectRatio), height: u(1),
                    animation: `${zoom} ${duration}s linear ${-t * speed}s infinite` }} />
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
