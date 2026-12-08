import type { Metadata } from "next";
import { WifiOff } from "lucide-react";
import { getSettings } from "@/lib/data";

export const metadata: Metadata = { title: "Hors ligne", robots: { index: false } };

export default async function Offline() {
  const s = await getSettings();
  return (
    <div className="container" style={{ maxWidth: 560, padding: "80px 20px", textAlign: "center" }}>
      <WifiOff style={{ width: 44, height: 44, color: "var(--brand)" }} aria-hidden />
      <h1 style={{ fontWeight: 500 }}>Pas de connexion</h1>
      <p className="muted">Vérifiez votre connexion internet puis rechargez la page. Vos réservations sont bien enregistrées chez nous.</p>
      {s.phone && <p>Besoin d'aide tout de suite ? Appelez le <b>{s.phone}</b>.</p>}
      <a className="btn btn-primary" href="/">Réessayer</a>
    </div>
  );
}
