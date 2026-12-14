"use client";
import { trMsg } from "@/lib/i18n-msg";
import { useActionState, useState, startTransition } from "react";
import { Eye, EyeOff, LogIn, UserPlus } from "lucide-react";
import { clientLoginAction, signupAction } from "@/app/(site)/compte/actions";
import { useI18n } from "./Prefs";
import { hz } from "@/lib/i18n-hz";

type State = { error?: string; email?: string } | undefined;

function submitWith(action: (fd: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}

function PasswordInput({ name, autoComplete }: { name: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  const lang = useI18n().lang;
  const a = hz(lang).auth;
  return (
    <div className="pw-field">
      <input type={show ? "text" : "password"} name={name} required autoComplete={autoComplete} minLength={autoComplete === "new-password" ? 10 : undefined} />
      <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? a.hidePw : a.showPw}>
        {show ? <EyeOff className="ico" /> : <Eye className="ico" />}
      </button>
    </div>
  );
}

export function LoginForm({ next, wa }: { next?: string; wa?: string | null }) {
  const [state, action, pending] = useActionState<State, FormData>(clientLoginAction, undefined);
  const lang = useI18n().lang;
  const a = hz(lang).auth;
  return (
    <form onSubmit={submitWith(action)}>
      <h1>{a.loginTitle}</h1>
      <p className="sub">{a.loginSub}</p>
      <input type="hidden" name="next" value={next ?? ""} />
      <label className="field">{a.id}<input type="text" name="email" required autoComplete="username" inputMode="email" placeholder={a.idPh} defaultValue={state?.email ?? ""} key={state?.email} /></label>
      <label className="field">
        <span style={{ display: "flex", justifyContent: "space-between" }}>{a.password}
          {wa && <a href={`${wa}?text=${encodeURIComponent(a.forgotWa)}`} target="_blank" rel="noopener" style={{ fontWeight: 500, fontSize: 13 }}>{a.forgot}</a>}
        </span>
        <PasswordInput name="password" autoComplete="current-password" />
      </label>
      {state?.error && <div className="alert alert-bad">{trMsg(state.error, lang)}</div>}
      <button className="btn btn-primary btn-block" disabled={pending}><LogIn className="ico" aria-hidden />{pending ? a.logging : a.login}</button>
      <p className="switch">{a.noAccount} <a href={`/compte/inscription${next ? `?next=${encodeURIComponent(next)}` : ""}`}>{a.createAccount}</a></p>
    </form>
  );
}

export function SignupForm({ reference, name, phone, email }: { reference?: string; name?: string; phone?: string; email?: string }) {
  const [state, action, pending] = useActionState<State, FormData>(signupAction, undefined);
  const lang = useI18n().lang;
  const a = hz(lang).auth;
  return (
    <form onSubmit={submitWith(action)}>
      <h1>{a.signupTitle}</h1>
      <p className="sub">{reference ? a.signupSubRef(reference) : a.signupSub}</p>
      {reference && <input type="hidden" name="ref" value={reference} />}
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label>{a.honeypot}<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label className="field">{a.fullName}<input type="text" name="fullName" required maxLength={120} autoComplete="name" defaultValue={name ?? ""} /></label>
      <div className="row-2">
        <label className="field">{a.phone}<input type="tel" name="phone" required autoComplete="tel" defaultValue={phone ?? ""} placeholder="+229 01 XX XX XX XX" /></label>
        <label className="field">{a.email}<input type="email" name="email" required autoComplete="email" defaultValue={state?.email ?? email ?? ""} /></label>
      </div>
      <label className="field">{a.password}<PasswordInput name="password" autoComplete="new-password" />
        <span className="hint">{a.pwHint}</span></label>
      {state?.error && <div className="alert alert-bad">{trMsg(state.error, lang)}</div>}
      <button className="btn btn-primary btn-block" disabled={pending}><UserPlus className="ico" aria-hidden />{pending ? a.creating : a.create}</button>
      <p className="switch">{a.haveAccount} <a href="/compte/connexion">{a.login}</a></p>
    </form>
  );
}
