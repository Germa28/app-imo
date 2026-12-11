"use client";
// Arrête le défilement automatique seulement sur un vrai geste vers les photos :
// un toucher/clic sans glisser, ou un glissement horizontal. Faire défiler la page ne compte pas.
import { useRef } from "react";

export function useTapStop(stop: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown: (e: React.PointerEvent) => { start.current = { x: e.clientX, y: e.clientY }; },
    onPointerUp: (e: React.PointerEvent) => {
      const s = start.current; start.current = null;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 10) stop();
    },
    onPointerCancel: () => { start.current = null; },
    onTouchStart: (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; },
    onTouchMove: (e: React.TouchEvent) => {
      const s = touch.current;
      if (!s) return;
      const dx = Math.abs(e.touches[0].clientX - s.x), dy = Math.abs(e.touches[0].clientY - s.y);
      if (dx > 12 && dx > dy) { touch.current = null; stop(); }
      else if (dy > 12) touch.current = null; // défilement vertical de la page : on laisse défiler les photos
    },
  };
}
