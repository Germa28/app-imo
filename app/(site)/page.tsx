import Link from "next/link";
import { X, ArrowRight } from "lucide-react";
import { getNeighborhoods, searchApartments, getHomePhotos, type Search as S } from "@/lib/data";
import { quote } from "@/lib/pricing";
import { getPricingRules } from "@/lib/pricing-db";
import { currentClient } from "@/lib/client-auth";
import { todayISO, addDays, addMonths, parseISO } from "@/lib/dates";
import PlacesMap, { type MapPlace } from "@/components/PlacesMap";
import { query } from "@/lib/db";
import ApartmentBrowser, { type BrowseItem } from "@/components/ApartmentBrowser";
import { getI18n } from "@/lib/prefs";
import { hz } from "@/lib/i18n-hz";
import { getResidenceList, getWeekBoard, getPublicReviews, reviewStats, getPublicPayments } from "@/lib/residences";
import SearchBar from "@/components/horizon/SearchBar";
import WeekBoard from "@/components/horizon/WeekBoard";
import { HeroCover, ResidencesEditorial, ServicesEditorial, ReviewsEditorial, StepsEditorial, FinalCta } from "@/components/horizon/HomeEditorial";
import Intro from "@/components/horizon/Intro";
import TextReveal from "@/components/horizon/TextReveal";
import RoomScroll, { type RoomItem } from "@/components/horizon/RoomScroll";
import { roomLabel } from "@/lib/media";
import { getSettings } from "@/lib/data";
import { variant } from "@/lib/img";

type SP = { quartier?: string; voyageurs?: string; sejour?: string; arrivee?: string; depart?: string; vue?: string; type?: string; lieu?: string; duree?: string };

/** Prochain week-end : du vendredi au dimanche (départ le dimanche). */
function nextWeekend(today: string) {
  const dow = parseISO(today).getUTCDay(); // 0 = dimanche
  const toFriday = (5 - dow + 7) % 7;
  const fri = addDays(today, dow === 6 ? -1 : toFriday); // le samedi, on prend le week-end en cours
  const start = fri < today ? today : fri;
  return { start, end: addDays(fri, 2) };
}

/** Équipements mis en avant sur l'accueil, dans cet ordre, s'ils existent dans les données. */
const FEATURED = ["Climatisation", "Gardiennage 24 h/24", "Groupe électrogène", "Wi-Fi fibre", "Ascenseur"];

