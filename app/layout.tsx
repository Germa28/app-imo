import "@fontsource-variable/bodoni-moda";
import "@fontsource-variable/manrope";
import "@fontsource-variable/cormorant-garamond";
import "@fontsource-variable/jost";
import "@fontsource/dm-serif-display";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/syne";
import "@fontsource-variable/inter";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/outfit";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "@fontsource-variable/sora";
import "@fontsource-variable/urbanist";
import "@fontsource-variable/playfair-display";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { getSettings } from "@/lib/data";
import { palette, themeCss } from "@/lib/theme";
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
        {/* charte choisie dans Paramètres → Identité visuelle */}
        <style dangerouslySetInnerHTML={{ __html: themeCss(s.brand_color, s.accent_color, s.font_pair, s.ambiance) }} />
      </head>
      <body>
        {process.env.DEMO_MODE === "1" && <div className="demo-banner">Version de démonstration · données fictives</div>}
        {children}<RegisterSW /></body>
    </html>
  );
}
