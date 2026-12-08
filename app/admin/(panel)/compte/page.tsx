import { requirePerm } from "@/lib/auth";
import ActionForm, { Submit } from "@/components/ActionForm";
import { changePasswordAction } from "../../actions-equipe";
import { staffNotifPrefAction } from "../../actions-notifs";
import { one } from "@/lib/db";
import TwoFactorPanel from "@/components/TwoFactorPanel";

export default async function Account({ searchParams }: { searchParams: Promise<{ premiere?: string; securite?: string }> }) {
  const u = await requirePerm(undefined, { allowPasswordChange: true });
  const first = !!(await searchParams).premiere || u.mustChangePassword;
  const pref = await one(`SELECT notify_email, coalesce(array_length(totp_recovery, 1), 0) AS rc FROM users WHERE id = $1`, [u.id]);
  return (
    <>
      <div className="admin-top"><h1>Mon compte</h1></div>
      {first && <div className="alert alert-warn">Pour des raisons de sécurité, choisissez votre propre mot de passe avant de continuer.</div>}
      <div className="card pad" style={{ maxWidth: 460 }}>
        <p className="small"><b>{u.name}</b> · {u.email}<br /><span className="muted">{u.role}</span></p>
        <h3>Changer de mot de passe</h3>
        <ActionForm action={changePasswordAction} resetOnSuccess>
          <label className="field">Mot de passe actuel<input type="password" name="current" required autoComplete="current-password" /></label>
          <label className="field">Nouveau mot de passe<input type="password" name="next" required minLength={10} autoComplete="new-password" />
            <span className="hint">10 caractères minimum, avec des lettres et des chiffres.</span></label>
          <label className="field">Confirmer<input type="password" name="confirm" required autoComplete="new-password" /></label>
          <Submit className="btn btn-primary btn-block">Changer le mot de passe</Submit>
        </ActionForm>
      </div>
      {!u.mustChangePassword && (
        <div className="card pad" style={{ maxWidth: 560, marginTop: 20 }} id="securite">
          <h3>Double authentification</h3>
          <TwoFactorPanel enabled={u.totpEnabled} required={u.mustSetup2fa || (u.totpEnabled && !!(await one(`SELECT require_2fa_staff FROM company_settings WHERE id = 1`))?.require_2fa_staff)} recoveryLeft={pref.rc} />
        </div>
      )}
      {!u.mustChangePassword && !u.mustSetup2fa && (
        <div className="card pad" style={{ maxWidth: 460, marginTop: 20 }}>
          <h3>Notifications</h3>
          <p className="tiny">Les alertes s'affichent toujours dans la cloche. Vous pouvez aussi les recevoir par e-mail.</p>
          <ActionForm action={staffNotifPrefAction}>
            <label className="check"><input type="checkbox" name="notify_email" defaultChecked={pref.notify_email} /> Recevoir mes alertes par e-mail ({u.email})</label>
            <Submit className="btn btn-ghost btn-sm">Enregistrer</Submit>
          </ActionForm>
        </div>
      )}
    </>
  );
}
