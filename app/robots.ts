import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  // DEMO_MODE=1 : site de démonstration, rien n'est indexé par les moteurs de recherche
  if (process.env.DEMO_MODE === "1") return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/compte", "/reservation", "/fiche"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
