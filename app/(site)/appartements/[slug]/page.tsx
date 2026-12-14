import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Gallery from "@/components/Gallery";
import { query } from "@/lib/db";
import BookingWidget from "@/components/BookingWidget";
import type { Service } from "@/lib/services";
import { PLACE_CATS, type Place } from "@/lib/places";
import PlaceIcon from "@/components/PlaceIcon";
import Calendar from "@/components/Calendar";
import { getApartmentBySlug, getBlockedRanges, getSettings, horizon, nextFreeDate } from "@/lib/data";
import { one } from "@/lib/db";
import { getPricingRules } from "@/lib/pricing-db";
import { currentClient } from "@/lib/client-auth";
import { AmenityIcon } from "@/components/icons";
import { Maximize2, BedDouble, Bath, Users, MapPin, FileDown, MessageCircle, Clock, Star, Plane } from "lucide-react";
import { getReviews } from "@/lib/reviews";
import { getI18n } from "@/lib/prefs";
import { amenityL, monthTitle } from "@/lib/i18n";
import PlacesMap from "@/components/PlacesMap";
import { fcfa, plural } from "@/lib/format";
import { formatDate, todayISO } from "@/lib/dates";
import { hz } from "@/lib/i18n-hz";
import PropertyCard from "@/components/PropertyCard";
import { getResidenceList, getWeekBoard } from "@/lib/residences";
import { searchApartments } from "@/lib/data";

