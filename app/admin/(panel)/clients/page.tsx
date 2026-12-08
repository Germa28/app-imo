import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { query } from "@/lib/db";
import { fcfa } from "@/lib/format";
import ActionForm, { Submit, ConfirmButton } from "@/components/ActionForm";
import { resetClientPasswordAction, toggleClientAction } from "../../actions-clients";

export default async function Clients({ searchParams }: { searchParams: Promise<{ q?: string; comptes?: string }> }) {
  await requirePerm("clients.manage");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const onlyAccounts = !!sp.comptes;
  const rows = await query(`
    SELECT c.id, c.full_name, c.phone, c.email, c.active, c.password_hash IS NOT NULL AS has_account,
           to_char(c.account_created_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY') AS since,
           to_char(c.last_login_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY') AS last_login,
           count(b.id) FILTER (WHERE b.status IN ('CONFIRMEE','TERMINEE')) AS stays,
           COALESCE((SELECT SUM(p.amount) FROM payments p JOIN bookings bb ON bb.id = p.booking_id WHERE bb.client_id = c.id), 0) AS spent,
           max(b.id) AS last_booking
    FROM clients c LEFT JOIN bookings b ON b.client_id = c.id
    WHERE ($1 = '' OR c.full_name ILIKE '%' || $1 || '%' OR c.phone ILIKE '%' || $1 || '%' OR c.email ILIKE '%' || $1 || '%')
      AND (NOT $2 OR c.password_hash IS NOT NULL)
    GROUP BY c.id ORDER BY (c.password_hash IS NOT NULL) DESC, max(b.created_at) DESC NULLS LAST LIMIT 200`, [q, onlyAccounts]);

  return (
    <>
      <div className="admin-top">
        <h1>Clients</h1>
        <form style={{ display: "flex", gap: 8 }}>
          <input type="text" name="q" defaultValue={q} placeholder="Nom, téléphone, e-mail" style={{ marginTop: 0, width: 240 }} />
          <label className="check" style={{ margin: 0 }}><input type="checkbox" name="comptes" defaultChecked={onlyAccounts} /> Avec compte</label>
          <button className="btn btn-ghost btn-sm">Filtrer</button>
        </form>
      </div>
      <div className="card table-wrap">
        <table className="t">
          <thead><tr><th>Client</th><th>Compte</th><th className="num">Séjours</th><th className="num">Total payé</th><th></th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="muted">Aucun client.</td></tr>}
            {rows.map((c) => (
              <tr key={c.id} style={{ opacity: c.active ? 1 : .55 }}>
                <td><b>{c.full_name}</b><div className="tiny">{c.phone}{c.email ? ` · ${c.email}` : ""}</div></td>
                <td>{c.has_account ? <><span className="badge badge-brand">Compte depuis le {c.since}</span>{!c.active && <span className="badge badge-neutral" style={{ marginLeft: 6 }}>Désactivé</span>}
                  <div className="tiny">Dernière connexion : {c.last_login ?? "jamais"}</div></> : <span className="tiny">Sans compte</span>}</td>
                <td className="num">{c.stays}</td>
                <td className="num">{fcfa(c.spent)}</td>
                <td className="num">
                  {c.last_booking && <Link className="btn btn-ghost btn-sm" href={`/admin/reservations/${c.last_booking}`}>Dernière résa</Link>}
                  {c.has_account && (
                    <details style={{ display: "inline-block", marginLeft: 6 }}>
                      <summary className="btn btn-ghost btn-sm" style={{ listStyle: "none" }}>Compte</summary>
                      <div style={{ textAlign: "left", marginTop: 8, minWidth: 240 }}>
                        <ActionForm action={resetClientPasswordAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <Submit className="btn btn-ghost btn-sm">Mot de passe oublié</Submit>
                        </ActionForm>
                        <form action={toggleClientAction} style={{ marginTop: 8 }}>
                          <input type="hidden" name="id" value={c.id} />
                          <ConfirmButton message={c.active ? "Désactiver ce compte client ?" : "Réactiver ce compte client ?"}>{c.active ? "Désactiver le compte" : "Réactiver"}</ConfirmButton>
                        </form>
                      </div>
                    </details>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
