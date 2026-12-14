"use client";
import { trMsg } from "@/lib/i18n-msg";
import { createContext, useActionState, useContext, useEffect, useRef, startTransition } from "react";
import { useI18n } from "./Prefs";

type State = { error?: string; ok?: string; secret?: string; info?: string } | undefined;
const Pending = createContext(false);

/**
 * Formulaire relié à une action serveur, avec message de succès ou d'erreur.
 * Les champs ne sont PAS vidés en cas d'erreur (React le fait par défaut avec `action=`).
 */
export default function ActionForm({
  action, children, className, style, resetOnSuccess = false,
}: {
  action: (p: State, fd: FormData) => Promise<State>;
  children: React.ReactNode; className?: string; style?: React.CSSProperties; resetOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const { lang } = useI18n();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok && resetOnSuccess) ref.current?.reset(); }, [state, resetOnSuccess]);
  return (
    <form ref={ref} className={className} style={style} onSubmit={(e) => {
      e.preventDefault();
      const sub = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
      const fd = new FormData(e.currentTarget, sub && sub.getAttribute("name") ? sub : undefined);
      startTransition(() => formAction(fd));
    }}>
      <Pending.Provider value={pending}>{children}</Pending.Provider>
      {state?.error && <div className="alert alert-bad" style={{ marginTop: 12 }}>{trMsg(state.error, lang)}</div>}
      {state?.info && !state.error && <div className="alert alert-info" style={{ marginTop: 12 }}>{trMsg(state.info, lang)}</div>}
      {state?.ok && <div className="alert alert-ok" style={{ marginTop: 12 }}>{trMsg(state.ok, lang)}
        {state.secret && <code style={{ display: "block", marginTop: 8, fontSize: 18, fontWeight: 700, letterSpacing: ".04em", userSelect: "all" }}>{state.secret}</code>}
      </div>}
    </form>
  );
}

export function Submit({ children, className = "btn btn-primary", name, value }: { children: React.ReactNode; className?: string; name?: string; value?: string }) {
  const pending = useContext(Pending);
  return <button className={className} disabled={pending} name={name} value={value}>{pending ? "Enregistrement…" : children}</button>;
}

/** Bouton qui demande confirmation avant d'envoyer son formulaire. */
export function ConfirmButton({ children, message, className = "btn btn-danger btn-sm" }: { children: React.ReactNode; message: string; className?: string }) {
  return <button className={className} onClick={(e) => { if (!confirm(message)) e.preventDefault(); }}>{children}</button>;
}
