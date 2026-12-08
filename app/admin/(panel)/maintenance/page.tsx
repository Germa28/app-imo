import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { query } from "@/lib/db";
import { fcfa } from "@/lib/format";
import { formatDate, todayISO } from "@/lib/dates";
import ActionForm, { Submit, ConfirmButton } from "@/components/ActionForm";
import { addMaintenanceAction, completeMaintenanceAction } from "../../actions-gestion";

export default async function Maintenance() {
  await requirePerm("maintenance.manage");
  const [tasks, apts, users] = await Promise.all([
    query(`SELECT m.*, a.code, a.name AS apt, u.name AS who, k.start_date AS b_start, k.end_date AS b_end,
             to_char(m.done_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY') AS done_on
           FROM maintenance_tasks m JOIN apartments a ON a.id = m.apartment_id
           LEFT JOIN users u ON u.id = m.assigned_to LEFT JOIN availability_blocks k ON k.id = m.block_id
           ORDER BY m.done, COALESCE(m.planned_date, m.created_at::date) LIMIT 200`),
    query(`SELECT id, code, name FROM apartments WHERE NOT archived ORDER BY code`),
    query(`SELECT id, name FROM users WHERE active ORDER BY name`),
  ]);
  const open = tasks.filter((t) => !t.done), done = tasks.filter((t) => t.done);

  return (
    <>
      <div className="admin-top"><h1>Maintenance</h1></div>
      <div className="split">
        <div style={{ display: "grid", gap: 20 }}>
          <div className="card">
            <div className="pad" style={{ paddingBottom: 6 }}><h3 style={{ margin: 0 }}>À faire ({open.length})</h3></div>
            {open.length === 0 ? <p className="pad muted" style={{ paddingTop: 0 }}>Aucune intervention en cours.</p> : (
              <div className="table-wrap"><table className="t"><tbody>
                {open.map((t) => (
                  <tr key={t.id}>
                    <td><Link href={`/admin/appartements/${t.apartment_id}`}><b>{t.code}</b></Link></td>
                    <td>{t.description}
                      <div className="tiny">{t.planned_date ? `Prévue le ${formatDate(t.planned_date)}` : "Sans date"}{t.who ? ` · ${t.who}` : ""}
                        {t.b_start ? ` · appartement bloqué jusqu'au ${formatDate(t.b_end)}` : ""}
                        {t.planned_date && t.planned_date < todayISO() ? " · en retard" : ""}</div></td>
                    <td className="num">
                      <form action={completeMaintenanceAction} style={{ display: "flex", gap: 6, justifyContent: "flex-end", alignItems: "center" }}>
                        <input type="hidden" name="id" value={t.id} />
                        <input type="number" name="cost" defaultValue={t.cost || ""} placeholder="Coût réel" aria-label="Coût réel en FCFA" style={{ marginTop: 0, width: 120, padding: "6px 8px", fontSize: 13 }} />
                        <ConfirmButton className="btn btn-primary btn-sm" message="Clôturer l'intervention ? Le coût sera enregistré comme dépense de l'appartement.">Terminée</ConfirmButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody></table></div>
            )}
          </div>
          <div className="card">
            <div className="pad" style={{ paddingBottom: 6 }}><h3 style={{ margin: 0 }}>Terminées</h3></div>
            {done.length === 0 ? <p className="pad muted" style={{ paddingTop: 0 }}>Rien pour l'instant.</p> : (
              <div className="table-wrap"><table className="t"><tbody>
                {done.map((t) => (
                  <tr key={t.id}><td><b>{t.code}</b></td><td>{t.description}<div className="tiny">Terminée le {t.done_on}{t.who ? ` · ${t.who}` : ""}</div></td>
                    <td className="num">{t.cost > 0 ? fcfa(t.cost) : "—"}</td></tr>
                ))}
              </tbody></table></div>
            )}
          </div>
        </div>
        <div className="card pad">
          <h3>Nouvelle intervention</h3>
          <ActionForm action={addMaintenanceAction} resetOnSuccess>
            <label className="field">Appartement
              <select name="apartmentId" required>{apts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select>
            </label>
            <label className="field">Description<textarea name="description" required maxLength={1000} placeholder="Ex. Recharge gaz du climatiseur de la chambre" style={{ minHeight: 70 }} /></label>
            <div className="row-2">
              <label className="field">Date prévue<input type="date" name="planned" min={todayISO()} /></label>
              <label className="field">Coût estimé<input type="number" name="cost" min={0} /></label>
            </div>
            <label className="field">Bloquer l'appartement pendant
              <select name="blockDays" defaultValue="0">
                <option value="0">Non, il reste louable</option>
                {[1, 2, 3, 5, 7, 14, 30].map((n) => <option key={n} value={n}>{n} jour{n > 1 ? "s" : ""} à partir de la date prévue</option>)}
              </select>
            </label>
            <label className="field">Confiée à
              <select name="assignedTo" defaultValue=""><option value="">Personne</option>{users.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            </label>
            <Submit className="btn btn-primary btn-block">Enregistrer</Submit>
          </ActionForm>
        </div>
      </div>
    </>
  );
}
