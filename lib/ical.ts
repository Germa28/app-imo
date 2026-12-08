// Synchronisation des calendriers avec Airbnb, Booking.com, Expedia… au format iCal (.ics).
// - Export : chaque appartement publie ses dates occupées (sans aucune donnée client).
// - Import : les réservations faites sur les autres plateformes deviennent des dates bloquées ici.
import { lookup } from "node:dns/promises";
import net from "node:net";
import type pg from "pg";
import { pool, query } from "./db";
import { addDays, todayISO } from "./dates";
import { ACTIVE_BOOKING_SQL, findConflicts, lockApartment, isOverlapError } from "./availability";
import { notify } from "./notify";

// ---------- Lecture d'un fichier .ics ----------

export type IcalEvent = { uid: string; start: string; end: string; summary: string | null };

function icalDate(v: string): string | null {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

export function parseIcal(text: string): IcalEvent[] {
  // les lignes longues sont « repliées » : une ligne qui commence par un espace continue la précédente
  const lines = text.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/);
  const out: IcalEvent[] = [];
  let cur: Record<string, string> | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") { cur = {}; continue; }
    if (line === "END:VEVENT") {
      if (cur) {
        const start = cur.DTSTART ? icalDate(cur.DTSTART) : null;
        let end = cur.DTEND ? icalDate(cur.DTEND) : null;
        if (start && (!end || end <= start)) end = addDays(start, 1);
        if (start && end && cur.STATUS !== "CANCELLED") {
          out.push({ uid: (cur.UID || `${start}_${end}`).slice(0, 300), start, end, summary: cur.SUMMARY?.slice(0, 200) ?? null });
        }
      }
      cur = null; continue;
    }
    if (!cur) continue;
    const i = line.indexOf(":");
    if (i < 0) continue;
    const name = line.slice(0, i).split(";")[0].toUpperCase();
    if (["DTSTART", "DTEND", "UID", "SUMMARY", "STATUS"].includes(name)) cur[name] = line.slice(i + 1).trim();
  }
  return out;
}

// ---------- Écriture du calendrier exporté ----------

