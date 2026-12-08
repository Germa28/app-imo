import { RefreshCw, Trash2, CircleCheck, CircleAlert } from "lucide-react";
import { query } from "@/lib/db";
import ActionForm, { Submit, ConfirmButton } from "./ActionForm";
import CopyField from "./CopyField";
import { addFeedAction, syncFeedAction, deleteFeedAction, rotateIcalTokenAction } from "@/app/admin/actions-ical";

/** Carte « Airbnb, Booking… » de la fiche appartement (administration). */
export default async function IcalCard({ apartmentId, token, canManage }: { apartmentId: number; token: string; canManage: boolean }) {
  const feeds = await query(`SELECT f.*, to_char(f.last_sync_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM HH24:MI') AS at,
      (SELECT count(*)::int FROM availability_blocks k WHERE k.feed_id = f.id AND k.end_date > CURRENT_DATE) AS n
    FROM ical_feeds f WHERE f.apartment_id = $1 ORDER BY f.id`, [apartmentId]);
  const base = (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const exportUrl = `${base}/api/ical/${token}.ics`;
  return (
    <div className="card pad" id="calendriers">
      <h3>Airbnb, Booking… (synchronisation)</h3>
      <p className="tiny" style={{ marginTop: 0 }}>
        Évite les doubles réservations : les séjours pris sur les autres plateformes bloquent les dates ici (mise à jour toutes les 30 minutes), et vos réservations bloquent les dates là-bas.
      </p>
      <CopyField label="1. Notre calendrier, à coller dans chaque plateforme (« Importer un calendrier »)" value={exportUrl} />

      <div className="tiny" style={{ margin: "14px 0 6px" }}>2. Les calendriers des plateformes (« Exporter le calendrier »)</div>
      {feeds.length === 0 && <p className="muted small" style={{ marginTop: 0 }}>Aucun pour l'instant.</p>}
      {feeds.map((f: any) => (
        <div key={f.id} className="feed-row">
          <div style={{ minWidth: 0 }}>
            <b className="small">{f.name}</b>
            <span className={`badge ${f.last_status === "OK" ? "badge-ok" : f.last_status ? "badge-bad" : "badge-neutral"}`} style={{ marginLeft: 6 }}>
              {f.last_status === "OK" ? <><CircleCheck className="ico-xs" aria-hidden /> {f.n} séjour(s)</> : f.last_status ? <><CircleAlert className="ico-xs" aria-hidden /> Erreur</> : "Jamais"}
            </span>
            <div className="tiny" style={{ overflowWrap: "anywhere" }}>{f.at ? `Dernière synchro ${f.at} · ${f.last_message ?? ""}` : f.url}</div>
            <CopyField label={`Adresse à coller dans ${f.name} (sans ses propres séjours)`} value={`${exportUrl}?sans=${f.id}`} />
          </div>
          {canManage && (
            <div style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
              <ActionForm action={syncFeedAction}><input type="hidden" name="id" value={f.id} />
                <Submit className="btn btn-ghost btn-sm"><RefreshCw className="ico-sm" aria-hidden /> Synchroniser</Submit></ActionForm>
              <form action={deleteFeedAction}><input type="hidden" name="id" value={f.id} />
                <ConfirmButton className="btn btn-ghost btn-sm" message={`Retirer le calendrier ${f.name} ? Les dates qu'il bloquait seront libérées.`}><Trash2 className="ico-sm" aria-label="Retirer" /></ConfirmButton></form>
            </div>
          )}
        </div>
      ))}

      {canManage && (
        <details style={{ marginTop: 12 }}>
          <summary className="btn btn-ghost btn-sm" style={{ listStyle: "none", display: "inline-flex" }}>+ Ajouter un calendrier</summary>
          <ActionForm action={addFeedAction} resetOnSuccess style={{ marginTop: 10 }}>
            <input type="hidden" name="apartmentId" value={apartmentId} />
            <div className="row-2">
              <label className="field">Plateforme
                <select name="name" defaultValue="Airbnb"><option>Airbnb</option><option>Booking.com</option><option>Expedia</option><option>Google Agenda</option><option>Autre</option></select>
              </label>
              <label className="field">Nom (si « Autre »)<input name="other" maxLength={60} /></label>
            </div>
            <label className="field">Adresse iCal (.ics)<input name="url" type="url" required placeholder="https://www.airbnb.com/calendar/ical/….ics" /></label>
            <Submit className="btn btn-primary btn-sm">Ajouter et synchroniser</Submit>
          </ActionForm>
        </details>
      )}
      {canManage && (
        <form action={rotateIcalTokenAction} style={{ marginTop: 10 }}>
          <input type="hidden" name="apartmentId" value={apartmentId} />
          <ConfirmButton className="btn btn-link btn-sm" message="Créer une nouvelle adresse ? L'ancienne cessera de fonctionner : il faudra recoller la nouvelle dans chaque plateforme.">Renouveler notre adresse (si elle a fuité)</ConfirmButton>
        </form>
      )}
    </div>
  );
}
