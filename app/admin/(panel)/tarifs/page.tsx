import { requirePerm } from "@/lib/auth";
import { query } from "@/lib/db";
import { getSettings } from "@/lib/data";
import { formatDate, addDays, todayISO } from "@/lib/dates";
import { fcfa } from "@/lib/format";
import ActionForm, { Submit, ConfirmButton } from "@/components/ActionForm";
import { saveRulesAction, addPeriodAction, deletePeriodAction, addPromoAction, togglePromoAction } from "../../actions-tarifs";

const STAYS: Record<string, string> = { TOUS: "Tous les séjours", NUIT: "À la nuit", MOIS: "Au mois" };

export default async function Pricing() {
  await requirePerm("pricing.manage");
  const today = todayISO();
  const [s, periods, promos, apts] = await Promise.all([
    getSettings(),
    query(`SELECT r.*, a.code FROM price_rules r LEFT JOIN apartments a ON a.id = r.apartment_id WHERE r.end_date > $1 ORDER BY r.start_date`, [today]),
    query(`SELECT p.*, (SELECT COALESCE(sum(discount),0)::int FROM bookings b WHERE b.promo_code_id = p.id AND b.status IN ('CONFIRMEE','TERMINEE')) AS given
           FROM promo_codes p ORDER BY p.active DESC, p.created_at DESC`),
    query(`SELECT id, code, name FROM apartments WHERE NOT archived ORDER BY code`),
  ]);

  return (
    <>
      <div className="admin-top"><h1>Tarifs et promos</h1></div>
      <p className="muted small" style={{ marginTop: -6 }}>Le prix de base se règle sur chaque appartement. Ici, ce qui le fait varier. Le client voit le détail de chaque nuit avant de réserver ; les réservations déjà faites ne changent pas.</p>
      <div className="split">
        <div style={{ display: "grid", gap: 20 }}>
          <div className="card pad">
            <h3>Règles générales (séjours à la nuit)</h3>
            <ActionForm action={saveRulesAction}>
              <div className="row-3">
                <label className="field">Week-end (ven. et sam.)<span className="pct-in"><input type="number" name="weekend" min={-50} max={100} defaultValue={s.weekend_pct} /><b>%</b></span>
                  <span className="hint">+15 = 15 % plus cher</span></label>
                <label className="field">Remise dès 7 nuits<span className="pct-in"><input type="number" name="week" min={0} max={60} defaultValue={s.week_discount_pct} /><b>%</b></span></label>
                <label className="field">Remise dès 28 nuits<span className="pct-in"><input type="number" name="month" min={0} max={60} defaultValue={s.month_discount_pct} /><b>%</b></span></label>
              </div>
              <Submit className="btn btn-primary btn-sm">Enregistrer</Submit>
            </ActionForm>
          </div>

          <div className="card">
            <div className="pad" style={{ paddingBottom: 6 }}><h3 style={{ margin: 0 }}>Périodes spéciales</h3>
              <p className="tiny" style={{ marginBottom: 0 }}>Fêtes de fin d'année, Vodun Days, vacances, promotions… Une période propre à un appartement passe avant une période générale.</p></div>
            {periods.length === 0 ? <p className="pad muted small" style={{ paddingTop: 0 }}>Aucune période à venir.</p> : (
              <div className="table-wrap"><table className="t"><tbody>
                {periods.map((r: any) => (
                  <tr key={r.id}>
                    <td><b>{r.name}</b><div className="tiny">{r.code ?? "Tous les appartements"}</div></td>
                    <td className="small">{formatDate(r.start_date)} → {formatDate(addDays(r.end_date, -1))}</td>
                    <td className="num"><span className={`badge ${r.pct > 0 ? "badge-warn" : "badge-ok"}`}>{r.pct > 0 ? "+" : ""}{r.pct} %</span></td>
                    <td className="num"><form action={deletePeriodAction}><input type="hidden" name="id" value={r.id} /><ConfirmButton className="btn btn-ghost btn-sm" message="Supprimer cette période ?">Supprimer</ConfirmButton></form></td>
                  </tr>
                ))}
              </tbody></table></div>
            )}
            <details className="pad" style={{ paddingTop: 0 }}>
              <summary className="btn btn-ghost btn-sm" style={{ listStyle: "none", display: "inline-flex" }}>+ Ajouter une période</summary>
              <ActionForm action={addPeriodAction} resetOnSuccess style={{ marginTop: 10 }}>
                <div className="row-2">
                  <label className="field">Nom<input name="name" required maxLength={60} placeholder="Fêtes de fin d'année" /></label>
                  <label className="field">Appartement<select name="apartmentId" defaultValue=""><option value="">Tous</option>{apts.map((a: any) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></label>
                </div>
                <div className="row-3">
                  <label className="field">Du<input type="date" name="start" required min={today} /></label>
                  <label className="field">Au (inclus)<input type="date" name="end" required min={today} /></label>
                  <label className="field">Variation<span className="pct-in"><input type="number" name="pct" required min={-80} max={300} placeholder="+20" /><b>%</b></span></label>
                </div>
                <Submit className="btn btn-primary btn-sm">Ajouter</Submit>
              </ActionForm>
            </details>
          </div>
        </div>

        <div style={{ display: "grid", gap: 20, alignContent: "start" }}>
          <div className="card pad">
            <h3>Codes promo</h3>
            {promos.length === 0 && <p className="muted small">Aucun code.</p>}
            {promos.map((p: any) => (
              <div key={p.id} className="promo-item" style={{ opacity: p.active ? 1 : .55 }}>
                <div>
                  <code className="promo-code">{p.code}</code> <b>{p.pct ? `−${p.pct} %` : `−${fcfa(p.amount)}`}</b>
                  <div className="tiny">{STAYS[p.stays]}{p.min_nights > 1 ? ` · ${p.min_nights} nuits min.` : ""}
                    {p.valid_to ? ` · jusqu'au ${formatDate(p.valid_to)}` : ""}{p.note ? ` · ${p.note}` : ""}</div>
                  <div className="tiny">Utilisé {p.used_count}{p.max_uses ? `/${p.max_uses}` : ""} fois · {fcfa(p.given)} offerts</div>
                </div>
                <form action={togglePromoAction}><input type="hidden" name="id" value={p.id} /><button className="btn btn-ghost btn-sm">{p.active ? "Désactiver" : "Réactiver"}</button></form>
              </div>
            ))}
            <details style={{ marginTop: 10 }}>
              <summary className="btn btn-ghost btn-sm" style={{ listStyle: "none", display: "inline-flex" }}>+ Créer un code</summary>
              <ActionForm action={addPromoAction} resetOnSuccess style={{ marginTop: 10 }}>
                <label className="field">Code<input name="code" required maxLength={20} placeholder="BIENVENUE10" style={{ textTransform: "uppercase" }} /></label>
                <div className="row-2">
                  <label className="field">Type<select name="kind" defaultValue="pct"><option value="pct">Pourcentage</option><option value="amount">Montant fixe (FCFA)</option></select></label>
                  <label className="field">Valeur<input type="number" name="value" required min={1} placeholder="10" /></label>
                </div>
                <div className="row-2">
                  <label className="field">Valable du<input type="date" name="from" /></label>
                  <label className="field">au<input type="date" name="to" /></label>
                </div>
                <div className="row-3">
                  <label className="field">Utilisations max.<input type="number" name="max" min={1} placeholder="Illimité" /></label>
                  <label className="field">Nuits min.<input type="number" name="minNights" min={1} defaultValue={1} /></label>
                  <label className="field">Séjours<select name="stays" defaultValue="TOUS">{Object.entries(STAYS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                </div>
                <label className="field">Note interne<input name="note" maxLength={200} placeholder="Ex. partenariat agence X" /></label>
                <Submit className="btn btn-primary btn-sm">Créer</Submit>
              </ActionForm>
            </details>
          </div>
        </div>
      </div>
    </>
  );
}