type Props = { params: Promise<{ slug: string }>; searchParams?: Promise<{ arrivee?: string; depart?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await getApartmentBySlug((await params).slug);
  if (!a || !a.published) return {};
  // texte de l'aperçu quand le lien est partagé sur WhatsApp, Facebook…
  const price = a.allow_short && a.nightly_price ? `${fcfa(a.nightly_price)} / nuit` : a.monthly_price ? `${fcfa(a.monthly_price)} / mois` : "";
  const where = [a.neighborhood, a.city].filter(Boolean).join(", ");
  const desc = [price, where, `${a.capacity} pers.`, a.summary].filter(Boolean).join(" · ").slice(0, 300);
  return {
    title: a.name,
    description: desc,
    alternates: { canonical: `/appartements/${a.slug}` },
    openGraph: { title: `${a.name}${price ? ` — ${price}` : ""}`, description: desc, url: `/appartements/${a.slug}`,
      images: a.photos.slice(0, 1).map((p) => ({ url: p.url, alt: a.name })) },
    twitter: { card: "summary_large_image" },
  };
}

export default async function ApartmentPage({ params, searchParams }: Props) {
  const sp = (await searchParams) ?? {};
  const [me, i] = await Promise.all([currentClient(), getI18n()]);
  const { t, lang, money } = i;
  const fcfa = money;
  const dec = (n: number) => (lang === "en" ? n.toFixed(1) : n.toFixed(1).replace(".", ","));
  const formatDate = (d: string) => i.date(d);
  const a = await getApartmentBySlug((await params).slug);
  if (!a || !a.published) notFound();
  const services = await query<Service>(`SELECT id, name, name_en, description, description_en, icon, price, unit, max_qty, notice_hours, bookable, during_stay
    FROM services WHERE active AND bookable ORDER BY sort_order, id`);
  const [blocked, s, extra, pricing, reviews, geo] = await Promise.all([getBlockedRanges(a.id), getSettings(),
    one(`SELECT checkin_time, checkout_time, house_rules, summary_en, description_en, house_rules_en FROM apartments WHERE id = $1`, [a.id]), getPricingRules(a.id), getReviews(a.id),
    one<{ lat: number | null; lng: number | null }>(`SELECT p.latitude::float AS lat, p.longitude::float AS lng FROM apartments a
      JOIN buildings b ON b.id = a.building_id JOIN properties p ON p.id = b.property_id WHERE a.id = $1`, [a.id])]);
  const [media, area, places] = await Promise.all([
    one<{ video_url: string | null; video_poster: string | null }>(`SELECT video_url, video_poster FROM apartments WHERE id = $1`, [a.id]),
    one<{ airport_minutes: number | null; area_intro: string | null; area_intro_en: string | null }>(`SELECT p.airport_minutes, p.area_intro, p.area_intro_en FROM apartments a
      JOIN buildings b ON b.id = a.building_id JOIN properties p ON p.id = b.property_id WHERE a.id = $1`, [a.id]),
    query<Place & { property_id: number }>(`SELECT pl.* FROM places pl JOIN buildings b ON b.property_id = pl.property_id JOIN apartments a ON a.building_id = b.id
      WHERE a.id = $1 ORDER BY pl.sort_order, pl.id`, [a.id]),
  ]);
  const en = lang === "en";
  const h = hz(lang);
  // autres adresses de la collection (même résidence d'abord), avec leurs vrais 7 prochains jours
  const [allApts, residences] = await Promise.all([searchApartments({}), getResidenceList()]);
  const residence = residences.find((r) => r.name === a.property_name);
  const others = allApts.filter((o) => o.id !== a.id).sort((x, y) => Number(y.property_name === a.property_name) - Number(x.property_name === a.property_name)).slice(0, 3);
  const otherBoard = await getWeekBoard(others.map((o) => o.id), 14);
  const otherStrips = Object.fromEntries(others.map((o) => [o.id, (otherBoard[o.id] ?? []).map((st) => st !== "free")]));
  const rules = String((en && extra?.house_rules_en) || extra?.house_rules || "").split("\n").map((x: string) => x.trim()).filter(Boolean);
  const summary = (en && extra?.summary_en) || a.summary;
  const description = (en && extra?.description_en) || a.description;
  const today = todayISO();
  const free = nextFreeDate(blocked);
  const available = a.status === "DISPONIBLE";
  const wa = s.whatsapp
    ? `https://wa.me/${s.whatsapp}?text=${encodeURIComponent(en ? `Hello, I'm interested in "${a.name}" (${a.code}).` : `Bonjour, je suis intéressé(e) par « ${a.name} » (${a.code}).`)}`
    : null;

  return (
    <div className="hz-apt has-mobile-book">
      <nav className="hz-crumbs hz-apt-crumbs" aria-label="Fil d'Ariane">
        <Link href="/appartements">{h.navApartments}</Link><span aria-hidden>/</span>
        {residence ? <Link href={`/residences/${residence.slug}`}>{a.property_name}</Link> : <span>{a.property_name}</span>}<span aria-hidden>/</span>
        <span aria-current="page">{a.name}</span>
      </nav>

      <Gallery photos={a.photos} name={a.name} video={media?.video_url} poster={media?.video_poster} />

      <header className="hz-apt-head apt-head">
        <div>
          <p className="hz-kicker"><MapPin aria-hidden />{[a.neighborhood, a.city].filter(Boolean).join(", ")} · {a.property_name}</p>
          <h1 className="hz-display">{a.name}</h1>
        </div>
        <div className="meta hz-apt-meta">
          <span>{a.type}{a.surface ? ` · ${a.surface} m²` : ""}</span>
          <span>{t.personsN(a.capacity)}</span>
          {reviews.count > 0 && <a href="#avis" className="rating-chip"><Star aria-hidden />{dec(reviews.avg!)} · {t.reviewsN(reviews.count)}</a>}
          {available && (free === today
            ? <span className="badge badge-ok">{t.freeFromToday}</span>
            : <span className="badge badge-warn">{t.nextFree(formatDate(free))}</span>)}
        </div>
      </header>

      <div className="apt-layout">
        <div>
          {(summary || description) && (
            <section className="section desc hz-apt-desc">
              {summary && <p className="apt-lead">{summary}</p>}
              {description && <><h2 className="sr">{t.theApartment}</h2><p>{description}</p></>}
            </section>
          )}

          <section className="section">
            <h2>{h.aptEssentials}</h2>
            <div className="facts">
              <div className="fact"><Maximize2 className="ico" aria-hidden /><div><b>{a.surface ?? "—"}{a.surface ? " m²" : ""}</b><span>{t.surface}</span></div></div>
              <div className="fact"><BedDouble className="ico" aria-hidden /><div><b>{a.bedrooms}</b><span>{a.bedrooms > 1 ? t.bedrooms : t.bedroom}</span></div></div>
              <div className="fact"><Bath className="ico" aria-hidden /><div><b>{a.bathrooms}</b><span>{a.bathrooms > 1 ? t.bathrooms : t.bathroom}</span></div></div>
              <div className="fact"><Users className="ico" aria-hidden /><div><b>{a.capacity}</b><span>{t.maxGuests}</span></div></div>
            </div>
          </section>

          {a.amenities.length > 0 && (
            <section className="section">
              <h2>{t.amenities}</h2>
              <ul className="amenities">{a.amenities.map((x) => <li key={x}><AmenityIcon label={x} />{amenityL(x, lang)}</li>)}</ul>
            </section>
          )}

          <section className="section">
            <h2>{h.aptConditions}</h2>
            <ul className="amenities">
              <li><Clock className="ico" aria-hidden />{t.checkinFrom(extra?.checkin_time ?? "14:00")}</li>
              <li><Clock className="ico" aria-hidden />{t.checkoutBefore(extra?.checkout_time ?? "11:00")}</li>
              {rules.map((r) => <li key={r}><AmenityIcon label={r} />{amenityL(r, lang)}</li>)}
            </ul>
            <p style={{ marginTop: 16, marginBottom: 0 }}><a className="hz-link" href={`/fiche/${a.slug}`} target="_blank"><FileDown className="ico" aria-hidden />{t.downloadSheet}</a></p>
          </section>

          <section className="section">
            <h2>{t.availability}</h2>
            <p className="muted small">{t.availabilityHint}</p>
            <div className="card pad hz-cal"><Calendar blocked={blocked} today={today} maxDate={horizon()} months={2} /></div>
          </section>

          <section className="section">
            <h2>{h.aptPricing}</h2>
            <table className="price-table">
              <tbody>
                {a.allow_short && a.nightly_price && <tr><td>{t.rateNight}</td><td>{fcfa(a.nightly_price)}</td></tr>}
                {a.allow_short && a.nightly_price && a.min_nights > 1 && <tr><td>{t.minStay}</td><td>{a.min_nights} {t.nights}</td></tr>}
                {a.allow_short && a.cleaning_fee > 0 && <tr><td>{t.cleaningFeeShort}</td><td>{fcfa(a.cleaning_fee)}</td></tr>}
                {a.allow_monthly && a.monthly_price && <tr><td>{t.rateMonth}</td><td>{fcfa(a.monthly_price)}</td></tr>}
                {a.allow_monthly && a.deposit > 0 && <tr><td>{t.depositLine}</td><td>{fcfa(a.deposit)}</td></tr>}
                {a.allow_monthly && a.monthly_price && <tr><td>{t.advanceMonths}</td><td>{a.advance_months}</td></tr>}
              </tbody>
            </table>
          </section>

          <section className="section" id="avis">
            <h2>{t.guestReviews}</h2>
            {reviews.count === 0 ? <p className="muted">{t.noReviews}</p> : (
              <>
                <div className="reviews-sum">
                  <div><div className="big">{dec(reviews.avg!)}</div><div className="rating-chip"><Star aria-hidden />{t.verifiedReviews(reviews.count)}</div></div>
                  <div className="reviews-bars">
                    {([[t.cleanliness, reviews.cleanliness], [t.location, reviews.location], [t.value, reviews.value]] as const).filter(([, v]) => v).map(([l, v]) => (
                      <div key={l}><span>{l}</span><i><b style={{ width: `${(Number(v) / 5) * 100}%` }} /></i><span>{dec(Number(v))}</span></div>
                    ))}
                  </div>
                </div>
                <div className="review-list">
                  {reviews.list.map((r) => (
                    <div key={r.id} className="review-item">
                      <div className="who"><span className="av">{r.author_name.charAt(0)}</span>
                        <div><b>{r.author_name}</b><div className="tiny">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)} · {monthTitle(Number(r.created_at.slice(0, 4)), Number(r.created_at.slice(5, 7)) - 1, lang)}</div></div></div>
                      {r.comment && <p>{r.comment}</p>}
                      {r.reply && <div className="reply"><b>{t.replyFrom(s.name)}</b> {r.reply}</div>}
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          {(places.length > 0 || area?.area_intro) && (
            <section className="section living">
              <h2>{t.livingIn(a.neighborhood ?? a.city)}</h2>
              {(en ? area?.area_intro_en ?? area?.area_intro : area?.area_intro) && <p className="living-intro">{en ? area?.area_intro_en ?? area?.area_intro : area?.area_intro}</p>}
              <ul className="living-list">
                {area?.airport_minutes ? <li className="air"><span className="pl-ico"><Plane aria-hidden /></span><b>{t.airportMin(area.airport_minutes)}</b></li> : null}
                {places.map((pl) => (
                  <li key={pl.id}>
                    <span className="pl-ico"><PlaceIcon category={pl.category} /></span>
                    <span className="pl-tx"><b>{pl.name}</b><small>{PLACE_CATS[pl.category]?.[lang] ?? ""}{(en ? pl.note_en ?? pl.note : pl.note) ? ` · ${en ? pl.note_en ?? pl.note : pl.note}` : ""}</small></span>
                    <span className="pl-min">{pl.walk_minutes != null ? t.walkMin(pl.walk_minutes) : pl.drive_minutes != null ? t.driveMin(pl.drive_minutes) : ""}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="section">
            <h2>{t.locationTitle}</h2>
            <p className="muted">
              {a.property_name}{a.property_address ? `, ${a.property_address}` : ""} — {a.neighborhood ? `${a.neighborhood}, ` : ""}{a.city}.
              {a.property_description ? ` ${a.property_description}` : ""}
            </p>
            {geo?.lat && geo?.lng && <>
              <PlacesMap places={[{ lat: geo.lat, lng: geo.lng, title: a.property_name }]} approx zoom={15} height={300} />
              <p className="tiny" style={{ marginTop: 6 }}>{t.approxLocation}</p>
            </>}
            {wa && <a className="btn btn-ghost" href={wa} target="_blank" rel="noopener"><MessageCircle className="ico" aria-hidden />{t.askWa}</a>}
          </section>
          {reviews.count > 0 && (
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
              "@context": "https://schema.org", "@type": "Accommodation", name: a.name,
              address: { "@type": "PostalAddress", addressLocality: a.city, addressRegion: a.neighborhood ?? undefined, addressCountry: "BJ" },
              aggregateRating: { "@type": "AggregateRating", ratingValue: reviews.avg, reviewCount: reviews.count, bestRating: 5 },
            }).replace(/</g, "\\u003c") }} />
          )}
        </div>

        <aside>
          {available ? (
            <BookingWidget
              rules={pricing}
              services={services}
              apartmentId={a.id}
              capacity={a.capacity}
              apartment={{
                nightly_price: a.nightly_price, monthly_price: a.monthly_price, cleaning_fee: a.cleaning_fee,
                deposit: a.deposit, advance_months: a.advance_months, min_nights: a.min_nights,
                allow_short: a.allow_short, allow_monthly: a.allow_monthly,
              }}
              blocked={blocked} today={today} maxDate={horizon()}
              initialStart={sp.arrivee} initialEnd={sp.depart}
              me={me ? { fullName: me.fullName, phone: me.phone, email: me.email } : null}
            />
          ) : (
            <div className="card pad"><b>{t.notBookable}</b>
              {wa && <p style={{ marginTop: 10 }}><a href={wa}>{t.askWa}</a></p>}</div>
          )}
        </aside>
      </div>
      {others.length > 0 && (
        <section className="hz-sec hz-apt-others hz-light-sec" aria-labelledby="apt-others">
          <header className="hz-sec-head"><p className="hz-kicker">{h.colKicker}</p><h2 id="apt-others" className="hz-display">{h.aptOthers}</h2></header>
          <div className="grid-pc">
            {others.map((o, k) => <div key={o.id} className="grid-in"><PropertyCard a={o} busy={otherStrips[o.id]} today={today} i18n={{ prefs: i.prefs }} index={k} /></div>)}
          </div>
        </section>
      )}
      {available && (
        <div className="mobile-book">
          <div>
            <b>{fcfa(a.allow_short && a.nightly_price ? a.nightly_price : a.monthly_price)}</b>
            <span className="muted small"> / {a.allow_short && a.nightly_price ? t.night : (en ? "month" : "mois")}</span>
            <div className="tiny">{free === today ? t.freeFromToday : t.freeFrom(formatDate(free))}</div>
          </div>
          <a href="#reserver" className="btn btn-primary">{h.aptBook}</a>
        </div>
      )}
    </div>
  );
}
