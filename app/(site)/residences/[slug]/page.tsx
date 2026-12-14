// Page éditoriale d'une résidence : ouverture photo, présentation, galerie, services communs (réels),
// situation et lieux utiles, appartements de la résidence avec leurs disponibilités.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Plane } from "lucide-react";
import { searchApartments } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { getI18n } from "@/lib/prefs";
import { hz } from "@/lib/i18n-hz";
import { amenityL } from "@/lib/i18n";
import { roomLabel } from "@/lib/media";
import { srcSet, variant } from "@/lib/img";
import { PLACE_CATS } from "@/lib/places";
import PlaceIcon from "@/components/PlaceIcon";
import { AmenityIcon } from "@/components/icons";
import PlacesMap from "@/components/PlacesMap";
import PropertyCard from "@/components/PropertyCard";
import WeekBoard from "@/components/horizon/WeekBoard";
import { getResidenceBySlug, getResidenceList, getCommonAmenities, getPlaces, getWeekBoard } from "@/lib/residences";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await getResidenceBySlug((await params).slug);
  if (!r) return {};
  const desc = [r.neighborhood, r.city, r.description].filter(Boolean).join(" · ").slice(0, 300);
  return { title: r.name, description: desc, alternates: { canonical: `/residences/${r.slug}` },
    openGraph: { title: r.name, description: desc, images: r.photos.slice(0, 1).map((p) => ({ url: p.url, alt: r.name })) } };
}

