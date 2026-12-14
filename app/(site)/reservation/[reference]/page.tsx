import Link from "next/link";
import { hz } from "@/lib/i18n-hz";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { one } from "@/lib/db";
import { getPaymentMethods, getSettings } from "@/lib/data";
import { fcfa, plural, STAY_LABEL } from "@/lib/format";
import { todayISO, addDays } from "@/lib/dates";
import { getI18n } from "@/lib/prefs";
import PaymentPanel, { CopyButton } from "@/components/PaymentPanel";
import { onlinePaymentReady, settleTransaction } from "@/lib/gateway";
import { payOnlineAction } from "../../actions";
import { attachFromPaymentAction } from "../../compte/actions";
import { currentClient } from "@/lib/client-auth";
import DocumentLinks from "@/components/DocumentLinks";
import { ActivateFromBooking } from "@/components/ActivateForm";
import PlacesMap from "@/components/PlacesMap";
import { KeyRound, Wifi, MapPin, Navigation, Star } from "lucide-react";
import { reviewToken } from "@/lib/reviews";
import { pool } from "@/lib/db";

export const metadata: Metadata = { title: "Votre réservation", robots: { index: false } };

type Props = { params: Promise<{ reference: string }>; searchParams: Promise<{ retour?: string; erreur?: string }> };

