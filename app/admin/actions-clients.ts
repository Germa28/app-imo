"use server";
import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { one, query } from "@/lib/db";
import { requirePerm, log } from "@/lib/auth";
import { pool } from "@/lib/db";
import { onClientPasswordReset } from "@/lib/notify/events";
import { kickOutbox } from "@/lib/notify/kick";

type State = { error?: string; ok?: string; secret?: string } | undefined;

/** Mot de passe oublié : l'équipe génère un mot de passe provisoire et l'envoie au client (WhatsApp). */
export async function resetClientPasswordAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("clients.manage");
  const id = Number(fd.get("id"));
  const a = "abcdefghjkmnpqrstuvwxyz23456789";
  const pw = Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => a[randomInt(a.length)]).join("")).join("-") + "7";
  const c = await one(`UPDATE clients SET password_hash = $2, session_version = session_version + 1
                       WHERE id = $1 AND password_hash IS NOT NULL RETURNING full_name`, [id, await bcrypt.hash(pw, 12)]);
  if (!c) return { error: "Ce client n'a pas de compte." };
  await log(u.id, "mot de passe client réinitialisé", "client", id);
  await onClientPasswordReset(pool, id);
  kickOutbox();
  return { ok: `Mot de passe provisoire pour ${c.full_name} (à lui transmettre, il pourra le changer dans son profil) :`, secret: pw };
}

export async function toggleClientAction(fd: FormData) {
  const u = await requirePerm("clients.manage");
  const id = Number(fd.get("id"));
  await query(`UPDATE clients SET active = NOT active, session_version = session_version + 1 WHERE id = $1`, [id]);
  await log(u.id, "compte client activé/désactivé", "client", id);
  revalidatePath("/admin/clients");
}
