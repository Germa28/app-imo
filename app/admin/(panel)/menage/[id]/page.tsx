import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CheckSquare, Square, Camera, CalendarClock, KeyRound } from "lucide-react";
import { requirePerm, can } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { HK_STATUS } from "@/lib/housekeeping";
import ActionForm, { Submit, ConfirmButton } from "@/components/ActionForm";
import { toggleHkItemAction, hkPhotosAction, finishHkAction, verifyHkAction } from "../../../actions-menage";

export default async function HkTask({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePerm();
  const manage = can(u, "housekeeping.manage");
  if (!manage && !can(u, "housekeeping.view")) redirect("/admin?refus=1");
  const id = Number((await params).id);
  const t = await one(`SELECT h.*, a.code, a.name AS apt, a.access_instructions, x.name AS who, d.name AS done_by,
      to_char(h.completed_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM à HH24:MI') AS done_at, b.reference
    FROM housekeeping_tasks h JOIN apartments a ON a.id = h.apartment_id
    LEFT JOIN users x ON x.id = h.assigned_to LEFT JOIN users d ON d.id = h.completed_by LEFT JOIN bookings b ON b.id = h.booking_id
    WHERE h.id = $1`, [id]);
  if (!t || (!manage && t.assigned_to !== u.id)) notFound();
  const photos = await query(`SELECT * FROM housekeeping_photos WHERE task_id = $1 ORDER BY id`, [id]);
  const list = t.checklist as { label: string; done: boolean }[];
  const done = list.filter((x) => x.done).length;
  const editable = t.status === "A_FAIRE" || t.status === "EN_COURS";

  return (
    <div style={{ maxWidth: 720 }}>
      <div className="breadcrumb"><Link href="/admin/menage">Ménage</Link></div>
      <div className="admin-top">
        <h1>{t.code} · {t.apt}</h1>
        <span className={`badge ${HK_STATUS[t.status][1]}`}>{HK_STATUS[t.status][0]}</span>
      </div>
      <p className="small" style={{ marginTop: -6 }}>
        <CalendarClock className="ico-sm" aria-hidden /> {formatDate(t.due_date, true)}
        {t.ready_by && <> · <b>prêt avant le {formatDate(t.ready_by)}</b> (arrivée suivante)</>}
        {t.who && <> · {t.who}</>}{t.reference && manage && <> · après <Link href={`/admin/reservations/${t.booking_id}`}>{t.reference}</Link></>}
      </p>
      {t.notes && <div className="alert alert-warn">{t.notes}</div>}
      {t.access_instructions && <div className="card pad small" style={{ marginBottom: 14 }}><KeyRound className="ico-sm" aria-hidden /> <b>Accès :</b> {t.access_instructions}</div>}

      <div className="card pad">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ margin: 0 }}>Liste</h3><span className="small muted">{done}/{list.length}</span>
        </div>
        <div className="hk-progress" style={{ margin: "10px 0 6px" }}><i style={{ width: `${list.length ? (100 * done) / list.length : 0}%` }} /></div>
        <div className="hk-check">
          {list.map((x, i) => (
            <form key={i} action={toggleHkItemAction}>
              <input type="hidden" name="id" value={t.id} /><input type="hidden" name="i" value={i} />
              <button className={x.done ? "on" : ""} disabled={!editable} aria-pressed={x.done}>
                {x.done ? <CheckSquare className="ico" aria-hidden /> : <Square className="ico" aria-hidden />}<span>{x.label}</span>
              </button>
            </form>
          ))}
        </div>
      </div>

      <div className="card pad" style={{ marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>Photos ({photos.length})</h3>
        <p className="tiny" style={{ marginTop: 0 }}>Une photo par pièce une fois propre : elles prouvent l'état de l'appartement avant l'arrivée.</p>
        {photos.length > 0 && <div className="hk-photos">{photos.map((p: any) => <a key={p.id} href={p.url} target="_blank"><img src={p.url} alt="Photo du ménage" loading="lazy" /></a>)}</div>}
        {editable && (
          <ActionForm action={hkPhotosAction} resetOnSuccess style={{ marginTop: 10 }}>
            <input type="hidden" name="id" value={t.id} />
            <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}><Camera className="ico-sm" aria-hidden /> Prendre / choisir des photos
              <input type="file" name="photos" accept="image/jpeg,image/png,image/webp" capture="environment" multiple style={{ display: "none" }} />
            </label>
            <Submit className="btn btn-primary btn-sm">Envoyer</Submit>
          </ActionForm>
        )}
      </div>

      {editable ? (
        <div className="card pad" style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>Terminer</h3>
          <ActionForm action={finishHkAction}>
            <input type="hidden" name="id" value={t.id} />
            <label className="field">Problème constaté <span className="hint" style={{ display: "inline" }}>(facultatif : casse, panne, objet oublié…)</span>
              <textarea name="issue" maxLength={1000} style={{ minHeight: 70 }} placeholder="Ex. La chasse d'eau fuit." /></label>
            <Submit className="btn btn-primary btn-block">Ménage terminé</Submit>
          </ActionForm>
        </div>
      ) : (
        <div className="card pad" style={{ marginTop: 16 }}>
          <p className="small" style={{ margin: 0 }}>Terminé {t.done_at ? `le ${t.done_at}` : ""}{t.done_by ? ` par ${t.done_by}` : ""}.</p>
          {t.issue && <div className="alert alert-bad" style={{ marginTop: 10 }}>Problème signalé : {t.issue} (transmis à la maintenance)</div>}
          {manage && t.status === "TERMINEE" && (
            <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
              <form action={verifyHkAction}><input type="hidden" name="id" value={t.id} /><button className="btn btn-primary btn-sm">Vérifié, c'est bon</button></form>
              <form action={verifyHkAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value="1" />
                <ConfirmButton className="btn btn-ghost btn-sm" message="Renvoyer ce ménage à refaire ?">À reprendre</ConfirmButton></form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