export default async function Home({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const f: S = {
    quartier: sp.quartier || undefined,
    voyageurs: Number(sp.voyageurs) || undefined,
    sejour: sp.sejour === "nuit" || sp.sejour === "mois" ? sp.sejour : undefined,
    arrivee: sp.arrivee || undefined,
    depart: sp.depart || undefined,
  };
  const today = todayISO();
  const we = nextWeekend(today);
  const [apts, all, quarters, me, i, weekendFree, residences] = await Promise.all([
    searchApartments(f), searchApartments({}), getNeighborhoods(), currentClient(), getI18n(),
    searchApartments({ arrivee: we.start, depart: we.end, sejour: "nuit" }), getResidenceList(),
  ]);
  const { t, lang } = i;
  const h = hz(lang);
  const ids = all.map((a) => a.id);
  const [board, homePhotos, reviews, rs, payments, settings] = await Promise.all([
    getWeekBoard(ids, 14), getHomePhotos(40), getPublicReviews(6), reviewStats(), getPublicPayments(), getSettings(),
  ]);
  // les cartes gardent leur bande « 7 jours » : occupé = réservé ou indisponible
  const strips: Record<number, boolean[]> = Object.fromEntries(ids.map((id) => [id, (board[id] ?? []).map((s) => s !== "free")]));

  const places: MapPlace[] = residences.filter((r) => r.lat && r.lng).map((r) => ({
    lat: r.lat!, lng: r.lng!, title: r.name,
    sub: r.neighborhood ?? undefined, href: `/residences/${r.slug}`,
  }));

  // équipements réellement présents : on dit pour combien d'appartements, jamais « partout » par défaut
  const live = "a.published AND NOT a.archived AND a.status = 'DISPONIBLE'";
  const amenRows = await query<{ label: string; n: number }>(`SELECT m.label, count(DISTINCT m.apartment_id)::int AS n FROM amenities m JOIN apartments a ON a.id = m.apartment_id WHERE ${live} GROUP BY 1`);
  const amenities = [
    ...FEATURED.map((l) => amenRows.find((r) => r.label === l)).filter((x): x is { label: string; n: number } => !!x),
    ...amenRows.filter((r) => !FEATURED.includes(r.label)).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)),
  ].slice(0, 6);

  const filtering = !!(f.quartier || f.voyageurs || f.sejour || f.arrivee);
  const tonight = (a: { id: number; allow_short: boolean; nightly_price: number | null }) => !!(a.allow_short && a.nightly_price && !strips[a.id]?.[0]);
  const weIds = new Set(weekendFree.map((a) => a.id));
  const carry = f.arrivee ? `?arrivee=${f.arrivee}${f.depart ? `&depart=${f.depart}` : ""}` : "";
  const byId = new Map(all.map((a) => [a.id, a]));

  const reel = homePhotos.filter((p) => byId.has(p.apartment_id)).map((p) => ({ src: variant(p.url, "m"), alt: p.caption ?? byId.get(p.apartment_id)!.name }));
  // « pièce par pièce » : une photo par pièce et par appartement, salons d'abord, puis chambres, cuisines, salles de bain, détails
  const ROOM_ORDER = ["salon", "chambre", "cuisine", "sdb", "details"];
  const seenRoom = new Set<string>();
  const rooms: RoomItem[] = homePhotos
    .filter((p) => byId.has(p.apartment_id) && p.room && ROOM_ORDER.includes(p.room))
    .sort((a, b) => ROOM_ORDER.indexOf(a.room!) - ROOM_ORDER.indexOf(b.room!))
    .filter((p) => { const k = `${p.apartment_id}|${p.room}`; if (seenRoom.has(k)) return false; seenRoom.add(k); return true; })
    .slice(0, 12)
    .map((p) => ({ src: variant(p.url, "l"), room: roomLabel(p.room, lang) ?? "", apt: byId.get(p.apartment_id)!.name, href: `/appartements/${byId.get(p.apartment_id)!.slug}` }));
  const detailPhoto = homePhotos.find((p) => p.room === "details" || p.room === "chambre")?.url ?? homePhotos[0]?.url ?? null;

  // dates choisies : le vrai total du séjour sur chaque carte, sans surprise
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
  const items: BrowseItem[] = apts.map((a) => ({ a, busy: strips[a.id] ?? [], tonight: tonight(a), weekend: weIds.has(a.id), total: totals[a.id] }));
  const searchPlaces = quarters.map((q) => {
    const names = residences.filter((r) => r.neighborhood === q).map((r) => r.name);
    return { value: q, label: names.length ? `${q} — ${names.join(", ")}` : q };
  });
  const weekRows = all.map((a) => ({ id: a.id, slug: a.slug, name: a.name, where: [a.neighborhood, a.property_name].filter(Boolean).join(" · "), days: (board[a.id] ?? []).slice(0, 7) }));

  return (
    <>
      <Intro brand={settings.name} />
      <HeroCover lang={lang} photos={reel} quarters={quarters}
        stats={{ apts: all.length, residences: residences.length, rating: rs?.avg ?? null, reviews: rs?.n ?? 0 }}
        search={<SearchBar action="/appartements" places={searchPlaces} today={today} maxDate={addMonths(today, 12)}
          initial={{ quartier: f.quartier, arrivee: f.arrivee, depart: f.depart, voyageurs: sp.voyageurs, sejour: f.sejour }} />} />
      {!filtering && <TextReveal kicker={h.manifestoKicker} text={h.manifesto} photo={rooms[0]?.src ?? (detailPhoto ? variant(detailPhoto, "l") : null)} seal={`${settings.name} · Cotonou · Bénin · `} />}
      {!filtering && rooms.length >= 4 && <RoomScroll items={rooms} kicker={h.roomsKicker} title={h.roomsTitle} lead={h.roomsLead} cta={h.roomsCta} prev={lang === "en" ? "Previous photos" : "Photos précédentes"} next={lang === "en" ? "Next photos" : "Photos suivantes"} />}

      {!filtering && (
        <ResidencesEditorial lang={lang} kicker={t.ourResidences} items={residences} money={(n) => i.money(n)} />
      )}

      <section className="hz-sec hz-col hz-light-sec" id="appartements" aria-labelledby="hz-col-t">
        <header className="hz-sec-head hz-col-head results-head" data-reveal>
          <p className="hz-kicker">{h.colKicker}</p>
          <h2 id="hz-col-t" className="hz-display">{filtering ? t.nAvailable(apts.length) : h.colTitle}</h2>
          {!filtering && <p className="hz-lead">{h.colLead}</p>}
          {filtering && (
            <div className="filter-chips" aria-label={h.activeFilters}>
              {f.arrivee && <span>{i.date(f.arrivee)}{f.depart ? ` → ${i.date(f.depart)}` : ""}</span>}
              {f.quartier && <span>{f.quartier}</span>}
              {f.voyageurs && <span>{t.guestsN(f.voyageurs)}</span>}
              {f.sejour && <span>{f.sejour === "nuit" ? t.sNight : t.sMonth}</span>}
              <Link href="/#appartements"><X className="ico-sm" aria-hidden /> {t.clear}</Link>
            </div>
          )}
        </header>
        {all.length === 0 ? (
          <div className="empty hz-empty"><h3>{t.comingSoon}</h3><p className="muted">{t.comingSoonB}</p></div>
        ) : apts.length === 0 ? (
          <div className="empty hz-empty">
            <span className="hz-empty-mark" aria-hidden>—</span>
            <h3>{h.emptyTitle}</h3>
            <p className="muted">{h.emptyText}</p>
            <Link className="hz-btn hz-btn-line" href="/#appartements">{t.seeAll}</Link>
          </div>
        ) : (
          <ApartmentBrowser key={`${sp.lieu ?? ""}|${sp.type ?? ""}|${sp.duree ?? ""}|${sp.vue ?? ""}`} items={items} today={today} query={carry} prefs={i.prefs} initial={{ vue: sp.vue, type: sp.type, lieu: sp.lieu, duree: sp.vue === "au-mois" ? "mois" : sp.duree }} />
        )}
        {all.length > 0 && <p className="hz-col-more"><Link className="hz-link" href="/appartements">{h.colAll}<ArrowRight aria-hidden /></Link></p>}
      </section>

      {weekRows.length > 0 && (
        <section className="hz-sec hz-week hz-dark" aria-labelledby="hz-week-t">
          <header className="hz-sec-head hz-split-head" data-reveal>
            <div><p className="hz-kicker">{h.weekKicker}</p><h2 id="hz-week-t" className="hz-display">{h.weekTitle}</h2></div>
            <p className="hz-lead">{h.weekLead}</p>
          </header>
          <div data-reveal><WeekBoard rows={weekRows} today={today} lang={lang} /></div>
        </section>
      )}

      {all.length > 0 && amenities.length >= 3 && (
        <ServicesEditorial lang={lang} total={all.length} amenities={amenities} payments={payments} photo={detailPhoto} />
      )}

      <ReviewsEditorial lang={lang} items={reviews} avg={rs?.avg ?? null} n={rs?.n ?? 0} />

      {places.length > 0 && (
        <section className="hz-sec hz-map hz-dark" id="carte" aria-labelledby="hz-map-t">
          <header className="hz-sec-head hz-split-head" data-reveal>
            <div><p className="hz-kicker">{h.resPageWhere}</p><h2 id="hz-map-t" className="hz-display">Cotonou</h2></div>
            <p className="hz-lead">{t.mapHint}</p>
          </header>
          <div className="hz-map-frame" data-reveal><PlacesMap places={places} height={420} zoom={14} /></div>
        </section>
      )}

      <StepsEditorial lang={lang} kicker={t.howTitle}>
        {!me && (
          <div className="hz-steps-cta">
            <p><b>{t.ctaTitle}</b> {t.ctaText}</p>
            <div>
              <Link className="hz-btn hz-btn-light" href="/suivi">{t.ctaTrack}</Link>
              <Link className="hz-btn hz-btn-ghost-light" href="/compte/inscription">{t.ctaSignup}</Link>
            </div>
          </div>
        )}
      </StepsEditorial>
      {!filtering && (
        <FinalCta photo={homePhotos.find((p) => p.room === "salon" && p.url !== rooms[0]?.src)?.url ?? detailPhoto} title={h.fcTitle} lead={h.fcLead}
          primary={{ href: "/appartements", label: h.colAll }} secondary={{ href: "/galerie", label: h.fcGallery }} />
      )}
    </>
  );
}
