"use client";
// « Choisissez votre ambiance » : un panneau photo par appartement. Celui qu'on survole (ou touche) s'ouvre,
// les autres restent en bandes étroites. Sur téléphone, les panneaux s'empilent et s'ouvrent vers le bas.
// Inspiré de « Expanding Cards » (21st.dev, vaib215).
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Users } from "lucide-react";
import { variant } from "@/lib/img";

export type Panel = { slug: string; name: string; photo: string; where: string; kind: string; guests: string; price: string; free: boolean; status: string };

export default function ApartmentPanels({ items, cta }: { items: Panel[]; cta: string }) {
  const [active, setActive] = useState(0);
  if (items.length === 0) return null;
  return (
    <ul className="ap" style={{ ["--n" as string]: items.length }}>
      {items.map((p, k) => (
        <li key={p.slug} className={`ap-item ${k === active ? "on" : ""}`} data-active={k === active}
          onMouseEnter={() => setActive(k)} onFocus={() => setActive(k)} onClick={() => setActive(k)} tabIndex={0}>
          <img src={variant(p.photo, "l")} alt={p.name} loading="lazy" decoding="async" />
          <div className="ap-shade" aria-hidden />
          <span className={`ap-dot ${p.free ? "free" : "busy"}`} title={p.status} aria-hidden />
          <div className="ap-body">
            <p className="ap-where">{p.where} · {p.kind}</p>
            <h3>{p.name}</h3>
            <p className="ap-meta"><Users className="ico-sm" aria-hidden /> {p.guests} <span>{p.status}</span></p>
            <div className="ap-foot">
              <b>{p.price}</b>
              <Link href={`/appartements/${p.slug}`} className="ap-go" tabIndex={k === active ? 0 : -1}>
                {cta} <ArrowUpRight className="ico-sm" aria-hidden />
              </Link>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
