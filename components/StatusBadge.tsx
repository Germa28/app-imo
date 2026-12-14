import { STATUS_LABEL } from "@/lib/format";

const EN: Record<string, string> = { EN_ATTENTE_PAIEMENT: "Awaiting payment", CONFIRMEE: "Confirmed", TERMINEE: "Completed", ANNULEE: "Cancelled", EXPIREE: "Expired" };

export default function StatusBadge({ status, expired, proof, lang = "fr" }: { status: string; expired?: boolean; proof?: boolean; lang?: "fr" | "en" }) {
  const en = lang === "en";
  if (status === "EN_ATTENTE_PAIEMENT" && expired) return <span className="badge badge-neutral">{en ? "Payment window passed" : "Délai dépassé"}</span>;
  if (status === "EN_ATTENTE_PAIEMENT" && proof) return <span className="badge badge-brand">{en ? "Payment being checked" : "Paiement à vérifier"}</span>;
  const cls = { EN_ATTENTE_PAIEMENT: "badge-warn", CONFIRMEE: "badge-ok", TERMINEE: "badge-neutral", ANNULEE: "badge-bad", EXPIREE: "badge-neutral" }[status] ?? "badge-neutral";
  return <span className={`badge ${cls}`}>{(en ? EN[status] : STATUS_LABEL[status]) ?? status}</span>;
}
