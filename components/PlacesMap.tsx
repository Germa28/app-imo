"use client";
import { useI18n } from "./Prefs";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export type MapPlace = { lat: number; lng: number; title: string; sub?: string; href?: string; count?: number };

/**
 * Carte OpenStreetMap (gratuite, sans clé). Les marqueurs sont dessinés en HTML aux couleurs de la charte.
 * `approx` floute la position (cercle) : l'adresse exacte n'est donnée qu'après réservation.
 */
export default function PlacesMap({ places, height = 340, zoom, approx = false }: { places: MapPlace[]; height?: number; zoom?: number; approx?: boolean }) {
  const en = useI18n().lang === "en";
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current || places.length === 0) return;
    let map: import("leaflet").Map | null = null;
    let cancelled = false;
    let io: IntersectionObserver | null = null;
    import("leaflet").then((L) => {
      if (cancelled || !el.current) return;
      // Sur tout écran tactile, la carte est verrouillée : le doigt fait défiler la page.
      // Un toucher sur la carte la déverrouille ; elle se reverrouille dès qu'elle sort de l'écran.
      const touch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
      map = L.map(el.current, {
        scrollWheelZoom: false, attributionControl: true, tapHold: false,
        dragging: !touch, touchZoom: !touch, doubleClickZoom: !touch,
      });
      if (touch) {
        const m = map, box = el.current;
        const lock = () => { m.dragging.disable(); m.touchZoom.disable(); m.doubleClickZoom.disable(); box.classList.add("map-locked"); };
        const unlock = () => { m.dragging.enable(); m.touchZoom.enable(); m.doubleClickZoom.enable(); box.classList.remove("map-locked"); };
        lock();
        m.on("click", () => { if (box.classList.contains("map-locked")) unlock(); });
        io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) lock(); });
        io.observe(box);
      }
      map.attributionControl.setPrefix(false);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      const pts: [number, number][] = [];
      for (const p of places) {
        const ll: [number, number] = [p.lat, p.lng];
        pts.push(ll);
        if (approx) {
          L.circle(ll, { radius: 250, className: "approx-circle", weight: 2 }).addTo(map);
          continue;
        }
        const icon = L.divIcon({ className: "pin-wrap", html: `<span class="pin"><i>${p.count ? p.count : ""}</i></span>`, iconSize: [34, 42], iconAnchor: [17, 40] });
        const m = L.marker(ll, { icon, title: p.title }).addTo(map);
        const safe = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
        m.bindPopup(`<b>${safe(p.title)}</b>${p.sub ? `<br><span>${safe(p.sub)}</span>` : ""}${p.href ? `<br><a href="${encodeURI(p.href)}">${en ? "View" : "Voir"}</a>` : ""}`);
      }
      if (pts.length === 1) map.setView(pts[0], zoom ?? 15);
      else map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: zoom ?? 15 });
    });
    return () => { cancelled = true; io?.disconnect(); map?.remove(); };
  }, [places, zoom, approx, en]);
  if (places.length === 0) return null;
  return <div ref={el} className="places-map" style={{ height }} role="region" aria-label={en ? "Map" : "Carte"} data-hint={en ? "Tap the map to explore it" : "Touchez la carte pour l'explorer"} />;
}
