export const dynamic = "force-dynamic";
import type { MetadataRoute } from "next";
import { getSettings } from "@/lib/data";
import { palette } from "@/lib/theme";

// Rend le site installable sur le téléphone (« Ajouter à l'écran d'accueil »).
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const s = await getSettings();
  const p = palette(s.brand_color, s.accent_color);
  return {
    name: s.name,
    short_name: s.name.length > 14 ? s.name.split(" ")[0] : s.name,
    description: s.tagline ?? "Appartements meublés",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F8F6F2",
    theme_color: p.brand,
    lang: "fr",
    icons: [
      { src: "/app-icon/192", sizes: "192x192", type: "image/png" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Suivre ma réservation", url: "/suivi" },
      { name: "Administration", url: "/admin" },
    ],
  };
}
