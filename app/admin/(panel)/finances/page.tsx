import Link from "next/link";
import { requirePerm, can } from "@/lib/auth";
import { query } from "@/lib/db";
import { fcfa } from "@/lib/format";
import { addMonths, formatDate, todayISO } from "@/lib/dates";
import ActionForm, { Submit } from "@/components/ActionForm";
import { addExpenseAction } from "../../actions";

export default async function Finances({ searchParams }: { searchParams: Promise<{ mois?: string; apt?: string }> }) {
  const u = await requirePerm();
  if (!can(u, "finance.view") && !can(u, "expenses.manage")) return <div className="alert alert-warn">Accès refusé.</div>;
  const sp = await searchParams;
  const today = todayISO();
  const month = /^\d{4}-\d{2}$/.test(sp.mois ?? "") ? sp.mois! : today.slice(0, 7);
  const from = `${month}-01`, to = addMonths(from, 1);
  const apt = Number(sp.apt) || null;

  const [cats, apts, rows] = await Promise.all([
    query(`SELECT * FROM categories ORDER BY direction DESC, name`),
    query(`SELECT id, code, name FROM apartments ORDER BY code`),
    can(u, "finance.view") ? query(`
      SELECT t.*, c.name AS category, a.code
      FROM transactions t JOIN categories c ON c.id = t.category_id LEFT JOIN apartments a ON a.id = t.apartment_id
      WHERE t.date >= $1 AND t.date < $2 AND ($3::int IS NULL OR t.apartment_id = $3)
      ORDER BY t.date DESC, t.id DESC`, [from, to, apt]) : Promise.resolve([]),
  ]);
  const rev = rows.filter((r) => r.direction === "REVENU").reduce((s, r) => s + r.amount, 0);
  const dep = rows.filter((r) => r.direction === "DEPENSE").reduce((s, r) => s + r.amount, 0);
  const link = (m: string) => `/admin/finances?mois=${m}${apt ? `&apt=${apt}` : ""}`;

  return (
    <>
      <div className="admin-top">
        <h1>Finances</h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <Link className="btn btn-ghost btn-sm" href={link(addMonths(from, -1).slice(0, 7))}>‹</Link>
          <b>{month}</b>
          <Link className="btn btn-ghost btn-sm" href={link(to.slice(0, 7))}>›</Link>
          <form style={{ display: "flex", gap: 6 }}>
            <input type="hidden" name="mois" value={month} />
            <select name="apt" defaultValue={apt ?? ""} style={{ marginTop: 0, width: 220 }}>
              <option value="">Toute l'entreprise</option>
              {apts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
            </select>
            <button className="btn btn-ghost btn-sm">Filtrer</button>
          </form>
        </div>
      </div>

      <div className="split">
        {can(u, "finance.view") ? (
          <div>
            <div className="kpis" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
              <div className="card kpi"><span>Revenus</span><b>{fcfa(rev)}</b></div>
              <div className="card kpi"><span>Dépenses</span><b>{fcfa(dep)}</b></div>
              <div className="card kpi"><span>Résultat</span><b style={{ color: rev - dep < 0 ? "var(--bad)" : "var(--ok)" }}>{fcfa(rev - dep)}</b></div>
            </div>
            <div className="card table-wrap">
              <table className="t">
                <thead><tr><th>Date</th><th>Libellé</th><th>Catégorie</th><th>Appartement</th><th className="num">Montant</th></tr></thead>
                <tbody>
                  {rows.length === 0 && <tr><td colSpan={5} className="muted">Aucune écriture ce mois-ci.</td></tr>}
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>{formatDate(r.date)}</td><td>{r.label}</td><td className="small">{r.category}</td>
                      <td>{r.code ?? <span className="tiny">Charge générale</span>}</td>
                      <td className="num" style={{ fontWeight: 600, color: r.direction === "DEPENSE" ? "var(--bad)" : "var(--ok)" }}>
                        {r.direction === "DEPENSE" ? "−" : "+"} {fcfa(r.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : <div />}

        {can(u, "expenses.manage") && (
          <div className="card pad">
            <h3>Saisir une dépense</h3>
            <ActionForm action={addExpenseAction} resetOnSuccess>
              <label className="field">Libellé<input type="text" name="label" required placeholder="Ex. Réparation climatiseur" /></label>
              <div className="row-2">
                <label className="field">Montant (FCFA)<input type="number" name="amount" required min={1} /></label>
                <label className="field">Date<input type="date" name="date" defaultValue={today} /></label>
              </div>
              <label className="field">Catégorie
                <select name="categoryId">{cats.filter((c) => c.direction === "DEPENSE").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              </label>
              <label className="field">Appartement concerné
                <select name="apartmentId" defaultValue={apt ?? ""}>
                  <option value="">Aucun — charge générale de l'entreprise</option>
                  {apts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
                </select>
                <span className="hint">Une charge générale (salaires, bureau…) peut être répartie entre les appartements dans les paramètres.</span>
              </label>
              <Submit className="btn btn-primary btn-block">Enregistrer la dépense</Submit>
            </ActionForm>
          </div>
        )}
      </div>
    </>
  );
}
