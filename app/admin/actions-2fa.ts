"use server";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { revalidatePath } from "next/cache";
import { one, query, tx } from "@/lib/db";
import { requirePerm, requireOwner, log } from "@/lib/auth";
import { encrypt, decrypt, hasEncKey } from "@/lib/crypto";
import { newSecret, otpauthUri, verifyCode, newRecoveryCodes } from "@/lib/totp";
import { getSettings } from "@/lib/data";

export type TwoFaState = { error?: string; ok?: string; stage?: "scan" | "codes"; qr?: string; secret?: string; codes?: string[] } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** 1. Génère une clé (pas encore active) et le QR code à scanner. */
export async function start2faAction(_p: TwoFaState, _fd: FormData): Promise<TwoFaState> {
  const u = await requirePerm(undefined, { allowPasswordChange: true });
  if (u.mustChangePassword) return { error: "Changez d'abord votre mot de passe provisoire." };
  if (!hasEncKey()) return { error: "PAYMENT_ENC_KEY manque dans .env : impossible de protéger la clé." };
  if (u.totpEnabled) return { error: "La double authentification est déjà active." };
  const secret = newSecret();
  await query(`UPDATE users SET totp_secret_enc = $2, totp_last_step = NULL WHERE id = $1 AND NOT totp_enabled`, [u.id, encrypt(secret)]);
  const s = await getSettings();
  const qr = await QRCode.toDataURL(otpauthUri(secret, u.email, s.name), { margin: 1, width: 360 });
  return { stage: "scan", qr, secret: secret.replace(/(.{4})/g, "$1 ").trim() };
}

/** 2. Le premier code saisi prouve que l'application est bien configurée : on active. */
export async function confirm2faAction(p: TwoFaState, fd: FormData): Promise<TwoFaState> {
  const u = await requirePerm(undefined, { allowPasswordChange: true });
  const row = await one(`SELECT totp_secret_enc, totp_enabled FROM users WHERE id = $1`, [u.id]);
  if (!row?.totp_secret_enc || row.totp_enabled) return { error: "Recommencez l'activation." };
  const step = verifyCode(decrypt(row.totp_secret_enc), str(fd, "code"), null);
  if (step === null) return { ...p, stage: "scan", error: "Code incorrect. Vérifiez l'heure du téléphone et réessayez avec le code suivant." };
  const rc = newRecoveryCodes();
  await query(`UPDATE users SET totp_enabled = true, totp_last_step = $2, totp_recovery = $3 WHERE id = $1`, [u.id, step, rc.hashed]);
  await log(u.id, "double authentification activée", "user", u.id);
  revalidatePath("/admin", "layout");
  return { stage: "codes", codes: rc.plain, ok: "Double authentification activée." };
}

/** Nouveaux codes de secours (les anciens ne marchent plus). */
export async function regenRecoveryAction(_p: TwoFaState, fd: FormData): Promise<TwoFaState> {
  const u = await requirePerm(undefined, { allowPasswordChange: true });
  const row = await one(`SELECT password_hash, totp_enabled FROM users WHERE id = $1`, [u.id]);
  if (!row?.totp_enabled) return { error: "La double authentification n'est pas active." };
  if (!(await bcrypt.compare(str(fd, "password"), row.password_hash))) return { error: "Mot de passe incorrect." };
  const rc = newRecoveryCodes();
  await query(`UPDATE users SET totp_recovery = $2 WHERE id = $1`, [u.id, rc.hashed]);
  await log(u.id, "codes de secours régénérés", "user", u.id);
  return { stage: "codes", codes: rc.plain, ok: "Nouveaux codes de secours. Les anciens ne fonctionnent plus." };
}

/** Désactivation : mot de passe + code (impossible si le propriétaire l'impose à l'équipe). */
export async function disable2faAction(_p: TwoFaState, fd: FormData): Promise<TwoFaState> {
  const u = await requirePerm(undefined, { allowPasswordChange: true });
  const s = await getSettings();
  if (s.require_2fa_staff) return { error: "La double authentification est obligatoire dans cette entreprise." };
  return tx(async (c) => {
    const { rows: [row] } = await c.query(`SELECT password_hash, totp_secret_enc, totp_last_step FROM users WHERE id = $1 AND totp_enabled FOR UPDATE`, [u.id]);
    if (!row) return { error: "La double authentification n'est pas active." };
    if (!(await bcrypt.compare(str(fd, "password"), row.password_hash))) return { error: "Mot de passe incorrect." };
    if (verifyCode(decrypt(row.totp_secret_enc), str(fd, "code"), row.totp_last_step === null ? null : Number(row.totp_last_step)) === null)
      return { error: "Code incorrect." };
    await c.query(`UPDATE users SET totp_enabled = false, totp_secret_enc = NULL, totp_recovery = '{}', totp_last_step = NULL WHERE id = $1`, [u.id]);
    await c.query(`INSERT INTO activity_log (user_id, action, entity, entity_id) VALUES ($1, 'double authentification désactivée', 'user', $1)`, [u.id]);
    revalidatePath("/admin", "layout");
    return { ok: "Double authentification désactivée." };
  });
}

/** Le propriétaire réinitialise la double authentification d'un employé (téléphone perdu). */
export async function reset2faAction(fd: FormData) {
  const u = await requirePerm("employees.manage");
  const id = Number(fd.get("id"));
  const t = await one(`SELECT r.is_owner FROM users x JOIN roles r ON r.id = x.role_id WHERE x.id = $1`, [id]);
  if (!t || t.is_owner) return;
  await query(`UPDATE users SET totp_enabled = false, totp_secret_enc = NULL, totp_recovery = '{}', totp_last_step = NULL,
               session_version = session_version + 1 WHERE id = $1`, [id]);
  await log(u.id, "double authentification réinitialisée", "user", id);
  revalidatePath("/admin/employes");
}

/** Le propriétaire impose (ou non) la double authentification à toute l'équipe. */
export async function require2faAction(_p: TwoFaState, fd: FormData): Promise<TwoFaState> {
  const u = await requireOwner();
  const on = fd.get("require") === "on";
  if (on && !u.totpEnabled) return { error: "Activez d'abord la double authentification sur votre propre compte (Mon compte)." };
  await query(`UPDATE company_settings SET require_2fa_staff = $1 WHERE id = 1`, [on]);
  await log(u.id, on ? "double authentification imposée" : "double authentification facultative", "settings", 1);
  revalidatePath("/admin", "layout");
  return { ok: on ? "Chaque employé devra l'activer à sa prochaine action." : "Elle est maintenant facultative." };
}
