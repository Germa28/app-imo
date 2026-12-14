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
import { addDays, todayISO, diffDays } from "@/lib/dates";
import { getI18n } from "@/lib/prefs";
import { fmtDate, type Lang } from "@/lib/i18n";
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

export async function generateMetadata() {
  const { lang } = await getI18n();
  return { title: lang === "en" ? "My stay" : "Mon séjour", robots: { index: false } };
}

// textes de la page, en français et en anglais (la langue suit le choix FR / EN du site)
const ID_TYPES: Record<Lang, Record<string, string>> = {
  fr: { CNI: "Carte d'identité", PASSEPORT: "Passeport", PERMIS: "Permis de conduire", AUTRE: "Autre pièce" },
  en: { CNI: "National ID card", PASSEPORT: "Passport", PERMIS: "Driving licence", AUTRE: "Other ID" },
};
const CH_CLASS: Record<string, string> = { A_PAYER: "badge-warn", DECLAREE: "badge-brand", PAYEE: "badge-ok", ANNULEE: "badge-neutral" };
const L = {
  fr: {
    chStatus: { A_PAYER: "À payer", DECLAREE: "Paiement en vérification", PAYEE: "Payé", ANNULEE: "Annulé" } as Record<string, string>,
    cancelled: "Séjour annulé", ended: "Séjour terminé", arrToday: "Arrivée aujourd'hui", arrTomorrow: "Arrivée demain",
    arrIn: (n: number) => `Arrivée dans ${n} jours`, depTomorrow: "Départ demain", dayOf: (d: number, n: number) => `Jour ${d} sur ${n}`,
    waHello: (name: string, ref: string, apt: string) => `Bonjour, c'est ${name} (${ref}, ${apt}).`,
    defaultNumbers: "Police : 117\nPompiers : 118\nSAMU : 112", number: "Numéro",
    back: "Mon espace", nights: (n: number) => `${n} ${n > 1 ? "nuits" : "nuit"}`, months: (n: number) => `${n} mois`,
    payErr: "Le paiement en ligne n'a pas pu démarrer. Réessayez ou réglez par transfert.",
    dueOne: (l: string, a: string) => `${l} : ${a} à payer`, dueMany: (n: number) => `${n} paiements en attente`,
    quick: "Accès rapides", route: "Itinéraire", write: "Nous écrire", checkinDone: "Check-in fait", report: "Signaler", services: "Services", extend: "Prolonger", numbers: "Numéros",
    ciTitle: "Check-in en ligne", ciSub: "2 minutes maintenant, aucune paperasse à l'arrivée.", done: "Fait",
    ciArrival: (t: string) => `Arrivée prévue vers ${t}`, ciIdGot: (x: string) => `${x} reçue`, ciIdFallback: "Pièce d'identité", ciSigned: (n: string) => `Contrat signé par ${n}`,
    ciTime: "Votre heure d'arrivée", ciTimeQ: "Vers quelle heure arrivez-vous ?", ciReady: (t: string) => `L'appartement est prêt dès ${t}.`,
    ciId: "Votre pièce d'identité", ciIdType: "Type de pièce", ciIdPhoto: "Photo de la pièce", ciOthers: "Autres voyageurs", optional: "facultatif",
    ciOthersPh: "Prénoms et noms, séparés par des virgules", ciPrivate: "Votre pièce n'est visible que par l'équipe, jamais publiée.",
    ciContract: "Le contrat", ciRead: (short: boolean) => `Lire le contrat de ${short ? "séjour" : "location"}`,
    ciAccept: "J'ai lu et j'accepte le contrat et le règlement de l'appartement.", ciSign: "Signature : écrivez votre nom complet", ciSubmit: "Terminer mon check-in",
    gTitle: "Guide d'arrivée", gSub: "Tout pour entrer chez vous sans attendre.", gAddress: "Adresse", gTimes: "Arrivée · Départ",
    gFromTo: (a: string, d: string) => `dès ${a} · avant ${d}`, gAccess: "Accès et clés.", gRoute: "Ouvrir l'itinéraire",
    pTitle: "Paiements", pSub: "Services, prolongation et loyers.", pDue: (d: string) => `Échéance du ${d}`, pOnline: "Régler en ligne",
    pOr: "Ou régler par transfert et nous envoyer la référence", pManual: "Régler par transfert ou virement", pRef: "Motif à indiquer :",
    pMethod: "Moyen utilisé", pChoose: "Choisir…", pTx: "ID de la transaction", pTxPh: "Reçu par SMS", pPaid: "J'ai payé", pCancel: "Annuler cette demande",
    sTitle: "Services pendant le séjour", sSub: "Demandez, payez, c'est organisé.", sDay: "Jour souhaité", sQty: "Quantité", sAsk: "Demander", sBooked: "Déjà prévu :",
    xTitle: "Prolonger le séjour", xSub: "Si l'appartement est libre, c'est confirmé dès le paiement.", xNew: "Nouvelle date de départ", xPrice: "Voir le prix", xAsk: "Demander la prolongation",
    iTitle: "États des lieux", iSub: "Photos prises avec vous à l'entrée et à la sortie.", iIn: "Entrée", iOut: "Sortie", iOk: "Validé par vous", iTodo: "À valider",
    iMeters: (m: string) => `Compteurs : ${m}`, iKeys: (n: number) => `${n} clé(s) remise(s)`, iRemark: "Une remarque ?", iName: "Votre nom complet pour valider", iSign: "Je valide cet état des lieux",
    wSub: "Scannez avec l'appareil photo, ou copiez.", wNet: "Réseau", wPass: "Mot de passe",
    soon: "Bientôt ici", soonSub: (d: string) => `Le ${d}, l'adresse exacte, les clés et le Wi-Fi apparaîtront sur cette page.`,
    rTitle: "Un souci ?", rSub: "Clim, eau, courant… prenez une photo, on s'en occupe.", rWhat: "Que se passe-t-il ?", rPh: "La climatisation de la chambre ne refroidit plus.",
    rPhoto: "Photo", rUrgent: "C'est urgent (fuite, coupure totale, sécurité)", rSend: "Envoyer le signalement", rDone: "Réglé", rWait: "En cours",
    nTitle: "Numéros utiles", docs: "Documents", locale: "fr-FR",
  },
  en: {
    chStatus: { A_PAYER: "To pay", DECLAREE: "Payment being checked", PAYEE: "Paid", ANNULEE: "Cancelled" } as Record<string, string>,
    cancelled: "Stay cancelled", ended: "Stay completed", arrToday: "Arriving today", arrTomorrow: "Arriving tomorrow",
    arrIn: (n: number) => `Arriving in ${n} days`, depTomorrow: "Leaving tomorrow", dayOf: (d: number, n: number) => `Day ${d} of ${n}`,
    waHello: (name: string, ref: string, apt: string) => `Hello, this is ${name} (${ref}, ${apt}).`,
    defaultNumbers: "Police: 117\nFire brigade: 118\nAmbulance (SAMU): 112", number: "Number",
    back: "My account", nights: (n: number) => `${n} ${n > 1 ? "nights" : "night"}`, months: (n: number) => `${n} ${n > 1 ? "months" : "month"}`,
    payErr: "The online payment could not start. Try again or pay by transfer.",
    dueOne: (l: string, a: string) => `${l}: ${a} to pay`, dueMany: (n: number) => `${n} payments pending`,
    quick: "Quick access", route: "Directions", write: "Message us", checkinDone: "Check-in done", report: "Report", services: "Services", extend: "Extend", numbers: "Numbers",
    ciTitle: "Online check-in", ciSub: "2 minutes now, no paperwork on arrival.", done: "Done",
    ciArrival: (t: string) => `Expected arrival around ${t}`, ciIdGot: (x: string) => `${x} received`, ciIdFallback: "ID document", ciSigned: (n: string) => `Contract signed by ${n}`,
    ciTime: "Your arrival time", ciTimeQ: "Around what time will you arrive?", ciReady: (t: string) => `The apartment is ready from ${t}.`,
    ciId: "Your ID document", ciIdType: "Document type", ciIdPhoto: "Photo of the document", ciOthers: "Other guests", optional: "optional",
    ciOthersPh: "First and last names, separated by commas", ciPrivate: "Your document is only visible to our team, never published.",
    ciContract: "The contract", ciRead: (short: boolean) => `Read the ${short ? "stay" : "rental"} contract`,
    ciAccept: "I have read and accept the contract and the apartment rules.", ciSign: "Signature: type your full name", ciSubmit: "Complete my check-in",
    gTitle: "Arrival guide", gSub: "Everything you need to get in without waiting.", gAddress: "Address", gTimes: "Check-in · Check-out",
    gFromTo: (a: string, d: string) => `from ${a} · before ${d}`, gAccess: "Access and keys.", gRoute: "Open directions",
    pTitle: "Payments", pSub: "Services, extension and rent.", pDue: (d: string) => `Due ${d}`, pOnline: "Pay online",
    pOr: "Or pay by transfer and send us the reference", pManual: "Pay by mobile money or bank transfer", pRef: "Payment reference to use:",
    pMethod: "Method used", pChoose: "Choose…", pTx: "Transaction ID", pTxPh: "Received by text message", pPaid: "I have paid", pCancel: "Cancel this request",
    sTitle: "Services during your stay", sSub: "Ask, pay, and it's arranged.", sDay: "Preferred day", sQty: "Quantity", sAsk: "Request", sBooked: "Already planned:",
    xTitle: "Extend your stay", xSub: "If the apartment is free, it is confirmed as soon as you pay.", xNew: "New departure date", xPrice: "See the price", xAsk: "Request the extension",
    iTitle: "Inspection reports", iSub: "Photos taken with you at check-in and check-out.", iIn: "Check-in", iOut: "Check-out", iOk: "Approved by you", iTodo: "To approve",
    iMeters: (m: string) => `Meters: ${m}`, iKeys: (n: number) => `${n} key(s) handed over`, iRemark: "Any comment?", iName: "Your full name to approve", iSign: "I approve this report",
    wSub: "Scan with your camera, or copy.", wNet: "Network", wPass: "Password",
    soon: "Coming soon", soonSub: (d: string) => `On ${d}, the exact address, keys and Wi-Fi will appear on this page.`,
    rTitle: "A problem?", rSub: "Air conditioning, water, power… take a photo, we'll handle it.", rWhat: "What is happening?", rPh: "The bedroom air conditioning is no longer cooling.",
    rPhoto: "Photo", rUrgent: "It's urgent (leak, total outage, safety)", rSend: "Send the report", rDone: "Fixed", rWait: "In progress",
    nTitle: "Useful numbers", docs: "Documents", locale: "en-GB",
  },
};

