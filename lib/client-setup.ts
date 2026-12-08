// Espace client automatique : dès qu'un paiement est validé, le client a son espace ; il choisit son mot de passe
// grâce à un lien personnel (valable 30 jours, utilisable une fois).
import { createHash, randomBytes } from "node:crypto";
import type pg from "pg";
import { samePhone } from "./client-auth";

type Db = pg.Pool | pg.PoolClient;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

/** Nouveau lien d'activation pour un client sans mot de passe (l'ancien lien ne marche plus). */
export async function newSetupLink(db: Db, clientId: number): Promise<string | null> {
  const token = randomBytes(24).toString("base64url");
  const { rowCount } = await db.query(
    `UPDATE clients SET setup_token_hash = $2, setup_expires_at = now() + interval '30 days',
       account_created_at = COALESCE(account_created_at, now())
     WHERE id = $1 AND password_hash IS NULL`, [clientId, hash(token)]);
  return rowCount ? token : null;
}

export async function findBySetupToken(db: Db, token: string) {
  if (!/^[A-Za-z0-9_-]{20,60}$/.test(token)) return null;
  const { rows: [c] } = await db.query(
    `SELECT id, full_name, phone, email FROM clients WHERE setup_token_hash = $1 AND setup_expires_at > now() AND password_hash IS NULL`, [hash(token)]);
  return c ?? null;
}

/**
 * Appelé à la confirmation d'une réservation. Si la personne a déjà un compte (même e-mail ou même téléphone),
 * la réservation y est rattachée. Sinon son espace est ouvert et un lien d'activation est préparé.
 * Renvoie le lien à envoyer (ou null si elle a déjà un compte).
 */
export async function ensureClientSpace(db: Db, bookingId: number): Promise<string | null> {
  const { rows: [b] } = await db.query(
    `SELECT b.id, b.client_id, c.phone, c.email, c.password_hash FROM bookings b JOIN clients c ON c.id = b.client_id WHERE b.id = $1`, [bookingId]);
  if (!b || b.password_hash) return null;
  const { rows: accounts } = await db.query(
    `SELECT id, phone, email FROM clients WHERE password_hash IS NOT NULL AND active AND id <> $1
       AND ((email IS NOT NULL AND lower(email) = lower($2)) OR right(regexp_replace(phone, '\\D', '', 'g'), 8) = right(regexp_replace($3, '\\D', '', 'g'), 8))
     ORDER BY account_created_at DESC NULLS LAST LIMIT 5`, [b.client_id, b.email ?? "", b.phone ?? ""]);
  const owner = accounts.find((a: any) => (b.email && a.email && a.email.toLowerCase() === b.email.toLowerCase()) || samePhone(a.phone ?? "", b.phone ?? ""));
  if (owner) {
    await db.query(`UPDATE bookings SET client_id = $2, updated_at = now() WHERE id = $1`, [b.id, owner.id]);
    await db.query(`UPDATE notifications SET client_id = $2 WHERE booking_id = $1 AND client_id = $3`, [b.id, owner.id, b.client_id]);
    return null;
  }
  return newSetupLink(db, b.client_id);
}
