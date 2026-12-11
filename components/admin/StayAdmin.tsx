// Fiche réservation (équipe) : tout ce qui se passe après la réservation.
import { query, one } from "@/lib/db";
import { fcfa } from "@/lib/format";
import { formatDate } from "@/lib/dates";
import { ROOMS, roomLabel } from "@/lib/media";
import ActionForm, { Submit, ConfirmButton } from "@/components/ActionForm";
import {
  confirmChargeAction, cancelChargeAdminAction, toggleServiceDoneAction, resolveIssueAction, saveInspectionAction, deleteInspectionPhotoAction,
} from "@/app/admin/actions-sejour";

const CH: Record<string, [string, string]> = {
  A_PAYER: ["À payer", "badge-warn"], DECLAREE: ["Paiement annoncé", "badge-brand"], PAYEE: ["Payé", "badge-ok"], ANNULEE: ["Annulé", "badge-neutral"],
};
const ID_TYPES: Record<string, string> = { CNI: "Carte d'identité", PASSEPORT: "Passeport", PERMIS: "Permis de conduire", AUTRE: "Autre pièce" };
const priv = (p: string) => `/admin/fichier?p=${encodeURIComponent(p)}`;

export default async function StayAdmin({ bookingId, status, canPay, canManage }: { bookingId: number; status: string; canPay: boolean; canManage: boolean }) {
  const [checkin, services, charges, issues, inspections] = await Promise.all([
    one(`SELECT *, to_char(contract_accepted_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY HH24:MI') AS signed_at FROM booking_checkins WHERE booking_id = $1`, [bookingId]),
    query(`SELECT * FROM booking_services WHERE booking_id = $1 ORDER BY id`, [bookingId]),
    query(`SELECT ch.*, pm.label AS method_label FROM charges ch LEFT JOIN payment_methods pm ON pm.id = ch.method_id WHERE ch.booking_id = $1 AND ch.status <> 'ANNULEE' ORDER BY ch.id DESC`, [bookingId]),
    query(`SELECT * FROM maintenance_tasks WHERE booking_id = $1 AND from_client ORDER BY created_at DESC`, [bookingId]),
    query(`SELECT i.*, (SELECT json_agg(json_build_object('id', p.id, 'url', p.url, 'room', p.room, 'note', p.note) ORDER BY p.id) FROM inspection_photos p WHERE p.inspection_id = i.id) AS photos
           FROM inspections i WHERE i.booking_id = $1`, [bookingId]),
  ]);
  const active = status === "CONFIRMEE" || status === "TERMINEE";
  if (!active && !services.length) return null;
  const insp = (k: string) => inspections.find((i) => i.kind === k);

  return (
    <>
      <div className="card pad">
        <h3>Check-in en ligne</h3>
        {checkin?.contract_accepted_at ? (
          <dl className="kv">
            <dt>Arrivée prévue</dt><dd>vers {checkin.arrival_time}</dd>
            <dt>Pièce</dt><dd>{ID_TYPES[checkin.id_type] ?? "—"} · {checkin.id_doc_path ? <a href={priv(checkin.id_doc_path)} target="_blank">voir la pièce</a> : "non fournie"}</dd>
            {checkin.guests_names && <><dt>Voyageurs</dt><dd>{checkin.guests_names}</dd></>}
            <dt>Contrat</dt><dd>signé par <b>{checkin.signature_name}</b> le {checkin.signed_at}</dd>
          </dl>
        ) : <p className="muted small">Pas encore fait. Le client le fait depuis « Mon séjour » (lien envoyé avec la confirmation).</p>}
      </div>

      {(services.length > 0 || charges.length > 0) && (
        <div className="card pad">
          <h3>Services et paiements après réservation</h3>
          {services.length > 0 && (
            <div className="svc-done">
              {services.map((x) => (
                <form key={x.id} action={toggleServiceDoneAction} className={`svc-done-row${x.done ? " ok" : ""}`}>
                  <input type="hidden" name="id" value={x.id} />
                  <span><b>{x.label}{x.qty > 1 ? ` × ${x.qty}` : ""}</b>{x.for_date && <small> · {formatDate(x.for_date)}</small>}</span>
                  <span className="num">{fcfa(x.total)}</span>
                  {canManage ? <button className="btn btn-ghost btn-sm">{x.done ? "Livré ✓" : "Marquer livré"}</button> : <span className="tiny">{x.done ? "Livré" : "À livrer"}</span>}
                </form>
              ))}
            </div>
          )}
          {charges.map((c) => (
            <div key={c.id} className="charge-adm">
              <div className="charge-adm-top">
                <span><b>{c.label}</b><small>{c.kind === "LOYER" ? "Loyer" : c.kind === "PROLONGATION" ? "Prolongation" : "Service"}{c.proof_reference ? ` · ${c.method_label ?? ""} réf. ${c.proof_reference}` : ""}</small></span>
                <span className="num"><b>{fcfa(c.amount)}</b></span>
                <span className={`badge ${CH[c.status][1]}`}>{CH[c.status][0]}</span>
              </div>
              {canPay && (c.status === "A_PAYER" || c.status === "DECLAREE") && (
                <div className="charge-adm-acts">
                  <ActionForm action={confirmChargeAction} className="inline-form">
                    <input type="hidden" name="chargeId" value={c.id} />
                    <input name="method" defaultValue={c.method_label ?? "Mobile Money"} aria-label="Moyen" />
                    <input name="reference" defaultValue={c.proof_reference ?? ""} placeholder="Référence" aria-label="Référence" />
                    <Submit className="btn btn-primary btn-sm">Paiement reçu</Submit>
                  </ActionForm>
                  {c.kind !== "LOYER" && canManage && (
                    <form action={cancelChargeAdminAction}><input type="hidden" name="chargeId" value={c.id} />
                      <ConfirmButton className="btn btn-ghost btn-sm" message="Annuler cette demande ?">Annuler</ConfirmButton></form>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {issues.length > 0 && (
        <div className="card pad">
          <h3>Signalements du client</h3>
          {issues.map((x) => (
            <div key={x.id} className={`issue-adm${x.done ? " ok" : ""}`}>
              <div>
                {x.urgency === "URGENTE" && <span className="badge badge-bad">Urgent</span>} {x.description}
                <div className="tiny">{new Date(x.created_at).toLocaleString("fr-FR", { timeZone: "Africa/Porto-Novo", dateStyle: "short", timeStyle: "short" })}{x.photo_url && <> · <a href={priv(x.photo_url)} target="_blank">voir la photo</a></>}</div>
              </div>
              {!x.done ? <form action={resolveIssueAction}><input type="hidden" name="id" value={x.id} /><button className="btn btn-primary btn-sm">Réglé</button></form> : <span className="badge badge-ok">Réglé</span>}
            </div>
          ))}
        </div>
      )}

      {active && (
        <div className="card pad">
          <h3>États des lieux</h3>
          <p className="tiny">Photos pièce par pièce, prises avec le client. Il les valide depuis son espace : fini les disputes sur la caution.</p>
          {(["ENTREE", "SORTIE"] as const).map((k) => {
            const i = insp(k);
            return (
              <details key={k} className="insp-adm" open={!!i && !i.client_signed_at}>
                <summary>
                  <b>{k === "ENTREE" ? "Entrée" : "Sortie"}</b>
                  {i ? (i.client_signed_at ? <span className="badge badge-ok">Validé par le client</span> : <span className="badge badge-warn">{(i.photos?.length ?? 0)} photo(s) · non validé</span>) : <span className="tiny">pas encore fait</span>}
                </summary>
                {Array.isArray(i?.photos) && (
                  <div className="insp-grid">
                    {i.photos.map((p: any) => (
                      <figure key={p.id}>
                        <a href={p.url} target="_blank"><img src={p.url} alt="" loading="lazy" /></a>
                        <figcaption>{roomLabel(p.room) ?? "—"}{p.note ? ` · ${p.note}` : ""}</figcaption>
                        {!i.client_signed_at && canManage && <form action={deleteInspectionPhotoAction}><input type="hidden" name="id" value={p.id} /><button className="x" aria-label="Supprimer">✕</button></form>}
                      </figure>
                    ))}
                  </div>
                )}
                {i?.client_signed_at ? (
                  <p className="small">Validé par <b>{i.client_signature}</b>{i.client_comment ? ` · remarque : « ${i.client_comment} »` : ""}</p>
                ) : canManage && (
                  <ActionForm action={saveInspectionAction} resetOnSuccess>
                    <input type="hidden" name="bookingId" value={bookingId} /><input type="hidden" name="kind" value={k} />
                    <div className="row-2">
                      <label className="field">Photos d'une pièce<input type="file" name="photos" accept="image/*" multiple capture="environment" /></label>
                      <label className="field">Pièce
                        <select name="room" defaultValue="salon">{Object.entries(ROOMS).map(([v, l]) => <option key={v} value={v}>{l.fr}</option>)}</select></label>
                    </div>
                    <label className="field">Remarque sur ces photos<input name="note" maxLength={120} placeholder="Ex. rayure sur la table basse" /></label>
                    <label className="field">Notes générales<textarea name="notes" defaultValue={i?.notes ?? ""} maxLength={2000} style={{ minHeight: 60 }} /></label>
                    <div className="row-2">
                      <label className="field">Compteurs<input name="meters" defaultValue={i?.meters ?? ""} placeholder="Électricité 12 345 · Eau 678" /></label>
                      <label className="field">Clés remises<input name="keys_count" inputMode="numeric" defaultValue={i?.keys_count ?? ""} /></label>
                    </div>
                    <div className="btn-row">
                      <Submit className="btn btn-ghost">Enregistrer</Submit>
                      <Submit className="btn btn-primary" name="send" value="1">Enregistrer et envoyer au client</Submit>
                    </div>
                  </ActionForm>
                )}
              </details>
            );
          })}
        </div>
      )}
    </>
  );
}
