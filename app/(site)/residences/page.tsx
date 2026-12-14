// Les résidences de la collection, chacune en double page (même composition que l'accueil).
import type { Metadata } from "next";
import { getI18n } from "@/lib/prefs";
import { hz } from "@/lib/i18n-hz";
import { getResidenceList } from "@/lib/residences";
import { ResidencesEditorial } from "@/components/horizon/HomeEditorial";

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getI18n();
  return { title: hz(lang).navResidences, alternates: { canonical: "/residences" } };
}

export default async function Residences() {
  const [i, items] = await Promise.all([getI18n(), getResidenceList()]);
  const h = hz(i.lang);
  return (
    <div className="hz-resindex">
      <header className="hz-cat-head">
        <div className="hz-wrap">
          <p className="hz-kicker">{h.heroPlace}</p>
          <h1 className="hz-display hz-cat-title">{h.navResidences}</h1>
        </div>
      </header>
      {items.length === 0 ? <div className="empty hz-empty"><h3>{i.t.comingSoon}</h3><p className="muted">{i.t.comingSoonB}</p></div>
        : <ResidencesEditorial lang={i.lang} kicker={h.resKicker} items={items} money={(n) => i.money(n)} />}
    </div>
  );
}
