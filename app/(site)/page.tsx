import Link from "next/link";
import { Search, CalendarCheck, Smartphone, KeyRound, X, Moon, CalendarDays, CalendarRange, Users, ShieldCheck, LinkIcon } from "lucide-react";
import { getAvailabilityStrips, getNeighborhoods, getSettings, searchApartments, type Search as S } from "@/lib/data";
import { currentClient } from "@/lib/client-auth";
import { formatDate, todayISO, addDays, addMonths, parseISO } from "@/lib/dates";
import DateRangeField from "@/components/DateRangeField";
import PlacesMap, { type MapPlace } from "@/components/PlacesMap";
import { query } from "@/lib/db";
import { fcfa } from "@/lib/format";
import PropertyCard from "@/components/PropertyCard";
import HeroFan, { type FanCard } from "@/components/HeroFan";
import { availabilityLabel } from "@/components/AvailabilityStrip";
import { getI18n } from "@/lib/prefs";

type SP = { quartier?: string; voyageurs?: string; sejour?: string; arrivee?: string; depart?: string };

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
  const [s, apts, all, quarters, me, i] = await Promise.all([
    getSettings(), searchApartments(f), searchApartments({}), getNeighborhoods(), currentClient(), getI18n(),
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
  const filtering = Object.values(f).some(Boolean);
  const freeTonight = all.filter((a) => a.allow_short && a.nightly_price && !strips[a.id]?.[0]).length;
  const carry = f.arrivee ? `?arrivee=${f.arrivee}${f.depart ? `&depart=${f.depart}` : ""}` : "";
  const we = nextWeekend(today);

  // éventail : les appartements libres en premier, puis les autres
  const fan: FanCard[] = [...all].sort((x, y) => Number(!!strips[x.id]?.[0]) - Number(!!strips[y.id]?.[0])).slice(0, 5).map((a) => ({
    slug: a.slug, name: a.name, cover: a.cover,
    price: a.allow_short && a.nightly_price ? `${i.money(a.nightly_price)} / ${t.night}` : `${i.money(a.monthly_price)} / ${lang === "en" ? "month" : "mois"}`,
    status: availabilityLabel(strips[a.id] ?? [], today, lang),
  }));
  // éventail équilibré : la carte la plus « libre » au centre
  const order = fan.length >= 5 ? [3, 1, 0, 2, 4] : fan.length === 4 ? [2, 0, 1, 3] : fan.length === 3 ? [1, 0, 2] : fan.map((_, i) => i);
  const fanned = order.map((i) => fan[i]).filter(Boolean);

  const chips = [
    { label: t.chipTonight, icon: Moon, href: `/?arrivee=${today}&depart=${addDays(today, 1)}&sejour=nuit#appartements`, on: f.arrivee === today && f.depart === addDays(today, 1) },
    { label: t.chipWeekend, icon: CalendarDays, href: `/?arrivee=${we.start}&depart=${we.end}&sejour=nuit#appartements`, on: f.arrivee === we.start && f.depart === we.end },
    { label: t.chipMonth, icon: CalendarRange, href: `/?sejour=mois#appartements`, on: f.sejour === "mois" && !f.arrivee },
    { label: t.chipFamily, icon: Users, href: `/?voyageurs=4#appartements`, on: f.voyageurs === 4 && !f.arrivee },
  ];

  return (
    <>
      <section className="hero3">
        <div className="hero3-glow" aria-hidden />
        <div className="container hero3-head">
          <span className="live-pill"><span className="pulse" aria-hidden />
            {freeTonight > 0 ? t.freeTonightN(freeTonight) : t.bookAnytime}
          </span>
          <h1>{lang === "en" ? (s.tagline_en ?? t.heroDefault) : (s.tagline ?? t.heroDefault)}</h1>
          <p className="lead">{t.heroLead1} <b>{t.heroLead2}</b>{t.heroLead3}</p>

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

          <nav className="quick-chips" aria-label={t.quickSearch}>
            {chips.map((c) => (
              <Link key={c.label} href={c.href} className={c.on ? "on" : ""}><c.icon className="ico-sm" aria-hidden />{c.label}</Link>
            ))}
          </nav>
        </div>

        {!filtering && <div className="container"><HeroFan cards={fanned} label={t.someApts} /></div>}

        {!filtering && (
          <div className="container trust-row">
            <div><ShieldCheck className="ico" aria-hidden /><span><b>{t.trust1}</b>{t.trust1b}</span></div>
            <div><LinkIcon className="ico" aria-hidden /><span><b>{t.trust2}</b>{t.trust2b}</span></div>
            <div><Smartphone className="ico" aria-hidden /><span><b>{t.trust3}</b>{t.trust3b}</span></div>
          </div>
        )}
      </section>

      <div className="container" id="appartements">
        <div className="results-head">
          <h2>{filtering ? t.nAvailable(apts.length) : t.allApartments}</h2>
          {filtering ? (
            <div className="filter-chips">
              {f.arrivee && <span>{i.date(f.arrivee)}{f.depart ? ` → ${i.date(f.depart)}` : ""}</span>}
              {f.quartier && <span>{f.quartier}</span>}
              {f.voyageurs && <span>{t.guestsN(f.voyageurs)}</span>}
              {f.sejour && <span>{f.sejour === "nuit" ? t.sNight : t.sMonth}</span>}
              <Link href="/#appartements"><X className="ico-sm" aria-hidden /> {t.clear}</Link>
            </div>
          ) : <span className="muted small">{t.legendStrips} <i className="lg free" /> {t.legendFree} <i className="lg busy" /> {t.legendBusy}</span>}
        </div>
        {apts.length === 0 ? (
          <div className="empty">
            <h3>{all.length === 0 ? t.comingSoon : t.noMatch}</h3>
            <p className="muted">{all.length === 0 ? t.comingSoonB : t.noMatchB}</p>
            <Link className="btn btn-ghost" href="/#appartements">{t.seeAll}</Link>
          </div>
        ) : (
          <div className="grid-apts">{apts.map((a) => <PropertyCard key={a.id} a={a} query={carry} busy={strips[a.id]} today={today} i18n={i} />)}</div>
        )}

        {places.length > 0 && (
          <section className="map-section" id="carte">
            <h2 style={{ fontWeight: 500 }}>{t.ourResidences}</h2>
            <p className="muted" style={{ marginTop: -6 }}>{t.mapHint}</p>
            <PlacesMap places={places} height={380} zoom={14} />
          </section>
        )}

        <section id="comment" style={{ marginTop: 80 }}>
          <h2 style={{ fontWeight: 500 }}>{t.howTitle}</h2>
          <div className="how">
            <div><div className="num"><CalendarCheck className="ico" aria-hidden /></div><span className="step">1</span><h3>{t.how1}</h3><p>{t.how1b}</p></div>
            <div><div className="num"><Smartphone className="ico" aria-hidden /></div><span className="step">2</span><h3>{t.how2}</h3><p>{t.how2b}</p></div>
            <div><div className="num"><KeyRound className="ico" aria-hidden /></div><span className="step">3</span><h3>{t.how3}</h3><p>{t.how3b}</p></div>
          </div>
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