export default async function ReservationPage({ params, searchParams }: Props) {
  const reference = decodeURIComponent((await params).reference).toUpperCase();
  if (!/^(RES|DEMO)-[A-Z0-9]{1,6}$/.test(reference)) notFound();
  const sp = await searchParams;
  // Retour depuis FedaPay : on vérifie nous-mêmes le statut auprès de FedaPay (jamais sur la seule foi de l'adresse)
  let returnOutcome: string | null = null;
  if (sp.retour) {
    const t = await one(`SELECT provider_tx_id FROM bookings WHERE reference = $1`, [reference]);
    if (t?.provider_tx_id) {
      try { returnOutcome = await settleTransaction(t.provider_tx_id); } catch { returnOutcome = "erreur"; }
    }
  }
  const b = await one(`
    SELECT b.*, a.name AS apt_name, a.slug, a.code,
           (SELECT url FROM apartment_photos ph WHERE ph.apartment_id = a.id ORDER BY sort_order, id LIMIT 1) AS cover,
           c.full_name, c.phone, c.password_hash IS NOT NULL AS owned,
           (b.status = 'EN_ATTENTE_PAIEMENT' AND b.expires_at IS NOT NULL AND b.expires_at <= now()) AS expired,
           to_char(b.expires_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY à HH24"h"MI') AS deadline
    FROM bookings b JOIN apartments a ON a.id = b.apartment_id JOIN clients c ON c.id = b.client_id
    WHERE b.reference = $1`, [reference]);
  if (!b) notFound();

  const [s, methods, online, me, i18] = await Promise.all([getSettings(), getPaymentMethods(), onlinePaymentReady(), currentClient(), getI18n()]);
  const { t, lang } = i18;
  const fcfa = i18.money;
  const formatDate = (d: string, day = false) => i18.date(d, { day });
  // guide d'arrivée : visible 2 jours avant l'arrivée et pendant le séjour seulement
  const today = todayISO();
  const guideOpen = b.status === "CONFIRMEE" && today >= addDays(b.start_date, -2) && today < b.end_date;
  const g = guideOpen ? (await one(`SELECT a.wifi_name, a.wifi_password, a.access_instructions, a.arrival_guide, a.checkin_time, a.checkout_time,
      p.name AS property, p.address, p.neighborhood, p.city, p.latitude::float AS lat, p.longitude::float AS lng
    FROM apartments a JOIN buildings bu ON bu.id = a.building_id JOIN properties p ON p.id = bu.property_id WHERE a.id = $1`, [b.apartment_id]))! : ({} as any);
  const whereFull = [g.address, g.neighborhood, g.city].filter(Boolean).join(", ");
  const guideLines = String(g.arrival_guide ?? "").split("\n").map((x: string) => x.trim()).filter(Boolean);
  const reviewLink = b.status === "TERMINEE" ? (await one(`SELECT 1 FROM reviews WHERE booking_id = $1`, [b.id]) ? null : `/avis/${await reviewToken(pool, b.id)}`) : null;
  const mine = me && me.id === b.client_id;
  const status: string = b.expired ? "EXPIREE" : b.status;
  const waText = t.waBooking(b.reference, b.apt_name, formatDate(b.start_date), formatDate(b.end_date), fcfa(b.due_now));
  const waLink = s.whatsapp ? `https://wa.me/${s.whatsapp}?text=${encodeURIComponent(waText)}` : null;

  // avancement affiché (lecture seule) : il suit le statut enregistré, il ne le change jamais
  const h = hz(lang);
  const stage = status === "CONFIRMEE" || status === "TERMINEE" ? 4 : status === "EN_ATTENTE_PAIEMENT" ? (b.proof_sent_at ? 3 : 2) : 0;
  return (
    <div className="pay-wrap" data-status={status} data-proof={b.proof_sent_at ? "1" : "0"}>
      {stage > 0 && (
        <ol className="bk-steps" aria-label={h.bkProgress}>
          {h.bkSteps.map((l, k) => (
            <li key={l} className={k + 1 < stage || stage === 4 ? "done" : k + 1 === stage ? "now" : ""} aria-current={k + 1 === stage && stage < 4 ? "step" : undefined}>
              <span aria-hidden>{String(k + 1).padStart(2, "0")}</span>{l}
            </li>
          ))}
        </ol>
      )}
      <div className="card" style={{ overflow: "hidden" }}>
        <div className="pay-amount" style={status === "CONFIRMEE" ? { background: "var(--ok)" } : status !== "EN_ATTENTE_PAIEMENT" ? { background: "var(--ink-2)" } : {}}>
          <small>
            {status === "EN_ATTENTE_PAIEMENT" && (b.proof_sent_at ? t.stProof : t.stPending)}
            {status === "CONFIRMEE" && t.stConfirmed}
            {status === "EXPIREE" && t.stExpired}
            {status === "ANNULEE" && t.stCancelled}
            {status === "TERMINEE" && t.stDone}
          </small>
          <b>{fcfa(b.due_now)}</b>
          <span className="ref-chip">{t.refShort} {b.reference}</span>
        </div>

        <div className="pad">
          <div style={{ display: "flex", gap: 16, alignItems: "center", marginBottom: 18 }}>
            {b.cover && <img src={b.cover} alt="" style={{ width: 96, height: 72, objectFit: "cover", borderRadius: 10 }} />}
            <div>
              <Link href={`/appartements/${b.slug}`}><b style={{ fontSize: 18 }}>{b.apt_name}</b></Link>
              <div className="muted small">{t.stay[b.stay_type]} · {b.nights ? t.nightsWord(b.nights) : t.monthsWord(b.months)} · {t.personsN(b.guests)}</div>
            </div>
          </div>
          <dl className="kv">
            <dt>{t.arrival}</dt><dd>{formatDate(b.start_date, true)}</dd>
            <dt>{t.departure}</dt><dd>{formatDate(b.end_date, true)}</dd>
            <dt>{t.inNameOf}</dt><dd>{b.full_name}</dd>
            {b.stay_type === "COURT" ? (Array.isArray(b.price_detail) && lang === "fr" ? <>
              {b.price_detail.map((l: { label: string; amount: number }, i: number) => <Fragment key={i}><dt>{l.label}</dt><dd style={l.amount < 0 ? { color: "var(--ok)" } : undefined}>{l.amount < 0 ? `− ${fcfa(-l.amount)}` : fcfa(l.amount)}</dd></Fragment>)}
            </> : <>
              <dt>{t.nightsWord(b.nights)}</dt><dd>{fcfa(b.subtotal)}</dd>
              {b.discount > 0 && <><dt>{t.promoDiscount}</dt><dd style={{ color: "var(--ok)" }}>(− {fcfa(b.discount)})</dd></>}
              {b.cleaning_fee > 0 && <><dt>{t.cleaningFee}</dt><dd>{fcfa(b.cleaning_fee)}</dd></>}
            </>) : <>
              {b.discount > 0 && <><dt>{t.promoDiscount}</dt><dd style={{ color: "var(--ok)" }}>− {fcfa(b.discount)}</dd></>}
              <dt>{t.rent}</dt><dd>{fcfa(b.unit_price)} {t.perMonthShort}</dd>
              <dt>{t.payNow}</dt><dd>{t.paidAtEntry(Math.round((b.due_now - b.deposit) / Math.max(1, b.unit_price)))}</dd>
              {b.deposit > 0 && <><dt>{t.depositRefundable}</dt><dd>{fcfa(b.deposit)}</dd></>}
            </>}
            <dt style={{ color: "var(--ink)", fontWeight: 700 }}>{t.payNow}</dt><dd style={{ color: "var(--brand)" }}>{fcfa(b.due_now)}</dd>
          </dl>
          <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <CopyButton value={b.reference} label={t.copyRef} />
            <CopyButton value={String(b.due_now)} label={t.copyAmount} />
          </div>
        </div>
      </div>

      {status === "EN_ATTENTE_PAIEMENT" && (
        <>
          {b.deadline && !b.proof_sent_at && (
            <div className="alert alert-warn" style={{ marginTop: 18 }}>
              {t.holdUntil1} <b>{lang === "en" ? String(b.deadline).replace(" à ", " at ") : b.deadline}</b>{t.holdUntil2}
            </div>
          )}
          {sp.erreur && <div className="alert alert-bad" style={{ marginTop: 18 }}>{t.onlineError}</div>}
          {sp.retour && returnOutcome && returnOutcome !== "confirmé" && (
            <div className="alert alert-warn" style={{ marginTop: 18 }}>{t.onlineNotYet}</div>
          )}
          {online && !b.proof_sent_at && (
            <form action={payOnlineAction} className="card pad" style={{ marginTop: 18, borderColor: "var(--brand)" }}>
              <input type="hidden" name="reference" value={b.reference} />
              <h3 style={{ marginBottom: 4 }}>{t.payOnlineTitle}</h3>
              <p className="small muted">{t.payOnlineText}</p>
              <button className="btn btn-primary btn-block">{t.payOnlineBtn(fcfa(b.due_now))}</button>
            </form>
          )}
          {online && !b.proof_sent_at && <p className="tiny" style={{ textAlign: "center", margin: "14px 0 0" }}>{t.orTransfer}</p>}
          {s.payment_note && <p className="muted small" style={{ marginTop: 14 }}>{s.payment_note}</p>}
          <PaymentPanel reference={b.reference} amount={b.due_now} methods={methods} waLink={waLink} alreadySent={!!b.proof_sent_at} />
        </>
      )}

      {status === "CONFIRMEE" && (
        <div className="card pad" style={{ marginTop: 18 }}>
          <b>{t.confirmedTitle}</b>
          <p className="muted" style={{ marginTop: 6 }}>{t.confirmedText(b.reference)}</p>
          {waLink && <a className="btn btn-wa" href={waLink} target="_blank" rel="noopener">{t.writeWa}</a>}
        </div>
      )}

      {status === "CONFIRMEE" && (guideOpen ? (
        <div className="card pad guide" style={{ marginTop: 18 }} id="guide">
          <h3 style={{ marginTop: 0 }}><KeyRound className="ico" aria-hidden /> {t.arrivalGuide}</h3>
          <div className="guide-grid">
            <div><small>{t.arrival}</small><b>{formatDate(b.start_date, true)}</b><span>{t.fromH(g.checkin_time ?? "14:00")}</span></div>
            <div><small>{t.departure}</small><b>{formatDate(b.end_date, true)}</b><span>{t.beforeH(g.checkout_time ?? "11:00")}</span></div>
            {g.wifi_name && <div><small><Wifi className="ico-xs" aria-hidden /> Wi-Fi</small><b>{g.wifi_name}</b><span>{t.wifiPassword} <code>{g.wifi_password ?? "—"}</code></span></div>}
          </div>
          <p className="small" style={{ marginBottom: 6 }}><MapPin className="ico-sm" aria-hidden /> <b>{g.property}</b>{whereFull ? ` · ${whereFull}` : ""}</p>
          {g.access_instructions && <div className="alert alert-ok" style={{ whiteSpace: "pre-line" }}><b>{t.accessKeys} </b>{g.access_instructions}</div>}
          {guideLines.length > 0 && <ul className="small" style={{ paddingLeft: 18 }}>{guideLines.map((l: string, i: number) => <li key={i}>{l}</li>)}</ul>}
          {g.lat && g.lng && <PlacesMap places={[{ lat: g.lat, lng: g.lng, title: g.property }]} height={240} zoom={16} />}
          <a className="btn btn-primary" style={{ marginTop: 12 }} target="_blank" rel="noopener"
            href={g.lat && g.lng ? `https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(whereFull)}`}>
            <Navigation className="ico-sm" aria-hidden /> {t.directions}</a>
        </div>
      ) : (
        <div className="card pad small muted" style={{ marginTop: 18 }}>
          <KeyRound className="ico-sm" aria-hidden /> {t.guideLater(formatDate(addDays(b.start_date, -2)))}
        </div>
      ))}

      {status === "TERMINEE" && reviewLink && (
        <div className="card pad" style={{ marginTop: 18, display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span><b>{t.howWasStay}</b><br /><span className="muted small">{t.reviewHelps}</span></span>
          <a className="btn btn-primary" href={reviewLink}><Star className="ico-sm" aria-hidden /> {t.giveReview}</a>
        </div>
      )}

      {(status === "CONFIRMEE" || status === "TERMINEE") && (
        <div className="card pad" style={{ marginTop: 18 }}>
          <h3 style={{ marginTop: 0 }}>{t.yourDocuments}</h3>
          <DocumentLinks bookingId={b.id} reference={b.reference} status={status} stayType={b.stay_type} />
        </div>
      )}

      {(status === "EXPIREE" || status === "ANNULEE") && (
        <div className="card pad" style={{ marginTop: 18 }}>
          <p className="muted">{t.inactive}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link className="btn btn-primary" href={`/appartements/${b.slug}`}>{t.newDates}</Link>
            {waLink && <a className="btn btn-wa" href={waLink} target="_blank" rel="noopener">WhatsApp</a>}
          </div>
        </div>
      )}

      <div className="card pad" style={{ marginTop: 22, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        {mine ? (
          <><span className="small">{t.inYourAccount}</span><Link className="btn btn-ghost btn-sm" href="/compte">{t.navMyAccount}</Link></>
        ) : b.owned ? (
          <span className="small muted">{t.linkedAccount}</span>
        ) : me ? (
          <><span className="small">{t.addToAccountText}</span>
            <form action={attachFromPaymentAction}><input type="hidden" name="reference" value={b.reference} /><button className="btn btn-ghost btn-sm">{t.addToAccount}</button></form></>
        ) : status === "CONFIRMEE" || status === "TERMINEE" ? (
          <div className="space-ready">
            <div><b>{t.spaceReadyTitle}</b><p className="small muted" style={{ margin: "4px 0 0" }}>{t.spaceReadyText}</p></div>
            <ActivateFromBooking reference={b.reference} label={t.activateSpace} phoneLabel={t.phoneUsedShort} />
          </div>
        ) : (
          <><span className="small">{t.createAccountText}</span>
            <Link className="btn btn-ghost btn-sm" href={`/compte/inscription?ref=${b.reference}`}>{t.createMyAccount}</Link></>
        )}
      </div>
      <p className="tiny" style={{ textAlign: "center", marginTop: 18 }}>
        {t.keepLink}
      </p>
    </div>
  );
}
