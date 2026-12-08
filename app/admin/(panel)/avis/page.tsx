import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { query } from "@/lib/db";
import ActionForm, { Submit, ConfirmButton } from "@/components/ActionForm";
import { replyReviewAction, hideReviewAction } from "../../actions-avis";

export default async function Reviews() {
  await requirePerm("reviews.manage");
  const [list, stats] = await Promise.all([
    query(`SELECT r.*, a.code, a.name AS apt, b.reference, b.id AS bid,
             to_char(r.created_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY') AS on_day
           FROM reviews r JOIN apartments a ON a.id = r.apartment_id JOIN bookings b ON b.id = r.booking_id
           ORDER BY r.created_at DESC LIMIT 200`),
    query(`SELECT a.code, a.name, round(avg(r.rating)::numeric, 1)::float AS avg, count(*)::int AS n
           FROM reviews r JOIN apartments a ON a.id = r.apartment_id WHERE NOT r.hidden GROUP BY a.id ORDER BY a.code`),
  ]);
  return (
    <>
      <div className="admin-top"><h1>Avis clients</h1></div>
      <p className="muted small" style={{ marginTop: -6 }}>Seuls les clients ayant séjourné peuvent laisser un avis : un lien personnel leur est envoyé le lendemain du départ. Masquez un avis seulement s'il est injurieux ou hors sujet ; répondre publiquement est souvent plus utile.</p>
      {stats.length > 0 && (
        <div className="stat-row" style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
          {stats.map((s: any) => <div key={s.code} className="card pad" style={{ padding: "10px 14px" }}><b>{s.code}</b> · ★ {s.avg.toFixed(1).replace(".", ",")} <span className="tiny">({s.n})</span></div>)}
        </div>
      )}
      {list.length === 0 ? <div className="card pad muted">Aucun avis pour l'instant.</div> : (
        <div style={{ display: "grid", gap: 14 }}>
          {list.map((r: any) => (
            <div key={r.id} className="card pad" style={{ opacity: r.hidden ? .6 : 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <div><b style={{ color: "var(--sand)" }}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</b> <b>{r.author_name}</b>
                  <span className="tiny"> · {r.code} · {r.on_day} · <Link href={`/admin/reservations/${r.bid}`}>{r.reference}</Link></span>
                  {r.hidden && <span className="badge badge-neutral" style={{ marginLeft: 6 }}>Masqué</span>}</div>
                <form action={hideReviewAction}><input type="hidden" name="id" value={r.id} />
                  {r.hidden ? <button className="btn btn-ghost btn-sm">Republier</button>
                    : <ConfirmButton className="btn btn-ghost btn-sm" message="Masquer cet avis du site ?">Masquer</ConfirmButton>}</form>
              </div>
              {r.comment && <p style={{ margin: "8px 0", whiteSpace: "pre-line" }}>{r.comment}</p>}
              <div className="tiny">Propreté {r.cleanliness ?? "—"} · Emplacement {r.location ?? "—"} · Qualité-prix {r.value ?? "—"}</div>
              <details style={{ marginTop: 8 }} open={!r.reply && r.rating <= 3}>
                <summary className="small" style={{ cursor: "pointer", color: "var(--brand)", fontWeight: 600 }}>{r.reply ? "Modifier la réponse" : "Répondre publiquement"}</summary>
                <ActionForm action={replyReviewAction} style={{ marginTop: 8 }}>
                  <input type="hidden" name="id" value={r.id} />
                  <textarea name="reply" defaultValue={r.reply ?? ""} maxLength={1000} style={{ minHeight: 70 }} placeholder="Merci pour votre retour…" />
                  <Submit className="btn btn-primary btn-sm">Publier la réponse</Submit>
                </ActionForm>
              </details>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
