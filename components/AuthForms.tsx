"use client";
import { useActionState, useState, startTransition } from "react";
import { Eye, EyeOff, LogIn, UserPlus } from "lucide-react";
import { clientLoginAction, signupAction } from "@/app/(site)/compte/actions";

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
  return (
    <div className="pw-field">
      <input type={show ? "text" : "password"} name={name} required autoComplete={autoComplete} minLength={autoComplete === "new-password" ? 10 : undefined} />
      <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}>
        {show ? <EyeOff className="ico" /> : <Eye className="ico" />}
      </button>
    </div>
  );
}

export function LoginForm({ next, wa }: { next?: string; wa?: string | null }) {
  const [state, action, pending] = useActionState<State, FormData>(clientLoginAction, undefined);
  return (
    <form onSubmit={submitWith(action)}>
      <h1>Bon retour</h1>
      <p className="sub">Connectez-vous pour retrouver vos réservations.</p>
      <input type="hidden" name="next" value={next ?? ""} />
      <label className="field">E-mail ou téléphone<input type="text" name="email" required autoComplete="username" inputMode="email" placeholder="vous@exemple.com ou 01 XX XX XX XX" defaultValue={state?.email ?? ""} key={state?.email} /></label>
      <label className="field">
        <span style={{ display: "flex", justifyContent: "space-between" }}>Mot de passe
          {wa && <a href={`${wa}?text=${encodeURIComponent("Bonjour, j'ai oublié le mot de passe de mon compte client.")}`} target="_blank" rel="noopener" style={{ fontWeight: 500, fontSize: 13 }}>Oublié ?</a>}
        </span>
        <PasswordInput name="password" autoComplete="current-password" />
      </label>
      {state?.error && <div className="alert alert-bad">{state.error}</div>}
      <button className="btn btn-primary btn-block" disabled={pending}><LogIn className="ico" aria-hidden />{pending ? "Connexion…" : "Se connecter"}</button>
      <p className="switch">Pas encore de compte ? <a href={`/compte/inscription${next ? `?next=${encodeURIComponent(next)}` : ""}`}>Créer un compte</a></p>
    </form>
  );
}

export function SignupForm({ reference, name, phone, email }: { reference?: string; name?: string; phone?: string; email?: string }) {
  const [state, action, pending] = useActionState<State, FormData>(signupAction, undefined);
  return (
    <form onSubmit={submitWith(action)}>
      <h1>Créer votre compte</h1>
      <p className="sub">{reference ? `Votre réservation ${reference} y sera ajoutée si vous utilisez le même numéro de téléphone.` : "Gratuit, en moins d'une minute."}</p>
      {reference && <input type="hidden" name="ref" value={reference} />}
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label>Ne pas remplir<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label className="field">Nom complet<input type="text" name="fullName" required maxLength={120} autoComplete="name" defaultValue={name ?? ""} /></label>
      <div className="row-2">
        <label className="field">Téléphone (WhatsApp)<input type="tel" name="phone" required autoComplete="tel" defaultValue={phone ?? ""} placeholder="+229 01 XX XX XX XX" /></label>
        <label className="field">E-mail<input type="email" name="email" required autoComplete="email" defaultValue={state?.email ?? email ?? ""} /></label>
      </div>
      <label className="field">Mot de passe<PasswordInput name="password" autoComplete="new-password" />
        <span className="hint">10 caractères minimum, avec des lettres et des chiffres.</span></label>
      {state?.error && <div className="alert alert-bad">{state.error}</div>}
      <button className="btn btn-primary btn-block" disabled={pending}><UserPlus className="ico" aria-hidden />{pending ? "Création…" : "Créer mon compte"}</button>
      <p className="switch">Déjà un compte ? <a href="/compte/connexion">Se connecter</a></p>
    </form>
  );
}
