"use client";
import { createPortal } from "react-dom";
// Galerie de la fiche : grande photo de couverture, mosaïque, plein écran qu'on fait glisser au doigt,
// photos rangées par pièce et vidéo de visite. Réf. 21st : Gallery Grid with Lightbox (UI TripleD), Scroll Gallery (soralabs).
import { useCallback, useEffect, useRef, useState } from "react";
import { motionAllowed } from "@/lib/motion";
import { variant, srcSet } from "@/lib/img";
import { useTapStop } from "@/lib/useTapStop";
import { Play, X, ChevronLeft, ChevronRight, Images } from "lucide-react";
import { useI18n } from "./Prefs";

type Photo = { id: number; url: string; thumb_url?: string | null; caption: string | null; room?: string | null };
const ROOMS: Record<string, { fr: string; en: string }> = {
  salon: { fr: "Salon", en: "Living room" }, chambre: { fr: "Chambres", en: "Bedrooms" }, cuisine: { fr: "Cuisine", en: "Kitchen" },
  sdb: { fr: "Salle de bain", en: "Bathroom" }, bureau: { fr: "Bureau", en: "Office" }, exterieur: { fr: "Extérieur", en: "Outside" },
  vue: { fr: "Vue", en: "View" }, residence: { fr: "Résidence", en: "Building" }, details: { fr: "Détails", en: "Details" },
};

