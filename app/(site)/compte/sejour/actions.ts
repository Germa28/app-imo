"use server";
// « Mon séjour » : check-in en ligne, services pendant le séjour, prolongation, signalement, paiements, état des lieux.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, query, pool } from "@/lib/db";
import { requireClient } from "@/lib/client-auth";
import { clientIp } from "@/lib/request";
import { savePrivateImage } from "@/lib/media";
import { UploadError } from "@/lib/uploads";
import { LedgerError } from "@/lib/ledger";
import { requestStayService, requestExtension, quoteExtension, declareChargePayment, cancelCharge } from "@/lib/charges";
import { startChargeCheckout } from "@/lib/gateway";
import { onCheckinDone, onIssueReported } from "@/lib/notify/events-sejour";
import { kickOutbox } from "@/lib/notify/kick";
import { fcfa } from "@/lib/format";

export type SState = { ok?: string; error?: string; info?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** Le séjour doit appartenir au client connecté. */
async function myStay(reference: string) {
  const me = await requireClient();
  const b = await one(`SELECT * FROM bookings WHERE reference = $1 AND client_id = $2`, [reference.toUpperCase(), me.id]);
  if (!b) throw new LedgerError("Séjour introuvable dans votre espace.");
  return { me, b };
}
const refresh = (ref: string) => revalidatePath(`/compte/sejour/${ref}`);

async function run(fn: () => Promise<SState>): Promise<SState> {
  try { return await fn(); } catch (e) {
    if (e instanceof LedgerError || e instanceof UploadError) return { error: e.message };
    console.error("sejour", e);
    return { error: "Une erreur est survenue. Réessayez ou écrivez-nous sur WhatsApp." };
  }
}

export async function checkinAction(_p: SState, fd: FormData): Promise<SState> {
  return run(async () => {
    const { b } = await myStay(str(fd, "reference"));
    if (!["CONFIRMEE"].includes(b.status)) return { error: "Le check-in s'ouvre une fois la réservation confirmée." };
    const arrival = str(fd, "arrival_time").slice(0, 5);
    if (!/^\d{2}:\d{2}$/.test(arrival)) return { error: "Indiquez votre heure d'arrivée." };
    const idType = ["CNI", "PASSEPORT", "PERMIS", "AUTRE"].includes(str(fd, "id_type")) ? str(fd, "id_type") : "AUTRE";
    const existing = await one(`SELECT id_doc_path FROM booking_checkins WHERE booking_id = $1`, [b.id]);
    const file = fd.get("id_doc");
    let docPath: string | null = existing?.id_doc_path ?? null;
    if (file instanceof File && file.size > 0) docPath = await savePrivateImage(Buffer.from(await file.arrayBuffer()), `checkin/${b.id}`);
    if (!docPath) return { error: "Ajoutez une photo de votre pièce d'identité." };
    if (fd.get("accept") !== "on") return { error: "Acceptez le contrat pour terminer le check-in." };
    const signature = str(fd, "signature").slice(0, 120);
    if (signature.length < 3) return { error: "Écrivez votre nom complet pour signer." };
    await query(`INSERT INTO booking_checkins (booking_id, arrival_time, id_type, id_doc_path, guests_names, contract_accepted_at, signature_name, signer_ip, updated_at)
      VALUES ($1,$2,$3,$4,$5, now(), $6, $7, now())
      ON CONFLICT (booking_id) DO UPDATE SET arrival_time = EXCLUDED.arrival_time, id_type = EXCLUDED.id_type, id_doc_path = EXCLUDED.id_doc_path,
        guests_names = EXCLUDED.guests_names, contract_accepted_at = COALESCE(booking_checkins.contract_accepted_at, now()),
        signature_name = EXCLUDED.signature_name, signer_ip = EXCLUDED.signer_ip, updated_at = now()`,
      [b.id, arrival, idType, docPath, str(fd, "guests_names").slice(0, 400) || null, signature, await clientIp()]);
    if (!existing) await onCheckinDone(pool, b.id);
    kickOutbox();
    refresh(b.reference);
    return { ok: "Check-in terminé. À très vite !" };
  });
}

export async function requestServiceAction(_p: SState, fd: FormData): Promise<SState> {
  return run(async () => {
    const { b } = await myStay(str(fd, "reference"));
    const ch = await requestStayService(b.id, Number(fd.get("serviceId")), Number(fd.get("qty") || 1), str(fd, "date") || null);
    kickOutbox();
    refresh(b.reference);
    return { ok: `Demande enregistrée : ${fcfa(ch.amount)} à payer ci-dessous pour la valider.` };
  });
}

export async function quoteExtensionAction(_p: SState, fd: FormData): Promise<SState> {
  return run(async () => {
    const { b } = await myStay(str(fd, "reference"));
    const q = await quoteExtension(b.id, str(fd, "new_end"));
    if (!q.ok) return { error: q.error };
    if (fd.get("confirm") === "1") {
      await requestExtension(b.id, str(fd, "new_end"));
      kickOutbox();
      refresh(b.reference);
      return { ok: `Prolongation demandée : payez ${fcfa(q.amount)} ci-dessous et c'est confirmé.` };
    }
    return { info: `${q.label} : ${fcfa(q.amount)}. L'appartement est libre.` };
  });
}

export async function reportIssueAction(_p: SState, fd: FormData): Promise<SState> {
  return run(async () => {
    const { b } = await myStay(str(fd, "reference"));
    const text = str(fd, "description").slice(0, 1000);
    if (text.length < 5) return { error: "Décrivez le problème en quelques mots." };
    const [{ n }] = await query(`SELECT count(*)::int AS n FROM maintenance_tasks WHERE booking_id = $1 AND from_client AND created_at > now() - interval '1 hour'`, [b.id]);
    if (n >= 5) return { error: "Plusieurs signalements viennent d'être envoyés. Écrivez-nous sur WhatsApp en cas d'urgence." };
    const file = fd.get("photo");
    const photo = file instanceof File && file.size > 0 ? await savePrivateImage(Buffer.from(await file.arrayBuffer()), `signalements/${b.id}`) : null;
    const urgency = fd.get("urgent") === "on" ? "URGENTE" : "NORMALE";
    const t = await one(`INSERT INTO maintenance_tasks (apartment_id, description, booking_id, from_client, photo_url, urgency, planned_date)
      VALUES ($1,$2,$3,true,$4,$5,CURRENT_DATE) RETURNING id`, [b.apartment_id, text, b.id, photo, urgency]);
    await onIssueReported(pool, t.id);
    kickOutbox();
    refresh(b.reference);
    return { ok: "Signalement envoyé. Notre équipe vous recontacte rapidement." };
  });
}

export async function payChargeOnlineAction(fd: FormData) {
  const me = await requireClient();
  const id = Number(fd.get("chargeId"));
  const ref = str(fd, "reference");
  let url: string;
  try { url = await startChargeCheckout(id, me.id); } catch (e) {
    console.error("charge checkout", e);
    redirect(`/compte/sejour/${ref}?erreur=paiement`);
  }
  redirect(url);
}

export async function declareChargeAction(_p: SState, fd: FormData): Promise<SState> {
  return run(async () => {
    const { b } = await myStay(str(fd, "reference"));
    const id = Number(fd.get("chargeId"));
    const ch = await one(`SELECT id FROM charges WHERE id = $1 AND booking_id = $2`, [id, b.id]);
    if (!ch) return { error: "Paiement introuvable." };
    const methodId = Number(fd.get("methodId"));
    const m = await one(`SELECT kind FROM payment_methods WHERE id = $1 AND active`, [methodId]);
    if (!m) return { error: "Choisissez le moyen de paiement utilisé." };
    const proof = str(fd, "proof");
    if (m.kind !== "ESPECES" && proof.length < 4) return { error: "Indiquez l'ID de la transaction reçu par SMS." };
    if (!(await declareChargePayment(id, methodId, proof || "Espèces annoncées"))) return { error: "Cette somme n'attend plus de paiement." };
    refresh(b.reference);
    return { ok: "Merci ! Nous vérifions le paiement et vous confirmons très vite." };
  });
}

export async function cancelChargeAction(fd: FormData) {
  const { b } = await myStay(str(fd, "reference"));
  const id = Number(fd.get("chargeId"));
  const ch = await one(`SELECT id FROM charges WHERE id = $1 AND booking_id = $2 AND kind <> 'LOYER' AND status = 'A_PAYER'`, [id, b.id]);
  if (ch) await cancelCharge(id);
  refresh(b.reference);
}

export async function signInspectionAction(_p: SState, fd: FormData): Promise<SState> {
  return run(async () => {
    const { b } = await myStay(str(fd, "reference"));
    const sig = str(fd, "signature").slice(0, 120);
    if (sig.length < 3) return { error: "Écrivez votre nom complet pour valider." };
    const r = await query(`UPDATE inspections SET client_signed_at = now(), client_signature = $3, client_comment = $4
      WHERE id = $1 AND booking_id = $2 AND client_signed_at IS NULL RETURNING id`, [Number(fd.get("inspectionId")), b.id, sig, str(fd, "comment").slice(0, 1000) || null]);
    if (!r.length) return { error: "Cet état des lieux est déjà validé." };
    refresh(b.reference);
    return { ok: "État des lieux validé. Merci !" };
  });
}
