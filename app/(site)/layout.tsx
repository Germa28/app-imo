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
import "./chic.css";
import "./magazine.css";
import "./nuit.css";
import ThemeToggle from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [s, me, { t, prefs }] = await Promise.all([getSettings(), currentClient(), getI18n()]);
  const wa = s.whatsapp ? `https://wa.me/${s.whatsapp}` : null;
  return (
    <PrefsProvider value={prefs}>
      <div className="site-root">
      <header className="site-header">
        <div className="container">
          <Link href="/" className="logo">
            <span className="logo-mark">{s.name.charAt(0)}</span>
            <span className="logo-name">{s.name}</span>
          </Link>
          <nav className="site-nav" aria-label="Navigation principale">
            <Link href="/#appartements" className="nav-link hide-sm">{t.navApartments}</Link>
            <Link href="/#comment" className="nav-link hide-md">{t.navHow}</Link>
            <LangSwitch />
            <ThemeToggle />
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
        <div className="container foot2">
          <div className="f2-brand">
            <b>{s.name}</b>
            <p>{(prefs.lang === "en" ? s.tagline_en : null) ?? s.tagline ?? t.footPlace}</p>
            {s.address && <span className="f2-addr"><MapPin className="ico-sm" aria-hidden />{s.address}</span>}
          </div>
          <nav className="f2-col" aria-label={t.footReach}>
            <h4>{t.footReach}</h4>
            {wa && <a href={wa} target="_blank" rel="noopener"><MessageCircle className="ico-sm" aria-hidden />WhatsApp</a>}
            {s.phone && <a href={`tel:${s.phone.replace(/\s/g, "")}`}><Phone className="ico-sm" aria-hidden />{s.phone}</a>}
            {s.email && <a href={`mailto:${s.email}`}><Mail className="ico-sm" aria-hidden />{s.email}</a>}
          </nav>
          <nav className="f2-col" aria-label={t.footStay}>
            <h4>{t.footStay}</h4>
            <Link href="/#appartements">{t.footApts}</Link>
            <Link href="/suivi">{t.footTrack}</Link>
            <Link href={me ? "/compte" : "/compte/connexion"}>{t.footAccount}</Link>
          </nav>
        </div>
        <div className="container f2-legal">
          <span className="f2-copy">© {new Date().getFullYear()} {s.name}</span>
          <a href="#top" className="f2-top">{t.footTop}</a>
        </div>
      </footer>
      </div>
    </PrefsProvider>
  );
}
