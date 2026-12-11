import "./globals.css";
import type { Metadata, Viewport } from "next";
import { getSettings } from "@/lib/data";
import { palette, themeCss, fontPreloads } from "@/lib/theme";
import RegisterSW from "@/components/RegisterSW";
import { getPrefs } from "@/lib/prefs";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
    title: { default: s.name, template: `%s · ${s.name}` },
    manifest: "/manifest.webmanifest",
    ...(process.env.DEMO_MODE === "1" ? { robots: { index: false, follow: false } } : {}),
    appleWebApp: { capable: true, title: s.name, statusBarStyle: "default" },
    openGraph: { siteName: s.name, locale: "fr_FR", type: "website", title: s.name, description: s.tagline ?? undefined, images: ["/og-accueil"] },
    description: s.tagline ?? undefined,
    icons: { icon: [{ url: "/brand-icon", type: "image/svg+xml" }], apple: [{ url: "/app-icon/180" }] },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const s = await getSettings();
  return { width: "device-width", initialScale: 1, themeColor: palette(s.brand_color, s.accent_color).brand };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [s, p] = await Promise.all([getSettings(), getPrefs()]);
  return (
    <html lang={p.lang} data-motion={s.photo_motion === false ? "off" : "on"} suppressHydrationWarning>
      <head>
        {/* mode sombre choisi par le visiteur (ou celui de son téléphone), appliqué avant l'affichage */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("theme");if(!t)t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}` }} />
        {/* seule la police choisie dans la charte est chargée, en priorité */}
        {fontPreloads(s.font_pair).map((f) => <link key={f} rel="preload" href={f} as="font" type="font/woff2" crossOrigin="anonymous" />)}
        {/* charte choisie dans Paramètres → Identité visuelle */}
        <style dangerouslySetInnerHTML={{ __html: themeCss(s.brand_color, s.accent_color, s.font_pair, s.ambiance) }} />
      </head>
      <body id="top">
        {process.env.DEMO_MODE === "1" && <div className="demo-banner">Version de démonstration · données fictives</div>}
        {children}<RegisterSW /></body>
    </html>
  );
}
