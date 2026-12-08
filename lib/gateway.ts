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
  if (!b) return "réservation inconnue";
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
