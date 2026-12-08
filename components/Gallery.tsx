"use client";
import { useEffect, useState } from "react";

type Photo = { id: number; url: string; caption: string | null };

export default function Gallery({ photos, name }: { photos: Photo[]; name: string }) {
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % photos.length));
      if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + photos.length) % photos.length));
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, photos.length]);

  if (photos.length === 0) return null;
  const shown = photos.slice(0, 5);

  return (
    <>
      <div className="gallery">
        {shown.map((p, i) => (
          <button key={p.id} className={`g${i}`} onClick={() => setOpen(i)} aria-label={`Agrandir : ${p.caption ?? name}`}>
            <img src={p.url} alt={p.caption ?? name} loading={i === 0 ? "eager" : "lazy"} />
          </button>
        ))}
        {/* sur mobile, toutes les photos défilent */}
        {photos.slice(5).map((p, i) => (
          <button key={p.id} className="extra" onClick={() => setOpen(i + 5)}>
            <img src={p.url} alt={p.caption ?? name} loading="lazy" />
          </button>
        ))}
        <button className="more" onClick={() => setOpen(0)} style={{ cursor: "pointer" }}>
          Voir les {photos.length} photos
        </button>
      </div>

      {open !== null && (
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setOpen(null)}>
          <button className="close" onClick={() => setOpen(null)}>Fermer ✕</button>
          {photos.length > 1 && (
            <button className="nav prev" aria-label="Photo précédente"
              onClick={(e) => { e.stopPropagation(); setOpen((open - 1 + photos.length) % photos.length); }}>‹</button>
          )}
          <img src={photos[open].url} alt={photos[open].caption ?? name} onClick={(e) => e.stopPropagation()} />
          <div className="cap">{photos[open].caption ?? name} · {open + 1} / {photos.length}</div>
          {photos.length > 1 && (
            <button className="nav next" aria-label="Photo suivante"
              onClick={(e) => { e.stopPropagation(); setOpen((open + 1) % photos.length); }}>›</button>
          )}
        </div>
      )}
    </>
  );
}
