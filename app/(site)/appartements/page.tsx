// Catalogue : en-tête éditorial, recherche, filtres (onglets + catégories), tri, filtres actifs, état vide.
// Même recherche serveur que l'accueil (searchApartments) : dates réellement libres, capacité, quartier, nuit / mois.
import type { Metadata } from "next";
import Link from "next/link";
import { X } from "lucide-react";
import { getNeighborhoods, searchApartments, type Search as S } from "@/lib/data";
import { quote } from "@/lib/pricing";
import { getPricingRules } from "@/lib/pricing-db";
import { todayISO, addDays, addMonths, parseISO } from "@/lib/dates";
import ApartmentBrowser, { type BrowseItem } from "@/components/ApartmentBrowser";
import { getI18n } from "@/lib/prefs";
import { hz } from "@/lib/i18n-hz";
import { getResidenceList, getWeekBoard } from "@/lib/residences";
import SearchBar from "@/components/horizon/SearchBar";

type SP = { quartier?: string; voyageurs?: string; sejour?: string; arrivee?: string; depart?: string; vue?: string; type?: string; lieu?: string; duree?: string };

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getI18n();
  return { title: hz(lang).catTitle, description: hz(lang).catLead, alternates: { canonical: "/appartements" } };
}

function nextWeekend(today: string) {
  const dow = parseISO(today).getUTCDay();
  const fri = addDays(today, dow === 6 ? -1 : (5 - dow + 7) % 7);
  return { start: fri < today ? today : fri, end: addDays(fri, 2) };
}

