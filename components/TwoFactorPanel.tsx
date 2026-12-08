"use client";
import { useActionState, startTransition, useState } from "react";
import { ShieldCheck, ShieldAlert, Copy } from "lucide-react";
import { start2faAction, confirm2faAction, disable2faAction, regenRecoveryAction, type TwoFaState } from "@/app/admin/actions-2fa";

function Codes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <p className="small"><b>Notez ces codes de secours</b> et gardez-les en lieu sûr (papier, coffre). Chacun permet de se connecter une fois si vous perdez votre téléphone. Ils ne seront plus affichés.</p>
      <div className="recovery-grid">{codes.map((c) => <span key={c}>{c}</span>)}</div>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(codes.join("\n")); setCopied(true); }}>
        <Copy className="ico-sm" aria-hidden /> {copied ? "Copié" : "Copier les codes"}
      </button>
    </div>
  );
}

export default function TwoFactorPanel({ enabled, required, recoveryLeft }: { enabled: boolean; required: boolean; recoveryLeft: number }) {
  const [st, start, p1] = useActionState<TwoFaState, FormData>(start2faAction, undefined);
  const [cf, confirm, p2] = useActionState<TwoFaState, FormData>(confirm2faAction, undefined);
  const [off, disable, p3] = useActionState<TwoFaState, FormData>(disable2faAction, undefined);
  const [rg, regen, p4] = useActionState<TwoFaState, FormData>(regenRecoveryAction, undefined);
  const send = (fn: (fd: FormData) => void) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => fn(fd));
  };

  if (cf?.stage === "codes") return (
    <div><div className="alert alert-ok">{cf.ok}</div><Codes codes={cf.codes!} /></div>
  );

  if (!enabled) {
    if (st?.stage === "scan") return (
      <div>
        <ol className="small" style={{ paddingLeft: 18, marginTop: 0 }}>
          <li>Installez une application d'authentification (Google Authenticator, Microsoft Authenticator…).</li>
          <li>Scannez ce QR code avec l'application.</li>
          <li>Saisissez le code à 6 chiffres qu'elle affiche.</li>
        </ol>
        <div className="qr-box">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={st.qr} alt="QR code à scanner avec l'application d'authentification" />
          <div style={{ flex: 1, minWidth: 180 }}>
            <p className="tiny" style={{ marginTop: 0 }}>Impossible de scanner ? Saisissez cette clé dans l'application :</p>
            <div className="secret-key" data-testid="totp-secret">{st.secret}</div>
          </div>
        </div>
        <form onSubmit={send(confirm)} style={{ marginTop: 14 }}>
          <label className="field">Code à 6 chiffres
            <input name="code" required inputMode="numeric" maxLength={7} autoComplete="one-time-code" className="otp-input" placeholder="123 456" />
          </label>
          {cf?.error && <div className="alert alert-bad">{cf.error}</div>}
          <button className="btn btn-primary btn-block" disabled={p2}>{p2 ? "Vérification…" : "Activer"}</button>
        </form>
      </div>
    );
    return (
      <div>
        {required && <div className="alert alert-warn">Le propriétaire impose la double authentification. Activez-la pour continuer.</div>}
        <p className="small" style={{ marginTop: 0 }}>
          <ShieldAlert className="ico-sm" aria-hidden style={{ verticalAlign: -3, color: "var(--sand)" }} /> Non activée. Avec elle, un mot de passe volé ne suffit plus : il faut aussi le code de votre téléphone.
        </p>
        <form onSubmit={send(start)}>
          {st?.error && <div className="alert alert-bad">{st.error}</div>}
          <button className="btn btn-primary" disabled={p1}>Activer la double authentification</button>
        </form>
      </div>
    );
  }

  if (off?.ok) return <div className="alert alert-ok">{off.ok}</div>;
  return (
    <div>
      <p className="small" style={{ marginTop: 0 }}>
        <ShieldCheck className="ico-sm" aria-hidden style={{ verticalAlign: -3, color: "var(--ok, #1f8a5b)" }} /> <b>Activée.</b> Un code vous est demandé à chaque connexion.
        {" "}Codes de secours restants : <b>{recoveryLeft}</b>.
      </p>
      {rg?.stage === "codes" ? <><div className="alert alert-ok">{rg.ok}</div><Codes codes={rg.codes!} /></> : (
        <details className="small"><summary>Générer de nouveaux codes de secours</summary>
          <form onSubmit={send(regen)} style={{ marginTop: 10 }}>
            <label className="field">Mot de passe<input type="password" name="password" required autoComplete="current-password" /></label>
            {rg?.error && <div className="alert alert-bad">{rg.error}</div>}
            <button className="btn btn-ghost btn-sm" disabled={p4}>Générer</button>
          </form>
        </details>
      )}
      {!required && (
        <details className="small" style={{ marginTop: 10 }}><summary>Désactiver</summary>
          <form onSubmit={send(disable)} style={{ marginTop: 10 }}>
            <label className="field">Mot de passe<input type="password" name="password" required autoComplete="current-password" /></label>
            <label className="field">Code à 6 chiffres<input name="code" required inputMode="numeric" maxLength={7} /></label>
            {off?.error && <div className="alert alert-bad">{off.error}</div>}
            <button className="btn btn-ghost btn-sm" disabled={p3}>Désactiver</button>
          </form>
        </details>
      )}
    </div>
  );
}
