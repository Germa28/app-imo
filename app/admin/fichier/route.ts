// Fichiers privés (pièces d'identité, photos de signalement) : réservés à l'équipe connectée.
import { currentUser, can } from "@/lib/auth";
import { getFile } from "@/lib/storage";

export async function GET(req: Request) {
  const u = await currentUser();
  if (!u || !can(u, "bookings.view")) return new Response("Accès refusé", { status: 403 });
  const p = new URL(req.url).searchParams.get("p") ?? "";
  if (!/^private\/[a-z0-9/_-]+\/[a-z0-9-]+\.(jpg|pdf)$/i.test(p) || p.includes("..")) return new Response("Introuvable", { status: 404 });
  const data = await getFile(p);
  if (!data) return new Response("Introuvable", { status: 404 });
  return new Response(data as BodyInit, { headers: {
    "Content-Type": p.endsWith(".pdf") ? "application/pdf" : "image/jpeg",
    "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex", "Content-Disposition": "inline",
  } });
}
