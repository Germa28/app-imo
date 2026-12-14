import Link from "next/link";
import { Wallet, Receipt, TrendingUp, TrendingDown, BedDouble } from "lucide-react";
import { requirePerm, can } from "@/lib/auth";
import { query } from "@/lib/db";
import { performance } from "@/lib/finance";
import { fcfa } from "@/lib/format";
import { addMonths, formatDate, todayISO } from "@/lib/dates";
import StatusBadge from "@/components/StatusBadge";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const pct = (x: number) => `${Math.round(x * 100)} %`;
const MOIS_C = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
/** Petit calendrier détaché : le jour en grand, le mois dessous. */
function DateTile({ d }: { d: string }) {
  const [, mm, dd] = String(d).slice(0, 10).split("-").map(Number);
  return <span className="date-tile"><b>{dd}</b><small>{MOIS_C[mm - 1]}</small></span>;
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ refus?: string; mois?: string }> }) {
  const u = await requirePerm();
  const sp = await searchParams;
  const today = todayISO();
  const month = /^\d{4}-\d{2}$/.test(sp.mois ?? "") ? sp.mois! : today.slice(0, 7);
  const from = `${month}-01`, to = addMonths(from, 1);
  const [y, m] = month.split("-").map(Number);

  const showFinance = can(u, "finance.view");
  const perf = showFinance ? await performance(from, to) : null;

  const toCheck = await query(`
    SELECT b.id, b.reference, b.status, b.due_now, b.start_date, b.proof_sent_at, b.proof_reference, c.full_name, a.name AS apt,
           (b.expires_at IS NOT NULL AND b.expires_at <= now()) AS expired
    FROM bookings b JOIN clients c ON c.id = b.client_id JOIN apartments a ON a.id = b.apartment_id
    WHERE b.status = 'EN_ATTENTE_PAIEMENT' AND (b.expires_at IS NULL OR b.expires_at > now() - interval '3 days')
    ORDER BY (b.proof_sent_at IS NULL), b.created_at DESC LIMIT 10`);
  const arrivals = await query(`
    SELECT b.id, b.reference, b.start_date, b.end_date, c.full_name, c.phone, a.name AS apt
    FROM bookings b JOIN clients c ON c.id = b.client_id JOIN apartments a ON a.id = b.apartment_id
    WHERE b.status = 'CONFIRMEE' AND b.start_date >= $1 AND b.start_date < $2::date + 14 ORDER BY b.start_date LIMIT 8`, [today, today]);
  const lateRent = await query(`
    SELECT s.id, s.due_date, s.amount, s.label, b.id AS bid, b.reference, c.full_name
    FROM rent_schedules s JOIN bookings b ON b.id = s.booking_id JOIN clients c ON c.id = b.client_id
    WHERE NOT s.paid AND b.status = 'CONFIRMEE' AND s.due_date <= $1::date + 7 ORDER BY s.due_date LIMIT 8`, [today]);

  const departures = await query(`
    SELECT b.id, b.reference, b.end_date, c.full_name, c.phone, a.name AS apt
    FROM bookings b JOIN clients c ON c.id = b.client_id JOIN apartments a ON a.id = b.apartment_id
    WHERE b.status = 'CONFIRMEE' AND b.end_date >= $1 AND b.end_date < $2::date + 14 ORDER BY b.end_date LIMIT 8`, [today, today]);
  // alertes : uniquement des comptes réels, chacune renvoie vers l'écran où on la traite
  const [al] = await query<{ proofs: number; holds: number; issues: number; urgent: number; today_in: number; today_out: number }>(`
    SELECT
      (SELECT count(*)::int FROM bookings WHERE status = 'EN_ATTENTE_PAIEMENT' AND proof_sent_at IS NOT NULL AND (expires_at IS NULL OR expires_at > now() - interval '3 days')) AS proofs,
      (SELECT count(*)::int FROM bookings WHERE status = 'EN_ATTENTE_PAIEMENT' AND proof_sent_at IS NULL AND expires_at > now() AND expires_at < now() + interval '24 hours') AS holds,
      (SELECT count(*)::int FROM maintenance_tasks WHERE NOT done) AS issues,
      (SELECT count(*)::int FROM maintenance_tasks WHERE NOT done AND urgency = 'URGENTE') AS urgent,
      (SELECT count(*)::int FROM bookings WHERE status = 'CONFIRMEE' AND start_date = $1) AS today_in,
      (SELECT count(*)::int FROM bookings WHERE status = 'CONFIRMEE' AND end_date = $1) AS today_out`, [today]);
  const alerts = [
    al.proofs > 0 && { tone: "warn", n: al.proofs, label: al.proofs > 1 ? "paiements déclarés à vérifier" : "paiement déclaré à vérifier", href: "/admin/reservations" },
    al.holds > 0 && { tone: "neutral", n: al.holds, label: al.holds > 1 ? "réservations expirent dans les 24 h" : "réservation expire dans les 24 h", href: "/admin/reservations" },
    al.urgent > 0 && { tone: "bad", n: al.urgent, label: al.urgent > 1 ? "interventions urgentes" : "intervention urgente", href: "/admin/maintenance" },
    al.issues > 0 && { tone: "neutral", n: al.issues, label: al.issues > 1 ? "interventions en cours" : "intervention en cours", href: "/admin/maintenance" },
  ].filter(Boolean) as { tone: string; n: number; label: string; href: string }[];

  const prev = addMonths(from, -1).slice(0, 7), next = to.slice(0, 7);

  return (
    <>
      {sp.refus && <div className="alert alert-warn">Vous n'avez pas accès à cette page.</div>}
      <div className="admin-top">
        <div>
          <h1>Bonjour {u.name}</h1>
          <p className="page-sub">{new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(today + "T00:00:00Z"))}</p>
        </div>
        {showFinance && (
          <div className="month-nav">
            <Link className="month-btn" aria-label="Mois précédent" href={`/admin?mois=${prev}`}>‹</Link>
            <b className="month-l">{MOIS[m - 1]} {y}</b>
            <Link className="month-btn" aria-label="Mois suivant" href={`/admin?mois=${next}`}>›</Link>
          </div>
        )}
      </div>

      <div className="dash-today" role="status">
        <span><b>{al.today_in}</b> arrivée{al.today_in > 1 ? "s" : ""} aujourd'hui</span>
        <span><b>{al.today_out}</b> départ{al.today_out > 1 ? "s" : ""} aujourd'hui</span>
        {alerts.length === 0 ? <span className="dash-calm">Aucune alerte</span> : alerts.map((x) => (
          <Link key={x.label} href={x.href} className={`dash-alert ${x.tone}`}><b>{x.n}</b> {x.label}</Link>
        ))}
      </div>

      {perf && (
        <div className="kpis">
          <div className="card kpi kpi-lead">
            <div className="kpi-top"><span>Revenus</span><i className="kpi-ico"><Wallet aria-hidden /></i></div>
            <b>{fcfa(perf.totals.revenue)}</b>
            <small>toute l'entreprise</small>
          </div>
          <div className="card kpi">
            <div className="kpi-top"><span>Dépenses</span><i className="kpi-ico"><Receipt aria-hidden /></i></div>
            <b>{fcfa(perf.totals.expenses)}</b>
            <small>dont {fcfa(perf.totals.general)} de charges générales</small>
          </div>
          <div className="card kpi">
            <div className="kpi-top"><span>Résultat</span><i className={`kpi-ico ${perf.totals.net < 0 ? "neg" : "pos"}`}>{perf.totals.net < 0 ? <TrendingDown aria-hidden /> : <TrendingUp aria-hidden />}</i></div>
            <b style={{ color: perf.totals.net < 0 ? "var(--bad)" : undefined }}>{fcfa(perf.totals.net)}</b>
            <small>revenus − dépenses</small>
          </div>
          <div className="card kpi">
            <div className="kpi-top"><span>Occupation</span><i className="kpi-ico"><BedDouble aria-hidden /></i></div>
            <b>{pct(perf.totals.occupancy)}</b>
            <span className="occ" aria-hidden>{Array.from({ length: 20 }, (_, k) => <i key={k} className={k < Math.round(perf.totals.occupancy * 20) ? "on" : ""} />)}</span>
            <small>nuits louées / nuits disponibles</small>
          </div>
        </div>
      )}

      <div className="split">
        <div style={{ display: "grid", gap: 20 }}>
          {perf && (
            <div className="card">
              <div className="pad" style={{ paddingBottom: 6, display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <h3 style={{ margin: 0 }}>Rentabilité par appartement</h3>
                <span className="tiny">Charges générales réparties : {{ AUCUNE: "non", EGALE: "à parts égales", CA: "au prorata du CA", SURFACE: "au prorata de la surface" }[perf.allocationKey]}</span>
              </div>
              <div className="table-wrap">
                <table className="t">
                  <thead><tr><th>Appartement</th><th className="num">Revenus</th><th className="num">Dépenses</th>{perf.allocationKey !== "AUCUNE" && <th className="num">Charges réparties</th>}<th className="num">Résultat</th><th className="num">Occupation</th></tr></thead>
                  <tbody>
                    {perf.rows.map((r) => (
                      <tr key={r.id}>
                        <td><Link href={`/admin/appartements/${r.id}`}><b>{r.code}</b></Link> <span className="muted">{r.name}</span></td>
                        <td className="num">{fcfa(r.revenue)}</td>
                        <td className="num">{fcfa(r.direct)}</td>
                        {perf.allocationKey !== "AUCUNE" && <td className="num">{fcfa(r.allocated)}</td>}
                        <td className="num" style={{ fontWeight: 700, color: r.net < 0 ? "var(--bad)" : undefined }}>{fcfa(r.net)}</td>
                        <td className="num">{pct(r.occupancy)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="card">
            <div className="pad" style={{ paddingBottom: 6 }}><h3 style={{ margin: 0 }}>Réservations à traiter</h3></div>
            {toCheck.length === 0 ? <p className="pad muted" style={{ paddingTop: 0 }}>Rien à traiter.</p> : (
              <div className="table-wrap"><table className="t"><tbody>
                {toCheck.map((b) => (
                  <tr key={b.id}>
                    <td><Link href={`/admin/reservations/${b.id}`}><b>{b.reference}</b></Link><div className="tiny">{b.full_name} · {b.apt}</div></td>
                    <td>{formatDate(b.start_date)}</td>
                    <td className="num">{fcfa(b.due_now)}</td>
                    <td><StatusBadge status={b.status} expired={b.expired} proof={!!b.proof_sent_at} /></td>
                  </tr>
                ))}
              </tbody></table></div>
            )}
          </div>
        </div>

        <div style={{ display: "grid", gap: 20 }}>
          <div className="card pad">
            <h3>Arrivées des 14 prochains jours</h3>
            {arrivals.length === 0 ? <p className="muted small">Aucune arrivée prévue.</p> : <div className="agenda">{arrivals.map((b) => (
              <Link key={b.id} href={`/admin/reservations/${b.id}`} className="agenda-row">
                <DateTile d={b.start_date} />
                <span className="agenda-tx"><b>{b.full_name}</b><span>{b.apt} · {b.phone}</span></span>
              </Link>
            ))}</div>}
          </div>
          <div className="card pad">
            <h3>Départs des 14 prochains jours</h3>
            {departures.length === 0 ? <p className="muted small">Aucun départ prévu.</p> : <div className="agenda">{departures.map((b) => (
              <Link key={b.id} href={`/admin/reservations/${b.id}`} className="agenda-row">
                <DateTile d={b.end_date} />
                <span className="agenda-tx"><b>{b.full_name}</b><span>{b.apt} · {b.phone}</span></span>
              </Link>
            ))}</div>}
          </div>
          <div className="card pad">
            <h3>Loyers à encaisser</h3>
            {lateRent.length === 0 ? <p className="muted small">Aucun loyer dû cette semaine.</p> : <div className="agenda">{lateRent.map((s) => (
              <Link key={s.id} href={`/admin/reservations/${s.bid}`} className={`agenda-row${s.due_date < today ? " late" : ""}`}>
                <DateTile d={s.due_date} />
                <span className="agenda-tx"><b>{s.full_name}</b><span>{s.label}{s.due_date < today ? " · en retard" : ""}</span></span>
                <b className="agenda-amt">{fcfa(s.amount)}</b>
              </Link>
            ))}</div>}
          </div>
        </div>
      </div>
    </>
  );
}
