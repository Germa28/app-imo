// API de l'assistant WhatsApp (n8n) : catalogue, disponibilités avec prix, suivi d'une réservation.
// Accès par jeton (Paramètres → Assistant WhatsApp). Lecture seule : l'assistant ne réserve pas à la place du client,
// il envoie un lien de réservation déjà rempli.
import { createHash, timingSafeEqual } from "node:crypto";
import { one } from "./db";

export function hashToken(t: string) { return createHash("sha256").update(t).digest("hex"); }

export async function checkAssistantToken(req: Request): Promise<boolean> {
  const h = req.headers.get("authorization") ?? "";
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : new URL(req.url).searchParams.get("token") ?? "";
  if (token.length < 20) return false;
  const s = await one<{ assistant_token_hash: string | null }>(`SELECT assistant_token_hash FROM company_settings WHERE id = 1`);
  if (!s?.assistant_token_hash) return false;
  const a = Buffer.from(hashToken(token)), b = Buffer.from(s.assistant_token_hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function site(path = "") {
  return `${(process.env.SITE_URL ?? "").replace(/\/$/, "")}${path}`;
}
