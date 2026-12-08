"use client";
import { useActionState, startTransition, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { loginAction, loginCodeAction } from "../actions";

export default function Login() {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const [codeState, codeAction, codePending] = useActionState(loginCodeAction, undefined);
  const [recovery, setRecovery] = useState(false);
  const submit = (fn: (fd: FormData) => void) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => fn(fd));
  };

  if (state?.step === "code") {
    return (
      <div className="login-wrap">
        <form className="card login-card" onSubmit={submit(codeAction)}>
          <div className="logo" style={{ marginBottom: 14 }}><ShieldCheck className="ico" aria-hidden style={{ color: "var(--brand)" }} />Vérification</div>
          <p className="small muted" style={{ marginTop: 0 }}>
            {recovery ? "Saisissez un de vos codes de secours (format ABCD-EFGH). Chaque code ne sert qu'une fois."
              : "Ouvrez votre application d'authentification et saisissez le code à 6 chiffres affiché pour ce compte."}
          </p>
          <label className="field">{recovery ? "Code de secours" : "Code à 6 chiffres"}
            {recovery
              ? <input key="r" name="code" required autoComplete="off" autoFocus placeholder="ABCD-EFGH" style={{ letterSpacing: ".1em", textTransform: "uppercase" }} />
              : <input key="c" name="code" required inputMode="numeric" pattern="[0-9 ]{6,7}" maxLength={7} autoComplete="one-time-code" autoFocus placeholder="123 456" className="otp-input" />}
          </label>
          {codeState?.error && <div className="alert alert-bad">{codeState.error}</div>}
          <button className="btn btn-primary btn-block" disabled={codePending}>{codePending ? "Vérification…" : "Valider"}</button>
          <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => setRecovery((r) => !r)}>
            {recovery ? "Utiliser l'application" : "Téléphone perdu ? Utiliser un code de secours"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="login-wrap">
      <form className="card login-card" onSubmit={submit(action)}>
        <div className="logo" style={{ marginBottom: 20 }}><span className="logo-mark">⌂</span>Administration</div>
        <label className="field">E-mail<input type="email" name="email" required autoComplete="username" defaultValue={state?.email ?? ""} /></label>
        <label className="field">Mot de passe<input type="password" name="password" required autoComplete="current-password" /></label>
        {state?.error && <div className="alert alert-bad">{state.error}</div>}
        <button className="btn btn-primary btn-block" disabled={pending}>{pending ? "Connexion…" : "Se connecter"}</button>
      </form>
    </div>
  );
}
