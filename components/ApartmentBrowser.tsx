"use client";
// Onglets de l'accueil : chaque onglet ne montre que sa catégorie, sans recharger la page.
import { useEffect, useMemo, useState } from "react";
import PropertyCard from "./PropertyCard";
import type { ApartmentCard } from "@/lib/data";
import type { Prefs } from "@/lib/i18n";
import { useI18n } from "./Prefs";

export type BrowseItem = { a: ApartmentCard; busy: boolean[]; tonight: boolean; weekend: boolean };
type Tab = "tous" | "ce-soir" | "week-end" | "au-mois" | "famille";

export default function ApartmentBrowser({ items, today, query, prefs, initial }: { items: BrowseItem[]; today: string; query: string; prefs: Prefs; initial?: string }) {
  const { t } = useI18n();
  const tabs: { id: Tab; label: string; test: (x: BrowseItem) => boolean }[] = useMemo(() => [
    { id: "tous", label: t.allApartments.replace(/^Tous nos appartements$/, "Tous").replace(/^All our apartments$/, "All"), test: () => true },
    { id: "ce-soir", label: t.chipTonight, test: (x) => x.tonight },
    { id: "week-end", label: t.chipWeekend, test: (x) => x.weekend },
    { id: "au-mois", label: t.chipMonth, test: (x) => !!(x.a.allow_monthly && x.a.monthly_price) },
    { id: "famille", label: t.chipFamily, test: (x) => x.a.capacity >= 4 },
  ], [t]);
  const [tab, setTab] = useState<Tab>((tabs.find((x) => x.id === initial)?.id ?? "tous") as Tab);
  useEffect(() => {
    const u = new URL(window.location.href);
    if (tab === "tous") u.searchParams.delete("vue"); else u.searchParams.set("vue", tab);
    window.history.replaceState(null, "", u.toString());
  }, [tab]);
  const cur = tabs.find((x) => x.id === tab)!;
  const shown = items.filter(cur.test);

  return (
    <>
      <div className="tabs-bar" role="tablist" aria-label={t.quickSearch}>
        {tabs.map((x) => {
          const n = items.filter(x.test).length;
          return (
            <button key={x.id} role="tab" aria-selected={tab === x.id} className={tab === x.id ? "on" : ""} onClick={() => setTab(x.id)} disabled={n === 0 && x.id !== "tous"}>
              {x.label}<span className="n">{n}</span>
            </button>
          );
        })}
      </div>
      {shown.length === 0 ? (
        <div className="empty"><h3>{t.noMatch}</h3><p className="muted">{t.noMatchB}</p></div>
      ) : (
        <div className="grid-pc" key={tab}>
          {shown.map((x, k) => (
            <div key={x.a.id} className="grid-in" style={{ animationDelay: `${Math.min(k, 8) * 45}ms` }}>
              <PropertyCard a={x.a} query={query} busy={x.busy} today={today} i18n={{ prefs }} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
