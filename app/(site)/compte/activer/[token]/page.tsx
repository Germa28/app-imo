import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getI18n } from "@/lib/prefs";
import { pool } from "@/lib/db";
import { findBySetupToken } from "@/lib/client-setup";
import ActivateForm from "@/components/ActivateForm";

export const metadata: Metadata = { title: "Activer mon espace", robots: { index: false } };

export default async function Activate({ params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  const c = await findBySetupToken(pool, token);
  if (!c) notFound();
  const en = (await getI18n()).lang === "en";
  return (
    <div className="auth-wrap">
      <div className="card pad" style={{ width: "100%", maxWidth: 460 }}>
        <h1 style={{ fontSize: 28, marginBottom: 6 }}>{en ? "Hello" : "Bonjour"} {String(c.full_name).split(" ")[0]}</h1>
        <p className="muted" style={{ marginTop: 0 }}>{en ? "Your guest space is ready: your bookings, your receipts and, 2 days before arrival, your guide (exact address, access, Wi-Fi). Choose a password to access it." : "Votre espace client est prêt : vos réservations, vos reçus et, 2 jours avant l'arrivée, votre guide (adresse exacte, accès, Wi-Fi). Choisissez un mot de passe pour y accéder."}</p>
        <ActivateForm token={token} hasEmail={!!c.email} phone={c.phone} email={c.email} />
      </div>
    </div>
  );
}
