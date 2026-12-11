"use server";
import { FONT_PAIRS, AMBIANCES, DEFAULT_AMBIANCE, DEFAULT_FONT } from "@/lib/theme";
import { revalidatePath } from "next/cache";
import { one, query } from "@/lib/db";
import { requirePerm, log } from "@/lib/auth";
import { processOutbox } from "@/lib/notify";
import { renderEmail } from "@/lib/notify/email-template";
import { toInternational } from "@/lib/notify/channels";

type State = { error?: string; ok?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function saveNotifSettingsAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("settings.manage");
  const alert = str(fd, "alert_whatsapp");
  if (alert && !toInternational(alert)) return { error: "Numéro d'alerte invalide." };
  await query(`UPDATE company_settings SET notify_clients = $1, alert_whatsapp = $2 WHERE id = 1`, [fd.get("notify_clients") === "on", alert || null]);
  await log(u.id, "réglages des notifications", "settings", 1);
  revalidatePath("/admin/parametres");
  return { ok: "Réglages enregistrés." };
}

/** Envoie un message de test, immédiatement, et rapporte le résultat. */
export async function testNotifAction(_p: State, fd: FormData): Promise<State> {
  await requirePerm("settings.manage");
  const channel = str(fd, "channel") === "whatsapp" ? "whatsapp" : "email";
  const raw = str(fd, "to");
  const to = channel === "whatsapp" ? toInternational(raw) : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) ? raw : null;
  if (!to) return { error: channel === "whatsapp" ? "Numéro invalide." : "Adresse e-mail invalide." };
  const s = await one(`SELECT name, phone, whatsapp, address, brand_color, accent_color FROM company_settings WHERE id = 1`);
  const mail = renderEmail({ heading: "Test des notifications", intro: "Si vous lisez ce message, les e-mails de votre site fonctionnent." }, s);
  const o = await one(`INSERT INTO outbox (channel, to_address, subject, body_text, body_html, kind) VALUES ($1,$2,$3,$4,$5,'test') RETURNING id`,
    [channel, to, "Test des notifications", channel === "email" ? mail.text : `✅ Test : les messages WhatsApp de ${s.name} fonctionnent.`, channel === "email" ? mail.html : null]);
  await processOutbox(10);
  const r = await one(`SELECT status, last_error FROM outbox WHERE id = $1`, [o!.id]);
  if (r.status === "sent") return { ok: `Message de test envoyé à ${to}.` };
  return { error: r.status === "skipped" ? `Canal non configuré : ${r.last_error}` : `Échec : ${r.last_error ?? "inconnu"}` };
}

export async function retryFailedAction() {
  await requirePerm("settings.manage");
  await query(`UPDATE outbox SET status = 'pending', attempts = 0, next_attempt_at = now() WHERE status IN ('failed', 'skipped') AND created_at > now() - interval '7 days'`);
  await processOutbox(50);
  revalidatePath("/admin/parametres");
}

export async function staffNotifPrefAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm();
  await query(`UPDATE users SET notify_email = $2 WHERE id = $1`, [u.id, fd.get("notify_email") === "on"]);
  return { ok: "Préférence enregistrée." };
}

export async function saveBrandAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("settings.manage");
  const brand = str(fd, "brand_color"), accent = str(fd, "accent_color");
  if (!/^#[0-9a-fA-F]{6}$/.test(brand) || !/^#[0-9a-fA-F]{6}$/.test(accent)) return { error: "Couleurs invalides (format #RRGGBB)." };
  const font = FONT_PAIRS[str(fd, "font_pair")] ? str(fd, "font_pair") : DEFAULT_FONT;
  const amb = AMBIANCES[str(fd, "ambiance")] ? str(fd, "ambiance") : DEFAULT_AMBIANCE;
  await query(`UPDATE company_settings SET brand_color = $1, accent_color = $2, font_pair = $3, ambiance = $4, photo_motion = $5 WHERE id = 1`, [brand, accent, font, amb, fd.get("photo_motion") === "on"]);
  await log(u.id, "charte modifiée", "settings", 1, `${brand} / ${accent}`);
  revalidatePath("/", "layout");
  return { ok: "Charte appliquée à tout le site. Rechargez la page pour la voir partout." };
}
