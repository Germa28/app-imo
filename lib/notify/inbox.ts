// Lecture des notifications de LA personne connectée. Le destinataire vient toujours de la session,
// jamais d'un paramètre envoyé par le navigateur : impossible de lire les notifications d'un autre compte.
import { query } from "../db";
import { currentClient } from "../client-auth";
import { currentUser } from "../auth";

export type Scope = "client" | "staff";
export type InboxItem = { id: number; kind: string; title: string; body: string | null; link: string | null; urgent: boolean; read: boolean; at: string };

export async function owner(scope: Scope): Promise<{ col: "client_id" | "user_id"; id: number } | null> {
  if (scope === "client") { const c = await currentClient(); return c ? { col: "client_id", id: c.id } : null; }
  const u = await currentUser();
  return u && !u.mustChangePassword ? { col: "user_id", id: u.id } : null;
}

export async function inbox(scope: Scope, limit = 15, offset = 0): Promise<{ unread: number; items: InboxItem[] } | null> {
  const o = await owner(scope);
  if (!o) return null;
  const [{ unread }] = await query<{ unread: number }>(`SELECT count(*)::int AS unread FROM notifications WHERE ${o.col} = $1 AND read_at IS NULL`, [o.id]);
  const items = await query<InboxItem>(`
    SELECT id::int, kind, title, body, link, urgent, read_at IS NOT NULL AS read, created_at AS at
    FROM notifications WHERE ${o.col} = $1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`, [o.id, limit, offset]);
  return { unread, items };
}

export async function markRead(scope: Scope, id: number | "all"): Promise<boolean> {
  const o = await owner(scope);
  if (!o) return false;
  if (id === "all") await query(`UPDATE notifications SET read_at = now() WHERE ${o.col} = $1 AND read_at IS NULL`, [o.id]);
  else await query(`UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = $2 AND ${o.col} = $1`, [o.id, id]);
  return true;
}