export default async function StayPage({ params, searchParams }: { params: Promise<{ reference: string }>; searchParams: Promise<{ retour?: string; erreur?: string }> }) {
  const { reference } = await params;
  const sp = await searchParams;
  const { lang, money } = await getI18n();
  const x = L[lang];
  const fcfa = (n: number) => money(n);
  const formatDate = (d: string, day = false) => fmtDate(d, lang, { day });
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
  const status = b.status === "ANNULEE" ? x.cancelled : after ? x.ended : before
    ? (toArrival === 0 ? x.arrToday : toArrival === 1 ? x.arrTomorrow : x.arrIn(toArrival))
    : diffDays(today, b.end_date) === 1 ? x.depTomorrow : x.dayOf(dayN, nights);
  const cover = photos[0]?.url ?? b.video_poster ?? null;
  const wa = s.whatsapp ? `https://wa.me/${s.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(x.waHello(me.fullName, b.reference, b.apt))}` : null;
  const maps = b.lat && b.lng ? `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}` : b.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.address}, ${b.city}`)}` : null;
  const wifiQr = guideOpen && b.wifi_name
    ? await QRCode.toString(`WIFI:T:WPA;S:${String(b.wifi_name).replace(/([\\;,:"])/g, "\\$1")};P:${String(b.wifi_password ?? "").replace(/([\\;,:"])/g, "\\$1")};;`, { type: "svg", margin: 1, color: { dark: "#151833", light: "#ffffff" } })
    : null;
  const numbers = [...String(b.useful_numbers ?? "").split("\n"), ...String(s.emergency_numbers ?? x.defaultNumbers).split("\n")]
    .map((l) => l.trim()).filter(Boolean).map((l) => { const [k, ...v] = l.split(":"); return { label: v.length ? k.trim() : x.number, num: (v.length ? v.join(":") : k).trim() }; });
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
          <Link href="/compte" className="stay-back"><ArrowLeft aria-hidden /> {x.back}</Link>
          <span className="stay-status">{status}</span>
          <h1>{b.apt}</h1>
          <p>{formatDate(b.start_date, true)} → {formatDate(b.end_date, true)} · {b.nights ? x.nights(b.nights) : x.months(b.months)} · {b.property}{b.neighborhood ? `, ${b.neighborhood}` : ""}</p>
        </div>
      </header>

      <div className="container stay-body">
        {sp.erreur && <div className="alert alert-bad">{x.payErr}</div>}
        {due.length > 0 && <a href="#a-payer" className="stay-due"><CreditCard aria-hidden /> {due.length === 1 ? x.dueOne(due[0].label, fcfa(due[0].amount)) : x.dueMany(due.length)}</a>}

        {live && (
          <nav className="stay-tiles" aria-label={x.quick}>
            {guideOpen && b.wifi_name && <Tile href="#wifi" icon={<Wifi aria-hidden />} label="Wi-Fi" accent />}
            {maps && <Tile href={maps} icon={<MapPin aria-hidden />} label={x.route} />}
            {wa && <Tile href={wa} icon={<MessageCircle aria-hidden />} label={x.write} />}
            {before && <Tile href="#checkin" icon={<ShieldCheck aria-hidden />} label={checkinDone ? x.checkinDone : "Check-in"} accent={!checkinDone} />}
            <Tile href="#probleme" icon={<Wrench aria-hidden />} label={x.report} />
            {services.length > 0 && <Tile href="#services" icon={<Sparkles aria-hidden />} label={x.services} />}
            <Tile href="#prolonger" icon={<CalendarPlus aria-hidden />} label={x.extend} />
            <Tile href="#numeros" icon={<Phone aria-hidden />} label={x.numbers} />
          </nav>
        )}

        <div className="stay-grid">
          <div className="stay-col">
            {live && before && (
              <section className="stay-sec" id="checkin">
                <div className="stay-sec-head"><ShieldCheck aria-hidden /><div><h2>{x.ciTitle}</h2><p>{x.ciSub}</p></div>
                  {checkinDone && <span className="badge badge-ok">{x.done}</span>}</div>
                {checkinDone ? (
                  <ul className="done-list">
                    <li><CheckCircle2 aria-hidden /> {x.ciArrival(checkin.arrival_time)}</li>
                    <li><CheckCircle2 aria-hidden /> {x.ciIdGot(ID_TYPES[lang][checkin.id_type] ?? x.ciIdFallback)}</li>
                    <li><CheckCircle2 aria-hidden /> {x.ciSigned(checkin.signature_name)}</li>
                  </ul>
                ) : (
                  <ActionForm action={checkinAction} className="checkin-form">
                    <input type="hidden" name="reference" value={b.reference} />
                    <ol className="steps">
                      <li>
                        <b>{x.ciTime}</b>
                        <label className="field">{x.ciTimeQ} <span className="hint" style={{ display: "inline" }}>{x.ciReady(b.checkin_time ?? "14:00")}</span>
                          <input type="time" name="arrival_time" required defaultValue={b.checkin_time ?? "14:00"} /></label>
                      </li>
                      <li>
                        <b>{x.ciId}</b>
                        <div className="row-2">
                          <label className="field">{x.ciIdType}
                            <select name="id_type" defaultValue="CNI">{Object.entries(ID_TYPES[lang]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                          <label className="field">{x.ciIdPhoto}<input type="file" name="id_doc" accept="image/*,application/pdf" capture="environment" required /></label>
                        </div>
                        <label className="field">{x.ciOthers} <span className="hint" style={{ display: "inline" }}>{x.optional}</span>
                          <input name="guests_names" maxLength={400} placeholder={x.ciOthersPh} /></label>
                        <p className="tiny"><ShieldCheck className="ico-xs" aria-hidden /> {x.ciPrivate}</p>
                      </li>
                      <li>
                        <b>{x.ciContract}</b>
                        <p className="small"><a href={`/documents/${b.reference}/contrat`} target="_blank"><FileText className="ico-sm" aria-hidden /> {x.ciRead(b.stay_type === "COURT")}</a></p>
                        <label className="check-line"><input type="checkbox" name="accept" required /> {x.ciAccept}</label>
                        <label className="field">{x.ciSign}<input name="signature" required maxLength={120} defaultValue={me.fullName} autoComplete="name" /></label>
                      </li>
                    </ol>
                    <Submit className="btn btn-primary btn-block">{x.ciSubmit}</Submit>
                  </ActionForm>
                )}
              </section>
            )}

            {guideOpen && (
              <section className="stay-sec" id="guide">
                <div className="stay-sec-head"><KeyRound aria-hidden /><div><h2>{x.gTitle}</h2><p>{x.gSub}</p></div></div>
                <div className="guide-grid">
                  <div><small>{x.gAddress}</small><b>{b.property}{b.address ? `, ${b.address}` : ""}</b><span>{[b.neighborhood, b.city].filter(Boolean).join(", ")}</span></div>
                  <div><small>{x.gTimes}</small><b>{x.gFromTo(b.checkin_time ?? "14:00", b.checkout_time ?? "11:00")}</b></div>
                </div>
                {b.access_instructions && <p className="guide-text"><b>{x.gAccess}</b> {b.access_instructions}</p>}
                {b.arrival_guide && <ul className="guide-list">{String(b.arrival_guide).split("\n").filter((y: string) => y.trim()).map((y: string, k: number) => <li key={k}>{y}</li>)}</ul>}
                {maps && <a className="btn btn-primary" href={maps} target="_blank" rel="noopener"><MapPin className="ico-sm" aria-hidden />{x.gRoute}</a>}
              </section>
            )}

            {due.length > 0 || charges.some((c) => c.status === "PAYEE") ? (
              <section className="stay-sec" id="a-payer">
                <div className="stay-sec-head"><CreditCard aria-hidden /><div><h2>{x.pTitle}</h2><p>{x.pSub}</p></div></div>
                <div className="charges">
                  {charges.map((c) => (
                    <div key={c.id} className={`charge ${c.status.toLowerCase()}`}>
                      <div className="charge-top">
                        <span className="charge-tx"><b>{c.label}</b>{c.due_date && c.kind === "LOYER" && <small>{x.pDue(formatDate(c.due_date))}</small>}</span>
                        <span className="charge-amt">{fcfa(c.amount)}</span>
                      </div>
                      <span className={`badge ${CH_CLASS[c.status]}`}>{x.chStatus[c.status]}</span>
                      {c.status === "A_PAYER" && (
                        <div className="charge-pay">
                          {online && (
                            <form action={payChargeOnlineAction}>
                              <input type="hidden" name="chargeId" value={c.id} /><input type="hidden" name="reference" value={b.reference} />
                              <button className="btn btn-primary"><CreditCard className="ico-sm" aria-hidden />{x.pOnline}</button>
                            </form>
                          )}
                          <details className="pay-manual" open={!online}>
                            <summary>{online ? x.pOr : x.pManual}</summary>
                            <ul className="pay-methods">
                              {methods.map((m) => <li key={m.id}><b>{m.label}</b>{m.number && <> · <span className="mono">{m.number}</span></>}{m.account_name && <> · {m.account_name}</>}</li>)}
                            </ul>
                            <p className="tiny">{x.pRef} <b>{b.reference}</b></p>
                            <ActionForm action={declareChargeAction}>
                              <input type="hidden" name="reference" value={b.reference} /><input type="hidden" name="chargeId" value={c.id} />
                              <div className="row-2">
                                <label className="field">{x.pMethod}<select name="methodId" required defaultValue="">
                                  <option value="" disabled>{x.pChoose}</option>{methods.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
                                <label className="field">{x.pTx}<input name="proof" maxLength={80} placeholder={x.pTxPh} /></label>
                              </div>
                              <Submit className="btn btn-ghost">{x.pPaid}</Submit>
                            </ActionForm>
                          </details>
                          {c.kind !== "LOYER" && (
                            <form action={cancelChargeAction}><input type="hidden" name="chargeId" value={c.id} /><input type="hidden" name="reference" value={b.reference} />
                              <button className="btn-link small">{x.pCancel}</button></form>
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
                <div className="stay-sec-head"><Sparkles aria-hidden /><div><h2>{x.sTitle}</h2><p>{x.sSub}</p></div></div>
                <div className="svc-cards">
                  {services.map((sv: Service & { is_cleaning?: boolean }) => (
                    <details key={sv.id} className="svc-card">
                      <summary>
                        <span className="svc-ico"><ServiceIcon name={sv.icon} /></span>
                        <span className="svc-tx"><b>{lang === "en" ? sv.name_en ?? sv.name : sv.name}</b><small>{lang === "en" ? sv.description_en ?? sv.description : sv.description}</small></span>
                        <span className="svc-price">{fcfa(sv.price)}<small>{sv.unit === "SEJOUR" ? "" : UNIT_LABEL[sv.unit][lang]}</small></span>
                      </summary>
                      <ActionForm action={requestServiceAction} className="svc-form">
                        <input type="hidden" name="reference" value={b.reference} /><input type="hidden" name="serviceId" value={sv.id} />
                        <div className="row-2">
                          {sv.is_cleaning && <label className="field">{x.sDay}<input type="date" name="date" required min={today > b.start_date ? today : b.start_date} max={addDays(b.end_date, -1)} /></label>}
                          {sv.unit === "UNITE" && sv.max_qty > 1 && !sv.is_cleaning && <label className="field">{x.sQty}<input type="number" name="qty" min={1} max={sv.max_qty} defaultValue={1} /></label>}
                        </div>
                        <Submit className="btn btn-primary">{x.sAsk}</Submit>
                      </ActionForm>
                    </details>
                  ))}
                </div>
                {svcBooked.length > 0 && <p className="tiny" style={{ marginTop: 12 }}>{x.sBooked} {svcBooked.map((y) => `${y.label}${y.qty > 1 ? ` × ${y.qty}` : ""}${y.for_date ? ` (${formatDate(y.for_date)})` : ""}`).join(" · ")}</p>}
              </section>
            )}

            {live && (
              <section className="stay-sec" id="prolonger">
                <div className="stay-sec-head"><CalendarPlus aria-hidden /><div><h2>{x.xTitle}</h2><p>{x.xSub}</p></div></div>
                <ActionForm action={quoteExtensionAction}>
                  <input type="hidden" name="reference" value={b.reference} />
                  <label className="field">{x.xNew}<input type="date" name="new_end" required min={addDays(b.end_date, 1)} max={addDays(b.end_date, 60)} defaultValue={addDays(b.end_date, 1)} /></label>
                  <div className="btn-row">
                    <Submit className="btn btn-ghost" name="confirm" value="0">{x.xPrice}</Submit>
                    <Submit className="btn btn-primary" name="confirm" value="1">{x.xAsk}</Submit>
                  </div>
                </ActionForm>
              </section>
            )}

            {inspections.length > 0 && (
              <section className="stay-sec" id="etat-des-lieux">
                <div className="stay-sec-head"><ClipboardCheck aria-hidden /><div><h2>{x.iTitle}</h2><p>{x.iSub}</p></div></div>
                {inspections.map((i) => (
                  <div key={i.id} className="insp">
                    <div className="insp-head"><b>{i.kind === "ENTREE" ? x.iIn : x.iOut} · {new Date(i.done_at).toLocaleDateString(x.locale, { timeZone: "Africa/Porto-Novo" })}</b>
                      {i.client_signed_at ? <span className="badge badge-ok">{x.iOk}</span> : <span className="badge badge-warn">{x.iTodo}</span>}</div>
                    {i.notes && <p className="small">{i.notes}</p>}
                    {(i.meters || i.keys_count) && <p className="tiny">{i.meters ? x.iMeters(i.meters) : ""}{i.meters && i.keys_count ? " · " : ""}{i.keys_count ? x.iKeys(i.keys_count) : ""}</p>}
                    {Array.isArray(i.photos) && <div className="insp-photos">{i.photos.map((p: any, k: number) => (
                      <a key={k} href={p.url} target="_blank"><img src={p.url} alt={p.note ?? ""} loading="lazy" /><span>{roomLabel(p.room, lang) ?? ""}{p.note ? ` · ${p.note}` : ""}</span></a>))}</div>}
                    {!i.client_signed_at && (
                      <ActionForm action={signInspectionAction}>
                        <input type="hidden" name="reference" value={b.reference} /><input type="hidden" name="inspectionId" value={i.id} />
                        <label className="field">{x.iRemark} <span className="hint" style={{ display: "inline" }}>{x.optional}</span><textarea name="comment" maxLength={1000} style={{ minHeight: 60 }} /></label>
                        <label className="field">{x.iName}<input name="signature" required maxLength={120} defaultValue={me.fullName} /></label>
                        <Submit>{x.iSign}</Submit>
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
                <div className="stay-sec-head"><Wifi aria-hidden /><div><h2>Wi-Fi</h2><p>{x.wSub}</p></div></div>
                <div className="wifi-qr" dangerouslySetInnerHTML={{ __html: wifiQr }} />
                <CopyChip label={x.wNet} value={b.wifi_name} copied={lang === "en" ? "Copied" : "Copié"} />
                {b.wifi_password && <CopyChip label={x.wPass} value={b.wifi_password} copied={lang === "en" ? "Copied" : "Copié"} />}
              </section>
            )}
            {!guideOpen && live && (
              <section className="stay-sec soon">
                <div className="stay-sec-head"><Clock aria-hidden /><div><h2>{x.soon}</h2><p>{x.soonSub(formatDate(addDays(b.start_date, -2)))}</p></div></div>
              </section>
            )}

            {live && (
              <section className="stay-sec" id="probleme">
                <div className="stay-sec-head"><Wrench aria-hidden /><div><h2>{x.rTitle}</h2><p>{x.rSub}</p></div></div>
                <ActionForm action={reportIssueAction} resetOnSuccess>
                  <input type="hidden" name="reference" value={b.reference} />
                  <label className="field">{x.rWhat}<textarea name="description" required maxLength={1000} placeholder={x.rPh} style={{ minHeight: 80 }} /></label>
                  <label className="field"><span><Camera className="ico-xs" aria-hidden /> {x.rPhoto} <span className="hint" style={{ display: "inline" }}>{x.optional}</span></span><input type="file" name="photo" accept="image/*" capture="environment" /></label>
                  <label className="check-line"><input type="checkbox" name="urgent" /> <AlertTriangle className="ico-xs" aria-hidden /> {x.rUrgent}</label>
                  <Submit className="btn btn-primary btn-block">{x.rSend}</Submit>
                </ActionForm>
                {issues.length > 0 && <ul className="issue-list">{issues.map((y) => (
                  <li key={y.id}><span className={`dot ${y.done ? "ok" : "wait"}`} aria-hidden />{String(y.description).slice(0, 90)}<small>{y.done ? x.rDone : x.rWait}</small></li>))}</ul>}
              </section>
            )}

            <section className="stay-sec" id="numeros">
              <div className="stay-sec-head"><Phone aria-hidden /><div><h2>{x.nTitle}</h2></div></div>
              <ul className="num-list">
                {s.phone && <li><span>{s.name}</span><a href={`tel:${s.phone.replace(/\s/g, "")}`}>{s.phone}</a></li>}
                {numbers.map((n, k) => <li key={k}><span>{n.label}</span><a href={`tel:${n.num.replace(/[^\d+]/g, "")}`}>{n.num}</a></li>)}
              </ul>
              {wa && <a className="btn btn-wa btn-block" href={wa} target="_blank" rel="noopener"><MessageCircle className="ico-sm" aria-hidden />WhatsApp</a>}
            </section>

            <section className="stay-sec">
              <div className="stay-sec-head"><Receipt aria-hidden /><div><h2>{x.docs}</h2></div></div>
              <DocumentLinks bookingId={b.id} reference={b.reference} status={b.status} stayType={b.stay_type} lang={lang} />
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
