"use client";
// Navigation de l'accueil : disponibilité (onglets) + catégories (type, résidence, durée).
// Tous les critères se cumulent ; rien ne se recharge, l'URL garde l'état pour le partage.
import { useEffect, useMemo, useState } from "react";
import PropertyCard from "./PropertyCard";
import type { ApartmentCard } from "@/lib/data";
import type { Prefs } from "@/lib/i18n";
import { useI18n } from "./Prefs";

export type BrowseItem = { a: ApartmentCard; busy: boolean[]; tonight: boolean; weekend: boolean };
type Tab = "tous" | "ce-soir" | "week-end" | "famille";
type Filters = { vue: Tab; type: string; lieu: string; duree: "" | "nuit" | "mois" };

const TYPE_ORDER = ["Chambre", "Studio", "F1", "F2", "F3", "F4", "F5", "Villa", "Duplex"];
const residenceOf = (a: ApartmentCard) => a.property_name;

export default function ApartmentBrowser({ items, today, query, prefs, initial }: {
  items: BrowseItem[]; today: string; query: string; prefs: Prefs;
  initial?: { vue?: string; type?: string; lieu?: string; duree?: string };
}) {
  const { t } = useI18n();
  const tabs: { id: Tab; label: string; test: (x: BrowseItem) => boolean }[] = useMemo(() => [
    { id: "tous", label: t.fAny, test: () => true },
    { id: "ce-soir", label: t.chipTonight, test: (x) => x.tonight },
    { id: "week-end", label: t.chipWeekend, test: (x) => x.weekend },
    { id: "famille", label: t.chipFamily, test: (x) => x.a.capacity >= 4 },
  ], [t]);

  // catégories présentes dans le catalogue
  const types = useMemo(() => [...new Set(items.map((x) => x.a.type))]
    .sort((a, b) => (TYPE_ORDER.indexOf(a) + 99) % 99 - (TYPE_ORDER.indexOf(b) + 99) % 99 || a.localeCompare(b)), [items]);
  const residences = useMemo(() => {
    const m = new Map<string, { name: string; where: string | null; cover: string | null; n: number }>();
    for (const x of items) {
      const k = residenceOf(x.a);
      const r = m.get(k) ?? { name: k, where: x.a.neighborhood, cover: null, n: 0 };
      r.n++; r.cover = r.cover ?? x.a.cover;
      m.set(k, r);
    }
    return [...m.values()];
  }, [items]);

  const [f, setF] = useState<Filters>(() => ({
    vue: (tabs.find((x) => x.id === initial?.vue)?.id ?? "tous") as Tab,
    type: initial?.type && items.some((x) => x.a.type === initial.type) ? initial.type : "",
    lieu: initial?.lieu && items.some((x) => residenceOf(x.a) === initial.lieu) ? initial.lieu : "",
    duree: initial?.duree === "nuit" || initial?.duree === "mois" ? initial.duree : "",
  }));
  const set = (patch: Partial<Filters>) => setF((p) => ({ ...p, ...patch }));

  useEffect(() => {
    const u = new URL(window.location.href);
    const put = (k: string, v: string, empty: string) => (v && v !== empty ? u.searchParams.set(k, v) : u.searchParams.delete(k));
    put("vue", f.vue, "tous"); put("type", f.type, ""); put("lieu", f.lieu, ""); put("duree", f.duree, "");
    window.history.replaceState(null, "", u.toString());
  }, [f]);

  // un test par critère, pour compter chaque option « toutes choses égales par ailleurs »
  const tests = {
    vue: (x: BrowseItem, v = f.vue) => tabs.find((tb) => tb.id === v)!.test(x),
    type: (x: BrowseItem, v = f.type) => !v || x.a.type === v,
    lieu: (x: BrowseItem, v = f.lieu) => !v || residenceOf(x.a) === v,
    duree: (x: BrowseItem, v = f.duree) => !v || (v === "nuit" ? !!(x.a.allow_short && x.a.nightly_price) : !!(x.a.allow_monthly && x.a.monthly_price)),
  };
  type K = keyof typeof tests;
  const countWith = (k: K, v: string) => items.filter((x) => (Object.keys(tests) as K[]).every((kk) => kk === k ? (tests[kk] as (x: BrowseItem, v: string) => boolean)(x, v) : tests[kk](x))).length;
  const shown = items.filter((x) => (Object.keys(tests) as K[]).every((k) => tests[k](x)));
  const anyFacet = !!(f.type || f.lieu || f.duree || f.vue !== "tous");

  const Facet = ({ k, label, options }: { k: "type" | "lieu" | "duree"; label: string; options: { v: string; label: string }[] }) => (
    <div className="facet" role="group" aria-label={label}>
      <span className="facet-l">{label}</span>
      <div className="facet-opts">
        {[{ v: "", label: t.fAny }, ...options].map((o) => {
          const n = countWith(k, o.v);
          const on = f[k] === o.v;
          return (
            <button key={o.v || "all"} type="button" aria-pressed={on} className={on ? "on" : ""}
              disabled={!on && n === 0} onClick={() => set({ [k]: o.v } as Partial<Filters>)}>
              {o.label}{o.v && <span className="n">{n}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      {residences.length > 1 && (
        <div className="res-tiles" aria-label={t.byResidence}>
          {residences.map((r) => {
            const on = f.lieu === r.name;
            return (
              <button key={r.name} type="button" className={`res-tile${on ? " on" : ""}`} aria-pressed={on}
                onClick={() => set({ lieu: on ? "" : r.name })}>
                {r.cover ? <img src={r.cover} alt="" loading="lazy" /> : <span className="res-ph" aria-hidden />}
                <span className="res-tx">
                  <b>{r.name}</b>
                  <span>{r.where ? `${r.where} · ` : ""}{t.nApts(r.n)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="browse-bar">
        <div className="tabs-bar" role="tablist" aria-label={t.quickSearch}>
          {tabs.map((x) => {
            const n = countWith("vue", x.id);
            return (
              <button key={x.id} role="tab" aria-selected={f.vue === x.id} className={f.vue === x.id ? "on" : ""}
                onClick={() => set({ vue: x.id })} disabled={n === 0 && x.id !== "tous" && f.vue !== x.id}>
                {x.label}<span className="n">{n}</span>
              </button>
            );
          })}
        </div>
        <div className="facets">
          {types.length > 1 && <Facet k="type" label={t.fType} options={types.map((v) => ({ v, label: v }))} />}
          {residences.length > 1 && <Facet k="lieu" label={t.fPlace} options={residences.map((r) => ({ v: r.name, label: r.name }))} />}
          <Facet k="duree" label={t.fStay} options={[{ v: "nuit", label: t.sNight }, { v: "mois", label: t.sMonth }]} />
        </div>
        {anyFacet && (
          <button type="button" className="facet-reset" onClick={() => setF({ vue: "tous", type: "", lieu: "", duree: "" })}>{t.fReset}</button>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="empty"><h3>{t.noMatch}</h3><p className="muted">{t.noMatchB}</p></div>
      ) : (
        <div className="grid-pc" key={`${f.vue}|${f.type}|${f.lieu}|${f.duree}`}>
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
