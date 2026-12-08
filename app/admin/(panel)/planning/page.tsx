import Link from "next/link";
import { requirePerm, can } from "@/lib/auth";
import { query } from "@/lib/db";
import { addDays, diffDays, formatDate, parseISO, todayISO } from "@/lib/dates";
import { BLOCK_REASON } from "@/lib/availability";
import ActionForm, { Submit, ConfirmButton } from "@/components/ActionForm";
import { addBlockAction, deleteBlockAction } from "../../actions-gestion";
import { resolveConflictAction } from "../../actions-ical";

const DAYS = 35;
const DOW = ["D", "L", "M", "M", "J", "V", "S"];
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

type Seg = { kind: "CONFIRMEE" | "ATTENTE" | "BLOC"; start: string; end: string; label: string; href?: string; title: string; blockId?: number };

export default async function Planning({ searchParams }: { searchParams: Promise<{ debut?: string }> }) {
  const u = await requirePerm("bookings.view");
  const sp = await searchParams;
  const today = todayISO();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.debut ?? "") ? sp.debut! : addDays(today, -3);
  const to = addDays(from, DAYS);
  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i));

  const conflicts = can(u, "availability.manage") ? await query(`SELECT k.*, f.name AS feed, a.code FROM ical_conflicts k
      JOIN ical_feeds f ON f.id = k.feed_id JOIN apartments a ON a.id = f.apartment_id
      WHERE NOT k.resolved AND k.end_date > CURRENT_DATE ORDER BY k.start_date`) : [];
  const [apts, bookings, blocks] = await Promise.all([
    query(`SELECT a.id, a.code, a.name, a.status FROM apartments a WHERE NOT a.archived ORDER BY a.code`),
    query(`SELECT b.id, b.apartment_id, b.reference, b.status, b.start_date, b.end_date, c.full_name, b.proof_sent_at
           FROM bookings b JOIN clients c ON c.id = b.client_id
           WHERE b.start_date < $2 AND b.end_date > $1
             AND (b.status IN ('CONFIRMEE','TERMINEE') OR (b.status = 'EN_ATTENTE_PAIEMENT' AND b.expires_at > now()))`, [from, to]),
    query(`SELECT * FROM availability_blocks WHERE start_date < $2 AND end_date > $1`, [from, to]),
  ]);
  const upcomingBlocks = await query(`
    SELECT k.*, a.code FROM availability_blocks k JOIN apartments a ON a.id = k.apartment_id
    WHERE k.end_date > $1 ORDER BY k.start_date`, [today]);

  const segsFor = (aptId: number): Seg[] => [
    ...bookings.filter((b) => b.apartment_id === aptId).map((b) => ({
      kind: (b.status === "EN_ATTENTE_PAIEMENT" ? "ATTENTE" : "CONFIRMEE") as Seg["kind"],
      start: b.start_date, end: b.end_date, label: b.full_name, href: `/admin/reservations/${b.id}`,
      title: `${b.reference} · ${b.full_name} · ${formatDate(b.start_date)} → ${formatDate(b.end_date)}${b.status === "EN_ATTENTE_PAIEMENT" ? (b.proof_sent_at ? " · paiement à vérifier" : " · en attente de paiement") : ""}`,
    })),
    ...blocks.filter((k) => k.apartment_id === aptId).map((k) => ({
      kind: "BLOC" as const, start: k.start_date, end: k.end_date, label: BLOCK_REASON[k.reason],
      title: `${BLOCK_REASON[k.reason]}${k.note ? ` · ${k.note}` : ""} · ${formatDate(k.start_date)} → ${formatDate(k.end_date)}`, blockId: k.id,
    })),
  ].sort((a, b) => a.start.localeCompare(b.start));

  const canBook = can(u, "bookings.manage");

  return (
    <>
      <div className="admin-top">
        <h1>Planning</h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <Link className="btn btn-ghost btn-sm" href={`/admin/planning?debut=${addDays(from, -28)}`}>‹ 4 semaines</Link>
          <Link className="btn btn-ghost btn-sm" href="/admin/planning">Aujourd'hui</Link>
          <Link className="btn btn-ghost btn-sm" href={`/admin/planning?debut=${addDays(from, 28)}`}>4 semaines ›</Link>
          {canBook && <Link className="btn btn-primary btn-sm" href="/admin/reservations/nouvelle">+ Réservation</Link>}
        </div>
      </div>
      {conflicts.length > 0 && (
        <div className="alert alert-bad" style={{ display: "grid", gap: 8 }}>
          <b>Double réservation possible avec une autre plateforme</b>
          {conflicts.map((k: any) => (
            <div key={k.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <span className="small">{k.code} · {k.feed} a un séjour du {formatDate(k.start_date)} au {formatDate(k.end_date)} sur des dates déjà prises ici. Annulez l'une des deux réservations.</span>
              <form action={resolveConflictAction}><input type="hidden" name="id" value={k.id} /><button className="btn btn-ghost btn-sm">C'est réglé</button></form>
            </div>
          ))}
        </div>
      )}
      <p className="muted small">Du {formatDate(from)} au {formatDate(addDays(to, -1))}. {canBook && "Cliquez sur une case libre pour créer une réservation à cette date."}</p>

      <div className="card plan-wrap">
        <table className="plan">
          <thead>
            <tr>
              <th className="plan-name" />
              {days.map((d, i) => {
                const x = parseISO(d);
                const showMonth = i === 0 || x.getUTCDate() === 1;
                return <th key={d} className={`${d === today ? "is-today" : ""} ${[0, 6].includes(x.getUTCDay()) ? "we" : ""}`}>
                  <div className="plan-month">{showMonth ? MOIS[x.getUTCMonth()] : " "}</div>
                  <div className="plan-dow">{DOW[x.getUTCDay()]}</div>
                  <div className="plan-day">{x.getUTCDate()}</div>
                </th>;
              })}
            </tr>
          </thead>
          <tbody>
            {apts.map((a) => {
              const segs = segsFor(a.id);
              const cells: React.ReactNode[] = [];
              let i = 0;
              while (i < DAYS) {
                const d = days[i];
                const seg = segs.find((s) => s.start <= d && s.end > d);
                if (seg) {
                  const len = Math.min(diffDays(d, seg.end), DAYS - i);
                  const cls = seg.kind === "CONFIRMEE" ? "bar-ok" : seg.kind === "ATTENTE" ? "bar-wait" : "bar-block";
                  const bar = <span className={`plan-bar ${cls} ${seg.start < from ? "cut-l" : ""} ${seg.end > to ? "cut-r" : ""}`} title={seg.title}>{seg.label}</span>;
                  cells.push(<td key={d} colSpan={len} className="plan-cell">{seg.href ? <Link href={seg.href}>{bar}</Link> : bar}</td>);
                  i += len;
                } else {
                  const past = d < today;
                  cells.push(<td key={d} className={`plan-cell free ${d === today ? "is-today" : ""} ${past ? "past" : ""}`}>
                    {canBook && !past && a.status === "DISPONIBLE"
                      ? <Link href={`/admin/reservations/nouvelle?apt=${a.id}&debut=${d}`} title={`Réserver ${a.code} à partir du ${formatDate(d)}`} aria-label={`Réserver ${a.code} le ${formatDate(d)}`} />
                      : null}
                  </td>);
                  i++;
                }
              }
              return (
                <tr key={a.id}>
                  <th className="plan-name"><Link href={`/admin/appartements/${a.id}`}><b>{a.code}</b></Link><div className="tiny">{a.name}</div></th>
                  {cells}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="cal-legend" style={{ marginTop: 10 }}>
        <span><i style={{ background: "var(--brand)" }} />Confirmée</span>
        <span><i style={{ background: "var(--sand)" }} />En attente de paiement</span>
        <span><i style={{ background: "repeating-linear-gradient(135deg,#8a8f8d 0 3px,#b9bdbb 3px 6px)" }} />Dates bloquées</span>
      </div>

      {can(u, "availability.manage") && (
        <div className="split" style={{ marginTop: 26 }}>
          <div className="card">
            <div className="pad" style={{ paddingBottom: 6 }}><h3 style={{ margin: 0 }}>Dates bloquées à venir</h3></div>
            {upcomingBlocks.length === 0 ? <p className="pad muted" style={{ paddingTop: 0 }}>Aucune.</p> : (
              <div className="table-wrap"><table className="t"><tbody>
                {upcomingBlocks.map((k) => (
                  <tr key={k.id}>
                    <td style={{ whiteSpace: "nowrap" }}><b>{k.code}</b></td>
                    <td>{formatDate(k.start_date)} → {formatDate(k.end_date)}</td>
                    <td>{BLOCK_REASON[k.reason]}{k.note ? <div className="tiny">{k.note}</div> : null}</td>
                    <td className="num"><form action={deleteBlockAction}><input type="hidden" name="blockId" value={k.id} />
                      <ConfirmButton message="Débloquer ces dates ? Elles redeviendront réservables.">Débloquer</ConfirmButton></form></td>
                  </tr>
                ))}
              </tbody></table></div>
            )}
          </div>
          <div className="card pad">
            <h3>Bloquer des dates</h3>
            <p className="tiny">Travaux, usage personnel… Les dates bloquées ne peuvent plus être réservées, ni sur le site ni par l'équipe.</p>
            <ActionForm action={addBlockAction} resetOnSuccess>
              <label className="field">Appartement
                <select name="apartmentId" required>{apts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select>
              </label>
              <div className="row-2">
                <label className="field">Du<input type="date" name="start" required min={today} /></label>
                <label className="field">Au (non compris)<input type="date" name="end" required min={today} /></label>
              </div>
              <label className="field">Motif
                <select name="reason">{Object.entries(BLOCK_REASON).filter(([k]) => k !== "EXTERNE").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </label>
              <label className="field">Note<input type="text" name="note" maxLength={300} /></label>
              <Submit className="btn btn-primary btn-block">Bloquer ces dates</Submit>
            </ActionForm>
          </div>
        </div>
      )}
    </>
  );
}
