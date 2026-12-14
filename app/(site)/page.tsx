import Link from "next/link";
import { Search, CalendarCheck, Smartphone, KeyRound, X, Moon, CalendarDays, CalendarRange, Users, ShieldCheck, LinkIcon } from "lucide-react";
import { getAvailabilityStrips, getNeighborhoods, getSettings, searchApartments, getHomePhotos, getRoomTour, type Search as S } from "@/lib/data";
import { quote } from "@/lib/pricing";
import { getPricingRules } from "@/lib/pricing-db";
import { currentClient } from "@/lib/client-auth";
import { formatDate, todayISO, addDays, addMonths, parseISO } from "@/lib/dates";
import DateRangeField from "@/components/DateRangeField";
import PlacesMap, { type MapPlace } from "@/components/PlacesMap";
import { query } from "@/lib/db";
import { fcfa } from "@/lib/format";
import PropertyCard from "@/components/PropertyCard";
import NightHero, { type FanPhoto } from "@/components/home/NightHero";
import ApartmentPanels, { type Panel } from "@/components/home/ApartmentPanels";
import RoomTour, { type TourStop } from "@/components/home/RoomTour";
import { roomLabel } from "@/lib/media";
import ApartmentBrowser, { type BrowseItem } from "@/components/ApartmentBrowser";
import { availabilityLabel } from "@/components/AvailabilityStrip";
import { getI18n } from "@/lib/prefs";
import { CoverFacts, ReadyBand, ReviewsMarquee } from "@/components/home/HomeSections";

type SP = { quartier?: string; voyageurs?: string; sejour?: string; arrivee?: string; depart?: string; vue?: string; type?: string; lieu?: string; duree?: string };

