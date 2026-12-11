import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePerm, can } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { getPaymentMethods } from "@/lib/data";
import { fcfa, plural, STAY_LABEL } from "@/lib/format";
import { formatDate, todayISO } from "@/lib/dates";
import StatusBadge from "@/components/StatusBadge";
import DocumentLinks from "@/components/DocumentLinks";
import StayAdmin from "@/components/admin/StayAdmin";
import ActionForm, { Submit, ConfirmButton } from "@/components/ActionForm";
import { confirmPaymentAction, payScheduleAction, setBookingStatusAction, returnDepositAction } from "../../../actions";

export default async function BookingDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nouvelle?: string }> }) {
  const u = await requirePerm("bookings.view");
  const id = Number((await params).id);
  const b = await one(`
    SELECT b.*, c.full_name, c.phone, c.email, a.code, a.name AS apt, a.slug, pm.label AS method_label,
           (b.expires_at IS NOT NULL AND b.expires_at <= now()) AS expired,
           to_char(b.expires_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY HH24:MI') AS deadline,
           to_char(b.proof_sent_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY HH24:MI') AS proof_at,
           to_char(b.created_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY HH24:MI') AS created
    FROM bookings b JOIN clients c ON c.id = b.client_id JOIN apartments a ON a.id = b.apartment_id
    LEFT JOIN payment_methods pm ON pm.id = b.payment_method_id
    WHERE b.id = $1`, [id]);
  if (!b) notFound();
  const [payments, schedules, methods] = await Promise.all([
    query(`SELECT p.*, u.name AS by, to_char(p.paid_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY HH24:MI') AS at
           FROM payments p LEFT JOIN users u ON u.id = p.received_by WHERE p.booking_id = $1 ORDER BY p.paid_at`, [id]),
    query(`SELECT * FROM rent_schedules WHERE booking_id = $1 ORDER BY due_date`, [id]),
    getPaymentMethods(false),
  ]);
  const isNew = !!(await searchParams).nouvelle;
  const canPay = can(u, "payments.confirm");
  const canManage = can(u, "bookings.manage");
  const today = todayISO();
  const phoneDigits = String(b.phone).replace(/\D/g, "");
  const payLink = process.env.SITE_URL ? ` ${process.env.SITE_URL}/reservation/${b.reference}` : "";
  const waClient = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(b.status === "EN_ATTENTE_PAIEMENT"
    ? `Bonjour ${b.full_name}, voici votre réservation ${b.reference} et les moyens de paiement :${payLink}`
    : `Bonjour ${b.full_name}, concernant votre réservation ${b.reference} :`)}`;

  return (
    <>
      <div className="breadcrumb"><Link href="/admin/reservations">Réservations</Link></div>
      {isNew && <div className="alert alert-ok">Réservation créée. {b.status === "EN_ATTENTE_PAIEMENT" && "Envoyez au client le lien de sa page de paiement (bouton en bas à droite)."}</div>}
      <div className="admin-top">
        <h1>{b.reference}</h1>
        <StatusBadge status={b.status} expired={b.expired} proof={!!b.proof_sent_at} />
      </div>

      <div className="split">
        <div style={{ display: "grid", gap: 20 }}>
          <div className="card pad">
            <dl className="kv">
              <dt>Appartement</dt><dd><Link href={`/admin/appartements/${b.apartment_id}`}>{b.code} · {b.apt}</Link></dd>
              <dt>Type</dt><dd>{STAY_LABEL[b.stay_type]} · {b.nights ? plural(b.nights, "nuit", "nuits") : plural(b.months, "mois", "mois")}</dd>
              <dt>Arrivée</dt><dd>{formatDate(b.start_date, true)}</dd>
              <dt>Départ</dt><dd>{formatDate(b.end_date, true)}</dd>
              <dt>Personnes</dt><dd>{b.guests}</dd>
              <dt>Prix unitaire</dt><dd>{fcfa(b.unit_price)} / {b.stay_type === "COURT" ? "nuit" : "mois"}</dd>
              <dt>Séjour complet</dt><dd>{fcfa(b.subtotal)}{b.discount > 0 && <span className="tiny"> · après {fcfa(b.discount)} de remise</span>}</dd>
              {Array.isArray(b.price_detail) && b.price_detail.length > 1 && <><dt>Détail</dt><dd className="small">{b.price_detail.map((l: any) => `${l.label} : ${l.amount < 0 ? "−" : ""}${fcfa(Math.abs(l.amount))}`).join(" · ")}</dd></>}
              {b.cleaning_fee > 0 && <><dt>Ménage</dt><dd>{fcfa(b.cleaning_fee)}</dd></>}
              {b.deposit > 0 && <><dt>Caution</dt><dd>{fcfa(b.deposit)} · {{ AUCUNE: "non encaissée", DETENUE: "détenue", RESTITUEE: "restituée" }[b.deposit_status as string]}</dd></>}
              <dt style={{ color: "var(--ink)", fontWeight: 700 }}>À payer pour confirmer</dt><dd style={{ color: "var(--brand)" }}>{fcfa(b.due_now)}</dd>
              <dt>Créée le</dt><dd>{b.created} · {b.source}</dd>
            </dl>
            {b.message && <div className="alert alert-warn" style={{ marginTop: 16, marginBottom: 0 }}><b>Message du client :</b> {b.message}</div>}
          </div>

          {schedules.length > 0 && (
            <div className="card">
              <div className="pad" style={{ paddingBottom: 6 }}><h3 style={{ margin: 0 }}>Échéancier des loyers</h3></div>
              <div className="table-wrap"><table className="t"><tbody>
                {schedules.map((s) => (
                  <tr key={s.id}>
                    <td>{s.label}</td>
                    <td>{formatDate(s.due_date)}</td>
                    <td className="num">{fcfa(s.amount)}</td>
                    <td>{s.paid ? <span className="badge badge-ok">Payé</span>
                      : s.due_date < today ? <span className="badge badge-bad">En retard</span> : <span className="badge badge-neutral">À venir</span>}</td>
                    <td className="num">
                      {!s.paid && canPay && b.status === "CONFIRMEE" && (
                        <form action={payScheduleAction} style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                          <input type="hidden" name="scheduleId" value={s.id} />
                          <select name="method" style={{ marginTop: 0, width: 150, padding: "6px 8px", fontSize: 13 }}>
                            {methods.map((m) => <option key={m.id}>{m.label}</option>)}
                          </select>
                          <ConfirmButton className="btn btn-primary btn-sm" message={`Confirmer l'encaissement de ${fcfa(s.amount)} ?`}>Encaisser</ConfirmButton>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody></table></div>
            </div>
          )}

          <div className="card">
            <div className="pad" style={{ paddingBottom: 6 }}><h3 style={{ margin: 0 }}>Paiements reçus</h3></div>
            {payments.length === 0 ? <p className="pad muted" style={{ paddingTop: 0 }}>Aucun paiement enregistré.</p> : (
              <div className="table-wrap"><table className="t"><tbody>
                {payments.map((p) => (
                  <tr key={p.id}><td>{p.at}</td><td>{p.method}{p.reference ? <div className="tiny">Réf. {p.reference}</div> : null}</td>
                    <td className="tiny">par {p.by ?? "—"}</td><td className="num"><b>{fcfa(p.amount)}</b></td></tr>
                ))}
              </tbody></table></div>
            )}
          </div>
          <StayAdmin bookingId={b.id} status={b.status} canPay={canPay} canManage={canManage} />
        </div>

        <div style={{ display: "grid", gap: 20 }}>
          {(b.status === "CONFIRMEE" || b.status === "TERMINEE") && (
            <div className="card pad">
              <h3>Documents</h3>
              <DocumentLinks bookingId={b.id} reference={b.reference} status={b.status} stayType={b.stay_type} />
            </div>
          )}
          <div className="card pad">
            <h3>Client</h3>
            <div><b>{b.full_name}</b></div>
            <div><a href={`tel:${b.phone}`}>{b.phone}</a></div>
            {b.email && <div><a href={`mailto:${b.email}`}>{b.email}</a></div>}
            <a className="btn btn-wa btn-sm" style={{ marginTop: 12 }} href={waClient} target="_blank" rel="noopener">Écrire sur WhatsApp</a>
          </div>

          {(b.status === "EN_ATTENTE_PAIEMENT" || b.status === "EXPIREE") && canPay && (
            <div className="card pad" style={{ borderColor: "var(--brand)" }}>
              <h3>Valider le paiement</h3>
              {b.proof_sent_at ? (
                <div className="alert alert-ok">Le client a signalé un paiement le {b.proof_at}<br />
                  {b.method_label && <>Moyen : <b>{b.method_label}</b><br /></>}
                  ID de transaction : <b>{b.proof_reference}</b></div>
              ) : (
                <p className="small muted">{b.expired || b.status === "EXPIREE" ? "Le délai de paiement est dépassé, mais vous pouvez encore valider si le client a payé et si les dates sont toujours libres." : `Dates bloquées jusqu'au ${b.deadline}.`}</p>
              )}
              <p className="tiny">Vérifiez la réception sur votre compte avant de valider.</p>
              <ActionForm action={confirmPaymentAction}>
                <input type="hidden" name="bookingId" value={b.id} />
                <label className="field">Montant reçu (FCFA)<input type="number" name="amount" defaultValue={b.due_now} required /></label>
                <label className="field">Moyen
                  <select name="method" defaultValue={b.method_label ?? methods[0]?.label}>
                    {methods.map((m) => <option key={m.id}>{m.label}</option>)}
                  </select>
                </label>
                <label className="field">Référence de transaction<input type="text" name="reference" defaultValue={b.proof_reference ?? ""} /></label>
                <Submit className="btn btn-primary btn-block">Confirmer la réservation</Submit>
              </ActionForm>
            </div>
          )}

          {canManage && ["EN_ATTENTE_PAIEMENT", "CONFIRMEE", "EXPIREE"].includes(b.status) && (
            <div className="card pad">
              <h3>Actions</h3>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {b.status === "CONFIRMEE" && b.end_date <= today && (
                  <form action={setBookingStatusAction}><input type="hidden" name="bookingId" value={b.id} /><input type="hidden" name="status" value="TERMINEE" />
                    <ConfirmButton className="btn btn-ghost btn-sm" message="Marquer le séjour comme terminé ?">Séjour terminé</ConfirmButton></form>
                )}
                <form action={setBookingStatusAction}><input type="hidden" name="bookingId" value={b.id} /><input type="hidden" name="status" value="ANNULEE" />
                  <ConfirmButton message="Annuler cette réservation ? Les dates seront libérées.">Annuler la réservation</ConfirmButton></form>
              </div>
            </div>
          )}
          {canPay && b.deposit_status === "DETENUE" && (
            <div className="card pad">
              <h3>Caution</h3>
              <p className="small muted">{fcfa(b.deposit)} détenus. À rendre au départ, après l'état des lieux.</p>
              <form action={returnDepositAction}><input type="hidden" name="bookingId" value={b.id} />
                <ConfirmButton className="btn btn-ghost btn-sm" message="Confirmer que la caution a été rendue ?">Caution restituée</ConfirmButton></form>
            </div>
          )}
          <a className="btn btn-ghost" href={`/reservation/${b.reference}`} target="_blank">Voir la page du client ↗</a>
        </div>
      </div>
    </>
  );
}
