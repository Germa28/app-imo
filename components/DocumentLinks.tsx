import { FileText, Receipt, ScrollText } from "lucide-react";
import { query } from "@/lib/db";
import { fcfa } from "@/lib/format";
import { formatDate } from "@/lib/dates";

/** Liste des documents d'une réservation : contrat, reçus, quittances. */
export default async function DocumentLinks({ bookingId, reference, status, stayType }: { bookingId: number; reference: string; status: string; stayType: string }) {
  if (!["CONFIRMEE", "TERMINEE"].includes(status)) return null;
  const [payments, rents] = await Promise.all([
    query(`SELECT id, amount, paid_at, schedule_id FROM payments WHERE booking_id = $1 ORDER BY paid_at`, [bookingId]),
    query(`SELECT id, label, due_date FROM rent_schedules WHERE booking_id = $1 AND paid ORDER BY due_date`, [bookingId]),
  ]);
  const base = `/documents/${reference}`;
  return (
    <div className="doc-links">
      <a href={`${base}/contrat`} target="_blank"><ScrollText className="ico-sm" aria-hidden /> {stayType === "COURT" ? "Contrat de séjour" : "Contrat de location"}</a>
      {payments.map((p: any) => (
        <a key={`p${p.id}`} href={`${base}/recu/${p.id}`} target="_blank"><Receipt className="ico-sm" aria-hidden /> Reçu · {fcfa(p.amount)} · {new Date(p.paid_at).toLocaleDateString("fr-FR", { timeZone: "Africa/Porto-Novo" })}</a>
      ))}
      {rents.map((r: any) => (
        <a key={`q${r.id}`} href={`${base}/quittance/${r.id}`} target="_blank"><FileText className="ico-sm" aria-hidden /> Quittance · {r.label} ({formatDate(r.due_date)})</a>
      ))}
    </div>
  );
}
