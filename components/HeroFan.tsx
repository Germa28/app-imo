// Éventail de cartes — structure du composant 21st « Hero Section with Cards » (scrollxui/hero-with-cards),
// réalisé en CSS. Chaque carte est un vrai appartement : photo, prix, disponibilité, lien vers la fiche.
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export type FanCard = { slug: string; name: string; cover: string | null; price: string; status: { text: string; free: boolean } };

const LAYOUT = [
  { rotate: -18, x: -2, z: 10, delay: 0.55 },
  { rotate: -9, x: -1, z: 20, delay: 0.42 },
  { rotate: 0, x: 0, z: 30, delay: 0.3 },
  { rotate: 9, x: 1, z: 20, delay: 0.42 },
  { rotate: 18, x: 2, z: 10, delay: 0.55 },
];

export default function HeroFan({ cards, label = "Quelques appartements" }: { cards: FanCard[]; label?: string }) {
  if (cards.length === 0) return null;
  // on centre l'éventail selon le nombre de cartes (1 à 5)
  const slots = cards.length >= 5 ? LAYOUT : LAYOUT.slice(Math.floor((5 - cards.length) / 2), Math.floor((5 - cards.length) / 2) + cards.length);
  return (
    <div className="fan" role="list" aria-label={label}>
      {cards.slice(0, 5).map((c, i) => {
        const l = slots[i];
        return (
          <Link key={c.slug + i} href={`/appartements/${c.slug}`} role="listitem" className="fan-card"
            style={{ ["--r" as any]: `${l.rotate}deg`, ["--x" as any]: l.x, zIndex: l.z, animationDelay: `${l.delay}s` }}>
            {c.cover && <img src={c.cover} alt="" loading="eager" />}
            <span className={`fan-status ${c.status.free ? "free" : ""}`}><i />{c.status.text}</span>
            <span className="fan-info">
              <b>{c.name}</b>
              <span>{c.price}</span>
            </span>
            <span className="fan-go" aria-hidden><ArrowUpRight width={18} height={18} /></span>
          </Link>
        );
      })}
    </div>
  );
}

