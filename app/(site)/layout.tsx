import Link from "next/link";
import { MessageCircle, Phone, Mail, MapPin, ArrowUp } from "lucide-react";
import { getSettings } from "@/lib/data";
import { currentClient } from "@/lib/client-auth";
import NotificationBell from "@/components/NotificationBell";
import LangSwitch from "@/components/LangSwitch";
import { PrefsProvider } from "@/components/Prefs";
import { getI18n } from "@/lib/prefs";
import { hz } from "@/lib/i18n-hz";
import { getResidenceList } from "@/lib/residences";
import SiteHeader from "@/components/horizon/SiteHeader";
import Reveal from "@/components/horizon/Reveal";
import ThemeToggle from "@/components/ThemeToggle";
import SmoothScroll from "@/components/horizon/SmoothScroll";
import Grain from "@/components/horizon/Grain";
import "./site.css";
import "./chic.css";
import "./galerie.css";
import "./horizon.css";
import "./horizon-wow.css";
import "./horizon-bits.css";
import "./horizon-v7.css";
import "./horizon-v8.css";
import "./horizon-v9.css";
import "./horizon-v10.css";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [s, me, { t, prefs, lang }, residences] = await Promise.all([getSettings(), currentClient(), getI18n(), getResidenceList()]);
  const h = hz(lang);
  const wa = s.whatsapp ? `https://wa.me/${s.whatsapp}` : null;
  const links = [
    { href: "/appartements", label: h.navApartments },
    { href: "/residences", label: h.navResidences },
    { href: "/galerie", label: lang === "en" ? "Gallery" : "Galerie" },
    { href: "/#experience", label: h.navExperience },
    { href: "/suivi", label: h.navTrackShort },
  ];
  return (
    <PrefsProvider value={prefs}>
      <div className="site-root hz">
        <a href="#contenu" className="hz-skip">{lang === "en" ? "Skip to content" : "Aller au contenu"}</a>
        <SiteHeader brand={s.name} links={links}
          account={me ? { href: "/compte", label: h.navMyAccount } : { href: "/compte/connexion", label: h.navAccount }}
          extras={me ? <NotificationBell scope="client" allHref="/compte/notifications" /> : null}
          menuLabels={{ open: h.menu, close: h.closeMenu, nav: h.mainNav }}
          switches={<><LangSwitch /><ThemeToggle /></>} />
        <main id="contenu">{children}</main>
        <footer className="hz-foot">
          <div className="hz-wrap hz-foot-grid">
            <div className="hz-foot-brand">
              <Link href="/" className="hz-foot-word">{s.name}</Link>
              <p>{(lang === "en" ? s.tagline_en : s.tagline) ?? h.footTag}</p>
              {s.address && <p className="hz-foot-addr"><MapPin aria-hidden />{s.address}</p>}
            </div>
            <nav className="hz-foot-col" aria-label={h.footNav}>
              <p className="hz-caps">{h.footNav}</p>
              {links.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
              <Link href={me ? "/compte" : "/compte/connexion"}>{me ? h.navMyAccount : h.navAccount}</Link>
            </nav>
            {residences.length > 0 && (
              <nav className="hz-foot-col" aria-label={h.footRes}>
                <p className="hz-caps">{h.footRes}</p>
                {residences.map((r) => <Link key={r.id} href={`/residences/${r.slug}`}>{r.name}<small>{r.neighborhood}</small></Link>)}
              </nav>
            )}
            <div className="hz-foot-col">
              <p className="hz-caps">{h.footContact}</p>
              {wa && <a href={wa} target="_blank" rel="noopener" className="hz-foot-wa"><MessageCircle aria-hidden />WhatsApp</a>}
              {s.phone && <a href={`tel:${s.phone.replace(/\s/g, "")}`}><Phone aria-hidden />{s.phone}</a>}
              {s.email && <a href={`mailto:${s.email}`}><Mail aria-hidden />{s.email}</a>}
            </div>
          </div>
          <div className="hz-wrap hz-foot-legal">
            <span>© {new Date().getFullYear()} {s.name} · {h.heroPlace}. {h.footRights}</span>
            <span>{h.footSecure} · {t.footPlace}</span>
            <a href="#top" className="hz-foot-top">{h.footTop}<ArrowUp aria-hidden /></a>
          </div>
        </footer>
        {wa && (
          <a href={wa} className="hz-wa-float" target="_blank" rel="noopener" aria-label={t.writeWa}><MessageCircle aria-hidden /></a>
        )}
        <Reveal />
        <SmoothScroll />
        <Grain />
      </div>
    </PrefsProvider>
  );
}
