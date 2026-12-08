import Link from "next/link";
import { redirect } from "next/navigation";
import { Sparkles, CalendarClock, Camera, AlertTriangle } from "lucide-react";
import { requirePerm, can } from "@/lib/auth";
import { pool, query } from "@/lib/db";
import { formatDate, todayISO, addDays } from "@/lib/dates";
import { HK_STATUS, ensureHousekeeping } from "@/lib/housekeeping";
import ActionForm, { Submit } from "@/components/ActionForm";
import { assignHkAction, addHkAction, saveChecklistAction } from "../../actions-menage";
import { getSettings } from "@/lib/data";

export default async function Housekeeping() {
  const u = await requirePerm();
  const manage = can(u, "housekeeping.manage");
  if (!manage && !can(u, "housekeeping.view")) redirect("/admin?refus=1");
  await ensureHousekeeping(pool); // à jour même si le planificateur est arrêté
  const today = todayISO();
  const [tasks, staff, apts, s] = await Promise.all([
    query(`SELECT h.*, a.code, a.name AS apt, x.name AS who,
             (SELECT count(*)::int FROM housekeeping_photos p WHERE p.task_id = h.id) AS photos,
             jsonb_array_length(h.checklist) AS total,
             (SELECT count(*)::int FROM jsonb_array_elements(h.checklist) e WHERE (e->>'done')::boolean) AS done
           FROM housekeeping_tasks h JOIN apartments a ON a.id = h.apartment_id LEFT JOIN users x ON x.id = h.assigned_to
           WHERE (h.status IN ('A_FAIRE','EN_COURS') OR h.due_date >= $1) ${manage ? "" : "AND h.assigned_to = $2"}
           ORDER BY (h.status IN ('TERMINEE','VERIFIEE')), h.due_date, h.id LIMIT 200`, manage ? [addDays(today, -7)] : [addDays(today, -7), u.id]),
    manage ? query(`SELECT u.id, u.name FROM users u JOIN roles r ON r.id = u.role_id WHERE u.active ORDER BY u.name`) : [],
    manage ? query(`SELECT id, code, name FROM apartments WHERE NOT archived ORDER BY code`) : [],
    getSettings(),
  ]);
  const open = tasks.filter((t: any) => t.status === "A_FAIRE" || t.status === "EN_COURS");
  const closed = tasks.filter((t: any) => t.status === "TERMINEE" || t.status === "VERIFIEE");
  const when = (d: string) => d === today ? "Aujourd'hui" : d === addDays(today, 1) ? "Demain" : d < today ? `En retard · ${formatDate(d)}` : formatDate(d, true);

  const Row = ({ t }: { t: any }) => (
    <div className={`hk-card ${t.due_date < today && t.status !== "TERMINEE" && t.status !== "VERIFIEE" ? "late" : ""}`}>
      <Link href={`/admin/menage/${t.id}`} className="hk-main">
        <div className="hk-top">
          <b>{t.code}</b><span className="muted small">{t.apt}</span>
          <span className={`badge ${HK_STATUS[t.status][1]}`}>{HK_STATUS[t.status][0]}</span>
        </div>
        <div className="small"><CalendarClock className="ico-sm" aria-hidden /> {when(t.due_date)}
          {t.ready_by && <> · prêt avant le <b>{formatDate(t.ready_by)}</b></>}</div>
        <div className="hk-progress" aria-label={`${t.done} sur ${t.total}`}><i style={{ width: `${t.total ? (100 * t.done) / t.total : 0}%` }} /></div>
        <div className="tiny">{t.done}/{t.total} points · <Camera className="ico-xs" aria-hidden /> {t.photos}{t.who ? ` · ${t.who}` : manage ? " · non attribué" : ""}
          {t.issue && <span style={{ color: "var(--bad)" }}> · <AlertTriangle className="ico-xs" aria-hidden /> problème signalé</span>}</div>
      </Link>
      {manage && (t.status === "A_FAIRE" || t.status === "EN_COURS") && (
        <ActionForm action={assignHkAction} className="hk-assign">
          <input type="hidden" name="id" value={t.id} />
          <select name="assignedTo" defaultValue={t.assigned_to ?? ""} aria-label="Confier à">
            <option value="">Non attribué</option>{staff.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <Submit className="btn btn-ghost btn-sm">Confier</Submit>
        </ActionForm>
      )}
    </div>
  );

  return (
    <>
      <div className="admin-top"><h1><Sparkles className="ico" aria-hidden style={{ verticalAlign: -3, color: "var(--brand)" }} /> {manage ? "Ménage" : "Mes ménages"}</h1></div>
      <p className="muted small" style={{ marginTop: -6 }}>Un ménage est créé automatiquement pour chaque départ. {manage ? "Confiez-le à quelqu'un : la personne est prévenue et coche la liste sur son téléphone." : "Ouvrez une tâche pour cocher la liste et ajouter des photos."}</p>
      <div className={manage ? "split" : ""}>
        <div style={{ display: "grid", gap: 20 }}>
          <div className="card pad">
            <h3 style={{ marginTop: 0 }}>À faire ({open.length})</h3>
            {open.length === 0 ? <p className="muted small">Rien à faire pour l'instant.</p> : <div className="hk-list">{open.map((t: any) => <Row key={t.id} t={t} />)}</div>}
          </div>
          {closed.length > 0 && (
            <div className="card pad">
              <h3 style={{ marginTop: 0 }}>Terminés récemment</h3>
              <div className="hk-list">{closed.map((t: any) => <Row key={t.id} t={t} />)}</div>
            </div>
          )}
        </div>
        {manage && (
          <div style={{ display: "grid", gap: 20, alignContent: "start" }}>
            <div className="card pad">
              <h3>Ajouter un ménage</h3>
              <p className="tiny" style={{ marginTop: 0 }}>Pour un nettoyage en dehors d'un départ (grand ménage, avant une visite…).</p>
              <ActionForm action={addHkAction} resetOnSuccess>
                <label className="field">Appartement<select name="apartmentId" required defaultValue="">
                  <option value="" disabled>Choisir…</option>{apts.map((a: any) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></label>
                <div className="row-2">
                  <label className="field">Date<input type="date" name="due" required defaultValue={today} /></label>
                  <label className="field">Confier à<select name="assignedTo" defaultValue=""><option value="">Plus tard</option>{staff.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                </div>
                <label className="field">Note<input name="notes" maxLength={500} /></label>
                <Submit className="btn btn-primary btn-sm">Ajouter</Submit>
              </ActionForm>
            </div>
            <div className="card pad">
              <h3>Liste à cocher</h3>
              <p className="tiny" style={{ marginTop: 0 }}>Une ligne par point. S'applique aux prochains ménages.</p>
              <ActionForm action={saveChecklistAction}>
                <textarea name="checklist" defaultValue={s.housekeeping_checklist} style={{ minHeight: 200, fontSize: 13.5 }} />
                <Submit className="btn btn-ghost btn-sm">Enregistrer la liste</Submit>
              </ActionForm>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
