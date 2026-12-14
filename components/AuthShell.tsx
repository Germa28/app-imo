// Écran partagé — structure du composant 21st « Sign In Split Screen » (sign-in-6).
import { CalendarCheck, Smartphone, FileText } from "lucide-react";
import { getI18n } from "@/lib/prefs";
import { hz } from "@/lib/i18n-hz";

export default async function AuthShell({ brand, photo, children }: { brand: string; photo?: string | null; children: React.ReactNode }) {
  const a = hz((await getI18n()).lang).auth;
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <aside className="auth-brand">
          {photo && <div className="auth-photo" style={{ backgroundImage: `url(${photo})` }} />}
          <div className="mark"><span>{brand.charAt(0)}</span>{brand}</div>
          <h2>{a.asideTitle}</h2>
          <p style={{ position: "relative", opacity: .85, fontSize: 14.5, margin: "10px 0 0" }}>{a.asideLead}</p>
          <ul>
            <li><CalendarCheck className="ico" aria-hidden /> {a.asideItems[0]}</li>
            <li><Smartphone className="ico" aria-hidden /> {a.asideItems[1]}</li>
            <li><FileText className="ico" aria-hidden /> {a.asideItems[2]}</li>
          </ul>
        </aside>
        <div className="auth-form">{children}</div>
      </div>
    </div>
  );
}
