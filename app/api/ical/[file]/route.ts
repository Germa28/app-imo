import { one } from "@/lib/db";
import { exportIcal } from "@/lib/ical";
import { getSettings } from "@/lib/data";

// Calendrier public d'un appartement, à coller dans Airbnb / Booking (« Importer un calendrier »).
// L'adresse contient un jeton secret ; elle ne contient que des dates, jamais de nom ni de téléphone.
export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const token = (await params).file.replace(/\.ics$/, "");
  if (!/^[a-f0-9]{32}$/.test(token)) return new Response("Introuvable", { status: 404 });
  const a = await one<{ id: number }>(`SELECT id FROM apartments WHERE ical_token = $1 AND NOT archived`, [token]);
  if (!a) return new Response("Introuvable", { status: 404 });
  const sans = Number(new URL(req.url).searchParams.get("sans")) || null;
  const s = await getSettings();
  return new Response(await exportIcal(a.id, s.name, sans), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
