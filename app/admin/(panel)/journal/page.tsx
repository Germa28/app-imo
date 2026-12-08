import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { query } from "@/lib/db";

export default async function Journal({ searchParams }: { searchParams: Promise<{ qui?: string; page?: string }> }) {
  await requirePerm("logs.view");
  const sp = await searchParams;
  const who = Number(sp.qui) || null;
  const page = Math.max(1, Number(sp.page) || 1);
  const [rows, users, failed] = await Promise.all([
    query(`SELECT l.*, u.name, to_char(l.created_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY HH24:MI') AS at
           FROM activity_log l LEFT JOIN users u ON u.id = l.user_id
           WHERE ($1::int IS NULL OR l.user_id = $1) ORDER BY l.id DESC LIMIT 100 OFFSET $2`, [who, (page - 1) * 100]),
    query(`SELECT id, name FROM users ORDER BY name`),
    query(`SELECT email, ip, count(*)::int AS n, to_char(max(created_at) AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM HH24:MI') AS last
           FROM login_attempts WHERE NOT success AND created_at > now() - interval '7 days'
           GROUP BY email, ip ORDER BY max(created_at) DESC LIMIT 10`),
  ]);
  const link = (o: Record<string, string | number | null>) => `/admin/journal?${new URLSearchParams(Object.entries({ qui: who, page, ...o }).filter(([, v]) => v).map(([k, v]) => [k, String(v)]))}`;

  return (
    <>
      <div className="admin-top">
        <h1>Journal d'activité</h1>
        <form style={{ display: "flex", gap: 6 }}>
          <select name="qui" defaultValue={who ?? ""} style={{ marginTop: 0, width: 220 }}>
            <option value="">Tout le monde</option>{users.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <button className="btn btn-ghost btn-sm">Filtrer</button>
        </form>
      </div>
      <div className="split">
        <div className="card table-wrap">
          <table className="t">
            <thead><tr><th>Date</th><th>Qui</th><th>Action</th><th>Détail</th></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={4} className="muted">Aucune activité.</td></tr>}
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="small" style={{ whiteSpace: "nowrap" }}>{r.at}</td>
                  <td>{r.name ?? <span className="tiny">Système / client</span>}</td>
                  <td>{r.action}</td>
                  <td className="small muted">
                    {r.entity === "booking" && r.entity_id ? <Link href={`/admin/reservations/${r.entity_id}`}>Réservation #{r.entity_id}</Link>
                      : r.entity === "apartment" && r.entity_id ? <Link href={`/admin/appartements/${r.entity_id}`}>Appartement #{r.entity_id}</Link> : null}
                    {r.details ? ` ${r.details}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pad" style={{ display: "flex", gap: 8 }}>
            {page > 1 && <Link className="btn btn-ghost btn-sm" href={link({ page: page - 1 })}>‹ Plus récents</Link>}
            {rows.length === 100 && <Link className="btn btn-ghost btn-sm" href={link({ page: page + 1 })}>Plus anciens ›</Link>}
          </div>
        </div>
        <div className="card pad">
          <h3>Connexions échouées (7 jours)</h3>
          {failed.length === 0 ? <p className="muted small">Aucune.</p> : failed.map((f, i) => (
            <div key={i} style={{ padding: "6px 12px", background: "#faf8f4", borderRadius: 10, marginTop: 6 }}>
              <b className="small">{f.email || "(vide)"}</b> <span className="badge badge-warn">{f.n}×</span>
              <div className="tiny">IP {f.ip ?? "inconnue"} · dernière le {f.last}</div>
            </div>
          ))}
          <p className="tiny" style={{ marginTop: 10 }}>Après 5 échecs en 15 minutes, l'adresse e-mail est bloquée 15 minutes.</p>
        </div>
      </div>
    </>
  );
}
