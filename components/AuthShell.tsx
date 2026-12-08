// Écran partagé — structure du composant 21st « Sign In Split Screen » (sign-in-6).
import { CalendarCheck, Smartphone, FileText } from "lucide-react";

export default function AuthShell({ brand, photo, children }: { brand: string; photo?: string | null; children: React.ReactNode }) {
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <aside className="auth-brand">
          {photo && <div className="auth-photo" style={{ backgroundImage: `url(${photo})` }} />}
          <div className="mark"><span>{brand.charAt(0)}</span>{brand}</div>
          <h2>Tous vos séjours, au même endroit.</h2>
          <p style={{ position: "relative", opacity: .85, fontSize: 14.5, margin: "10px 0 0" }}>Facultatif : on peut réserver et suivre une réservation sans compte.</p>
          <ul>
            <li><CalendarCheck className="ico" aria-hidden /> Vos réservations et leurs dates</li>
            <li><Smartphone className="ico" aria-hidden /> Paiement Mobile Money en un geste</li>
            <li><FileText className="ico" aria-hidden /> Fiches des appartements à télécharger</li>
          </ul>
        </aside>
        <div className="auth-form">{children}</div>
      </div>
    </div>
  );
}
