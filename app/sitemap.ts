export const dynamic = "force-dynamic";
import type { MetadataRoute } from "next";
import { query } from "@/lib/db";
import { getResidenceList } from "@/lib/residences";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const apts = await query<{ slug: string; updated_at: Date | null }>(
    `SELECT slug, updated_at FROM apartments WHERE published AND NOT archived ORDER BY id`);
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/appartements`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/residences`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}/galerie`, changeFrequency: "weekly", priority: 0.6 },
    ...(await getResidenceList()).map((r) => ({ url: `${base}/residences/${r.slug}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...apts.map((a) => ({ url: `${base}/appartements/${a.slug}`, lastModified: a.updated_at ?? undefined, changeFrequency: "daily" as const, priority: 0.8 })),
    { url: `${base}/suivi`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
