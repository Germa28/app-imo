import { requirePerm } from "@/lib/auth";
import { query } from "@/lib/db";
import ActionForm, { Submit, ConfirmButton } from "@/components/ActionForm";
import { reset2faAction } from "../../actions-2fa";
import { createEmployeeAction, updateEmployeeAction, resetPasswordAction, saveRoleAction, deleteRoleAction } from "../../actions-equipe";

export default async function Employees() {
  const me = await requirePerm("employees.manage");
  const [users, roles, perms, rolePerms] = await Promise.all([
    query(`SELECT u.id, u.name, u.email, u.active, u.role_id, u.must_change_password, u.totp_enabled, r.name AS role, r.is_owner,
             to_char(u.last_login_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY HH24:MI') AS last_login
           FROM users u JOIN roles r ON r.id = u.role_id ORDER BY r.is_owner DESC, u.active DESC, u.name`),
    query(`SELECT r.*, (SELECT count(*) FROM users u WHERE u.role_id = r.id) AS n FROM roles r ORDER BY r.is_owner DESC, r.name`),
    query(`SELECT * FROM permissions ORDER BY code`),
    query(`SELECT role_id, p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id`),
  ]);
  const assignable = roles.filter((r) => !r.is_owner);
  const has = (roleId: number, code: string) => rolePerms.some((x) => x.role_id === roleId && x.code === code);

  return (
    <>
      <div className="admin-top"><h1>Employés et accès</h1></div>
      <div className="split">
        <div style={{ display: "grid", gap: 20 }}>
          <div className="card">
            <div className="pad" style={{ paddingBottom: 6 }}><h3 style={{ margin: 0 }}>Comptes</h3></div>
            <div className="table-wrap"><table className="t">
              <thead><tr><th>Personne</th><th>Rôle</th><th>Dernière connexion</th><th></th></tr></thead>
              <tbody>
                {users.map((x) => (
                  <tr key={x.id} style={{ opacity: x.active ? 1 : .55 }}>
                    <td><b>{x.name}</b><div className="tiny">{x.email}</div></td>
                    <td>{x.is_owner ? <span className="badge badge-brand">Propriétaire · Administrateur</span> : x.role}
                      {!x.active && <span className="badge badge-neutral" style={{ marginLeft: 6 }}>Désactivé</span>}
                      {x.must_change_password && x.active && <div className="tiny">Mot de passe provisoire</div>}
                      <div className="tiny">{x.totp_enabled ? "🔒 Double authentification" : "Sans double authentification"}</div></td>
                    <td className="small">{x.last_login ?? "Jamais"}</td>
                    <td className="num">
                      {x.is_owner ? <span className="tiny">Verrouillé</span> : (
                        <details>
                          <summary className="btn btn-ghost btn-sm" style={{ listStyle: "none" }}>Gérer</summary>
                          <div style={{ textAlign: "left", marginTop: 10, minWidth: 260 }}>
                            <ActionForm action={updateEmployeeAction}>
                              <input type="hidden" name="id" value={x.id} />
                              <label className="field">Nom<input type="text" name="name" defaultValue={x.name} /></label>
                              <label className="field">Rôle
                                <select name="roleId" defaultValue={x.role_id}>{assignable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
                              </label>
                              <label className="check"><input type="checkbox" name="active" defaultChecked={x.active} /> Compte actif</label>
                              <Submit className="btn btn-primary btn-sm">Enregistrer</Submit>
                            </ActionForm>
                            <ActionForm action={resetPasswordAction} style={{ marginTop: 10 }}>
                              <input type="hidden" name="id" value={x.id} />
                              <Submit className="btn btn-ghost btn-sm">Réinitialiser le mot de passe</Submit>
                            </ActionForm>
                            {x.totp_enabled && (
                              <form action={reset2faAction} style={{ marginTop: 8 }}>
                                <input type="hidden" name="id" value={x.id} />
                                <ConfirmButton className="btn btn-ghost btn-sm" message={`Réinitialiser la double authentification de ${x.name} ? À utiliser s'il a perdu son téléphone. Il devra la reconfigurer.`}>Téléphone perdu : réinitialiser la 2FA</ConfirmButton>
                              </form>
                            )}
                          </div>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>

          <div className="card pad">
            <h3>Rôles et permissions</h3>
            <p className="tiny">Un rôle est un groupe de permissions. Modifier un rôle déconnecte les personnes concernées pour appliquer leurs nouveaux droits.</p>
            {roles.map((r) => (
              <details key={r.id} className="method" style={{ marginBottom: 10 }}>
                <summary style={{ cursor: "pointer", listStyle: "none", display: "flex", justifyContent: "space-between" }}>
                  <b>{r.name}</b><span className="tiny">{r.is_owner ? "Tous les droits · verrouillé" : `${r.n} personne(s)`}</span>
                </summary>
                {r.is_owner ? <p className="small muted" style={{ marginTop: 10 }}>Le propriétaire a toujours accès à tout. Ce rôle ne peut être ni modifié ni attribué.</p> : (
                  <ActionForm action={saveRoleAction} style={{ marginTop: 12 }}>
                    <input type="hidden" name="id" value={r.id} />
                    <label className="field">Nom du rôle<input type="text" name="name" defaultValue={r.name} required /></label>
                    <div className="perm-grid">
                      {perms.map((p) => (
                        <label key={p.code} className="check"><input type="checkbox" name="perm" value={p.code} defaultChecked={has(r.id, p.code)}
                          disabled={p.code === "employees.manage" && !me.isOwner} /> {p.label}</label>
                      ))}
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <Submit className="btn btn-primary btn-sm">Enregistrer le rôle</Submit>
                    </div>
                  </ActionForm>
                )}
                {!r.is_owner && r.n === 0 && (
                  <form action={deleteRoleAction} style={{ marginTop: 8 }}><input type="hidden" name="id" value={r.id} />
                    <ConfirmButton message={`Supprimer le rôle « ${r.name} » ?`}>Supprimer ce rôle</ConfirmButton></form>
                )}
              </details>
            ))}
            <details className="method">
              <summary style={{ cursor: "pointer", listStyle: "none" }}><b>+ Nouveau rôle</b></summary>
              <ActionForm action={saveRoleAction} style={{ marginTop: 12 }} resetOnSuccess>
                <label className="field">Nom du rôle<input type="text" name="name" required placeholder="Ex. Femme de ménage" /></label>
                <div className="perm-grid">
                  {perms.map((p) => <label key={p.code} className="check"><input type="checkbox" name="perm" value={p.code} disabled={p.code === "employees.manage" && !me.isOwner} /> {p.label}</label>)}
                </div>
                <Submit className="btn btn-primary btn-sm">Créer le rôle</Submit>
              </ActionForm>
            </details>
          </div>
        </div>

        <div className="card pad">
          <h3>Nouvel employé</h3>
          <ActionForm action={createEmployeeAction} resetOnSuccess>
            <label className="field">Nom complet<input type="text" name="name" required /></label>
            <label className="field">E-mail (identifiant)<input type="email" name="email" required /></label>
            <label className="field">Rôle
              <select name="roleId">{assignable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
            </label>
            <p className="tiny">Un mot de passe provisoire s'affiche après la création. L'employé devra le changer à sa première connexion.</p>
            <Submit className="btn btn-primary btn-block">Créer le compte</Submit>
          </ActionForm>
        </div>
      </div>
    </>
  );
}
