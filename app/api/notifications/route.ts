import { inbox } from "@/lib/notify/inbox";

// Notifications de la personne connectée (cloche). Lecture seule ; jamais mise en cache.
export async function GET(req: Request) {
  const scope = new URL(req.url).searchParams.get("scope") === "staff" ? "staff" : "client";
  const data = await inbox(scope, 15);
  if (!data) return Response.json({ error: "non connecté" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return Response.json(data, { headers: { "Cache-Control": "no-store, private" } });
}
