"use client";
import { trMsg } from "@/lib/i18n-msg";
import { useActionState, startTransition } from "react";
import { activateAction, activateFromBookingAction } from "@/app/(site)/compte/actions";
import { useI18n } from "./Prefs";

export default function ActivateForm({ token, hasEmail, phone, email }: { token: string; hasEmail: boolean; phone: string; email: string | null }) {
  const [state, action, pending] = useActionState(activateAction, undefined);
  const lang = useI18n().lang;
  const en = lang === "en";
  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
      <input type="hidden" name="token" value={token} />
      <p className="small" style={{ marginTop: 0 }}>{en ? "You will sign in with" : "Vous vous connecterez avec"} <b>{email ?? phone}</b>{hasEmail ? <> {en ? "or your phone" : "ou votre téléphone"} <b>{phone}</b></> : null}.</p>
      {!hasEmail && <label className="field">E-mail <span className="hint" style={{ display: "inline" }}>{en ? "(optional, to receive your receipts)" : "(facultatif, pour recevoir vos reçus)"}</span>
        <input type="email" name="email" autoComplete="email" /></label>}
      <label className="field">{en ? "Password" : "Mot de passe"}<input type="password" name="password" required minLength={10} autoComplete="new-password" />
        <span className="hint">{en ? "At least 10 characters, with letters and numbers." : "10 caractères minimum, avec des lettres et des chiffres."}</span></label>
      {state?.error && <div className="alert alert-bad">{trMsg(state.error, lang)}</div>}
      <button className="btn btn-primary btn-block" disabled={pending}>{pending ? (en ? "Activating…" : "Activation…") : en ? "Activate my space" : "Activer mon espace"}</button>
    </form>
  );
}

/** Bouton de la page de réservation : on confirme avec le téléphone utilisé pour réserver. */
export function ActivateFromBooking({ reference, label, phoneLabel }: { reference: string; label: string; phoneLabel: string }) {
  const [state, action, pending] = useActionState(activateFromBookingAction, undefined);
  const lang = useI18n().lang;
  return (
    <form className="activate-inline" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
      <input type="hidden" name="reference" value={reference} />
      <input type="tel" name="phone" required placeholder={phoneLabel} aria-label={phoneLabel} autoComplete="tel" />
      <button className="btn btn-primary" disabled={pending}>{label}</button>
      {state?.error && <div className="alert alert-bad" style={{ width: "100%", margin: 0 }}>{trMsg(state.error, lang)}</div>}
    </form>
  );
}