function esc(s: string) { return s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n"); }
const d8 = (iso: string) => iso.replaceAll("-", "");

export async function exportIcal(apartmentId: number, companyName: string, excludeFeedId: number | null): Promise<string> {
  const from = addDays(todayISO(), -30);
  const rows = await query<{ uid: string; start: string; end: string; label: string }>(`
    SELECT 'b' || id AS uid, start_date AS start, end_date AS end, 'Réservé' AS label FROM bookings
      WHERE apartment_id = $1 AND end_date >= $2 AND ${ACTIVE_BOOKING_SQL}
    UNION ALL
    SELECT 'k' || id, start_date, end_date, 'Indisponible' FROM availability_blocks
      WHERE apartment_id = $1 AND end_date >= $2 AND ($3::int IS NULL OR feed_id IS DISTINCT FROM $3)
    ORDER BY 2`, [apartmentId, from, excludeFeedId]);
  const host = (process.env.SITE_URL || "localhost").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${esc(companyName)}//Gestion immobiliere//FR`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    ...rows.flatMap((r) => [
      "BEGIN:VEVENT", `UID:${r.uid}-${apartmentId}@${host}`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d8(r.start)}`, `DTEND;VALUE=DATE:${d8(r.end)}`, `SUMMARY:${esc(r.label)}`, "TRANSP:OPAQUE", "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}

// ---------- Téléchargement sécurisé d'un calendrier externe ----------

function isPrivate(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const x = ip.toLowerCase();
  return x === "::1" || x === "::" || x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe80") || x.startsWith("::ffff:127.") || x.startsWith("::ffff:10.") || x.startsWith("::ffff:192.168.");
}

export class IcalUrlError extends Error {}

/** Vérifie l'adresse saisie : https uniquement, pas d'adresse du réseau interne (protection SSRF). */
export async function checkFeedUrl(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new IcalUrlError("Adresse invalide."); }
  const allowLocal = process.env.ICAL_ALLOW_PRIVATE === "1"; // tests uniquement
  if (u.protocol !== "https:" && !(allowLocal && u.protocol === "http:")) throw new IcalUrlError("L'adresse doit commencer par https://");
  if (u.username || u.password) throw new IcalUrlError("Adresse invalide.");
  if (!allowLocal) {
    const addrs = await lookup(u.hostname, { all: true }).catch(() => []);
    if (!addrs.length) throw new IcalUrlError("Ce site est introuvable.");
    if (addrs.some((a) => isPrivate(a.address))) throw new IcalUrlError("Adresse non autorisée.");
  }
  return u;
}

async function download(url: string): Promise<string> {
  const u = await checkFeedUrl(url);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(u, { signal: ctrl.signal, redirect: "error", headers: { "User-Agent": "ImmoCalendarSync/1.0", Accept: "text/calendar" } });
    if (!res.ok) throw new Error(`le site a répondu ${res.status}`);
    const reader = res.body?.getReader();
    if (!reader) throw new Error("réponse vide");
    let size = 0; const chunks: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 3_000_000) { ctrl.abort(); throw new Error("calendrier trop volumineux"); }
      chunks.push(value);
    }
    const text = Buffer.concat(chunks).toString("utf8");
    if (!text.includes("BEGIN:VCALENDAR")) throw new Error("ce n'est pas un calendrier iCal");
    return text;
  } catch (e: any) {
    if (e?.name === "AbortError") throw new Error("délai dépassé");
    throw e;
  } finally { clearTimeout(t); }
}

// ---------- Synchronisation d'un calendrier importé ----------

export type SyncResult = { added: number; updated: number; removed: number; conflicts: number };

export async function syncFeed(feedId: number): Promise<SyncResult> {
  const [feed] = await query<{ id: number; apartment_id: number; name: string; url: string; code: string }>(
    `SELECT f.id, f.apartment_id, f.name, f.url, a.code FROM ical_feeds f JOIN apartments a ON a.id = f.apartment_id WHERE f.id = $1`, [feedId]);
  if (!feed) throw new Error("Calendrier introuvable.");
  let events: IcalEvent[];
  try {
    events = parseIcal(await download(feed.url));
  } catch (e: any) {
    await query(`UPDATE ical_feeds SET last_sync_at = now(), last_status = 'ERREUR', last_message = $2 WHERE id = $1`, [feedId, String(e?.message ?? e).slice(0, 300)]);
    throw e;
  }
  const today = todayISO();
  const future = events.filter((e) => e.end > today && e.start < addDays(today, 730));
  const res: SyncResult = { added: 0, updated: 0, removed: 0, conflicts: 0 };

  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await lockApartment(c, feed.apartment_id);
    const { rows: existing } = await c.query(`SELECT id, external_uid, start_date AS start, end_date AS end FROM availability_blocks WHERE feed_id = $1`, [feedId]);
    const byUid = new Map(existing.map((r: any) => [r.external_uid, r]));
    const seen = new Set<string>();

    for (const ev of future) {
      const key = ev.uid;
      if (seen.has(key)) continue;
      seen.add(key);
      const start = ev.start < today ? today : ev.start;
      const prev = byUid.get(key) as any;
      if (prev && prev.start === start && prev.end === ev.end) continue;
      const conflicts = await findConflicts(c, feed.apartment_id, start, ev.end, { excludeBlockId: prev?.id });
      if (conflicts.length) {
        // « Not available » = dates bloquées là-bas, souvent l'écho de nos propres réservations : pas une double réservation
        if (isEcho(ev)) { if (prev) { await c.query(`DELETE FROM availability_blocks WHERE id = $1`, [prev.id]); res.removed++; } continue; }
        res.conflicts++;
        await recordConflict(c, feed, ev);
        continue;
      }
      await c.query("SAVEPOINT ev");
      try {
        if (prev) {
          await c.query(`UPDATE availability_blocks SET start_date = $2, end_date = $3 WHERE id = $1`, [prev.id, start, ev.end]);
          res.updated++;
        } else {
          await c.query(`INSERT INTO availability_blocks (apartment_id, start_date, end_date, reason, note, feed_id, external_uid)
                         VALUES ($1,$2,$3,'EXTERNE',$4,$5,$6)`,
            [feed.apartment_id, start, ev.end, `${feed.name}${ev.summary ? ` · ${ev.summary}` : ""}`.slice(0, 200), feedId, key]);
          res.added++;
        }
        await c.query("RELEASE SAVEPOINT ev");
      } catch (e) {
        await c.query("ROLLBACK TO SAVEPOINT ev");
        if (!isOverlapError(e)) throw e;
        if (isEcho(ev)) continue;
        res.conflicts++;
        await recordConflict(c, feed, ev);
      }
    }
    // annulées sur l'autre plateforme : on libère les dates (seulement à venir)
    for (const r of existing as any[]) {
      if (!seen.has(r.external_uid) && r.end > today) {
        await c.query(`DELETE FROM availability_blocks WHERE id = $1`, [r.id]);
        res.removed++;
      }
    }
    await c.query(`UPDATE ical_feeds SET last_sync_at = now(), last_status = 'OK', last_message = $2 WHERE id = $1`,
      [feedId, `${future.length} séjour(s) lus · +${res.added} ~${res.updated} −${res.removed}${res.conflicts ? ` · ${res.conflicts} conflit(s)` : ""}`]);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  return res;
}

const isEcho = (ev: IcalEvent) => /not available|unavailable|indisponible|blocked|closed|bloqu/i.test(ev.summary ?? "");

async function recordConflict(c: pg.PoolClient, feed: { id: number; name: string; code: string }, ev: IcalEvent) {
  const { rowCount } = await c.query(
    `INSERT INTO ical_conflicts (feed_id, external_uid, start_date, end_date, summary) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT DO NOTHING`, [feed.id, ev.uid, ev.start, ev.end, ev.summary]);
  if (rowCount) {
    await notify(c, { staffWithPerm: "availability.manage" }, {
      kind: "alerte", urgent: true, link: "/admin/planning", dedupe: `ical-conflict:${feed.id}:${ev.uid}:${ev.start}`,
      title: `Double réservation possible · ${feed.code}`,
      body: `${feed.name} a une réservation du ${ev.start} au ${ev.end} sur des dates déjà prises ici. Vérifiez et annulez l'une des deux.`,
      email: null, whatsapp: null,
    });
  }
}

/** Appelé par le planificateur : synchronise les calendriers qui ne l'ont pas été depuis 30 minutes. */
export async function syncDueFeeds(): Promise<number> {
  const minutes = Math.max(10, Number(process.env.ICAL_SYNC_MINUTES) || 30);
  const feeds = await query<{ id: number }>(
    `SELECT id FROM ical_feeds WHERE active AND (last_sync_at IS NULL OR last_sync_at < now() - make_interval(mins => $1)) ORDER BY last_sync_at NULLS FIRST LIMIT 20`, [minutes]);
  let ok = 0;
  for (const f of feeds) { try { await syncFeed(f.id); ok++; } catch (e) { console.error("[ical]", f.id, (e as Error).message); } }
  return ok;
}
