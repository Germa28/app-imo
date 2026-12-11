// Paiement en ligne via FedaPay (MTN MoMo, Moov, Celtiis, cartes).
// DÉSACTIVÉ par défaut : le propriétaire l'active dans Paramètres une fois son compte FedaPay prêt.
//
// Principe de sécurité : on ne croit JAMAIS ce que dit le navigateur ou le webhook.
// Avant d'enregistrer un paiement, on redemande le statut de la transaction à FedaPay
// avec notre clé secrète, et on vérifie le montant et la réservation.
import { FedaPay, Transaction, Webhook } from "fedapay";
import { one, tx } from "./db";
import { decrypt, hasEncKey } from "./crypto";
import { recordBookingPayment, LedgerError } from "./ledger";
import { recordChargePayment } from "./charges";
import { pool } from "./db";
import { onPaymentNeedsAttention } from "./notify/events";
import { processOutbox } from "./notify";

export type GatewayConfig = {
  provider: "FEDAPAY"; environment: "sandbox" | "live"; enabled: boolean;
  secretKey: string | null; webhookSecret: string | null;
};

export async function getGatewayConfig(): Promise<GatewayConfig> {
  const g = await one(`SELECT * FROM payment_gateway WHERE id = 1`);
  const read = (v: string | null) => { try { return v && hasEncKey() ? decrypt(v) : null; } catch { return null; } };
  return {
    provider: "FEDAPAY",
    environment: g?.environment ?? "sandbox",
    enabled: !!g?.enabled,
    secretKey: read(g?.secret_key_enc ?? null),
    webhookSecret: read(g?.webhook_secret_enc ?? null),
  };
}

/** Le bouton « Payer en ligne » n'apparaît que si tout est configuré. */
export async function onlinePaymentReady(): Promise<boolean> {
  const g = await getGatewayConfig();
  return g.enabled && !!g.secretKey && !!process.env.SITE_URL;
}

function configure(g: GatewayConfig) {
  FedaPay.setApiKey(g.secretKey!);
  FedaPay.setEnvironment(g.environment);
  // Uniquement pour les tests automatisés (serveur FedaPay simulé)
  if (process.env.FEDAPAY_API_BASE) FedaPay.setApiBase(process.env.FEDAPAY_API_BASE);
}

/** Crée la transaction chez FedaPay et renvoie l'adresse de la page de paiement. */
export async function startCheckout(reference: string): Promise<string> {
  const g = await getGatewayConfig();
  if (!g.enabled || !g.secretKey) throw new Error("Le paiement en ligne n'est pas activé.");
  const b = await one(`
    SELECT b.id, b.reference, b.due_now, b.status, b.expires_at > now() AS open, c.full_name, c.email, c.phone, a.name AS apt
    FROM bookings b JOIN clients c ON c.id = b.client_id JOIN apartments a ON a.id = b.apartment_id WHERE b.reference = $1`, [reference]);
  if (!b || b.status !== "EN_ATTENTE_PAIEMENT" || !b.open) throw new Error("Cette réservation n'attend plus de paiement.");

  configure(g);
  const [firstname, ...rest] = String(b.full_name).trim().split(/\s+/);
  const t: any = await Transaction.create({
    description: `Réservation ${b.reference} — ${b.apt}`.slice(0, 120),
    amount: b.due_now,
    currency: { iso: "XOF" },
    callback_url: `${process.env.SITE_URL}/reservation/${b.reference}?retour=1`,
    merchant_reference: b.reference,
    custom_metadata: { booking_reference: b.reference },
    customer: { firstname, lastname: rest.join(" ") || firstname, ...(b.email ? { email: b.email } : {}) },
  });
  await one(`UPDATE bookings SET provider_tx_id = $2, updated_at = now() WHERE id = $1 RETURNING id`, [b.id, String(t.id)]);
  const token: any = await t.generateToken();
  return token.url;
}

/**
 * Vérifie une transaction auprès de FedaPay et, si elle est approuvée et conforme,
 * confirme la réservation. Idempotent : peut être appelé plusieurs fois sans double encaissement.
 */
