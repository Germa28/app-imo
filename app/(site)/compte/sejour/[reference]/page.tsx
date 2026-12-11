// « Mon séjour » : tout le séjour dans la poche du client, avant, pendant et après.
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import {
  Wifi, MapPin, Phone, MessageCircle, Wrench, Sparkles, CalendarPlus, KeyRound, ShieldCheck, Clock, FileText, CreditCard,
  CheckCircle2, ArrowLeft, Camera, Receipt, AlertTriangle, ClipboardCheck,
} from "lucide-react";
import { query, one } from "@/lib/db";
import { currentClient } from "@/lib/client-auth";
import { getSettings } from "@/lib/data";
import { fcfa, plural } from "@/lib/format";
import { addDays, todayISO, diffDays, formatDate } from "@/lib/dates";
import { onlinePaymentReady, settleChargeReturn } from "@/lib/gateway";
import { roomLabel } from "@/lib/media";
import { UNIT_LABEL, type Service } from "@/lib/services";
import ActionForm, { Submit } from "@/components/ActionForm";
import ServiceIcon from "@/components/ServiceIcon";
import CopyChip from "@/components/sejour/CopyChip";
import DocumentLinks from "@/components/DocumentLinks";
import {
  checkinAction, requestServiceAction, quoteExtensionAction, reportIssueAction, payChargeOnlineAction,
  declareChargeAction, cancelChargeAction, signInspectionAction,
} from "../actions";

export const metadata = { title: "Mon séjour", robots: { index: false } };

const ID_TYPES: Record<string, string> = { CNI: "Carte d'identité", PASSEPORT: "Passeport", PERMIS: "Permis de conduire", AUTRE: "Autre pièce" };
const CH_STATUS: Record<string, [string, string]> = {
  A_PAYER: ["À payer", "badge-warn"], DECLAREE: ["Paiement en vérification", "badge-brand"], PAYEE: ["Payé", "badge-ok"], ANNULEE: ["Annulé", "badge-neutral"],
};

