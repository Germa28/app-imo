import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { one, query } from "@/lib/db";
import { getSettings } from "@/lib/data";
import { currentUser } from "@/lib/auth";
import { fcfa, plural, STAY_LABEL } from "@/lib/format";
import { formatDate, todayISO } from "@/lib/dates";
import { amountInWords, numberToFrench } from "@/lib/words";
import PrintButton from "@/components/PrintButton";
import "../../doc.css";

export const metadata: Metadata = { title: "Document", robots: { index: false } };

type Props = { params: Promise<{ reference: string; doc: string[] }> };

const num = (prefix: string, id: number, at: string) => `${prefix}-${at.slice(0, 4)}-${String(id).padStart(5, "0")}`;
const localDate = (ts: Date | string) => new Date(new Date(ts).getTime() + 3600_000).toISOString().slice(0, 10);

/**
 * Documents imprimables d'une réservation (même accès que la page de réservation : la référence).
 *  /documents/RES-XXXX/recu/<paiement>       reçu de paiement
 *  /documents/RES-XXXX/quittance/<échéance>  quittance de loyer
 *  /documents/RES-XXXX/contrat               contrat de location (séjours au mois)
 */
export default async function DocumentPage({ params }: Props) {
  const p = await params;
  const reference = decodeURIComponent(p.reference).toUpperCase();
  if (!/^(RES|DEMO)-[A-Z0-9]{1,6}$/.test(reference)) notFound();
  const [kind, idRaw] = p.doc;
  const b = await one(`
    SELECT b.*, a.name AS apt, a.code, a.type, a.surface, a.bedrooms, a.capacity, a.house_rules, a.checkin_time, a.checkout_time,
           p.name AS property, p.address, p.neighborhood, p.city,
           c.full_name, c.phone, c.email
    FROM bookings b JOIN apartments a ON a.id = b.apartment_id JOIN buildings bu ON bu.id = a.building_id
    JOIN properties p ON p.id = bu.property_id JOIN clients c ON c.id = b.client_id WHERE b.reference = $1`, [reference]);
  if (!b) notFound();
  const s = await getSettings();
  const staff = !!(await currentUser());
  const where = [b.property, b.address, b.neighborhood, b.city].filter(Boolean).join(", ");

  const Head = ({ title, number, date }: { title: string; number?: string; date: string }) => (
    <>
      <div className="doc-head">
        <div>
          <div className="doc-brand">{s.name}</div>
          <div className="doc-contact">{[s.address, s.phone, s.email].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="doc-num">{number && <b>{number}</b>}Cotonou, le {formatDate(date)}</div>
      </div>
      <h1>{title}</h1>
    </>
  );
  const Shell = ({ children }: { children: React.ReactNode }) => (
    <div className="doc-page">
      <div className="doc-toolbar">
        <Link className="btn btn-ghost" href={staff ? `/admin/reservations/${b.id}` : `/reservation/${b.reference}`}>← Retour</Link>
        <PrintButton />
      </div>
      <div className="doc">{children}</div>
    </div>
  );

  // ---------- Reçu de paiement ----------
  if (kind === "recu") {
    const pay = await one(`SELECT * FROM payments WHERE id = $1 AND booking_id = $2`, [Number(idRaw), b.id]);
    if (!pay) notFound();
    const sch = pay.schedule_id ? await one(`SELECT label, due_date FROM rent_schedules WHERE id = $1`, [pay.schedule_id]) : null;
    const date = localDate(pay.paid_at);
    const totalPaid = (await one(`SELECT COALESCE(sum(amount),0)::int AS t FROM payments WHERE booking_id = $1 AND paid_at <= $2`, [b.id, pay.paid_at]))!.t;
    return (
      <Shell>
        <Head title="Reçu de paiement" number={num("REC", pay.id, date)} date={date} />
        <p>Nous avons reçu de <b>{b.full_name}</b>{b.phone ? ` (${b.phone})` : ""} la somme de :</p>
        <div className="doc-amount"><div><b>{fcfa(pay.amount)}</b><i>{amountInWords(pay.amount)}</i></div><span className="paid">PAYÉ</span></div>
        <table><tbody>
          <tr><td>Objet</td><td>{sch ? `${sch.label} (échéance du ${formatDate(sch.due_date)})` : `Réservation ${b.reference}`}</td></tr>
          <tr><td>Logement</td><td>{b.code} · {b.apt}<br /><span className="small">{where}</span></td></tr>
          <tr><td>Séjour</td><td>{STAY_LABEL[b.stay_type]} · du {formatDate(b.start_date)} au {formatDate(b.end_date)}</td></tr>
          <tr><td>Moyen de paiement</td><td>{pay.method}{pay.reference ? ` · réf. ${pay.reference}` : ""}</td></tr>
          <tr><td>Réservation</td><td>{b.reference}</td></tr>
          <tr><td>Total déjà réglé</td><td>{fcfa(totalPaid)} sur {fcfa(b.total)}</td></tr>
        </tbody></table>
        <div className="stamp"><span>Pour {s.name}</span><span>Document établi électroniquement.</span></div>
        <div className="foot">Reçu n° {num("REC", pay.id, date)} · Réservation {b.reference}</div>
      </Shell>
    );
  }

  // ---------- Quittance de loyer ----------
  if (kind === "quittance") {
    const sch = await one(`SELECT * FROM rent_schedules WHERE id = $1 AND booking_id = $2`, [Number(idRaw), b.id]);
    if (!sch) notFound();
    if (!sch.paid) return <Shell><Head title="Quittance de loyer" date={todayISO()} /><p>Ce loyer n'est pas encore payé : la quittance sera disponible après le paiement.</p></Shell>;
    const pay = await one(`SELECT * FROM payments WHERE schedule_id = $1 ORDER BY paid_at DESC LIMIT 1`, [sch.id]);
    const date = pay ? localDate(pay.paid_at) : todayISO();
    const periodEnd = (await one(`SELECT min(due_date) AS d FROM rent_schedules WHERE booking_id = $1 AND due_date > $2`, [b.id, sch.due_date]))?.d ?? b.end_date;
    return (
      <Shell>
        <Head title="Quittance de loyer" number={num("QUI", sch.id, date)} date={date} />
        <div className="two">
          <div className="box"><small>Bailleur</small><b>{s.name}</b><br />{s.address}</div>
          <div className="box"><small>Locataire</small><b>{b.full_name}</b><br />{b.phone}</div>
        </div>
        <p style={{ marginTop: 16 }}>
          Je soussigné, représentant de <b>{s.name}</b>, bailleur du logement <b>{b.code} · {b.apt}</b> situé {where}, déclare avoir reçu de <b>{b.full_name}</b> la somme de
          <b> {fcfa(sch.amount)}</b> ({numberToFrench(sch.amount)} francs CFA) au titre du loyer de la période du <b>{formatDate(sch.due_date)}</b> au <b>{formatDate(periodEnd)}</b>, et lui en donne quittance, sous réserve de tous mes droits.
        </p>
        <table><thead><tr><th>Détail</th><th className="n">Montant</th></tr></thead><tbody>
          <tr><td>{sch.label}</td><td className="n">{fcfa(sch.amount)}</td></tr>
          <tr><td><b>Total payé</b></td><td className="n"><b>{fcfa(sch.amount)}</b></td></tr>
        </tbody></table>
        <p className="small">Payé le {formatDate(date)}{pay ? ` par ${pay.method}${pay.reference ? ` (réf. ${pay.reference})` : ""}` : ""}.</p>
        <div className="stamp"><span>Pour {s.name}</span><span className="paid">PAYÉ</span></div>
        <div className="foot">Quittance n° {num("QUI", sch.id, date)} · Contrat {b.reference}. Cette quittance annule tous les reçus qui auraient pu être donnés pour acompte sur la même période.</div>
      </Shell>
    );
  }

  // ---------- Contrat de location ----------
  if (kind === "contrat" && !idRaw) {
    if (b.status === "ANNULEE" || b.status === "EXPIREE") notFound();
    const schedules = await query(`SELECT * FROM rent_schedules WHERE booking_id = $1 ORDER BY due_date`, [b.id]);
    const monthly = b.stay_type !== "COURT";
    const rules = String(b.house_rules ?? "").split("\n").map((x: string) => x.trim()).filter(Boolean);
    const date = localDate(b.created_at);
    return (
      <Shell>
        <Head title={monthly ? "Contrat de location meublée" : "Contrat de séjour"} number={`N° ${b.reference}`} date={date} />
        <div className="two">
          <div className="box"><small>Le bailleur</small><b>{s.name}</b><br />{s.address}<br />{s.phone}</div>
          <div className="box"><small>Le locataire</small><b>{b.full_name}</b><br />{b.phone}{b.email ? <><br />{b.email}</> : null}</div>
        </div>

        <h2>1. Logement loué</h2>
        <p style={{ margin: 0 }}><b>{b.code} · {b.apt}</b>, {/^[A-Z]\d/.test(b.type ?? "") ? b.type : (b.type ?? "appartement").toLowerCase()} meublé{b.surface ? ` de ${b.surface} m²` : ""}, {plural(b.bedrooms, "chambre", "chambres")}, situé {where}.
          Capacité : {plural(b.capacity, "personne", "personnes")} ; le présent contrat est conclu pour {plural(b.guests, "occupant", "occupants")}.</p>

        <h2>2. Durée</h2>
        <p style={{ margin: 0 }}>Du <b>{formatDate(b.start_date)}</b> (entrée à partir de {b.checkin_time ?? "14:00"}) au <b>{formatDate(b.end_date)}</b> (sortie avant {b.checkout_time ?? "11:00"}),
          soit {b.nights ? plural(b.nights, "nuit", "nuits") : plural(b.months, "mois", "mois")}. {monthly ? "Il peut être renouvelé par accord écrit des deux parties." : ""}</p>

        <h2>3. Prix et paiement</h2>
        <table><tbody>
          {monthly ? <>
            <tr><td>Loyer mensuel, charges comprises sauf mention contraire</td><td className="n">{fcfa(b.unit_price)}</td></tr>
            {b.deposit > 0 && <tr><td>Dépôt de garantie (caution), remboursable</td><td className="n">{fcfa(b.deposit)}</td></tr>}
            <tr><td>Payé à la signature (avance{b.deposit > 0 ? " + caution" : ""})</td><td className="n">{fcfa(b.due_now)}</td></tr>
          </> : <>
            <tr><td>{fcfa(b.unit_price)} × {plural(b.nights, "nuit", "nuits")}</td><td className="n">{fcfa(b.subtotal)}</td></tr>
            {b.cleaning_fee > 0 && <tr><td>Frais de ménage</td><td className="n">{fcfa(b.cleaning_fee)}</td></tr>}
          </>}
          {b.discount > 0 && <tr><td>Remise</td><td className="n">− {fcfa(b.discount)}</td></tr>}
          <tr><td><b>Total du contrat</b></td><td className="n"><b>{fcfa(b.total)}</b></td></tr>
        </tbody></table>
        {monthly && schedules.length > 0 && (
          <>
            <p className="small" style={{ marginBottom: 4 }}>Échéancier des loyers (payables au plus tard à la date indiquée) :</p>
            <table><thead><tr><th>Échéance</th><th>Période</th><th className="n">Montant</th></tr></thead><tbody>
              {schedules.map((x: any) => <tr key={x.id}><td>{formatDate(x.due_date)}</td><td>{x.label}</td><td className="n">{fcfa(x.amount)}{x.paid ? " · payé" : ""}</td></tr>)}
            </tbody></table>
          </>
        )}

        <h2>4. Engagements</h2>
        <ol className="clauses">
          <li>Le logement est loué meublé, à usage d'habitation uniquement. La sous-location et la cession du contrat sont interdites sans accord écrit du bailleur.</li>
          <li>Un état des lieux et un inventaire sont faits à l'entrée et à la sortie. Le locataire signale tout problème dans les 48 heures suivant son arrivée.</li>
          <li>Le locataire utilise le logement « en bon père de famille », respecte la tranquillité du voisinage et le règlement intérieur ci-dessous.</li>
          {monthly && <li>Les loyers sont payés à chaque échéance. Après un rappel resté sans effet pendant 15 jours, le bailleur peut mettre fin au contrat.</li>}
          {monthly && <li>Chaque partie peut mettre fin au contrat avant son terme avec un préavis d'un (1) mois, notifié par écrit (message ou e-mail accepté). Les loyers déjà échus restent dus.</li>}
          {b.deposit > 0 && <li>La caution est rendue dans les 30 jours suivant la sortie, déduction faite des sommes dues et des dégradations constatées à l'état des lieux de sortie.</li>}
          <li>Les dégradations causées par le locataire ou ses invités sont à sa charge. Les réparations dues à l'usure normale sont à la charge du bailleur.</li>
          <li>Le bailleur peut accéder au logement pour une intervention urgente ; sinon après accord du locataire.</li>
        </ol>
        {rules.length > 0 && <>
          <h2>5. Règlement intérieur</h2>
          <ul className="clauses" style={{ paddingLeft: 18, margin: 0 }}>{rules.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul>
        </>}

        <div className="sign">
          <div>Le bailleur<br />« Lu et approuvé », date et signature</div>
          <div>Le locataire<br />« Lu et approuvé », date et signature</div>
        </div>
        <div className="foot">Contrat {b.reference} · fait en deux exemplaires · {s.name}</div>
      </Shell>
    );
  }
  notFound();
}
