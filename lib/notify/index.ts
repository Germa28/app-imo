// Moteur de notifications : cloche dans l'interface + file d'envoi (e-mail, WhatsApp).
// Les notifications sont écrites DANS la transaction de l'action (si elle échoue, rien n'est envoyé),
// puis la file est traitée après coup, avec reprises automatiques.
import type pg from "pg";
import { pool } from "../db";
import { renderEmail, type EmailContent } from "./email-template";
import { sendEmail, sendWhatsApp, toInternational } from "./channels";

type Db = pg.Pool | pg.PoolClient;

export type Message = {
  kind: string;                 // reservation, paiement, rappel, loyer, annulation, equipe, securite…
  title: string;                // titre court (cloche)
  body: string;                 // une ou deux phrases (cloche)
  link?: string;                // lien dans l'application
  urgent?: boolean;             // équipe : alerte WhatsApp au numéro d'alerte
  bookingId?: number | null;
  dedupe?: string;              // clé anti-doublon (rappels)
  email?: EmailContent | null;  // null = pas d'e-mail
  whatsapp?: string | null;     // null = pas de WhatsApp
};

export type Recipient = { clientId: number } | { userId: number } | { staffWithPerm: string };

export function siteUrl(path = ""): string {
  return `${(process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "")}${path}`;
}

async function brand(db: Db) {
  const { rows: [s] } = await db.query(`SELECT name, phone, whatsapp, address, alert_whatsapp, notify_clients, brand_color, accent_color FROM company_settings WHERE id = 1`);
  return s ?? { name: "Notre équipe", notify_clients: true };
}

async function enqueue(db: Db, o: { channel: "email" | "whatsapp"; to: string; subject?: string; text: string; html?: string; kind: string; bookingId?: number | null; dedupe?: string }) {
  await db.query(
    `INSERT INTO outbox (channel, to_address, subject, body_text, body_html, kind, booking_id, dedupe_key)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (dedupe_key) DO NOTHING`,
    [o.channel, o.to, o.subject ?? null, o.text, o.html ?? null, o.kind, o.bookingId ?? null, o.dedupe ?? null]);
}

/** Crée la notification (cloche) et met en file les envois externes. Renvoie le nombre de destinataires. */
export async function notify(db: Db, to: Recipient, m: Message): Promise<number> {
  const b = await brand(db);
  const insert = async (col: "client_id" | "user_id", id: number) => {
    const { rowCount } = await db.query(
      `INSERT INTO notifications (${col}, kind, title, body, link, booking_id, urgent, dedupe_key)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (dedupe_key, (COALESCE(client_id, 0)), (COALESCE(user_id, 0))) WHERE dedupe_key IS NOT NULL DO NOTHING`,
      [id, m.kind, m.title.slice(0, 160), m.body.slice(0, 600), m.link ?? null, m.bookingId ?? null, !!m.urgent, m.dedupe ?? null]);
    return (rowCount ?? 0) > 0;
  };
  const mail = m.email ? renderEmail(m.email, b) : null;

  if ("clientId" in to) {
    const { rows: [c] } = await db.query(`SELECT id, email, phone, notify_email, notify_whatsapp FROM clients WHERE id = $1`, [to.clientId]);
    if (!c) return 0;
    const fresh = await insert("client_id", c.id);
    if (!fresh || !b.notify_clients) return fresh ? 1 : 0; // déjà notifié : pas de second envoi
    const key = m.dedupe ? `${m.dedupe}:c${c.id}` : undefined;
    if (mail && c.email && c.notify_email)
      await enqueue(db, { channel: "email", to: c.email, subject: m.email!.heading, text: mail.text, html: mail.html, kind: m.kind, bookingId: m.bookingId, dedupe: key && `${key}:mail` });
    const wa = c.phone && c.notify_whatsapp ? toInternational(c.phone) : null;
    if (m.whatsapp && wa)
      await enqueue(db, { channel: "whatsapp", to: wa, text: m.whatsapp, kind: m.kind, bookingId: m.bookingId, dedupe: key && `${key}:wa` });
    return 1;
  }

  const { rows: users } = "userId" in to
    ? await db.query(`SELECT id, email, notify_email FROM users WHERE id = $1 AND active`, [to.userId])
    : await db.query(`
        SELECT u.id, u.email, u.notify_email FROM users u JOIN roles r ON r.id = u.role_id
        WHERE u.active AND (r.is_owner OR EXISTS (
          SELECT 1 FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id
          WHERE rp.role_id = r.id AND p.code = $1))`, [to.staffWithPerm]);
  let n = 0;
  for (const u of users) {
    if (!(await insert("user_id", u.id))) continue;
    n++;
    if (mail && u.notify_email)
      await enqueue(db, { channel: "email", to: u.email, subject: m.email!.heading, text: mail.text, html: mail.html, kind: m.kind, bookingId: m.bookingId, dedupe: m.dedupe ? `${m.dedupe}:u${u.id}:mail` : undefined });
  }
  // alerte urgente : un seul WhatsApp au numéro d'alerte de l'entreprise
  const alert = m.urgent && m.whatsapp && b.alert_whatsapp ? toInternational(b.alert_whatsapp) : null;
  if (alert && n > 0) await enqueue(db, { channel: "whatsapp", to: alert, text: m.whatsapp!, kind: m.kind, bookingId: m.bookingId, dedupe: m.dedupe ? `${m.dedupe}:alert` : undefined });
  return n;
}

const BACKOFF_MIN = [1, 5, 15, 60, 240]; // délais entre les tentatives

/** Envoie les messages en attente. Sûr à appeler plusieurs fois en parallèle (verrouillage SKIP LOCKED). */
export async function processOutbox(limit = 25): Promise<{ sent: number; failed: number; skipped: number }> {
  const stats = { sent: 0, failed: 0, skipped: 0 };
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const { rows } = await c.query(
      `SELECT o.*, b.reference FROM outbox o LEFT JOIN bookings b ON b.id = o.booking_id
       WHERE o.status = 'pending' AND o.next_attempt_at <= now()
       ORDER BY o.id LIMIT $1 FOR UPDATE OF o SKIP LOCKED`, [limit]);
    for (const o of rows) {
      const r = o.channel === "email"
        ? await sendEmail(o.to_address, o.subject ?? "", o.body_html ?? o.body_text, o.body_text)
        : await sendWhatsApp(o.to_address, o.body_text, { kind: o.kind, booking_reference: o.reference ?? null, message_id: Number(o.id) });
      const attempts = o.attempts + 1;
      if (r.ok) {
        stats.sent++;
        await c.query(`UPDATE outbox SET status = 'sent', attempts = $2, sent_at = now(), provider_id = $3, last_error = NULL WHERE id = $1`, [o.id, attempts, r.providerId ?? null]);
      } else if (r.skipped) {
        stats.skipped++;
        await c.query(`UPDATE outbox SET status = 'skipped', attempts = $2, last_error = $3 WHERE id = $1`, [o.id, attempts, r.error]);
      } else if (r.retry && attempts < BACKOFF_MIN.length) {
        stats.failed++;
        await c.query(`UPDATE outbox SET attempts = $2, last_error = $3, next_attempt_at = now() + make_interval(mins => $4) WHERE id = $1`,
          [o.id, attempts, r.error, BACKOFF_MIN[attempts]]);
      } else {
        stats.failed++;
        await c.query(`UPDATE outbox SET status = 'failed', attempts = $2, last_error = $3 WHERE id = $1`, [o.id, attempts, r.error]);
      }
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    console.error("processOutbox", e);
  } finally {
    c.release();
  }
  return stats;
}
