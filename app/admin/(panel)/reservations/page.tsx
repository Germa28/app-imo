import Link from "next/link";
import { requirePerm, can } from "@/lib/auth";
import { query } from "@/lib/db";
import { fcfa, plural, STAY_LABEL } from "@/lib/format";
import { formatDate } from "@/lib/dates";
import StatusBadge from "@/components/StatusBadge";

const FILTERS: Record<string, { label: string; where: string }> = {
  traiter: { label: "À traiter", where: "b.status = 'EN_ATTENTE_PAIEMENT' AND (b.expires_at IS NULL OR b.expires_at > now())" },
  confirmees: { label: "Confirmées", where: "b.status = 'CONFIRMEE'" },
  toutes: { label: "Toutes", where: "true" },
  annulees: { label: "Annulées ou expirées", where: "(b.status IN ('ANNULEE','EXPIREE') OR (b.status = 'EN_ATTENTE_PAIEMENT' AND b.expires_at <= now()))" },
};

export default async function Reservations({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  const u = await requirePerm("bookings.view");
  const sp = await searchParams;
  const f = FILTERS[sp.f ?? ""] ? sp.f! : "traiter";
  const q = (sp.q ?? "").trim();
  const rows = await query(`
    SELECT b.*, c.full_name, c.phone, a.code, a.name AS apt,
           (b.expires_at IS NOT NULL AND b.expires_at <= now()) AS expired
    FROM bookings b JOIN clients c ON c.id = b.client_id JOIN apartments a ON a.id = b.apartment_id
    WHERE ${FILTERS[f].where}
      AND ($1 = '' OR b.reference ILIKE '%' || $1 || '%' OR c.full_name ILIKE '%' || $1 || '%' OR c.phone ILIKE '%' || $1 || '%')
    ORDER BY b.created_at DESC LIMIT 200`, [q]);

  return (
    <>
      <div className="admin-top">
        <h1>Réservations</h1>
        <form style={{ display: "flex", gap: 8 }}>
          <input type="hidden" name="f" value={f} />
          <input type="text" name="q" defaultValue={q} placeholder="Référence, nom, téléphone" style={{ marginTop: 0, width: 260 }} />
          <button className="btn btn-ghost btn-sm">Chercher</button>
          {can(u, "bookings.manage") && <Link className="btn btn-primary btn-sm" href="/admin/reservations/nouvelle">+ Nouvelle</Link>}
        </form>
      </div>
      <div className="tabs">
        {Object.entries(FILTERS).map(([k, v]) => <Link key={k} href={`/admin/reservations?f=${k}`} className={k === f ? "on" : ""}>{v.label}</Link>)}
      </div>
      <div className="card table-wrap">
        <table className="t">
          <thead><tr><th>Référence</th><th>Client</th><th>Appartement</th><th>Séjour</th><th className="num">À payer</th><th>Statut</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="muted">Aucune réservation.</td></tr>}
            {rows.map((b) => (
              <tr key={b.id} className="click">
                <td><Link href={`/admin/reservations/${b.id}`}><b>{b.reference}</b></Link><div className="tiny">{b.source}</div></td>
                <td>{b.full_name}<div className="tiny">{b.phone}</div></td>
                <td><b>{b.code}</b> <span className="muted small">{b.apt}</span></td>
                <td>{formatDate(b.start_date)} → {formatDate(b.end_date)}<div className="tiny">{STAY_LABEL[b.stay_type]} · {b.nights ? plural(b.nights, "nuit", "nuits") : plural(b.months, "mois", "mois")}</div></td>
                <td className="num">{fcfa(b.due_now)}</td>
                <td><StatusBadge status={b.status} expired={b.expired} proof={!!b.proof_sent_at} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