export default async function StayPage({ params, searchParams }: { params: Promise<{ reference: string }>; searchParams: Promise<{ retour?: string; erreur?: string }> }) {
  const { reference } = await params;
  const sp = await searchParams;
  const me = await currentClient();
  if (!me) redirect(`/compte/connexion?next=/compte/sejour/${encodeURIComponent(reference)}`);
  if (sp.retour && /^\d+$/.test(sp.retour)) await settleChargeReturn(Number(sp.retour));

  const b = await one(`
    SELECT b.*, a.name AS apt, a.slug, a.wifi_name, a.wifi_password, a.access_instructions, a.arrival_guide, a.checkin_time, a.checkout_time,
           a.useful_numbers, a.video_poster, p.name AS property, p.address, p.neighborhood, p.city, p.latitude AS lat, p.longitude AS lng
    FROM bookings b JOIN apartments a ON a.id = b.apartment_id JOIN buildings bu ON bu.id = a.building_id JOIN properties p ON p.id = bu.property_id
    WHERE b.reference = $1 AND b.client_id = $2`, [reference.toUpperCase(), me.id]);
  if (!b) notFound();
  if (b.status === "EN_ATTENTE_PAIEMENT") redirect(`/reservation/${b.reference}`);

  const [s, photos, checkin, charges, services, methods, issues, inspections, online, svcBooked] = await Promise.all([
    getSettings(),
    query(`SELECT url, room FROM apartment_photos WHERE apartment_id = $1 ORDER BY sort_order, id LIMIT 6`, [b.apartment_id]),
    one(`SELECT * FROM booking_checkins WHERE booking_id = $1`, [b.id]),
    query(`SELECT * FROM charges WHERE booking_id = $1 AND status <> 'ANNULEE' ORDER BY (status = 'PAYEE'), due_date NULLS LAST, id`, [b.id]),
    query<Service>(`SELECT * FROM services WHERE active AND during_stay ORDER BY sort_order, id`),
    query(`SELECT id, kind, label, account_name, number, instructions FROM payment_methods WHERE active ORDER BY sort_order, id`),
    query(`SELECT id, description, done, urgency, created_at FROM maintenance_tasks WHERE booking_id = $1 AND from_client ORDER BY created_at DESC LIMIT 5`, [b.id]),
    query(`SELECT i.*, (SELECT json_agg(json_build_object('url', p.url, 'room', p.room, 'note', p.note) ORDER BY p.id) FROM inspection_photos p WHERE p.inspection_id = i.id) AS photos
           FROM inspections i WHERE i.booking_id = $1 ORDER BY i.kind`, [b.id]),
    onlinePaymentReady(),
    query(`SELECT label, qty, total, for_date FROM booking_services WHERE booking_id = $1 ORDER BY id`, [b.id]),
  ]);

  const today = todayISO();
  const nights = diffDays(b.start_date, b.end_date);
  const before = today < b.start_date, during = today >= b.start_date && today < b.end_date, after = today >= b.end_date;
  const live = b.status === "CONFIRMEE" && !after;
  const guideOpen = b.status === "CONFIRMEE" && today >= addDays(b.start_date, -2) && !after;
  const toArrival = diffDays(today, b.start_date);
  const dayN = diffDays(b.start_date, today) + 1;
  const status = b.status === "ANNULEE" ? "Séjour annulé" : after ? "Séjour terminé" : before
    ? (toArrival === 0 ? "Arrivée aujourd'hui" : toArrival === 1 ? "Arrivée demain" : `Arrivée dans ${toArrival} jours`)
    : diffDays(today, b.end_date) === 1 ? "Départ demain" : `Jour ${dayN} sur ${nights}`;
  const cover = photos[0]?.url ?? b.video_poster ?? null;
  const wa = s.whatsapp ? `https://wa.me/${s.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(`Bonjour, c'est ${me.fullName} (${b.reference}, ${b.apt}).`)}` : null;
  const maps = b.lat && b.lng ? `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}` : b.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.address}, ${b.city}`)}` : null;
  const wifiQr = guideOpen && b.wifi_name
    ? await QRCode.toString(`WIFI:T:WPA;S:${String(b.wifi_name).replace(/([\\;,:"])/g, "\\$1")};P:${String(b.wifi_password ?? "").replace(/([\\;,:"])/g, "\\$1")};;`, { type: "svg", margin: 1, color: { dark: "#151833", light: "#ffffff" } })
    : null;
  const numbers = [...String(b.useful_numbers ?? "").split("\n"), ...String(s.emergency_numbers ?? "Police : 117\nPompiers : 118\nSAMU : 112").split("\n")]
    .map((l) => l.trim()).filter(Boolean).map((l) => { const [k, ...v] = l.split(":"); return { label: v.length ? k.trim() : "Numéro", num: (v.length ? v.join(":") : k).trim() }; });
  const due = charges.filter((c) => c.status === "A_PAYER" || c.status === "DECLAREE");
  const checkinDone = !!checkin?.contract_accepted_at;

  const Tile = ({ href, icon, label, accent }: { href: string; icon: React.ReactNode; label: string; accent?: boolean }) => (
    <a href={href} className={`stay-tile${accent ? " accent" : ""}`} {...(href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}>{icon}<span>{label}</span></a>
  );

  return (
    <div className="stay">
      <header className="stay-hero">
        {cover ? <img src={cover} alt="" /> : <span className="stay-hero-ph" aria-hidden />}
        <div className="stay-hero-in">
          <Link href="/compte" className="stay-back"><ArrowLeft aria-hidden /> Mon espace</Link>
          <span className="stay-status">{status}</span>
          <h1>{b.apt}</h1>
          <p>{formatDate(b.start_date, true)} → {formatDate(b.end_date, true)} · {b.nights ? plural(b.nights, "nuit", "nuits") : plural(b.months, "mois", "mois")} · {b.property}{b.neighborhood ? `, ${b.neighborhood}` : ""}</p>
        </div>
      </header>

      <div className="container stay-body">
        {sp.erreur && <div className="alert alert-bad">Le paiement en ligne n'a pas pu démarrer. Réessayez ou payez par Mobile Money.</div>}
        {due.length > 0 && <a href="#a-payer" className="stay-due"><CreditCard aria-hidden /> {due.length === 1 ? `${due[0].label} : ${fcfa(due[0].amount)} à payer` : `${due.length} paiements en attente`}</a>}

        {live && (
          <nav className="stay-tiles" aria-label="Accès rapides">
            {guideOpen && b.wifi_name && <Tile href="#wifi" icon={<Wifi aria-hidden />} label="Wi-Fi" accent />}
            {maps && <Tile href={maps} icon={<MapPin aria-hidden />} label="Itinéraire" />}
            {wa && <Tile href={wa} icon={<MessageCircle aria-hidden />} label="Nous écrire" />}
            {before && <Tile href="#checkin" icon={<ShieldCheck aria-hidden />} label={checkinDone ? "Check-in fait" : "Check-in"} accent={!checkinDone} />}
            <Tile href="#probleme" icon={<Wrench aria-hidden />} label="Signaler" />
            {services.length > 0 && <Tile href="#services" icon={<Sparkles aria-hidden />} label="Services" />}
            <Tile href="#prolonger" icon={<CalendarPlus aria-hidden />} label="Prolonger" />
            <Tile href="#numeros" icon={<Phone aria-hidden />} label="Numéros" />
          </nav>
        )}

        <div className="stay-grid">
          <div className="stay-col">
            {live && before && (
              <section className="stay-sec" id="checkin">
                <div className="stay-sec-head"><ShieldCheck aria-hidden /><div><h2>Check-in en ligne</h2><p>2 minutes maintenant, aucune paperasse à l'arrivée.</p></div>
                  {checkinDone && <span className="badge badge-ok">Fait</span>}</div>
                {checkinDone ? (
                  <ul className="done-list">
                    <li><CheckCircle2 aria-hidden /> Arrivée prévue vers {checkin.arrival_time}</li>
                    <li><CheckCircle2 aria-hidden /> {ID_TYPES[checkin.id_type] ?? "Pièce d'identité"} reçue</li>
                    <li><CheckCircle2 aria-hidden /> Contrat signé par {checkin.signature_name}</li>
                  </ul>
                ) : (
                  <ActionForm action={checkinAction} className="checkin-form">
                    <input type="hidden" name="reference" value={b.reference} />
                    <ol className="steps">
                      <li>
                        <b>Votre heure d'arrivée</b>
                        <label className="field">Vers quelle heure arrivez-vous ? <span className="hint" style={{ display: "inline" }}>L'appartement est prêt dès {b.checkin_time ?? "14:00"}.</span>
                          <input type="time" name="arrival_time" required defaultValue={b.checkin_time ?? "14:00"} /></label>
                      </li>
                      <li>
                        <b>Votre pièce d'identité</b>
                        <div className="row-2">
                          <label className="field">Type de pièce
                            <select name="id_type" defaultValue="CNI">{Object.entries(ID_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                          <label className="field">Photo de la pièce<input type="file" name="id_doc" accept="image/*,application/pdf" capture="environment" required /></label>
                        </div>
                        <label className="field">Autres voyageurs <span className="hint" style={{ display: "inline" }}>facultatif</span>
                          <input name="guests_names" maxLength={400} placeholder="Prénoms et noms, séparés par des virgules" /></label>
                        <p className="tiny"><ShieldCheck className="ico-xs" aria-hidden /> Votre pièce n'est visible que par l'équipe, jamais publiée.</p>
                      </li>
                      <li>
                        <b>Le contrat</b>
                        <p className="small"><a href={`/documents/${b.reference}/contrat`} target="_blank"><FileText className="ico-sm" aria-hidden /> Lire le contrat de {b.stay_type === "COURT" ? "séjour" : "location"}</a></p>
                        <label className="check-line"><input type="checkbox" name="accept" required /> J'ai lu et j'accepte le contrat et le règlement de l'appartement.</label>
                        <label className="field">Signature : écrivez votre nom complet<input name="signature" required maxLength={120} defaultValue={me.fullName} autoComplete="name" /></label>
                      </li>
                    </ol>
                    <Submit className="btn btn-primary btn-block">Terminer mon check-in</Submit>
                  </ActionForm>
                )}
              </section>
            )}

            {guideOpen && (
              <section className="stay-sec" id="guide">
                <div className="stay-sec-head"><KeyRound aria-hidden /><div><h2>Guide d'arrivée</h2><p>Tout pour entrer chez vous sans attendre.</p></div></div>
                <div className="guide-grid">
                  <div><small>Adresse</small><b>{b.property}{b.address ? `, ${b.address}` : ""}</b><span>{[b.neighborhood, b.city].filter(Boolean).join(", ")}</span></div>
                  <div><small>Arrivée · Départ</small><b>dès {b.checkin_time ?? "14:00"} · avant {b.checkout_time ?? "11:00"}</b></div>
                </div>
                {b.access_instructions && <p className="guide-text"><b>Accès et clés.</b> {b.access_instructions}</p>}
                {b.arrival_guide && <ul className="guide-list">{String(b.arrival_guide).split("\n").filter((x: string) => x.trim()).map((x: string, k: number) => <li key={k}>{x}</li>)}</ul>}
                {maps && <a className="btn btn-primary" href={maps} target="_blank" rel="noopener"><MapPin className="ico-sm" aria-hidden />Ouvrir l'itinéraire</a>}
              </section>
            )}

            {due.length > 0 || charges.some((c) => c.status === "PAYEE") ? (
              <section className="stay-sec" id="a-payer">
                <div className="stay-sec-head"><CreditCard aria-hidden /><div><h2>Paiements</h2><p>Services, prolongation et loyers.</p></div></div>
                <div className="charges">
                  {charges.map((c) => (
                    <div key={c.id} className={`charge ${c.status.toLowerCase()}`}>
                      <div className="charge-top">
                        <span className="charge-tx"><b>{c.label}</b>{c.due_date && c.kind === "LOYER" && <small>Échéance du {formatDate(c.due_date)}</small>}</span>
                        <span className="charge-amt">{fcfa(c.amount)}</span>
                      </div>
                      <span className={`badge ${CH_STATUS[c.status][1]}`}>{CH_STATUS[c.status][0]}</span>
                      {c.status === "A_PAYER" && (
                        <div className="charge-pay">
                          {online && (
                            <form action={payChargeOnlineAction}>
                              <input type="hidden" name="chargeId" value={c.id} /><input type="hidden" name="reference" value={b.reference} />
                              <button className="btn btn-primary"><CreditCard className="ico-sm" aria-hidden />Payer en ligne · Mobile Money ou carte</button>
                            </form>
                          )}
                          <details className="pay-manual" open={!online}>
                            <summary>{online ? "Ou payer par transfert et nous envoyer la référence" : "Payer par Mobile Money ou virement"}</summary>
                            <ul className="pay-methods">
                              {methods.map((m) => <li key={m.id}><b>{m.label}</b>{m.number && <> · <span className="mono">{m.number}</span></>}{m.account_name && <> · {m.account_name}</>}</li>)}
                            </ul>
                            <p className="tiny">Motif à indiquer : <b>{b.reference}</b></p>
                            <ActionForm action={declareChargeAction}>
                              <input type="hidden" name="reference" value={b.reference} /><input type="hidden" name="chargeId" value={c.id} />
                              <div className="row-2">
                                <label className="field">Moyen utilisé<select name="methodId" required defaultValue="">
                                  <option value="" disabled>Choisir…</option>{methods.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
                                <label className="field">ID de la transaction<input name="proof" maxLength={80} placeholder="Reçu par SMS" /></label>
                              </div>
                              <Submit className="btn btn-ghost">J'ai payé</Submit>
                            </ActionForm>
                          </details>
                          {c.kind !== "LOYER" && (
                            <form action={cancelChargeAction}><input type="hidden" name="chargeId" value={c.id} /><input type="hidden" name="reference" value={b.reference} />
                              <button className="btn-link small">Annuler cette demande</button></form>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {live && services.length > 0 && (
              <section className="stay-sec" id="services">
                <div className="stay-sec-head"><Sparkles aria-hidden /><div><h2>Services pendant le séjour</h2><p>Demandez, payez, c'est organisé.</p></div></div>
                <div className="svc-cards">
                  {services.map((sv: Service & { is_cleaning?: boolean }) => (
                    <details key={sv.id} className="svc-card">
                      <summary>
                        <span className="svc-ico"><ServiceIcon name={sv.icon} /></span>
                        <span className="svc-tx"><b>{sv.name}</b><small>{sv.description}</small></span>
                        <span className="svc-price">{fcfa(sv.price)}<small>{sv.unit === "SEJOUR" ? "" : UNIT_LABEL[sv.unit].fr}</small></span>
                      </summary>
                      <ActionForm action={requestServiceAction} className="svc-form">
                        <input type="hidden" name="reference" value={b.reference} /><input type="hidden" name="serviceId" value={sv.id} />
                        <div className="row-2">
                          {sv.is_cleaning && <label className="field">Jour souhaité<input type="date" name="date" required min={today > b.start_date ? today : b.start_date} max={addDays(b.end_date, -1)} /></label>}
                          {sv.unit === "UNITE" && sv.max_qty > 1 && !sv.is_cleaning && <label className="field">Quantité<input type="number" name="qty" min={1} max={sv.max_qty} defaultValue={1} /></label>}
                        </div>
                        <Submit className="btn btn-primary">Demander</Submit>
                      </ActionForm>
                    </details>
                  ))}
                </div>
                {svcBooked.length > 0 && <p className="tiny" style={{ marginTop: 12 }}>Déjà prévu : {svcBooked.map((x) => `${x.label}${x.qty > 1 ? ` × ${x.qty}` : ""}${x.for_date ? ` (${formatDate(x.for_date)})` : ""}`).join(" · ")}</p>}
              </section>
            )}

            {live && (
              <section className="stay-sec" id="prolonger">
                <div className="stay-sec-head"><CalendarPlus aria-hidden /><div><h2>Prolonger le séjour</h2><p>Si l'appartement est libre, c'est confirmé dès le paiement.</p></div></div>
                <ActionForm action={quoteExtensionAction}>
                  <input type="hidden" name="reference" value={b.reference} />
                  <label className="field">Nouvelle date de départ<input type="date" name="new_end" required min={addDays(b.end_date, 1)} max={addDays(b.end_date, 60)} defaultValue={addDays(b.end_date, 1)} /></label>
                  <div className="btn-row">
                    <Submit className="btn btn-ghost" name="confirm" value="0">Voir le prix</Submit>
                    <Submit className="btn btn-primary" name="confirm" value="1">Demander la prolongation</Submit>
                  </div>
                </ActionForm>
              </section>
            )}

            {inspections.length > 0 && (
              <section className="stay-sec" id="etat-des-lieux">
                <div className="stay-sec-head"><ClipboardCheck aria-hidden /><div><h2>États des lieux</h2><p>Photos prises avec vous à l'entrée et à la sortie.</p></div></div>
                {inspections.map((i) => (
                  <div key={i.id} className="insp">
                    <div className="insp-head"><b>{i.kind === "ENTREE" ? "Entrée" : "Sortie"} · {new Date(i.done_at).toLocaleDateString("fr-FR", { timeZone: "Africa/Porto-Novo" })}</b>
                      {i.client_signed_at ? <span className="badge badge-ok">Validé par vous</span> : <span className="badge badge-warn">À valider</span>}</div>
                    {i.notes && <p className="small">{i.notes}</p>}
                    {(i.meters || i.keys_count) && <p className="tiny">{i.meters ? `Compteurs : ${i.meters}` : ""}{i.meters && i.keys_count ? " · " : ""}{i.keys_count ? `${i.keys_count} clé(s) remise(s)` : ""}</p>}
                    {Array.isArray(i.photos) && <div className="insp-photos">{i.photos.map((p: any, k: number) => (
                      <a key={k} href={p.url} target="_blank"><img src={p.url} alt={p.note ?? ""} loading="lazy" /><span>{roomLabel(p.room) ?? ""}{p.note ? ` · ${p.note}` : ""}</span></a>))}</div>}
                    {!i.client_signed_at && (
                      <ActionForm action={signInspectionAction}>
                        <input type="hidden" name="reference" value={b.reference} /><input type="hidden" name="inspectionId" value={i.id} />
                        <label className="field">Une remarque ? <span className="hint" style={{ display: "inline" }}>facultatif</span><textarea name="comment" maxLength={1000} style={{ minHeight: 60 }} /></label>
                        <label className="field">Votre nom complet pour valider<input name="signature" required maxLength={120} defaultValue={me.fullName} /></label>
                        <Submit>Je valide cet état des lieux</Submit>
                      </ActionForm>
                    )}
                  </div>
                ))}
              </section>
            )}
          </div>

          <aside className="stay-col">
            {wifiQr && (
              <section className="stay-sec wifi-card" id="wifi">
                <div className="stay-sec-head"><Wifi aria-hidden /><div><h2>Wi-Fi</h2><p>Scannez avec l'appareil photo, ou copiez.</p></div></div>
                <div className="wifi-qr" dangerouslySetInnerHTML={{ __html: wifiQr }} />
                <CopyChip label="Réseau" value={b.wifi_name} />
                {b.wifi_password && <CopyChip label="Mot de passe" value={b.wifi_password} />}
              </section>
            )}
            {!guideOpen && live && (
              <section className="stay-sec soon">
                <div className="stay-sec-head"><Clock aria-hidden /><div><h2>Bientôt ici</h2><p>Le {formatDate(addDays(b.start_date, -2))}, l'adresse exacte, les clés et le Wi-Fi apparaîtront sur cette page.</p></div></div>
              </section>
            )}

            {live && (
              <section className="stay-sec" id="probleme">
                <div className="stay-sec-head"><Wrench aria-hidden /><div><h2>Un souci ?</h2><p>Clim, eau, courant… prenez une photo, on s'en occupe.</p></div></div>
                <ActionForm action={reportIssueAction} resetOnSuccess>
                  <input type="hidden" name="reference" value={b.reference} />
                  <label className="field">Que se passe-t-il ?<textarea name="description" required maxLength={1000} placeholder="La climatisation de la chambre ne refroidit plus." style={{ minHeight: 80 }} /></label>
                  <label className="field"><span><Camera className="ico-xs" aria-hidden /> Photo <span className="hint" style={{ display: "inline" }}>facultatif</span></span><input type="file" name="photo" accept="image/*" capture="environment" /></label>
                  <label className="check-line"><input type="checkbox" name="urgent" /> <AlertTriangle className="ico-xs" aria-hidden /> C'est urgent (fuite, coupure totale, sécurité)</label>
                  <Submit className="btn btn-primary btn-block">Envoyer le signalement</Submit>
                </ActionForm>
                {issues.length > 0 && <ul className="issue-list">{issues.map((x) => (
                  <li key={x.id}><span className={`dot ${x.done ? "ok" : "wait"}`} aria-hidden />{String(x.description).slice(0, 90)}<small>{x.done ? "Réglé" : "En cours"}</small></li>))}</ul>}
              </section>
            )}

            <section className="stay-sec" id="numeros">
              <div className="stay-sec-head"><Phone aria-hidden /><div><h2>Numéros utiles</h2></div></div>
              <ul className="num-list">
                {s.phone && <li><span>{s.name}</span><a href={`tel:${s.phone.replace(/\s/g, "")}`}>{s.phone}</a></li>}
                {numbers.map((n, k) => <li key={k}><span>{n.label}</span><a href={`tel:${n.num.replace(/[^\d+]/g, "")}`}>{n.num}</a></li>)}
              </ul>
              {wa && <a className="btn btn-wa btn-block" href={wa} target="_blank" rel="noopener"><MessageCircle className="ico-sm" aria-hidden />WhatsApp</a>}
            </section>

            <section className="stay-sec">
              <div className="stay-sec-head"><Receipt aria-hidden /><div><h2>Documents</h2></div></div>
              <DocumentLinks bookingId={b.id} reference={b.reference} status={b.status} stayType={b.stay_type} />
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
