"use client";
import { useMemo, useState } from "react";
import ActionForm, { Submit } from "./ActionForm";
import { staffBookingAction } from "@/app/admin/actions-gestion";
import { quote, type PricedApartment, type PricingRules } from "@/lib/pricing";
import { addDays } from "@/lib/dates";
import { fcfa } from "@/lib/format";

type Apt = PricedApartment & { id: number; code: string; name: string; capacity: number };

export default function StaffBookingForm({ apts, methods, defaultApt, defaultStart, rules = {} }: {
  apts: Apt[]; methods: string[]; defaultApt?: number; defaultStart?: string; rules?: Record<number, PricingRules>;
}) {
  const [aptId, setAptId] = useState<number>(defaultApt ?? apts[0]?.id);
  const [mode, setMode] = useState<"nuit" | "mois">("nuit");
  const [start, setStart] = useState(defaultStart ?? "");
  const [end, setEnd] = useState(defaultStart ? addDays(defaultStart, 1) : "");
  const [months, setMonths] = useState(1);
  const [price, setPrice] = useState("");
  const [paid, setPaid] = useState(false);
  const apt = apts.find((a) => a.id === aptId);

  const q = useMemo(() => {
    if (!apt || !start) return null;
    const override = Number(price) > 0 ? Number(price) : null;
    const priced = override ? { ...apt, allow_short: true, allow_monthly: true, min_nights: 1,
      nightly_price: mode === "nuit" ? override : apt.nightly_price, monthly_price: mode === "mois" ? override : apt.monthly_price } : apt;
    return quote(priced, mode, start, { endDate: end, months, rules: override ? undefined : rules[apt.id] });
  }, [apt, mode, start, end, months, price, rules]);

  const tariff = mode === "nuit" ? apt?.nightly_price : apt?.monthly_price;

  return (
    <ActionForm action={staffBookingAction}>
      <div className="split">
        <div style={{ display: "grid", gap: 20 }}>
          <div className="card pad">
            <h3>Séjour</h3>
            <label className="field">Appartement
              <select name="apartmentId" value={aptId} onChange={(e) => setAptId(Number(e.target.value))}>
                {apts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
              </select>
            </label>
            <input type="hidden" name="mode" value={mode} />
            <div className="seg" style={{ marginTop: 0 }}>
              <button type="button" className={mode === "nuit" ? "on" : ""} onClick={() => setMode("nuit")}>À la nuit</button>
              <button type="button" className={mode === "mois" ? "on" : ""} onClick={() => setMode("mois")}>Au mois / à l'année</button>
            </div>
            <div className="row-2">
              <label className="field">Arrivée<input type="date" name="start" value={start} required onChange={(e) => {
                setStart(e.target.value);
                if (!end || end <= e.target.value) setEnd(addDays(e.target.value, 1));
              }} /></label>
              {mode === "nuit"
                ? <label className="field">Départ<input type="date" name="end" value={end} min={start ? addDays(start, 1) : undefined} required onChange={(e) => setEnd(e.target.value)} /></label>
                : <label className="field">Durée (mois)<input type="number" name="months" value={months} min={1} max={36} onChange={(e) => setMonths(Number(e.target.value))} /></label>}
            </div>
            <div className="row-2">
              <label className="field">Prix {mode === "nuit" ? "par nuit" : "par mois"} (FCFA)
                <input type="number" name="unitPrice" value={price} placeholder={tariff ? String(tariff) : "à renseigner"} onChange={(e) => setPrice(e.target.value)} />
                <span className="hint">Vide = tarif normal{tariff ? ` (${fcfa(tariff)})` : ""}. Remplissez pour un prix négocié.</span>
              </label>
              <label className="field">Personnes
                <input type="number" name="guests" defaultValue={1} min={1} max={apt?.capacity ?? 10} />
              </label>
            </div>
            <label className="field">Origine
              <select name="source"><option value="agence">Agence</option><option value="telephone">Téléphone</option><option value="whatsapp">WhatsApp</option><option value="airbnb">Airbnb</option><option value="booking">Booking.com</option><option value="autre">Autre</option></select>
            </label>
          </div>

          <div className="card pad">
            <h3>Client</h3>
            <label className="field">Nom complet<input type="text" name="fullName" required maxLength={120} /></label>
            <div className="row-2">
              <label className="field">Téléphone<input type="tel" name="phone" required /></label>
              <label className="field">E-mail<input type="email" name="email" /></label>
            </div>
            <label className="field">Note interne<textarea name="message" maxLength={1000} style={{ minHeight: 60 }} /></label>
          </div>
        </div>

        <div className="card pad" style={{ position: "sticky", top: 20 }}>
          <h3>Montant</h3>
          {!q && <p className="muted small">Choisissez les dates.</p>}
          {q && !q.ok && <div className="alert alert-warn">{q.error}</div>}
          {q?.ok && (
            <div className="breakdown" style={{ marginTop: 0 }}>
              {q.lines.map((l, i) => <div key={i}><span>{l.label}</span><span>{l.amount < 0 ? `− ${fcfa(-l.amount)}` : fcfa(l.amount)}</span></div>)}
              <div className="total"><span>À payer pour confirmer</span><span className="due">{fcfa(q.dueNow)}</span></div>
            </div>
          )}
          <label className="check"><input type="checkbox" name="paid" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> Le client a déjà payé</label>
          {paid && (
            <>
              <label className="field">Montant reçu<input type="number" name="paidAmount" required defaultValue={q?.ok ? q.dueNow : ""} key={q?.ok ? q.dueNow : 0} /></label>
              <label className="field">Moyen<select name="paidMethod">{methods.map((m) => <option key={m}>{m}</option>)}</select></label>
              <label className="field">Référence<input type="text" name="paidRef" /></label>
            </>
          )}
          <p className="tiny">{paid ? "La réservation sera confirmée immédiatement." : "Sans paiement, les dates sont bloquées pendant le délai de paiement, comme sur le site."}</p>
          <Submit className="btn btn-primary btn-block">Créer la réservation</Submit>
        </div>
      </div>
    </ActionForm>
  );
}
