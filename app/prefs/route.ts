import { NextResponse } from "next/server";
import { PREFS_COOKIE, getPrefs } from "@/lib/prefs";

// /prefs?lang=en&eur=1&retour=/appartements/xyz : change la langue ou l'affichage en euros, puis revient sur la page.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const cur = await getPrefs();
  const lang = u.searchParams.get("lang") === "en" ? "en" : u.searchParams.get("lang") === "fr" ? "fr" : cur.lang;
  const eur = u.searchParams.has("eur") ? u.searchParams.get("eur") === "1" : cur.eur;
  const back = u.searchParams.get("retour") ?? "/";
  const safe = back.startsWith("/") && !back.startsWith("//") && !back.startsWith("/\\") ? back : "/";
  // redirection relative : fonctionne quel que soit le domaine (SITE_URL n'est pas utilisé ici)
  const res = new NextResponse(null, { status: 303, headers: { Location: safe } });
  res.cookies.set(PREFS_COOKIE, `${lang}.${eur ? 1 : 0}`, { path: "/", maxAge: 365 * 86400, sameSite: "lax", httpOnly: false });
  return res;
}
