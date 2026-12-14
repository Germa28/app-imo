"use client";
import { trMsg } from "@/lib/i18n-msg";
import { useActionState, useMemo, useState, startTransition } from "react";
import Calendar from "./Calendar";
import { quote, type PricedApartment, type StayMode, type PricingRules, type Promo } from "@/lib/pricing";
import { overlaps } from "@/lib/dates";
import { useI18n } from "./Prefs";
import { bookAction, checkPromoAction, type BookState, type PromoState } from "@/app/(site)/actions";
import { serviceTotal, serviceOpen, serviceName, serviceDesc, UNIT_LABEL, type Service } from "@/lib/services";
import ServiceIcon from "./ServiceIcon";

type Range = { start: string; end: string };

export default function BookingWidget({
  apartment, apartmentId, capacity, blocked, today, maxDate, initialStart, initialEnd, me, rules, services = [],
}: {
  rules?: PricingRules;
  services?: Service[];
  apartment: PricedApartment; apartmentId: number; capacity: number;
  blocked: Range[]; today: string; maxDate: string;
  initialStart?: string; initialEnd?: string;
  me?: { fullName: string; phone: string; email: string } | null;
}) {
  const { t, lang, money: fcfa, date } = useI18n();
  const formatDate = (d: string) => date(d);
  const canNight = apartment.allow_short && !!apartment.nightly_price;
  const canMonth = apartment.allow_monthly && !!apartment.monthly_price;
  const [mode, setMode] = useState<StayMode>(canNight ? "nuit" : "mois");
  // dates reprises de la recherche, seulement si elles sont valides et libres
  const okStart = initialStart && /^\d{4}-\d{2}-\d{2}$/.test(initialStart) && initialStart >= today ? initialStart : null;
  const okEnd = okStart && initialEnd && initialEnd > okStart && canNight && !blocked.some((r) => overlaps(okStart, initialEnd, r.start, r.end)) ? initialEnd : null;
  const [start, setStart] = useState<string | null>(okEnd ? okStart : null);
  const [end, setEnd] = useState<string | null>(okEnd);
  const [months, setMonths] = useState(1);
  const [step, setStep] = useState<"dates" | "infos">("dates");
  const [state, formAction, pending] = useActionState<BookState, FormData>(bookAction, undefined);
  const [promoState, promoAction, promoPending] = useActionState<PromoState, FormData>(checkPromoAction, undefined);
  const [promoInput, setPromoInput] = useState("");
  const [promoOff, setPromoOff] = useState(false);
  const promo: Promo | null = !promoOff && promoState?.promo ? promoState.promo : null;
  const [guests, setGuests] = useState(Math.min(2, capacity));
  const [picks, setPicks] = useState<Record<number, number>>({});

  const conflict = (s: string, e: string) => blocked.some((r) => overlaps(s, e, r.start, r.end));

  function pick(d: string) {
    if (mode === "mois") { setStart(d); setEnd(null); return; }
    if (!start || end || d <= start) { setStart(d); setEnd(null); return; }
    if (conflict(start, d)) { setStart(d); setEnd(null); return; } // la plage traverse une réservation : on recommence
    setEnd(d);
  }

  function switchMode(m: StayMode) { setMode(m); setStart(null); setEnd(null); setStep("dates"); }

  const q = useMemo(() => {
    if (!start) return null;
    return quote(apartment, mode, start, { endDate: end ?? undefined, months, rules, promo, lang, money: fcfa });
  }, [apartment, mode, start, end, months, rules, promo, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const monthConflict = mode === "mois" && q?.ok && conflict(q.startDate, q.endDate);
  const ready = !!q?.ok && !monthConflict;

  const headPrice = mode === "nuit" ? apartment.nightly_price : apartment.monthly_price;
  const nights = q?.ok ? (q.nights ?? Math.round((Date.parse(q.endDate) - Date.parse(q.startDate)) / 864e5)) : 1;
  const chosen = services.filter((s) => picks[s.id]);
  const extras = chosen.reduce((n, s) => n + serviceTotal(s, picks[s.id], nights, guests), 0);
  const toggle = (s: Service, qty: number) => setPicks((p) => { const n = { ...p }; if (qty > 0) n[s.id] = qty; else delete n[s.id]; return n; });

  return (
    <div className="card book-box" id="reserver">
      <div className="book-price">
        <b>{fcfa(headPrice)}</b><span className="muted">/ {mode === "nuit" ? t.night : (lang === "en" ? "month" : "mois")}</span>
      </div>
      <div className="tiny">{t.bookOnline}</div>

      <div className="seg" role="tablist">
        <button type="button" className={mode === "nuit" ? "on" : ""} disabled={!canNight} onClick={() => switchMode("nuit")}>
          {t.tabNight}
        </button>
        <button type="button" className={mode === "mois" ? "on" : ""} disabled={!canMonth} onClick={() => switchMode("mois")}>
          {t.tabMonth}
        </button>
      </div>

      {step === "dates" && (
        <>
          {mode === "nuit" ? (
            <div className="date-pills">
              <div className={!start || end ? "active" : ""}><small>{t.arrival}</small>{start ? formatDate(start) : t.choose}</div>
              <div className={start && !end ? "active" : ""}><small>{t.departure}</small>{end ? formatDate(end) : t.choose}</div>
            </div>
          ) : (
            <div className="row-2">
              <div className="date-pills" style={{ gridTemplateColumns: "1fr", marginBottom: 12 }}>
                <div className={!start ? "active" : ""}><small>{t.moveIn}</small>{start ? formatDate(start) : t.choose}</div>
              </div>
              <label className="field" style={{ marginTop: -6 }}>
                {t.duration}
                <select value={months} onChange={(e) => setMonths(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5, 6, 9, 12, 24].map((m) => <option key={m} value={m}>{t.monthsN(m)}</option>)}
                </select>
              </label>
            </div>
          )}

          <Calendar blocked={blocked} today={today} maxDate={maxDate} months={1}
            selStart={start} selEnd={mode === "nuit" ? end : q?.ok ? q.endDate : null} onPick={pick} />

          {mode === "nuit" && start && !end && <p className="tiny" style={{ marginTop: 10 }}>{t.nowPickDeparture}</p>}
          {q && !q.ok && (mode === "mois" || end) && <div className="alert alert-warn" style={{ marginTop: 12 }}>{q.error}</div>}
          {monthConflict && <div className="alert alert-warn" style={{ marginTop: 12 }}>
            {t.monthConflict}
          </div>}
        </>
      )}

      {ready && q.ok && (
        <div className="breakdown">
          {q.stayType === "COURT" ? (
            <>
              {q.lines.map((l, i) => <div key={i} className={l.amount < 0 ? "disc" : ""}><span>{l.label}</span><span>{l.amount < 0 ? `− ${fcfa(-l.amount)}` : fcfa(l.amount)}</span></div>)}
              <div className="total"><span>{t.total}</span><span>{fcfa(q.total)}</span></div>
            </>
          ) : (
            <>
              <div><span>{t.stayFromTo(formatDate(q.startDate), formatDate(q.endDate))}</span><span /></div>
              {q.lines.map((l, i) => <div key={i} className={l.amount < 0 ? "disc" : ""}><span>{l.label}</span><span>{l.amount < 0 ? `− ${fcfa(-l.amount)}` : fcfa(l.amount)}</span></div>)}
              <div className="total"><span>{t.payToConfirm}</span><span /></div>
              <div><span>{t.advanceN(q.advanceMonths, q.deposit > 0)}</span><span className="due">{fcfa(q.dueNow)}</span></div>
              {q.months! > q.advanceMonths && <div className="tiny">{t.thenMonthly(fcfa(q.unitPrice), formatDate(q.schedule[q.advanceMonths].dueDate))}</div>}
            </>
          )}
        </div>
      )}

      {ready && (
        <div className="promo-row">
          {promo && q?.ok && q.promo ? (
            <span className="promo-on">{t.codeApplied(promo.code)} · − {fcfa(q.discount)}
              <button type="button" className="btn-link" onClick={() => { setPromoOff(true); setPromoInput(""); }}>{t.remove}</button></span>
          ) : (
            <details open={!!promoState?.error || (!!promo && !!q?.ok && !q.promo)}>
              <summary>{t.haveCode}</summary>
              <div className="promo-in">
                <input value={promoInput} onChange={(e) => setPromoInput(e.target.value.toUpperCase())} placeholder="CODE" maxLength={20} aria-label="Code promo" />
                <button type="button" className="btn btn-ghost btn-sm" disabled={promoPending || promoInput.trim().length < 3}
                  onClick={() => { setPromoOff(false); const fd = new FormData(); fd.set("code", promoInput); startTransition(() => promoAction(fd)); }}>
                  {promoPending ? "…" : t.apply}</button>
              </div>
              {promoState?.error && <div className="tiny" style={{ color: "var(--bad)" }}>{trMsg(promoState.error, lang)}</div>}
              {promo && q?.ok && !q.promo && <div className="tiny" style={{ color: "var(--bad)" }}>{q.promoNote}</div>}
            </details>
          )}
        </div>
      )}

      {step === "dates" ? (
        <button type="button" className="btn btn-primary btn-block" disabled={!ready} onClick={() => setStep("infos")}>
          {ready ? t.bookDates : t.chooseDates}
        </button>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => formAction(fd)); }}>
          <input type="hidden" name="apartmentId" value={apartmentId} />
          <input type="hidden" name="mode" value={mode} />
          <input type="hidden" name="startDate" value={start ?? ""} />
          <input type="hidden" name="endDate" value={end ?? ""} />
          <input type="hidden" name="months" value={months} />
          <input type="hidden" name="promoCode" value={q?.ok && q.promo ? q.promo : ""} />
          <input type="hidden" name="services" value={JSON.stringify(chosen.map((s) => ({ id: s.id, qty: picks[s.id] })))} />
          <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
            <label>Ne pas remplir<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
          </div>
          <label className="field">{t.fullName}
            <input type="text" name="fullName" required maxLength={120} autoComplete="name" placeholder={t.namePh} defaultValue={me?.fullName ?? ""} />
          </label>
          <div className="row-2">
            <label className="field">{t.phoneWa}
              <input type="tel" name="phone" required autoComplete="tel" placeholder="+229 01 XX XX XX XX" defaultValue={me?.phone ?? ""} />
            </label>
            <label className="field">{t.people}
              <select name="guests" value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
                {Array.from({ length: capacity }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>
          {services.length > 0 && q?.ok && (
            <fieldset className="svc">
              <legend>{t.addToStay}</legend>
              <p className="tiny">{t.addToStayLead}</p>
              {services.map((s) => {
                const open = serviceOpen(s, q.startDate);
                const qty = picks[s.id] ?? 0;
                const price = serviceTotal(s, Math.max(1, qty), nights, guests);
                return (
                  <div key={s.id} className={`svc-row${qty ? " on" : ""}${open ? "" : " off"}`}>
                    <label className="svc-main">
                      <input type="checkbox" checked={!!qty} disabled={!open} onChange={(e) => toggle(s, e.target.checked ? 1 : 0)} />
                      <span className="svc-ico"><ServiceIcon name={s.icon} /></span>
                      <span className="svc-tx">
                        <b>{serviceName(s, lang)}</b>
                        <small>{open ? serviceDesc(s, lang) : t.svcNotice(s.notice_hours)}</small>
                      </span>
                      <span className="svc-price">{fcfa(price)}<small>{s.unit === "SEJOUR" ? "" : UNIT_LABEL[s.unit][lang]}</small></span>
                    </label>
                    {qty > 0 && s.unit === "UNITE" && s.max_qty > 1 && (
                      <div className="svc-qty">
                        <button type="button" onClick={() => toggle(s, qty - 1)} aria-label="−">−</button>
                        <b>{qty}</b>
                        <button type="button" onClick={() => toggle(s, Math.min(s.max_qty, qty + 1))} aria-label="+">+</button>
                      </div>
                    )}
                  </div>
                );
              })}
              {extras > 0 && <div className="svc-total"><span>{t.svcAdded(chosen.length)}</span><b>+ {fcfa(extras)}</b></div>}
            </fieldset>
          )}
          <label className="field">{t.email} <span className="hint" style={{ display: "inline" }}>{t.optional}</span>
            <input type="email" name="email" autoComplete="email" defaultValue={me?.email ?? ""} />
          </label>
          <label className="field">{t.message} <span className="hint" style={{ display: "inline" }}>{t.optional}</span>
            <textarea name="message" maxLength={1000} placeholder={t.messagePh} style={{ minHeight: 70 }} />
          </label>
          {state?.error && <div className="alert alert-bad">{trMsg(state.error, lang)}</div>}
          {me ? <p className="tiny" style={{ marginTop: -4 }}>{t.addedToAccount}</p>
            : <p className="tiny" style={{ marginTop: -4 }}>{t.noAccountNeeded}</p>}
          <button type="submit" className="btn btn-primary btn-block" disabled={pending}>
            {pending ? t.saving : t.continuePay(q?.ok ? fcfa(q.dueNow + extras) : "")}
          </button>
          <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => setStep("dates")}>
            {t.changeDates}
          </button>
        </form>
      )}
      <p className="tiny" style={{ marginTop: 12, marginBottom: 0 }}>
        {t.holdNote}
      </p>
    </div>
  );
}

