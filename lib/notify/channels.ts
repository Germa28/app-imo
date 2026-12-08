// Canaux d'envoi. Sans configuration, les messages sont marqués « non envoyé (canal non configuré) »
// et restent visibles dans la cloche : rien ne casse.
import { createHmac } from "node:crypto";

export type SendResult = { ok: true; providerId?: string } | { ok: false; error: string; retry: boolean; skipped?: boolean };

/** E-mail via Resend (comme RILS). Variables : RESEND_API_KEY, MAIL_FROM. */
export async function sendEmail(to: string, subject: string, html: string, text: string): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from) return { ok: false, error: "E-mail non configuré (RESEND_API_KEY / MAIL_FROM)", retry: false, skipped: true };
  try {
    const res = await fetch(`${process.env.RESEND_API_BASE || "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, html, text }),
      signal: AbortSignal.timeout(15000),
    });
    const data: any = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, providerId: data?.id };
    // 4xx (hors 429) : adresse ou contenu refusés, inutile de réessayer
    return { ok: false, error: `Resend ${res.status} : ${data?.message ?? "erreur"}`.slice(0, 300), retry: res.status === 429 || res.status >= 500 };
  } catch (e) {
    return { ok: false, error: `Resend injoignable : ${e instanceof Error ? e.message : "?"}`.slice(0, 300), retry: true };
  }
}

/**
 * WhatsApp (ou SMS) via un webhook n8n : l'application envoie un message signé,
 * n8n le transmet à la passerelle de votre choix (WhatsApp Cloud API, Green-API, UltraMsg, SMS…).
 * Variables : NOTIFY_WEBHOOK_URL, NOTIFY_WEBHOOK_SECRET.
 * Signature : en-tête X-Immo-Signature = "t=<timestamp>,s=<hmac_sha256_hex(timestamp + '.' + corps)>".
 */
export async function sendWhatsApp(to: string, text: string, meta: Record<string, unknown>): Promise<SendResult> {
  const url = process.env.NOTIFY_WEBHOOK_URL;
  const secret = process.env.NOTIFY_WEBHOOK_SECRET;
  if (!url || !secret) return { ok: false, error: "WhatsApp non configuré (NOTIFY_WEBHOOK_URL / NOTIFY_WEBHOOK_SECRET)", retry: false, skipped: true };
  const body = JSON.stringify({ channel: "whatsapp", to, text, ...meta });
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Immo-Signature": `t=${t},s=${sig}` },
      body, signal: AbortSignal.timeout(15000),
    });
    if (res.ok) return { ok: true };
    return { ok: false, error: `Webhook ${res.status}`, retry: res.status >= 500 || res.status === 429 };
  } catch (e) {
    return { ok: false, error: `Webhook injoignable : ${e instanceof Error ? e.message : "?"}`.slice(0, 300), retry: true };
  }
}

/** Numéro au format international sans « + » (Bénin par défaut : 01 XX XX XX XX → 22901XXXXXXXX). */
export function toInternational(phone: string): string | null {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10 && d.startsWith("01")) d = `229${d}`;
  else if (d.length === 8) d = `22901${d}`; // anciens numéros à 8 chiffres
  return d.length >= 11 && d.length <= 15 ? d : null;
}
