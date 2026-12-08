import Link from "next/link";
import { MessageCircle, Phone, Mail, MapPin, UserRound, Search } from "lucide-react";
import { getSettings } from "@/lib/data";
import { currentClient } from "@/lib/client-auth";
import NotificationBell from "@/components/NotificationBell";
import LangSwitch from "@/components/LangSwitch";
import { PrefsProvider } from "@/components/Prefs";
import { getI18n } from "@/lib/prefs";
import { Suspense } from "react";
import "./site.css";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [s, me, { t, prefs }] = await Promise.all([getSettings(), currentClient(), getI18n()]);
  const wa = s.whatsapp ? `https://wa.me/${s.whatsapp}` : null;
  return (
    <PrefsProvider value={prefs}>
      <header className="site-header">
        <div className="container">
          <Link href="/" className="logo">
            <span className="logo-mark">{s.name.charAt(0)}</span>
            {s.name}
          </Link>
          <nav className="site-nav" aria-label="Navigation principale">
            <Link href="/#appartements" className="nav-link hide-sm">{t.navApartments}</Link>
            <Link href="/#comment" className="nav-link hide-md">{t.navHow}</Link>
            <Suspense fallback={null}><LangSwitch /></Suspense>
            {!me && <Link href="/suivi" className="nav-link"><Search className="ico-sm" aria-hidden style={{ verticalAlign: -3, marginRight: 6 }} /><span className="hide-sm">{t.navTrack}</span></Link>}
            {me && <NotificationBell scope="client" allHref="/compte/notifications" />}
            {me ? (
              <Link href="/compte" className="account-chip">
                <span className="avatar">{me.fullName.charAt(0).toUpperCase()}</span>
                <span className="label">{t.navMyAccount}</span>
              </Link>
            ) : (
              <Link href="/compte/connexion" className="account-chip">
                <span className="avatar"><UserRound className="ico-sm" aria-hidden /></span>
                <span className="label">{t.navAccount}</span>
              </Link>
            )}
            {wa && (
              <a href={wa} className="btn btn-wa btn-sm" target="_blank" rel="noopener" aria-label={t.writeWa}>
                <MessageCircle className="ico-sm" aria-hidden /><span className="label">WhatsApp</span>
              </a>
            )}
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="site-footer">
        <div className="container">
          <div>
            <b style={{ color: "var(--ink)", fontFamily: "var(--serif)", fontSize: 18 }}>{s.name}</b>
            {s.address && <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}><MapPin className="ico-sm" aria-hidden />{s.address}</div>}
          </div>
          <div style={{ display: "grid", gap: 4 }}>
            {s.phone && <div style={{ display: "flex", gap: 6, alignItems: "center" }}><Phone className="ico-sm" aria-hidden />{s.phone}</div>}
            {s.email && <div style={{ display: "flex", gap: 6, alignItems: "center" }}><Mail className="ico-sm" aria-hidden /><a href={`mailto:${s.email}`}>{s.email}</a></div>}
          </div>
          <div style={{ display: "grid", gap: 4 }}>
            <Link href="/suivi">{t.footTrack}</Link>
            <Link href={me ? "/compte" : "/compte/connexion"}>{t.footAccount}</Link>
            <span className="tiny">© {new Date().getFullYear()} {s.name}</span>
          </div>
        </div>
      </footer>
    </PrefsProvider>
  );
}
