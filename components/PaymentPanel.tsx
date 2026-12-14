"use client";
import { trMsg } from "@/lib/i18n-msg";
import { useActionState, useState, startTransition } from "react";
import { proofAction, type ProofState } from "@/app/(site)/actions";
import { useI18n } from "./Prefs";

type Method = { id: number; kind: string; label: string; account_name: string | null; number: string | null; instructions: string | null };

const LOGOS: Record<string, { bg: string; fg: string; txt: string }> = {
  "mtn": { bg: "#ffcc00", fg: "#1a1a1a", txt: "MTN" },
  "moov": { bg: "#0066b3", fg: "#fff", txt: "Moov" },
  "celtiis": { bg: "#6b2c91", fg: "#fff", txt: "Celt." },
  "virement": { bg: "var(--brand-soft)", fg: "var(--brand)", txt: "Banq." },
  "especes": { bg: "var(--sand-soft)", fg: "var(--accent-ink)", txt: "Cash" },
};

function logoFor(m: Method) {
  const l = m.label.toLowerCase();
  if (l.includes("mtn")) return LOGOS.mtn;
  if (l.includes("moov")) return LOGOS.moov;
  if (l.includes("celtiis")) return LOGOS.celtiis;
  if (m.kind === "VIREMENT") return LOGOS.virement;
  if (m.kind === "ESPECES") return LOGOS.especes;
  return { bg: "#f0ebe2", fg: "#4f5b59", txt: m.label.slice(0, 4) };
}

function CopyButton({ value, label }: { value: string; label?: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={async () => {
      try { await navigator.clipboard.writeText(value); } catch { /* navigateur sans presse-papiers */ }
      setDone(true); setTimeout(() => setDone(false), 1800);
    }}>{done ? t.copied : label ?? t.copy}</button>
  );
}

export default function PaymentPanel({
  reference, amount, methods, waLink, alreadySent,
}: {
  reference: string; amount: number; methods: Method[]; waLink: string | null; alreadySent: boolean;
}) {
  const { t, money: fcfa, lang } = useI18n();
  const [selected, setSelected] = useState<number | null>(methods[0]?.id ?? null);
  const [state, action, pending] = useActionState<ProofState, FormData>(proofAction, undefined);
  const current = methods.find((m) => m.id === selected);

  if (state?.ok || alreadySent) {
    return (
      <div className="card pad">
        <div className="alert alert-ok" style={{ fontSize: 15 }}>
          <b>{t.proofThanks}</b><br />
          {t.proofThanksB}
        </div>
        {waLink && <a className="btn btn-wa btn-block" href={waLink} target="_blank" rel="noopener">{t.sendCaptureWa}</a>}
      </div>
    );
  }

  return (
    <>
      <h2 style={{ marginTop: 28 }}>{t.howToPay}</h2>
      <p className="muted small">{t.howToPayLead1} <b>{reference}</b> {t.howToPayLead2}</p>

      {methods.map((m) => {
        const logo = logoFor(m);
        const on = m.id === selected;
        return (
          <div key={m.id} className={`method ${on ? "selected" : ""}`}>
            <label className="method-head" style={{ cursor: "pointer" }}>
              <span style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <span className="method-logo" style={{ background: logo.bg, color: logo.fg }}>{logo.txt}</span>
                <span>
                  <b>{m.label}</b>
                  {m.account_name && <div className="tiny">{t.inName(m.account_name)}</div>}
                </span>
              </span>
              <input type="radio" name="pick" checked={on} onChange={() => setSelected(m.id)} style={{ width: 20, height: 20, accentColor: "var(--brand)" }} />
            </label>
            {on && (
              <>
                {m.number && (
                  <div className="method-number">
                    <code>{m.number}</code>
                    <CopyButton value={m.number.replace(/\s/g, "")} label={t.copyNumber} />
                  </div>
                )}
                <ol className="steps" style={{ marginTop: 12 }}>
                  {m.kind === "MOBILE_MONEY" && <>
                    <li><span>{t.mm1(fcfa(amount), m.label)}</span></li>
                    <li><span>{t.mm2}</span></li>
                    <li><span>{t.mm3}</span></li>
                  </>}
                  {m.kind === "VIREMENT" && <>
                    <li><span>{t.vir1(fcfa(amount), reference)}</span></li>
                    <li><span>{t.vir2}</span></li>
                  </>}
                  {m.kind === "ESPECES" && <>
                    <li><span>{t.cash1(fcfa(amount), reference)}</span></li>
                    <li><span>{t.cash2}</span></li>
                  </>}
                  {m.kind === "AUTRE" && <li><span>{t.other1(fcfa(amount))}</span></li>}
                </ol>
                {m.instructions && <p className="tiny" style={{ margin: "6px 0 0" }}>{m.instructions}</p>}
              </>
            )}
          </div>
        );
      })}

      {current && (
        <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }} className="card pad" style={{ marginTop: 18 }}>
          <input type="hidden" name="reference" value={reference} />
          <input type="hidden" name="methodId" value={current.id} />
          <h3>{t.iPaid}</h3>
          {current.kind !== "ESPECES" ? (
            <label className="field">
              {current.kind === "VIREMENT" ? t.transferRef : t.txId}
              <input type="text" name="proof" required placeholder={current.kind === "MOBILE_MONEY" ? "Ex. 8754120369" : ""} />
              <span className="hint">{t.inSms(current.label)}</span>
            </label>
          ) : <input type="hidden" name="proof" value="" />}
          {state?.error && <div className="alert alert-bad">{trMsg(state.error, lang)}</div>}
          <button className="btn btn-primary btn-block" disabled={pending}>
            {pending ? t.sending : current.kind === "ESPECES" ? t.cashBtn : t.confirmPay}
          </button>
          {waLink && (
            <a className="btn btn-wa btn-block" style={{ marginTop: 8 }} href={waLink} target="_blank" rel="noopener">
              {t.orWa}
            </a>
          )}
        </form>
      )}
    </>
  );
}

export { CopyButton };