export default async function ResidencePage({ params }: Props) {
  const slug = (await params).slug;
  const [r, all, i] = await Promise.all([getResidenceBySlug(slug), getResidenceList(), getI18n()]);
  if (!r) notFound();
  const { t, lang } = i;
  const h = hz(lang);
  const en = lang === "en";
  const today = todayISO();
  const [apts, common, places] = await Promise.all([
    searchApartments({}).then((xs) => xs.filter((a) => a.property_name === r.name)), getCommonAmenities(r.id), getPlaces(r.id),
  ]);
  const board = await getWeekBoard(apts.map((a) => a.id), 14);
  const intro = en ? r.intro_en ?? r.intro : r.intro;
  const other = all.filter((x) => x.id !== r.id);
  const [opening, ...gallery] = r.photos;

  return (
    <article className="hz-resp">
      <header className="hz-resp-head">
        <div className="hz-resp-copy">
          <p className="hz-crumbs"><Link href="/residences">{h.navResidences}</Link><span aria-hidden>/</span>{r.name}</p>
          <p className="hz-kicker">{[r.neighborhood, r.city].filter(Boolean).join(" · ")}</p>
          <h1 className="hz-display hz-resp-title">{r.name}</h1>
          {r.description && <p className="hz-lead">{r.description}</p>}
          <ul className="hz-res-facts">
            <li>{h.resApts(r.n)}</li>
            {r.from_night ? <li>{h.resFrom(i.money(r.from_night))}</li> : null}
            {r.from_month ? <li>{i.money(r.from_month)} {h.perMonth}</li> : null}
            {r.airport_minutes ? <li><Plane aria-hidden />{h.airport(r.airport_minutes)}</li> : null}
          </ul>
        </div>
        {opening && (
          <figure className="hz-resp-open hz-in-img">
            <img src={variant(opening.url, "l")} srcSet={srcSet(opening.url)} sizes="(max-width: 860px) 92vw, 44vw" alt={opening.caption ?? r.name} fetchPriority="high" decoding="async" />
            <figcaption>{roomLabel(opening.room, lang) ?? opening.caption ?? r.name}</figcaption>
          </figure>
        )}
      </header>

      {intro && (
        <section className="hz-sec hz-resp-intro" data-reveal>
          <p className="hz-kicker">{t.livingIn(r.neighborhood ?? r.city)}</p>
          <p className="hz-pull">{intro}</p>
        </section>
      )}

      {gallery.length > 0 && (
        <section className="hz-sec" aria-labelledby="rp-gal">
          <header className="hz-sec-head" data-reveal><p className="hz-kicker">{h.resPageGallery}</p><h2 id="rp-gal" className="hz-display">{r.name}</h2></header>
          <div className="hz-resp-gallery">
            {gallery.slice(0, 7).map((p, k) => (
              <figure key={p.url} className={`g${k % 5}`} data-reveal>
                <img src={variant(p.url, "l")} srcSet={srcSet(p.url)} sizes="(max-width: 860px) 46vw, 24vw" alt={p.caption ?? roomLabel(p.room, lang) ?? r.name} loading="lazy" decoding="async" />
                {(roomLabel(p.room, lang) || p.caption) && <figcaption>{roomLabel(p.room, lang) ?? p.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      )}

      {common.length > 0 && (
        <section className="hz-band hz-resp-svc" aria-labelledby="rp-svc">
          <div className="hz-wrap">
            <header className="hz-sec-head hz-split-head" data-reveal>
              <div><p className="hz-kicker">{h.resPageServices}</p><h2 id="rp-svc" className="hz-display">{h.svcTitle}</h2></div>
              <p className="hz-lead">{h.resCommonNote}</p>
            </header>
            <ul className="hz-resp-amen">
              {common.map((c) => <li key={c} data-reveal><span aria-hidden><AmenityIcon label={c} /></span>{amenityL(c, lang)}</li>)}
            </ul>
          </div>
        </section>
      )}

      <section className="hz-sec hz-resp-apts hz-light-sec" id="appartements" aria-labelledby="rp-apts">
        <header className="hz-sec-head" data-reveal><p className="hz-kicker">{h.resApts(apts.length)}</p><h2 id="rp-apts" className="hz-display">{h.resPageApts}</h2></header>
        <div className="grid-pc">
          {apts.map((a, k) => (
            <div key={a.id} className="grid-in">
              <PropertyCard a={a} busy={(board[a.id] ?? []).map((s) => s !== "free")} today={today} i18n={{ prefs: i.prefs }} index={k} />
            </div>
          ))}
        </div>
      </section>

      {apts.length > 0 && (
        <section className="hz-sec hz-week hz-dark" aria-labelledby="rp-week">
          <header className="hz-sec-head hz-split-head" data-reveal>
            <div><p className="hz-kicker">{h.resPageBook}</p><h2 id="rp-week" className="hz-display">{h.weekTitle}</h2></div>
            <p className="hz-lead">{h.weekLead}</p>
          </header>
          <WeekBoard lang={lang} today={today} rows={apts.map((a) => ({ id: a.id, slug: a.slug, name: a.name, where: a.type, days: (board[a.id] ?? []).slice(0, 7) }))} />
        </section>
      )}

      {(places.length > 0 || (r.lat && r.lng) || r.address) && (
        <section className="hz-sec hz-resp-where" aria-labelledby="rp-where">
          <header className="hz-sec-head" data-reveal><p className="hz-kicker">{h.resPageWhere}</p><h2 id="rp-where" className="hz-display">{r.neighborhood ?? r.city}</h2></header>
          <div className="hz-resp-where-grid">
            <div>
              {r.address && <p className="hz-addr"><span className="hz-caps">{h.resAddress}</span>{r.address}, {r.city}</p>}
              {places.length > 0 && (
                <>
                  <p className="hz-caps">{h.resNearby}</p>
                  <ul className="living-list">
                    {r.airport_minutes ? <li className="air"><span className="pl-ico"><Plane aria-hidden /></span><b>{t.airportMin(r.airport_minutes)}</b></li> : null}
                    {places.map((pl) => (
                      <li key={pl.id}>
                        <span className="pl-ico"><PlaceIcon category={pl.category} /></span>
                        <span className="pl-tx"><b>{pl.name}</b><small>{PLACE_CATS[pl.category]?.[lang] ?? ""}{(en ? pl.note_en ?? pl.note : pl.note) ? ` · ${en ? pl.note_en ?? pl.note : pl.note}` : ""}</small></span>
                        <span className="pl-min">{pl.walk_minutes != null ? t.walkMin(pl.walk_minutes) : pl.drive_minutes != null ? t.driveMin(pl.drive_minutes) : ""}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            {r.lat && r.lng ? (
              <div className="hz-map-frame">
                <PlacesMap places={[{ lat: r.lat, lng: r.lng, title: r.name }]} approx zoom={15} height={380} />
                <p className="tiny">{t.approxLocation}</p>
              </div>
            ) : null}
          </div>
        </section>
      )}

      {other.length > 0 && (
        <section className="hz-sec hz-resp-other" aria-label={h.resPageOther}>
          {other.map((o) => (
            <Link key={o.id} href={`/residences/${o.slug}`} className="hz-other" data-reveal>
              {o.photos[0] && <img src={variant(o.photos[0].url, "m")} alt="" loading="lazy" decoding="async" />}
              <span><small className="hz-caps">{h.resPageOther} · {o.neighborhood}</small><b>{o.name}</b></span>
              <ArrowUpRight aria-hidden />
            </Link>
          ))}
        </section>
      )}
    </article>
  );
}
