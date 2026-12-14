import { FileText, Receipt, ScrollText } from "lucide-react";
import { query } from "@/lib/db";
import { fcfaL, fmtDate, type Lang } from "@/lib/i18n";

/** Liste des documents d'une réservation : contrat, reçus, quittances. */
export default async function DocumentLinks({ bookingId, reference, status, stayType, lang = "fr" }: { bookingId: number; reference: string; status: string; stayType: string; lang?: Lang }) {
  const en = lang === "en";
  if (!["CONFIRMEE", "TERMINEE"].includes(status)) return null;
  const [payments, rents] = await Promise.all([
    query(`SELECT id, amount, paid_at, schedule_id FROM payments WHERE booking_id = $1 ORDER BY paid_at`, [bookingId]),
    query(`SELECT id, label, due_date FROM rent_schedules WHERE booking_id = $1 AND paid ORDER BY due_date`, [bookingId]),
  ]);
  const base = `/documents/${reference}`;
  return (
    <div className="doc-links">
      <a href={`${base}/contrat`} target="_blank"><ScrollText className="ico-sm" aria-hidden /> {stayType === "COURT" ? (en ? "Stay contract" : "Contrat de séjour") : (en ? "Rental contract" : "Contrat de location")}</a>
      {payments.map((p: any) => (
        <a key={`p${p.id}`} href={`${base}/recu/${p.id}`} target="_blank"><Receipt className="ico-sm" aria-hidden /> {en ? "Receipt" : "Reçu"} · {fcfaL(p.amount, lang)} · {new Date(p.paid_at).toLocaleDateString(en ? "en-GB" : "fr-FR", { timeZone: "Africa/Porto-Novo" })}</a>
      ))}
      {rents.map((r: any) => (
        <a key={`q${r.id}`} href={`${base}/quittance/${r.id}`} target="_blank"><FileText className="ico-sm" aria-hidden /> {en ? "Rent receipt" : "Quittance"} · {r.label} ({fmtDate(r.due_date, lang)})</a>
      ))}
    </div>
  );
}
