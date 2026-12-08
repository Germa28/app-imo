"use server";
import { redirect } from "next/navigation";
import { one, query } from "@/lib/db";
import { samePhone } from "@/lib/client-auth";
import { clientIp } from "@/lib/request";

type State = { error?: string } | undefined;

/** Retrouver sa réservation sans compte : référence + numéro de téléphone utilisé pour réserver. */
export async function trackAction(_p: State, fd: FormData): Promise<State> {
  const ref = String(fd.get("reference") ?? "").trim().toUpperCase().replace(/\s/g, "");
  const phone = String(fd.get("phone") ?? "");
  const ip = (await clientIp()) ?? "?";
  const [{ n }] = await query(`SELECT count(*)::int AS n FROM login_attempts WHERE email = 'suivi' AND ip = $1 AND NOT success AND created_at > now() - interval '15 minutes'`, [ip]);
  if (n >= 10) return { error: "Trop d'essais. Réessayez dans 15 minutes ou écrivez-nous sur WhatsApp." };
  const b = /^RES-[A-Z0-9]{6}$/.test(ref) ? await one(`SELECT c.phone FROM bookings b JOIN clients c ON c.id = b.client_id WHERE b.reference = $1`, [ref]) : null;
  const ok = !!b && samePhone(b.phone, phone);
  await query(`INSERT INTO login_attempts (email, ip, success) VALUES ('suivi', $1, $2)`, [ip, ok]);
  // même message dans les deux cas : on ne révèle pas si une référence existe
  if (!ok) return { error: "Aucune réservation ne correspond à cette référence et ce numéro." };
  redirect(`/reservation/${ref}`);
}
