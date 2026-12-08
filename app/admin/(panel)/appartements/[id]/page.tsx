import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePerm, can } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { getBlockedRanges, horizon } from "@/lib/data";
import { todayISO, formatDate } from "@/lib/dates";
import { fcfa } from "@/lib/format";
import ApartmentForm from "@/components/ApartmentForm";
import ActionForm, { Submit, ConfirmButton } from "@/components/ActionForm";
import Calendar from "@/components/Calendar";
import StatusBadge from "@/components/StatusBadge";
import { uploadPhotosAction, photoAction } from "../../../actions";
import { archiveApartmentAction, deleteBlockAction } from "../../../actions-gestion";
import { BLOCK_REASON } from "@/lib/availability";
import IcalCard from "@/components/IcalCard";

export default async function EditApartment({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nouveau?: string }> }) {
  const u = await requirePerm("apartments.view");
  const id = Number((await params).id);
  const a = await one(`SELECT * FROM apartments WHERE id = $1`, [id]);
  if (!a) notFound();
  const sp = await searchParams;
  const [buildings, photos, amenities, blocked, aptBlocks, bookings] = await Promise.all([
    query(`SELECT b.id, b.name, p.name AS property FROM buildings b JOIN properties p ON p.id = b.property_id ORDER BY p.name, b.name`),
    query(`SELECT * FROM apartment_photos WHERE apartment_id = $1 ORDER BY sort_order, id`, [id]),
    query<{ label: string }>(`SELECT label FROM amenities WHERE apartment_id = $1 ORDER BY id`, [id]),
    getBlockedRanges(id),
    query(`SELECT * FROM availability_blocks WHERE apartment_id = $1 AND end_date > $2 ORDER BY start_date`, [id, todayISO()]),
    query(`SELECT b.id, b.reference, b.status, b.start_date, b.end_date, b.due_now, b.proof_sent_at, c.full_name,
             (b.expires_at IS NOT NULL AND b.expires_at <= now()) AS expired
           FROM bookings b JOIN clients c ON c.id = b.client_id WHERE b.apartment_id = $1 AND b.end_date >= $2
           ORDER BY b.start_date LIMIT 20`, [id, todayISO()]),
  ]);
  const manage = can(u, "apartments.manage");

  return (
    <>
      <div className="breadcrumb"><Link href="/admin/appartements">Appartements</Link></div>
      <div className="admin-top">
        <h1>{a.code} · {a.name}</h1>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {a.archived && <span className="badge badge-bad">Archivé</span>}
          <a className="btn btn-ghost btn-sm" href={`/fiche/${a.slug}`} target="_blank">Fiche descriptive (PDF) ↗</a>
          {a.published && !a.archived && <a className="btn btn-ghost btn-sm" href={`/appartements/${a.slug}`} target="_blank">Mini-site ↗</a>}
        </div>
      </div>
      {sp.nouveau && <div className="alert alert-ok">Appartement créé. Ajoutez maintenant ses photos.</div>}

      <div className="split">
        <div>
          <div className="card pad" style={{ marginBottom: 20 }}>
            <h3>Photos ({photos.length})</h3>
            <p className="tiny">La première photo sert de couverture sur le site. Formats JPG, PNG ou WebP, 8 Mo maximum par photo.</p>
            <div className="photo-grid" style={{ marginBottom: 16 }}>
              {photos.map((p, i) => (
                <div key={p.id} className="photo-item">
                  {i === 0 && <span className="badge badge-brand cover-tag">Couverture</span>}
                  <img src={p.url} alt={p.caption ?? ""} />
                  {manage && (
                    <>
                      <form action={photoAction} style={{ padding: "6px 6px 0" }}>
                        <input type="hidden" name="photoId" value={p.id} /><input type="hidden" name="op" value="caption" />
                        <input type="text" name="caption" defaultValue={p.caption ?? ""} placeholder="Légende puis Entrée" style={{ marginTop: 0, padding: "6px 8px", fontSize: 13 }} />
                      </form>
                      <div className="bar">
                        <span style={{ display: "flex", gap: 4 }}>
                          {i > 0 && <form action={photoAction}><input type="hidden" name="photoId" value={p.id} /><input type="hidden" name="op" value="left" />
                            <button className="btn btn-ghost btn-sm" style={{ padding: "4px 8px" }} title="Avancer" aria-label="Avancer la photo">←</button></form>}
                          {i < photos.length - 1 && <form action={photoAction}><input type="hidden" name="photoId" value={p.id} /><input type="hidden" name="op" value="right" />
                            <button className="btn btn-ghost btn-sm" style={{ padding: "4px 8px" }} title="Reculer" aria-label="Reculer la photo">→</button></form>}
                          {i > 0 && <form action={photoAction}><input type="hidden" name="photoId" value={p.id} /><input type="hidden" name="op" value="cover" />
                            <button className="btn btn-ghost btn-sm" style={{ padding: "4px 8px", fontSize: 12 }} title="Mettre en couverture">★</button></form>}
                        </span>
                        <form action={photoAction}><input type="hidden" name="photoId" value={p.id} /><input type="hidden" name="op" value="delete" />
                          <ConfirmButton className="btn btn-danger btn-sm" message="Supprimer cette photo ?">✕</ConfirmButton></form>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
            {manage && (
              <ActionForm action={uploadPhotosAction} resetOnSuccess>
                <input type="hidden" name="apartmentId" value={id} />
                <input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple style={{ marginBottom: 10 }} />
                <Submit className="btn btn-sand btn-sm">Ajouter les photos</Submit>
              </ActionForm>
            )}
          </div>
          {manage ? <ApartmentForm a={a} buildings={buildings} amenities={amenities.map((x) => x.label)} /> : null}
        </div>

        <div style={{ display: "grid", gap: 20 }}>
          <div className="card pad">
            <h3>Occupation</h3>
            <Calendar blocked={blocked} today={todayISO()} maxDate={horizon()} months={1} />
          </div>
          <div className="card pad">
            <h3>Dates bloquées</h3>
            {aptBlocks.length === 0 ? <p className="muted small">Aucune. <Link href="/admin/planning">Bloquer des dates</Link></p> : aptBlocks.map((k) => (
              <div key={k.id} style={{ padding: "8px 12px", background: "#faf8f4", borderRadius: 10, marginTop: 6, display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                <div><b className="small">{formatDate(k.start_date)} → {formatDate(k.end_date)}</b><div className="tiny">{BLOCK_REASON[k.reason]}{k.note ? ` · ${k.note}` : ""}</div></div>
                {can(u, "availability.manage") && <form action={deleteBlockAction}><input type="hidden" name="blockId" value={k.id} />
                  <ConfirmButton message="Débloquer ces dates ?">Débloquer</ConfirmButton></form>}
              </div>
            ))}
          </div>
          <IcalCard apartmentId={a.id} token={a.ical_token} canManage={can(u, "availability.manage")} />
          <div className="card pad">
            <h3>Réservations à venir</h3>
            {bookings.length === 0 ? <p className="muted small">Aucune.</p> : bookings.map((b) => (
              <div key={b.id} style={{ padding: "8px 12px", background: "#faf8f4", borderRadius: 10, marginTop: 6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <Link href={`/admin/reservations/${b.id}`}><b>{b.reference}</b></Link>
                  <StatusBadge status={b.status} expired={b.expired} proof={!!b.proof_sent_at} />
                </div>
                <div className="small">{b.full_name}</div>
                <div className="tiny">{formatDate(b.start_date)} → {formatDate(b.end_date)} · {fcfa(b.due_now)}</div>
              </div>
            ))}
          </div>
          {manage && (
            <div className="card pad">
              <h3>{a.archived ? "Appartement archivé" : "Archiver"}</h3>
              <p className="tiny">{a.archived ? "Il n'apparaît plus sur le site ni dans le planning. Son historique financier est conservé." : "Retire l'appartement du site et du planning (vente, fin de gestion…) sans effacer son historique."}</p>
              <ActionForm action={archiveApartmentAction}>
                <input type="hidden" name="id" value={a.id} />
                {a.archived && <input type="hidden" name="restore" value="1" />}
                <Submit className={a.archived ? "btn btn-ghost btn-sm" : "btn btn-danger btn-sm"}>{a.archived ? "Restaurer" : "Archiver l'appartement"}</Submit>
              </ActionForm>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
