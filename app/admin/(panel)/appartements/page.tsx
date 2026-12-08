import Link from "next/link";
import { requirePerm, can } from "@/lib/auth";
import { query } from "@/lib/db";
import { fcfa } from "@/lib/format";
import { todayISO } from "@/lib/dates";

export default async function Apartments({ searchParams }: { searchParams: Promise<{ archives?: string }> }) {
  const u = await requirePerm("apartments.view");
  const archives = !!(await searchParams).archives;
  const today = todayISO();
  const rows = await query(`
    SELECT a.id, a.code, a.name, a.type, a.status, a.published, a.nightly_price, a.monthly_price, a.slug,
           p.name AS property, b.name AS building,
           (SELECT url FROM apartment_photos ph WHERE ph.apartment_id = a.id ORDER BY sort_order, id LIMIT 1) AS cover,
           (SELECT count(*) FROM apartment_photos ph WHERE ph.apartment_id = a.id) AS photos,
           EXISTS (SELECT 1 FROM bookings bk WHERE bk.apartment_id = a.id AND bk.status = 'CONFIRMEE' AND bk.start_date <= $1 AND bk.end_date > $1) AS occupied
    FROM apartments a JOIN buildings b ON b.id = a.building_id JOIN properties p ON p.id = b.property_id
    WHERE a.archived = $2
    ORDER BY p.name, a.code`, [today, archives]);

  return (
    <>
      <div className="admin-top">
        <h1>Appartements</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <Link className="btn btn-ghost btn-sm" href={archives ? "/admin/appartements" : "/admin/appartements?archives=1"}>{archives ? "Appartements actifs" : "Archives"}</Link>
          {can(u, "apartments.manage") && <Link className="btn btn-primary" href="/admin/appartements/nouveau">+ Nouvel appartement</Link>}
        </div>
      </div>
      <div className="card table-wrap">
        <table className="t">
          <thead><tr><th></th><th>Appartement</th><th>Résidence</th><th className="num">Nuit</th><th className="num">Mois</th><th>Aujourd'hui</th><th>Site</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className="click">
                <td style={{ width: 84 }}>{a.cover ? <img src={a.cover} alt="" style={{ width: 72, height: 50, objectFit: "cover", borderRadius: 8 }} /> : <div style={{ width: 72, height: 50, borderRadius: 8, background: "var(--line-2)" }} />}</td>
                <td><Link href={`/admin/appartements/${a.id}`}><b>{a.code}</b> · {a.name}</Link><div className="tiny">{a.type} · {a.photos} photo(s)</div></td>
                <td>{a.property}<div className="tiny">{a.building}</div></td>
                <td className="num">{a.nightly_price ? fcfa(a.nightly_price) : "—"}</td>
                <td className="num">{a.monthly_price ? fcfa(a.monthly_price) : "—"}</td>
                <td>{a.status !== "DISPONIBLE" ? <span className="badge badge-bad">{a.status === "EN_TRAVAUX" ? "En travaux" : "Hors service"}</span>
                  : a.occupied ? <span className="badge badge-brand">Occupé</span> : <span className="badge badge-ok">Libre</span>}</td>
                <td>{a.published ? <a href={`/appartements/${a.slug}`} target="_blank" className="small">Voir ↗</a> : <span className="badge badge-neutral">Masqué</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