export async function settleTransaction(txId: string): Promise<string> {
  const g = await getGatewayConfig();
  if (!g.secretKey) return "non configuré";
  configure(g);
  const t: any = await Transaction.retrieve(txId);
  if (t.status !== "approved") return `statut ${t.status}`;

  const b = await one(`SELECT id, reference, due_now FROM bookings WHERE provider_tx_id = $1`, [String(t.id)]);
  if (!b) return settleCharge(t);
  const ref = t.merchant_reference ?? t.custom_metadata?.booking_reference;
  if (ref && ref !== b.reference) return "référence incohérente";
  if (Number(t.amount) < b.due_now) return "montant insuffisant";

  try {
    const r = await tx((c) => recordBookingPayment(c, {
      bookingId: b.id, amount: Number(t.amount), method: `En ligne (FedaPay${t.mode ? ` · ${t.mode}` : ""})`,
      reference: t.reference ?? String(t.id), providerTxId: String(t.id),
    }));
    void processOutbox();
    return r.alreadyDone ? "déjà enregistré" : "confirmé";
  } catch (e) {
    // payé mais dates reprises entre-temps : l'équipe doit rembourser ou proposer d'autres dates
    if (e instanceof LedgerError) {
      await onPaymentNeedsAttention(pool, b.id, e.message.charAt(0).toLowerCase() + e.message.slice(1));
      void processOutbox();
      return `à traiter : ${e.message}`;
    }
    throw e;
  }
}

/** Vérifie la signature du webhook (en-tête X-FEDAPAY-SIGNATURE) ; renvoie l'événement ou lève une erreur. */
export async function verifyWebhook(rawBody: string, signature: string | null): Promise<any> {
  const g = await getGatewayConfig();
  if (!g.webhookSecret) throw new Error("Secret de webhook non configuré.");
  if (!signature) throw new Error("Signature absente.");
  return Webhook.constructEvent(rawBody, signature, g.webhookSecret, 300);
}

/** Paiement en ligne d'une somme demandée après la réservation (service, prolongation, loyer). */
export async function startChargeCheckout(chargeId: number, clientId: number): Promise<string> {
  const g = await getGatewayConfig();
  if (!g.enabled || !g.secretKey) throw new Error("Le paiement en ligne n'est pas activé.");
  const ch = await one(`
    SELECT ch.*, b.reference, c.full_name, c.email, a.name AS apt FROM charges ch JOIN bookings b ON b.id = ch.booking_id
    JOIN clients c ON c.id = b.client_id JOIN apartments a ON a.id = b.apartment_id WHERE ch.id = $1 AND b.client_id = $2`, [chargeId, clientId]);
  if (!ch || !["A_PAYER", "DECLAREE"].includes(ch.status)) throw new Error("Cette somme n'est plus à payer.");
  configure(g);
  const [firstname, ...rest] = String(ch.full_name).trim().split(/\s+/);
  const t: any = await Transaction.create({
    description: `${ch.label} — ${ch.reference}`.slice(0, 120),
    amount: ch.amount,
    currency: { iso: "XOF" },
    callback_url: `${process.env.SITE_URL}/compte/sejour/${ch.reference}?retour=${ch.id}`,
    merchant_reference: `CHG-${ch.id}`,
    custom_metadata: { charge_id: ch.id, booking_reference: ch.reference },
    customer: { firstname, lastname: rest.join(" ") || firstname, ...(ch.email ? { email: ch.email } : {}) },
  });
  await one(`UPDATE charges SET provider_tx_id = $2 WHERE id = $1 RETURNING id`, [ch.id, String(t.id)]);
  const token: any = await t.generateToken();
  return token.url;
}

async function settleCharge(t: any): Promise<string> {
  const ch = await one(`SELECT id, amount FROM charges WHERE provider_tx_id = $1`, [String(t.id)]);
  if (!ch) return "réservation inconnue";
  const ref = t.merchant_reference ?? (t.custom_metadata?.charge_id ? `CHG-${t.custom_metadata.charge_id}` : null);
  if (ref && ref !== `CHG-${ch.id}`) return "référence incohérente";
  if (Number(t.amount) < ch.amount) return "montant insuffisant";
  try {
    const r = await tx((c) => recordChargePayment(c, { chargeId: ch.id, amount: Number(t.amount),
      method: `En ligne (FedaPay${t.mode ? ` · ${t.mode}` : ""})`, reference: t.reference ?? String(t.id), providerTxId: String(t.id) }));
    void processOutbox();
    return r.alreadyDone ? "déjà enregistré" : "confirmé";
  } catch (e) {
    if (e instanceof LedgerError) {
      const { rows: [x] } = await pool.query(`SELECT booking_id FROM charges WHERE id = $1`, [ch.id]);
      await onPaymentNeedsAttention(pool, x.booking_id, e.message.charAt(0).toLowerCase() + e.message.slice(1));
      void processOutbox();
      return `à traiter : ${e.message}`;
    }
    throw e;
  }
}

/** Vérifie au retour de FedaPay la transaction d'une somme (le webhook peut arriver après). */
export async function settleChargeReturn(chargeId: number): Promise<string | null> {
  const ch = await one(`SELECT provider_tx_id FROM charges WHERE id = $1`, [chargeId]);
  if (!ch?.provider_tx_id) return null;
  try { return await settleTransaction(ch.provider_tx_id); } catch { return "erreur"; }
}
