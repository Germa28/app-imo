"use server";
import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, query, tx } from "@/lib/db";
import { requirePerm, log, passwordProblem } from "@/lib/auth";
import { COOKIE, signSession } from "@/lib/session";

type State = { error?: string; ok?: string; secret?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const int = (fd: FormData, k: string) => { const v = str(fd, k); return v === "" ? null : Number(v); };

/** Mot de passe provisoire lisible : 3 blocs de 4 caractères. */
function tempPassword(): string {
  const a = "abcdefghjkmnpqrstuvwxyz23456789";
  const block = () => Array.from({ length: 4 }, () => a[randomInt(a.length)]).join("");
  return `${block()}-${block()}-${block()}7`;
}

async function assertAssignableRole(roleId: number | null) {
  const r = roleId ? await one(`SELECT is_owner FROM roles WHERE id = $1`, [roleId]) : null;
  if (!r) return "Choisissez un rôle.";
  if (r.is_owner) return "Le rôle Administrateur est réservé au propriétaire.";
  return null;
}

// ---------- Employés ----------

export async function createEmployeeAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("employees.manage");
  const name = str(fd, "name"), email = str(fd, "email").toLowerCase(), roleId = int(fd, "roleId");
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Indiquez un nom et un e-mail valide." };
  const bad = await assertAssignableRole(roleId);
  if (bad) return { error: bad };
  const pw = tempPassword();
  try {
    const r = await one(`INSERT INTO users (name, email, password_hash, role_id, must_change_password) VALUES ($1,$2,$3,$4,true) RETURNING id`,
      [name, email, await bcrypt.hash(pw, 12), roleId]);
    await log(u.id, "employé créé", "user", r!.id, email);
  } catch (e: any) {
    if (e?.code === "23505") return { error: "Un compte existe déjà avec cet e-mail." };
    throw e;
  }
  revalidatePath("/admin/employes");
  return { ok: `Compte créé pour ${name}. Transmettez-lui ce mot de passe provisoire (il devra le changer à sa première connexion) :`, secret: pw };
}

export async function updateEmployeeAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("employees.manage");
  const id = int(fd, "id")!;
  const target = await one(`SELECT u.id, r.is_owner FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1`, [id]);
  if (!target) return { error: "Compte introuvable." };
  if (target.is_owner) return { error: "Le compte du propriétaire ne peut pas être modifié ici." };
  const roleId = int(fd, "roleId");
  const bad = await assertAssignableRole(roleId);
  if (bad) return { error: bad };
  const active = fd.get("active") === "on";
  // désactiver ou changer de rôle déconnecte la personne immédiatement
  await query(`UPDATE users SET name = $2, role_id = $3, active = $4, session_version = session_version + 1 WHERE id = $1`,
    [id, str(fd, "name") || "Employé", roleId, active]);
  await log(u.id, active ? "employé modifié" : "employé désactivé", "user", id);
  revalidatePath("/admin/employes");
  return { ok: "Enregistré. Si la personne était connectée, elle doit se reconnecter." };
}

export async function resetPasswordAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("employees.manage");
  const id = int(fd, "id")!;
  const target = await one(`SELECT u.name, r.is_owner FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1`, [id]);
  if (!target || target.is_owner) return { error: "Impossible pour ce compte." };
  const pw = tempPassword();
  await query(`UPDATE users SET password_hash = $2, must_change_password = true, session_version = session_version + 1 WHERE id = $1`,
    [id, await bcrypt.hash(pw, 12)]);
  await log(u.id, "mot de passe réinitialisé", "user", id);
  return { ok: `Nouveau mot de passe provisoire pour ${target.name} :`, secret: pw };
}

// ---------- Rôles ----------

export async function saveRoleAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("employees.manage");
  const id = int(fd, "id");
  const name = str(fd, "name");
  if (!name) return { error: "Donnez un nom au rôle." };
  const codes = fd.getAll("perm").map(String);
  if (codes.includes("employees.manage") && !u.isOwner) return { error: "Seul le propriétaire peut donner la gestion des employés." };
  try {
    await tx(async (c) => {
      let roleId = id;
      if (id) {
        const { rows: [r] } = await c.query(`SELECT is_owner FROM roles WHERE id = $1`, [id]);
        if (!r || r.is_owner) throw new Error("Le rôle Administrateur ne se modifie pas.");
        await c.query(`UPDATE roles SET name = $2 WHERE id = $1`, [id, name]);
      } else {
        roleId = (await c.query(`INSERT INTO roles (name) VALUES ($1) RETURNING id`, [name])).rows[0].id;
      }
      await c.query(`DELETE FROM role_permissions WHERE role_id = $1`, [roleId]);
      await c.query(`INSERT INTO role_permissions (role_id, permission_id) SELECT $1, id FROM permissions WHERE code = ANY($2)`, [roleId, codes]);
      // les personnes ayant ce rôle sont déconnectées pour que leurs nouveaux droits s'appliquent
      await c.query(`UPDATE users SET session_version = session_version + 1 WHERE role_id = $1`, [roleId]);
    });
  } catch (e: any) {
    if (e?.code === "23505") return { error: "Un rôle porte déjà ce nom." };
    if (e instanceof Error && e.message.includes("Administrateur")) return { error: e.message };
    throw e;
  }
  await log(u.id, id ? "rôle modifié" : "rôle créé", "role", id, `${name} : ${codes.join(", ")}`);
  revalidatePath("/admin/employes");
  return { ok: "Rôle enregistré." };
}

export async function deleteRoleAction(fd: FormData) {
  const u = await requirePerm("employees.manage");
  const id = int(fd, "id")!;
  await query(`DELETE FROM roles WHERE id = $1 AND NOT is_owner AND NOT EXISTS (SELECT 1 FROM users WHERE role_id = $1)`, [id]);
  await log(u.id, "rôle supprimé", "role", id);
  revalidatePath("/admin/employes");
}

// ---------- Mon compte ----------

export async function changePasswordAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm(undefined, { allowPasswordChange: true });
  const current = str(fd, "current"), next = String(fd.get("next") ?? ""), confirm = String(fd.get("confirm") ?? "");
  const row = await one(`SELECT password_hash FROM users WHERE id = $1`, [u.id]);
  if (!row || !(await bcrypt.compare(current, row.password_hash))) return { error: "Mot de passe actuel incorrect." };
  const problem = passwordProblem(next);
  if (problem) return { error: problem };
  if (next !== confirm) return { error: "Les deux nouveaux mots de passe ne correspondent pas." };
  if (next === current) return { error: "Choisissez un mot de passe différent de l'actuel." };
  const r = await one(`UPDATE users SET password_hash = $2, must_change_password = false, session_version = session_version + 1
                       WHERE id = $1 RETURNING session_version`, [u.id, await bcrypt.hash(next, 12)]);
  // toutes les autres sessions sont coupées ; celle-ci reçoit un nouveau jeton
  (await cookies()).set(COOKIE, await signSession(u.id, r!.session_version), {
    httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIE !== "1",
    path: "/", maxAge: 12 * 3600,
  });
  await log(u.id, "mot de passe changé", "user", u.id);
  if (u.mustChangePassword) redirect("/admin");
  return { ok: "Mot de passe changé. Vos autres sessions ont été déconnectées." };
}
