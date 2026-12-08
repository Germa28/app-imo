"use server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, query } from "@/lib/db";
import { passwordProblem } from "@/lib/auth";
import { CLIENT_COOKIE, currentClient, requireClient, samePhone, setClientCookie } from "@/lib/client-auth";
import { clientIp } from "@/lib/request";
import { pool } from "@/lib/db";
import { onWelcome, onBookingCancelled } from "@/lib/notify/events";
import { kickOutbox } from "@/lib/notify/kick";

type State = { error?: string; ok?: string; email?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const DUMMY_HASH = "$2b$10$UjFOTBJnWu0UFR9Yo8qZMeM5OfqVWTJZleWrLUM/fTSSqfFAi2NJq";
const safeNext = (n: string) => (/^\/(compte|reservation|appartements)(\/|$|\?)/.test(n) ? n : "/compte");

/** Rattache une réservation au compte si la personne prouve qu'elle en est la cliente (référence + même téléphone). */
async function attachBooking(clientId: number, reference: string, phone: string): Promise<string | null> {
  const b = await one(`SELECT b.id, c.phone, c.password_hash IS NOT NULL AS owned, b.client_id
                       FROM bookings b JOIN clients c ON c.id = b.client_id WHERE b.reference = $1`, [reference.toUpperCase()]);
  if (!b) return "Référence introuvable.";
  if (b.client_id === clientId) return null;
  if (b.owned) return "Cette réservation appartient déjà à un autre compte.";
  if (!samePhone(b.phone, phone)) return "Le numéro de téléphone ne correspond pas à celui de la réservation.";
  await query(`UPDATE bookings SET client_id = $2, updated_at = now() WHERE id = $1`, [b.id, clientId]);
  // l'historique des notifications de cette réservation suit le client dans son compte
  await query(`UPDATE notifications SET client_id = $2 WHERE booking_id = $1 AND client_id = $3`, [b.id, clientId, b.client_id]);
  return null;
}

export async function signupAction(_p: State, fd: FormData): Promise<State> {
  if (str(fd, "website")) return { error: "Une erreur est survenue." };
  const fullName = str(fd, "fullName").slice(0, 120), phone = str(fd, "phone").slice(0, 40);
  const email = str(fd, "email").toLowerCase().slice(0, 200), password = String(fd.get("password") ?? "");
  if (!fullName) return { error: "Indiquez votre nom." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Adresse e-mail invalide." };
  if (phone.replace(/\D/g, "").length < 8) return { error: "Numéro de téléphone invalide." };
  const pb = passwordProblem(password);
  if (pb) return { error: pb, email };
  const ip = await clientIp();
  if (ip) {
    const [{ n }] = await query(`SELECT count(*)::int AS n FROM clients WHERE signup_ip = $1 AND account_created_at > now() - interval '1 hour'`, [ip]);
    if (n >= 5) return { error: "Trop d'inscriptions depuis cette connexion. Réessayez plus tard." };
  }
  const exists = await one(`SELECT 1 FROM clients WHERE lower(email) = $1 AND password_hash IS NOT NULL`, [email]);
  if (exists) return { error: "Un compte existe déjà avec cet e-mail. Connectez-vous.", email };

  const c = await one(`INSERT INTO clients (full_name, phone, email, password_hash, account_created_at, signup_ip)
                       VALUES ($1,$2,$3,$4, now(), $5) RETURNING id, session_version`,
    [fullName, phone, email, await bcrypt.hash(password, 12), ip]);
  const ref = str(fd, "ref");
  if (ref) await attachBooking(c!.id, ref, phone); // silencieux : l'inscription réussit dans tous les cas
  await onWelcome(pool, c!.id);
  kickOutbox();
  await setClientCookie(c!.id, c!.session_version);
  redirect(ref ? `/reservation/${ref.toUpperCase()}` : "/compte?bienvenue=1");
}

export async function clientLoginAction(_p: State, fd: FormData): Promise<State> {
  const email = str(fd, "email").toLowerCase().slice(0, 200);
  const ip = await clientIp();
  const key = `client:${email}`;
  const [{ by_email, by_ip }] = await query(`
    SELECT count(*) FILTER (WHERE email = $1) AS by_email, count(*) FILTER (WHERE ip = $2 AND email LIKE 'client:%') AS by_ip
    FROM login_attempts WHERE NOT success AND created_at > now() - interval '15 minutes'`, [key, ip ?? "?"]);
  if (by_email >= 5 || (ip && by_ip >= 20)) return { error: "Trop de tentatives. Réessayez dans 15 minutes.", email };
  const c = await one(`SELECT id, password_hash, session_version FROM clients
                       WHERE lower(email) = $1 AND password_hash IS NOT NULL AND active`, [email]);
  const ok = await bcrypt.compare(String(fd.get("password") ?? ""), c?.password_hash ?? DUMMY_HASH);
  await query(`INSERT INTO login_attempts (email, ip, success) VALUES ($1,$2,$3)`, [key, ip, !!(c && ok)]);
  if (!c || !ok) return { error: "E-mail ou mot de passe incorrect.", email };
  await query(`UPDATE clients SET last_login_at = now() WHERE id = $1`, [c.id]);
  await setClientCookie(c.id, c.session_version);
  redirect(safeNext(str(fd, "next")));
}

export async function clientLogoutAction() {
  (await cookies()).delete(CLIENT_COOKIE);
  redirect("/");
}

export async function attachAction(_p: State, fd: FormData): Promise<State> {
  const me = await requireClient();
  const ref = str(fd, "reference").toUpperCase();
  if (!/^RES-[A-Z0-9]{6}$/.test(ref)) return { error: "La référence ressemble à RES-ABC123." };
  const err = await attachBooking(me.id, ref, str(fd, "phone") || me.phone);
  if (err) return { error: err };
  revalidatePath("/compte");
  return { ok: "Réservation ajoutée à votre compte." };
}

/** Ajoute la réservation consultée à son compte (depuis la page de paiement). */
export async function attachFromPaymentAction(fd: FormData) {
  const me = await currentClient();
  const ref = str(fd, "reference").toUpperCase();
  if (!me) redirect(`/compte/connexion?next=/reservation/${ref}`);
  await attachBooking(me.id, ref, me.phone);
  revalidatePath(`/reservation/${ref}`);
}

export async function updateProfileAction(_p: State, fd: FormData): Promise<State> {
  const me = await requireClient();
  const fullName = str(fd, "fullName").slice(0, 120), phone = str(fd, "phone").slice(0, 40);
  if (!fullName || phone.replace(/\D/g, "").length < 8) return { error: "Nom et téléphone obligatoires." };
  await query(`UPDATE clients SET full_name = $2, phone = $3 WHERE id = $1`, [me.id, fullName, phone]);
  revalidatePath("/compte", "layout");
  return { ok: "Profil enregistré." };
}

export async function clientPasswordAction(_p: State, fd: FormData): Promise<State> {
  const me = await requireClient();
  const row = await one(`SELECT password_hash FROM clients WHERE id = $1`, [me.id]);
  if (!(await bcrypt.compare(String(fd.get("current") ?? ""), row.password_hash))) return { error: "Mot de passe actuel incorrect." };
  const next = String(fd.get("next") ?? "");
  const pb = passwordProblem(next);
  if (pb) return { error: pb };
  if (next !== String(fd.get("confirm") ?? "")) return { error: "Les deux mots de passe ne correspondent pas." };
  const r = await one(`UPDATE clients SET password_hash = $2, session_version = session_version + 1 WHERE id = $1 RETURNING session_version`,
    [me.id, await bcrypt.hash(next, 12)]);
  await setClientCookie(me.id, r!.session_version);
  return { ok: "Mot de passe changé. Vos autres appareils ont été déconnectés." };
}

/** Le client peut annuler une réservation qu'il n'a pas encore payée : les dates sont libérées. */
export async function clientCancelAction(fd: FormData) {
  const me = await requireClient();
  const ref = str(fd, "reference").toUpperCase();
  const r = await one(`UPDATE bookings SET status = 'ANNULEE', cancelled_by_client = true, updated_at = now()
                       WHERE reference = $1 AND client_id = $2 AND status = 'EN_ATTENTE_PAIEMENT' AND proof_sent_at IS NULL
                       RETURNING id`, [ref, me.id]);
  if (r) {
    await query(`INSERT INTO activity_log (action, entity, entity_id, details) VALUES ('annulée par le client', 'booking', $1, $2)`, [r.id, me.email]);
    await onBookingCancelled(pool, r.id, "client");
    kickOutbox();
  }
  revalidatePath("/", "layout");
}

export async function notifPrefsAction(_p: State, fd: FormData): Promise<State> {
  const me = await requireClient();
  await query(`UPDATE clients SET notify_email = $2, notify_whatsapp = $3 WHERE id = $1`, [me.id, fd.get("email") === "on", fd.get("whatsapp") === "on"]);
  return { ok: "Préférences enregistrées. Les notifications restent toujours visibles dans la cloche." };
}