export default async function Catalogue({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const f: S = {
    quartier: sp.quartier || undefined, voyageurs: Number(sp.voyageurs) || undefined,
    sejour: sp.sejour === "nuit" || sp.sejour === "mois" ? sp.sejour : undefined, arrivee: sp.arrivee || undefined, depart: sp.depart || undefined,
  };
  const today = todayISO();
  const we = nextWeekend(today);
  const [apts, all, quarters, i, weekendFree, residences] = await Promise.all([
    searchApartments(f), searchApartments({}), getNeighborhoods(), getI18n(),
    searchApartments({ arrivee: we.start, depart: we.end, sejour: "nuit" }), getResidenceList(),
  ]);
  const { t, lang } = i;
  const h = hz(lang);
  const board = await getWeekBoard(all.map((a) => a.id), 14);
  const strips: Record<number, boolean[]> = Object.fromEntries(all.map((a) => [a.id, (board[a.id] ?? []).map((s) => s !== "free")]));
  const filtering = !!(f.quartier || f.voyageurs || f.sejour || f.arrivee);
  const weIds = new Set(weekendFree.map((a) => a.id));
  const carry = f.arrivee ? `?arrivee=${f.arrivee}${f.depart ? `&depart=${f.depart}` : ""}` : "";

  const totals: Record<number, { label: string; amount: string }> = {};
  if (f.arrivee && (f.depart || f.sejour === "mois")) {
    for (const a of apts) {
      const mode = f.depart && a.allow_short && a.nightly_price ? "nuit" : a.allow_monthly && a.monthly_price ? "mois" : null;
      if (!mode || (mode === "mois" && f.depart)) continue;
      const q = quote({ nightly_price: a.nightly_price, monthly_price: a.monthly_price, cleaning_fee: a.cleaning_fee ?? 0, deposit: a.deposit ?? 0,
        advance_months: a.advance_months ?? 1, min_nights: a.min_nights ?? 1, allow_short: a.allow_short, allow_monthly: a.allow_monthly },
        mode, f.arrivee, { endDate: mode === "nuit" ? f.depart : undefined, months: 1, rules: await getPricingRules(a.id), lang });
      if (q.ok) totals[a.id] = mode === "nuit" ? { label: t.totalFor(q.nights ?? 1), amount: i.money(q.total) } : { label: t.totalMonths(q.advanceMonths), amount: i.money(q.dueNow) };
    }
  }
  const items: BrowseItem[] = apts.map((a) => ({
    a, busy: strips[a.id] ?? [], weekend: weIds.has(a.id), total: totals[a.id],
    tonight: !!(a.allow_short && a.nightly_price && !strips[a.id]?.[0]),
  }));
  const searchPlaces = quarters.map((q) => {
    const names = residences.filter((r) => r.neighborhood === q).map((r) => r.name);
    return { value: q, label: names.length ? `${q} — ${names.join(", ")}` : q };
  });
  // on enlève un critère de recherche à la fois, sans perdre les autres
  const without = (k: keyof SP) => {
    const u = new URLSearchParams();
    for (const [key, v] of Object.entries(sp)) if (v && key !== k && !(k === "arrivee" && key === "depart")) u.set(key, String(v));
    const qs = u.toString();
    return `/appartements${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="hz-cat">
      <header className="hz-cat-head">
        <div className="hz-wrap">
          <p className="hz-kicker">{h.heroPlace}</p>
          <h1 className="hz-display hz-cat-title">{h.catTitle}</h1>
          <div className="hz-cat-meta">
            <p className="hz-lead">{h.catLead}</p>
            <ul className="hz-cat-index">
              <li><b>{h.catCount(all.length)}</b></li>
              {residences.map((r) => <li key={r.id}><Link href={`/residences/${r.slug}`}>{r.name}</Link><small>{r.neighborhood}</small></li>)}
            </ul>
          </div>
        </div>
      </header>
      <div className="hz-cat-search">
        <SearchBar action="/appartements" variant="inline" places={searchPlaces} today={today} maxDate={addMonths(today, 12)}
          initial={{ quartier: f.quartier, arrivee: f.arrivee, depart: f.depart, voyageurs: sp.voyageurs, sejour: f.sejour }} />
      </div>
      <section className="hz-sec hz-col hz-light-sec" id="appartements" aria-label={h.catTitle}>
        {filtering && (
          <div className="hz-search-chips">
            <p className="hz-caps">{t.nAvailable(apts.length)}</p>
            <ul className="active-chips" aria-label={h.activeFilters}>
              {f.arrivee && <li><Link href={without("arrivee")} aria-label={h.removeFilter(i.date(f.arrivee))}>{i.date(f.arrivee)}{f.depart ? ` → ${i.date(f.depart)}` : ""}<X aria-hidden /></Link></li>}
              {f.quartier && <li><Link href={without("quartier")} aria-label={h.removeFilter(f.quartier)}>{f.quartier}<X aria-hidden /></Link></li>}
              {f.voyageurs && <li><Link href={without("voyageurs")} aria-label={h.removeFilter(t.guestsN(f.voyageurs))}>{t.guestsN(f.voyageurs)}<X aria-hidden /></Link></li>}
              {f.sejour && <li><Link href={without("sejour")} aria-label={h.removeFilter(f.sejour === "nuit" ? t.sNight : t.sMonth)}>{f.sejour === "nuit" ? t.sNight : t.sMonth}<X aria-hidden /></Link></li>}
            </ul>
            <Link className="facet-reset" href="/appartements">{t.clear}</Link>
          </div>
        )}
        {all.length === 0 ? (
          <div className="empty hz-empty"><h3>{t.comingSoon}</h3><p className="muted">{t.comingSoonB}</p></div>
        ) : apts.length === 0 ? (
          <div className="empty hz-empty">
            <span className="hz-empty-mark" aria-hidden>—</span>
            <h3>{h.emptyTitle}</h3><p className="muted">{h.emptyText}</p>
            <Link className="hz-btn hz-btn-line" href="/appartements">{t.seeAll}</Link>
          </div>
        ) : (
          <ApartmentBrowser key={`${sp.lieu ?? ""}|${sp.type ?? ""}|${sp.duree ?? ""}|${sp.vue ?? ""}`} items={items} today={today} query={carry} prefs={i.prefs}
            initial={{ vue: sp.vue, type: sp.type, lieu: sp.lieu, duree: sp.vue === "au-mois" ? "mois" : sp.duree }} />
        )}
      </section>
    </div>
  );
}
