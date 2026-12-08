import { STATUS_LABEL } from "@/lib/format";

export default function StatusBadge({ status, expired, proof }: { status: string; expired?: boolean; proof?: boolean }) {
  if (status === "EN_ATTENTE_PAIEMENT" && expired) return <span className="badge badge-neutral">Délai dépassé</span>;
  if (status === "EN_ATTENTE_PAIEMENT" && proof) return <span className="badge badge-brand">Paiement à vérifier</span>;
  const cls = { EN_ATTENTE_PAIEMENT: "badge-warn", CONFIRMEE: "badge-ok", TERMINEE: "badge-neutral", ANNULEE: "badge-bad", EXPIREE: "badge-neutral" }[status] ?? "badge-neutral";
  return <span className={`badge ${cls}`}>{STATUS_LABEL[status] ?? status}</span>;
}