export default function Gallery({ photos, name, video, poster }: { photos: Photo[]; name: string; video?: string | null; poster?: string | null }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState<number | null>(null);
  const [room, setRoom] = useState<string>("");
  const [playing, setPlaying] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  // défilement automatique de la grande photo (et du ruban sur téléphone), arrêté au premier geste
  const [cur, setCur] = useState(0);
  const [hold, setHold] = useState(false);
  const [stopped, setStopped] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const tap = useTapStop(() => setStopped(true));
  const [ready, setReady] = useState<Set<number>>(() => new Set([0]));
  useEffect(() => {
    const t = setTimeout(() => setReady((r) => (r.has(cur) && r.has((cur + 1) % photos.length) ? r : new Set([...r, cur, (cur + 1) % photos.length]))), cur === 0 ? 2000 : 0);
    return () => clearTimeout(t);
  }, [cur, photos.length]);
  const list = room ? photos.filter((p) => p.room === room) : photos;
  const rooms = [...new Set(photos.map((p) => p.room).filter((r): r is string => !!r && !!ROOMS[r]))];

  const go = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + list.length) % list.length)), [list.length]);

  useEffect(() => {
    if (open === null && !playing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(null); setPlaying(false); }
      if (open !== null && e.key === "ArrowRight") go(1);
      if (open !== null && e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, playing, go]);

  useEffect(() => {
    const n = photos.length;
    if (n < 2 || stopped || hold || open !== null || playing || !motionAllowed()) return;
    // si le visiteur fait défiler la page, on attend qu'il s'arrête : le ruban ne bouge jamais sous son doigt
    let last = 0;
    const onScroll = () => { last = Date.now(); };
    window.addEventListener("scroll", onScroll, { passive: true });
    const t = setInterval(() => setCur((x) => {
      if (Date.now() - last < 1800) return x;
      const nx = (x + 1) % n;
      const el = strip.current;
      if (el && el.offsetParent !== null) {
        const b = el.children[nx] as HTMLElement | undefined;
        if (b) el.scrollTo({ left: b.offsetLeft - el.offsetLeft - 20, behavior: "smooth" });
      }
      return nx;
    }), 5200);
    return () => { clearInterval(t); window.removeEventListener("scroll", onScroll); };
  }, [photos.length, stopped, hold, open, playing]);

  if (photos.length === 0 && !video) return null;
  const cover = photos[0];
  const side = photos.slice(1, 5);

  return (
    <>
      <div className={`mgal n${Math.min(photos.length, 5)}`} onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} {...tap}>
        {cover && (
          <button className="mgal-cover" onClick={() => { setRoom(""); setOpen(cur); }} aria-label={photos[cur]?.caption ?? name}>
            {photos.map((p, k) => (ready.has(k) || k === cur) && (
              <img key={p.id} src={p.url} srcSet={srcSet(p.url)} sizes="(max-width: 1100px) 60vw, 900px" alt={k === cur ? p.caption ?? name : ""} className={k === cur ? "on" : ""}
                fetchPriority={k === 0 ? "high" : "low"} decoding="async" />
            ))}
          </button>
        )}
        {side.map((p, i) => (
          <button key={p.id} className="mgal-side" onClick={() => { setRoom(""); setOpen(i + 1); }} aria-label={p.caption ?? name}>
            <img src={variant(p.thumb_url ?? p.url, "m")} alt={p.caption ?? name} loading="lazy" decoding="async" />
          </button>
        ))}
        <div className="mgal-acts">
          {video && <button className="mgal-btn video" onClick={() => setPlaying(true)}><Play aria-hidden />{t.videoTour}</button>}
          {photos.length > 1 && <button className="mgal-btn" onClick={() => { setRoom(""); setOpen(0); }}><Images aria-hidden />{t.photosN(photos.length)}</button>}
        </div>
      </div>
      {/* sur téléphone : toutes les photos défilent au doigt */}
      <div className="mgal-strip" aria-hidden ref={strip} {...tap}>
        {photos.map((p, i) => (
          <button key={p.id} onClick={() => { setRoom(""); setOpen(i); }} tabIndex={-1}><img src={variant(p.url, "l")} alt="" loading={i > 1 ? "lazy" : undefined} decoding="async" /></button>
        ))}
      </div>

      {/* la visionneuse est rendue à la racine du site (hors des blocs animés) : aucune animation de la page ne peut la décaler ou la couper */}
      {open !== null && list[open] && createPortal(
        <div className="lbx" role="dialog" aria-modal="true" aria-label={name}
          onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
          onTouchEnd={(e) => {
            const s = touch.current; touch.current = null;
            if (!s) return;
            const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
            else if (dy > 90) setOpen(null);
          }}>
          <div className="lbx-top">
            {rooms.length > 1 ? (
              <div className="lbx-rooms" role="tablist">
                <button role="tab" aria-selected={!room} className={!room ? "on" : ""} onClick={() => { setRoom(""); setOpen(0); }}>{t.galleryAll}</button>
                {rooms.map((r) => (
                  <button key={r} role="tab" aria-selected={room === r} className={room === r ? "on" : ""} onClick={() => { setRoom(r); setOpen(0); }}>{ROOMS[r][lang]}</button>
                ))}
              </div>
            ) : <span />}
            <button className="lbx-x" onClick={() => setOpen(null)} aria-label={t.closeG}><X aria-hidden /></button>
          </div>
          <figure className="lbx-fig" key={list[open].id}>
            <img src={list[open].url} srcSet={srcSet(list[open].url)} sizes="100vw" alt={list[open].caption ?? name} />
            <figcaption>{list[open].caption ?? (list[open].room && ROOMS[list[open].room!] ? ROOMS[list[open].room!][lang] : name)} · {open + 1} / {list.length}</figcaption>
          </figure>
          {list.length > 1 && <>
            <button className="lbx-nav prev" onClick={() => go(-1)} aria-label={t.prevG}><ChevronLeft aria-hidden /></button>
            <button className="lbx-nav next" onClick={() => go(1)} aria-label={t.nextG}><ChevronRight aria-hidden /></button>
          </>}
          <div className="lbx-thumbs">
            {list.map((p, i) => (
              <button key={p.id} className={i === open ? "on" : ""} onClick={() => setOpen(i)} aria-label={`${i + 1}`}><img src={variant(p.thumb_url ?? p.url, "m")} alt="" loading="lazy" /></button>
            ))}
          </div>
        </div>, document.querySelector(".site-root") ?? document.body
      )}

      {playing && video && createPortal(
        <div className="lbx video" role="dialog" aria-modal="true" aria-label={t.videoTour}>
          <div className="lbx-top"><span /><button className="lbx-x" onClick={() => setPlaying(false)} aria-label={t.closeG}><X aria-hidden /></button></div>
          <video src={video} poster={poster ?? undefined} controls autoPlay playsInline className="lbx-video" />
        </div>, document.querySelector(".site-root") ?? document.body
      )}
    </>
  );
}