/** Prochain week-end : du vendredi au dimanche (départ le dimanche). */
function nextWeekend(today: string) {
  const dow = parseISO(today).getUTCDay(); // 0 = dimanche
  const toFriday = (5 - dow + 7) % 7;
  const fri = addDays(today, dow === 6 ? -1 : toFriday); // le samedi, on prend le week-end en cours
  const start = fri < today ? today : fri;
  return { start, end: addDays(fri, 2) };
}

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
  const [s, apts, all, quarters, me, i, weekendFree] = await Promise.all([
    getSettings(), searchApartments(f), searchApartments({}), getNeighborhoods(), currentClient(), getI18n(),
    searchApartments({ arrivee: we.start, depart: we.end, sejour: "nuit" }),
  ]);
  const { t, lang } = i;
  const strips = await getAvailabilityStrips(all.map((a) => a.id));
  const places: MapPlace[] = (await query<{ name: string; neighborhood: string | null; lat: number; lng: number; n: number }>(`
    SELECT p.name, p.neighborhood, p.latitude::float AS lat, p.longitude::float AS lng, count(a.id)::int AS n
    FROM properties p JOIN buildings b ON b.property_id = p.id JOIN apartments a ON a.building_id = b.id AND a.published AND NOT a.archived
    WHERE p.latitude IS NOT NULL GROUP BY p.id ORDER BY p.name`)).map((p) => ({
      lat: p.lat, lng: p.lng, title: p.name, count: p.n,
      sub: `${t.nApts(p.n)}${p.neighborhood ? ` · ${p.neighborhood}` : ""}`,
      href: p.neighborhood ? `/?quartier=${encodeURIComponent(p.neighborhood)}#appartements` : "/#appartements" }));
  const live = "a.published AND NOT a.archived AND a.status = 'DISPONIBLE'";
  const [amen, revs, [rs]] = await Promise.all([
    query<{ label: string; n: number }>(`SELECT m.label, count(DISTINCT m.apartment_id)::int AS n FROM amenities m JOIN apartments a ON a.id = m.apartment_id WHERE ${live} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 6`),
    query<{ author: string; rating: number; comment: string; apt: string }>(`SELECT r.author_name AS author, r.rating, r.comment, a.name AS apt FROM reviews r JOIN apartments a ON a.id = r.apartment_id
       WHERE NOT r.hidden AND r.comment IS NOT NULL AND length(r.comment) > 20 AND r.rating >= 4 ORDER BY r.created_at DESC LIMIT 12`),
    query<{ avg: number | null; n: number }>(`SELECT avg(r.rating)::float AS avg, count(*)::int AS n FROM reviews r WHERE NOT r.hidden`),
  ]);
  const residencesN = new Set(all.map((a) => a.property_name)).size;
  const bentoPhoto = (await query<{ url: string }>(`SELECT ph.url FROM apartment_photos ph JOIN apartments a ON a.id = ph.apartment_id
    WHERE a.published AND NOT a.archived ORDER BY (ph.room = 'chambre') DESC NULLS LAST, ph.showcase DESC, ph.sort_order DESC LIMIT 1`))[0]?.url ?? null;
  const filtering = !!(f.quartier || f.voyageurs || f.sejour || f.arrivee);
  const tonight = (a: { id: number; allow_short: boolean; nightly_price: number | null }) => !!(a.allow_short && a.nightly_price && !strips[a.id]?.[0]);
  const weIds = new Set(weekendFree.map((a) => a.id));
  const carry = f.arrivee ? `?arrivee=${f.arrivee}${f.depart ? `&depart=${f.depart}` : ""}` : "";

  // accueil : un éventail de vraies photos, puis un panneau par appartement, puis la visite pièce par pièce
  const [homePhotos, tourData] = await Promise.all([getHomePhotos(10), getRoomTour(6)]);
  const byId = new Map(all.map((a) => [a.id, a]));
  const priceOf = (a: (typeof all)[number]) => a.allow_short && a.nightly_price ? `${i.money(a.nightly_price)} / ${t.night}` : `${i.money(a.monthly_price)} ${t.perMonth}`;
  const fan: FanPhoto[] = homePhotos.filter((p) => byId.has(p.apartment_id)).map((p) => {
    const a = byId.get(p.apartment_id)!;
    return { src: p.url, alt: p.caption ?? a.name, slug: a.slug, name: a.name, where: a.neighborhood ?? a.city, price: priceOf(a), room: p.room };
  });
  const panels: Panel[] = all.slice(0, 7).map((a) => {
    const st = availabilityLabel(strips[a.id] ?? [], today, lang, !(a.allow_short && a.nightly_price));
    const photo = homePhotos.find((p) => p.apartment_id === a.id && p.showcase)?.url ?? homePhotos.find((p) => p.apartment_id === a.id)?.url ?? a.cover ?? "";
    return { slug: a.slug, name: a.name, photo, where: a.neighborhood ?? a.city, kind: a.type, guests: t.guestsN(a.capacity), price: priceOf(a), free: st.free, status: st.text };
  }).filter((p) => p.photo);
  const tourApt = tourData ? byId.get(tourData.apartment_id) : undefined;
  const tour: TourStop[] = tourData && tourApt ? tourData.photos.map((p) => ({
    src: p.url, label: roomLabel(p.room, lang) ?? tourApt.name, title: p.caption ?? tourApt.name,
    text: t.tourRoom[p.room ?? "autre"] ?? t.tourRoom.autre,
  })) : [];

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

  return (
    <>
      <NightHero photos={fan}
        copy={<>
          <h1>{lang === "en" ? (s.tagline_en ?? t.heroDefault) : (s.tagline ?? t.heroDefault)}</h1>
          <p className="lead">{t.magLead}</p>
          <CoverFacts t={t} apts={all.length} residences={residencesN} rating={rs?.avg ?? null} reviews={rs?.n ?? 0} lang={lang} />
        </>}
        search={<>
        <form className="search-pill" action="/#appartements" role="search">
          <div className="sf wide">
            <label htmlFor="q-quartier">{t.sQuarter}</label>
            <select id="q-quartier" name="quartier" defaultValue={f.quartier ?? ""}>
              <option value="">{t.sAllQuarters}</option>
              {quarters.map((q) => <option key={q}>{q}</option>)}
            </select>
          </div>
          <DateRangeField today={today} maxDate={addMonths(today, 12)} initialStart={f.arrivee} initialEnd={f.depart} />
          <div className="sf">
            <label htmlFor="q-voy">{t.sGuests}</label>
            <select id="q-voy" name="voyageurs" defaultValue={sp.voyageurs ?? ""}>
              <option value="">{t.sAll}</option>
              {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}{n === 6 ? "+" : ""}</option>)}
            </select>
          </div>
          <div className="sf">
            <label htmlFor="q-sejour">{t.sStay}</label>
            <select id="q-sejour" name="sejour" defaultValue={f.sejour ?? ""}>
              <option value="">{t.sAll}</option><option value="nuit">{t.sNight}</option><option value="mois">{t.sMonth}</option>
            </select>
          </div>
          <button className="btn btn-primary go"><Search className="ico" aria-hidden /> {t.sSearch}</button>
        </form>
        </>} />

      {!filtering && panels.length > 1 && (
        <section className="container ap-wrap">
          <div className="sec-head">
            <h2>{t.panelsTitle}</h2>
            <p>{t.panelsLead}</p>
          </div>
          <ApartmentPanels items={panels} cta={t.discover} />
        </section>
      )}

      {!filtering && tour.length >= 3 && tourApt && (
        <RoomTour title={t.tourTitle} lead={t.tourLead} stops={tour} href={`/appartements/${tourApt.slug}`} cta={t.tourCta} />
      )}
      <div className="container" id="appartements">
        <div className="results-head">
          <h2>{filtering ? t.nAvailable(apts.length) : t.allApartments}</h2>
          {!filtering && <p className="legend">{t.legendStrips} <span className="lg-dot free" /> {t.legendFree} · <span className="lg-dot busy" /> {t.legendBusy}</p>}
          {filtering && (
            <div className="filter-chips">
              {f.arrivee && <span>{i.date(f.arrivee)}{f.depart ? ` → ${i.date(f.depart)}` : ""}</span>}
              {f.quartier && <span>{f.quartier}</span>}
              {f.voyageurs && <span>{t.guestsN(f.voyageurs)}</span>}
              {f.sejour && <span>{f.sejour === "nuit" ? t.sNight : t.sMonth}</span>}
              <Link href="/#appartements"><X className="ico-sm" aria-hidden /> {t.clear}</Link>
            </div>
          )}
        </div>
        {all.length === 0 ? (
          <div className="empty"><h3>{t.comingSoon}</h3><p className="muted">{t.comingSoonB}</p></div>
        ) : apts.length === 0 ? (
          <div className="empty">
            <h3>{t.noMatch}</h3>
            <p className="muted">{t.noMatchB}</p>
            <Link className="btn btn-ghost" href="/#appartements">{t.seeAll}</Link>
          </div>
        ) : (
          <ApartmentBrowser key={`${sp.lieu ?? ""}|${sp.type ?? ""}|${sp.duree ?? ""}|${sp.vue ?? ""}`} items={items} today={today} query={carry} prefs={i.prefs} initial={{ vue: sp.vue, type: sp.type, lieu: sp.lieu, duree: sp.vue === "au-mois" ? "mois" : sp.duree }} />
        )}

      </div>
      {all.length > 0 && amen.length >= 3 && <ReadyBand t={t} lang={lang} total={all.length} amenities={amen} photo={bentoPhoto} />}
      <div className="container">
        <ReviewsMarquee t={t} items={revs} />

        {places.length > 0 && (
          <section className="map-section" id="carte">
            <h2>{t.ourResidences}</h2>
            <p className="muted" style={{ marginTop: -6 }}>{t.mapHint}</p>
            <PlacesMap places={places} height={380} zoom={14} />
          </section>
        )}

        <section id="comment" className="how-wrap">
          <h2>{t.howTitle}</h2>
          <ol className="how">
            <li><CalendarCheck className="ico" aria-hidden /><h3>{t.how1}</h3><p>{t.how1b}</p></li>
            <li><Smartphone className="ico" aria-hidden /><h3>{t.how2}</h3><p>{t.how2b}</p></li>
            <li><KeyRound className="ico" aria-hidden /><h3>{t.how3}</h3><p>{t.how3b}</p></li>
          </ol>
        </section>

        {!me && (
          <div className="cta-band">
            <div>
              <h2>{t.ctaTitle}</h2>
              <p>{t.ctaText}</p>
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", position: "relative", zIndex: 1 }}>
              <Link className="btn" href="/suivi">{t.ctaTrack}</Link>
              <Link className="btn btn-outline-light" href="/compte/inscription">{t.ctaSignup}</Link>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
