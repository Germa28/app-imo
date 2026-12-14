"use client";
import { trMsg } from "@/lib/i18n-msg";
import { useActionState, startTransition } from "react";
import { Search } from "lucide-react";
import { trackAction } from "@/app/(site)/suivi/actions";
import { useI18n } from "./Prefs";

export default function TrackForm() {
  const [state, action, pending] = useActionState(trackAction, undefined);
  const { t, lang } = useI18n();
  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
      <label className="field">{t.reference}<input type="text" name="reference" required placeholder="RES-ABC123" autoComplete="off" style={{ textTransform: "uppercase", letterSpacing: ".04em" }} /></label>
      <label className="field">{t.phoneUsed}<input type="tel" name="phone" required placeholder="+229 01 XX XX XX XX" autoComplete="tel" /></label>
      {state?.error && <div className="alert alert-bad">{trMsg(state.error, lang)}</div>}
      <button className="btn btn-primary btn-block" disabled={pending}><Search className="ico" aria-hidden />{pending ? t.searching : t.findBooking}</button>
    </form>
  );
}
