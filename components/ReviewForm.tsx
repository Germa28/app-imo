"use client";
import { trMsg } from "@/lib/i18n-msg";
import { useActionState, startTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import StarInput from "./StarInput";
import { submitReviewAction, type ReviewState } from "@/app/(site)/avis/actions";
import { useI18n } from "./Prefs";

export default function ReviewForm({ token, defaultName, aptSlug }: { token: string; defaultName: string; aptSlug: string }) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(submitReviewAction, undefined);
  const { t, lang } = useI18n();
  if (state?.done) return (
    <div className="card pad" style={{ textAlign: "center" }}>
      <CheckCircle2 style={{ width: 44, height: 44, color: "var(--ok)" }} aria-hidden />
      <h2 style={{ fontWeight: 500 }}>{t.thanksReview}</h2>
      <p className="muted">{t.reviewPublished}</p>
      <a className="btn btn-ghost" href={`/appartements/${aptSlug}#avis`}>{t.seePage}</a>
    </div>
  );
  return (
    <form className="card pad" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
      <input type="hidden" name="token" value={token} />
      <StarInput name="rating" label={t.overall} big required />
      <div className="stars-row">
        <StarInput name="cleanliness" label={t.cleanliness} />
        <StarInput name="location" label={t.location} />
        <StarInput name="value" label={t.value} />
      </div>
      <label className="field">{t.comment} <span className="hint" style={{ display: "inline" }}>{t.optional}</span>
        <textarea name="comment" maxLength={1500} placeholder={t.commentPh} style={{ minHeight: 110 }} /></label>
      <label className="field">{t.shownName}<input name="name" maxLength={40} defaultValue={defaultName} />
        <span className="hint">{t.privacyNote}</span></label>
      {state?.error && <div className="alert alert-bad">{trMsg(state.error, lang)}</div>}
      <button className="btn btn-primary btn-block" disabled={pending}>{pending ? t.sending : t.publish}</button>
    </form>
  );
}
