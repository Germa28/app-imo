"use server";
import { redirect } from "next/navigation";
import { createBooking, BookingError } from "@/lib/bookings";
import { one, query } from "@/lib/db";
import { clientIp } from "@/lib/request";
import { startCheckout } from "@/lib/gateway";
import { currentClient } from "@/lib/client-auth";
import { pool } from "@/lib/db";
import { onProofSubmitted } from "@/lib/notify/events";
import { kickOutbox } from "@/lib/notify/kick";
import { findPromo } from "@/lib/pricing-db";
import type { Promo } from "@/lib/pricing";
import { parsePicks } from "@/lib/services";

export type BookState = { error?: string } | undefined;

export async function bookAction(_prev: BookState, fd: FormData): Promise<BookState> {
  let reference: string;
  // champ piège invisible : seuls les robots le remplissent
  if (String(fd.get("website") ?? "") !== "") return { error: "Une erreur est survenue. Réessayez." };
  try {
    const mode = fd.get("mode") === "mois" ? "mois" : "nuit";
    const r = await createBooking({
      apartmentId: Number(fd.get("apartmentId")),
      mode,
      startDate: String(fd.get("startDate") ?? ""),
      endDate: mode === "nuit" ? String(fd.get("endDate") ?? "") : undefined,
      months: mode === "mois" ? Number(fd.get("months")) : undefined,
      guests: Number(fd.get("guests") || 1),
      fullName: String(fd.get("fullName") ?? ""),
      phone: String(fd.get("phone") ?? ""),
      email: String(fd.get("email") ?? ""),
      message: String(fd.get("message") ?? ""),
      clientIp: await clientIp(),
      accountClientId: (await currentClient())?.id ?? null,
      promoCode: String(fd.get("promoCode") ?? "") || null,
      services: parsePicks(String(fd.get("services") ?? "")),
    });
    reference = r.reference;
    kickOutbox();
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    console.error(e);
    return { error: "Une erreur est survenue. Réessayez ou contactez-nous sur WhatsApp." };
  }
  redirect(`/reservation/${reference}`);
}

export type PromoState = { promo?: Promo; error?: string } | undefined;

/** Vérifie un code promo saisi dans le formulaire de réservation (limité contre les essais en série). */
export async function checkPromoAction(_p: PromoState, fd: FormData): Promise<PromoState> {
  const ip = (await clientIp()) ?? "?";
  const [{ n }] = await query(`SELECT count(*)::int AS n FROM login_attempts WHERE email = 'promo' AND ip = $1 AND NOT success AND created_at > now() - interval '15 minutes'`, [ip]);
  if (n >= 10) return { error: "Trop d'essais. Réessayez dans 15 minutes." };
  const r = await findPromo(String(fd.get("code") ?? ""));
  await query(`INSERT INTO login_attempts (email, ip, success) VALUES ('promo', $1, $2)`, [ip, !("error" in r)]);
  return "error" in r ? { error: r.error } : { promo: r.promo };
}

export type ProofState = { ok?: boolean; error?: string } | undefined;

/** Le client déclare avoir payé : moyen utilisé + ID de transaction. */
export async function proofAction(_prev: ProofState, fd: FormData): Promise<ProofState> {
  const reference = String(fd.get("reference") ?? "");
  const methodId = Number(fd.get("methodId")) || null;
  const proof = String(fd.get("proof") ?? "").trim().slice(0, 80);
  if (!methodId) return { error: "Choisissez le moyen de paiement utilisé." };
  const method = await one<{ kind: string }>("SELECT kind FROM payment_methods WHERE id = $1 AND active", [methodId]);
  if (!method) return { error: "Moyen de paiement inconnu." };
  if (method.kind !== "ESPECES" && proof.length < 4)
    return { error: "Indiquez l'ID de la transaction reçu par SMS (ou la référence du virement)." };

  const rows = await query(
    `UPDATE bookings SET payment_method_id = $2, proof_reference = $3, proof_sent_at = now(), updated_at = now(),
       -- on prolonge le blocage le temps que l'équipe vérifie le paiement
       expires_at = GREATEST(expires_at, now() + interval '48 hours')
     WHERE reference = $1 AND status = 'EN_ATTENTE_PAIEMENT' AND (expires_at IS NULL OR expires_at > now())
     RETURNING id`,
    [reference, methodId, proof || "Paiement en espèces annoncé"]
  );
  if (rows.length === 0) return { error: "Cette réservation n'attend plus de paiement. Contactez-nous." };
  await onProofSubmitted(pool, rows[0].id);
  kickOutbox();
  return { ok: true };
}

/** Paiement en ligne (si activé) : crée la transaction chez FedaPay et redirige le client. */
export async function payOnlineAction(fd: FormData) {
  const reference = String(fd.get("reference") ?? "").toUpperCase();
  if (!/^RES-[A-Z0-9]{6}$/.test(reference)) return;
  let url: string;
  try {
    url = await startCheckout(reference);
  } catch (e) {
    console.error("payOnline", e);
    redirect(`/reservation/${reference}?erreur=paiement`);
  }
  redirect(url);
}
