// Chiffrement des secrets stockés en base (clés API du prestataire de paiement).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function key(): Buffer {
  const k = process.env.PAYMENT_ENC_KEY;
  if (!k || k.length < 32) throw new Error("PAYMENT_ENC_KEY manquant dans .env (32 caractères minimum).");
  return createHash("sha256").update(k).digest();
}

export function hasEncKey(): boolean {
  return !!process.env.PAYMENT_ENC_KEY && process.env.PAYMENT_ENC_KEY.length >= 32;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

export function decrypt(blob: string): string {
  const [v, iv, tag, data] = blob.split(":");
  if (v !== "v1") throw new Error("Format de secret inconnu.");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}

export function mask(secret: string | null): string {
  if (!secret) return "";
  return secret.length <= 8 ? "••••" : `${secret.slice(0, 7)}••••${secret.slice(-4)}`;
}
