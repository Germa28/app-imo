import type { Metadata } from "next";
import { WifiOff } from "lucide-react";
import { getSettings } from "@/lib/data";
import { getI18n } from "@/lib/prefs";

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getI18n();
  return { title: lang === "en" ? "Offline" : "Hors ligne", robots: { index: false } };
}

export default async function Offline() {
  const [s, { lang }] = await Promise.all([getSettings(), getI18n()]);
  const en = lang === "en";
  return (
    <div className="container" style={{ maxWidth: 560, padding: "80px 20px", textAlign: "center" }}>
      <WifiOff style={{ width: 44, height: 44, color: "var(--brand)" }} aria-hidden />
      <h1 style={{ fontWeight: 500 }}>{en ? "No connection" : "Pas de connexion"}</h1>
      <p className="muted">{en ? "Check your internet connection, then reload the page. Your bookings are safely saved with us." : "Vérifiez votre connexion internet puis rechargez la page. Vos réservations sont bien enregistrées chez nous."}</p>
      {s.phone && <p>{en ? "Need help right away? Call " : "Besoin d'aide tout de suite ? Appelez le "}<b>{s.phone}</b>.</p>}
      <a className="btn btn-primary" href="/">{en ? "Try again" : "Réessayer"}</a>
    </div>
  );
}
