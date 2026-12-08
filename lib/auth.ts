import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { one, query } from "./db";
import { COOKIE, readSession } from "./session";

export type CurrentUser = {
  id: number; name: string; email: string; role: string; isOwner: boolean; mustChangePassword: boolean;
  /** la double authentification est exigée par le propriétaire mais pas encore activée */
  mustSetup2fa: boolean; totpEnabled: boolean;
  permissions: Set<string>;
};

/** Utilisateur connecté (ou null). La session est refusée si le compte est désactivé ou si son mot de passe a changé. */
export const currentUser = cache(async (): Promise<CurrentUser | null> => {
  const s = await readSession((await cookies()).get(COOKIE)?.value);
  if (!s) return null;
  const u = await one(`
    SELECT u.id, u.name, u.email, u.session_version, u.must_change_password, u.role_id, r.name AS role, r.is_owner,
           u.totp_enabled, (SELECT require_2fa_staff FROM company_settings WHERE id = 1) AS require_2fa
    FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1 AND u.active`, [s.uid]);
  if (!u || u.session_version !== s.sv) return null;
  const perms = await query<{ code: string }>(`
    SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = $1`, [u.role_id]);
  return {
    id: u.id, name: u.name, email: u.email, role: u.role, isOwner: u.is_owner, mustChangePassword: u.must_change_password,
    totpEnabled: u.totp_enabled, mustSetup2fa: !!u.require_2fa && !u.totp_enabled,
    // le propriétaire a toujours tout, y compris les droits ajoutés plus tard
    permissions: new Set(u.is_owner ? ["*"] : perms.map((p) => p.code)),
  };
});

export function can(u: CurrentUser | null, perm: string): boolean {
  return !!u && (u.permissions.has("*") || u.permissions.has(perm));
}

/**
 * À appeler en tête de chaque page et de chaque action d'administration.
 * Tant qu'un employé n'a pas remplacé son mot de passe provisoire, il ne peut rien faire d'autre.
 */
export async function requirePerm(perm?: string, opts: { allowPasswordChange?: boolean } = {}): Promise<CurrentUser> {
  const u = await currentUser();
  if (!u) redirect("/admin/login");
  if (u.mustChangePassword && !opts.allowPasswordChange) redirect("/admin/compte?premiere=1");
  if (u.mustSetup2fa && !opts.allowPasswordChange) redirect("/admin/compte?securite=1");
  if (perm && !can(u, perm)) redirect("/admin?refus=1");
  return u;
}

export async function requireOwner(): Promise<CurrentUser> {
  const u = await requirePerm();
  if (!u.isOwner) redirect("/admin?refus=1");
  return u;
}

export async function log(userId: number | null, action: string, entity: string, entityId?: number | null, details?: string) {
  await query(`INSERT INTO activity_log (user_id, action, entity, entity_id, details) VALUES ($1,$2,$3,$4,$5)`,
    [userId, action, entity, entityId ?? null, details ?? null]);
}

/** Règle de mot de passe : 10 caractères, au moins une lettre et un chiffre. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return "Le mot de passe doit faire au moins 10 caractères.";
  if (!/[A-Za-zÀ-ÿ]/.test(pw) || !/\d/.test(pw)) return "Le mot de passe doit contenir des lettres et des chiffres.";
  if (pw.length > 200) return "Mot de passe trop long.";
  return null;
}
