"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requireOwner, log } from "@/lib/auth";
import { hashToken } from "@/lib/assistant";

type State = { ok?: string; error?: string; secret?: string } | undefined;

/** Nouveau jeton pour l'assistant WhatsApp (n8n). Affiché une seule fois ; l'ancien cesse de fonctionner. */
export async function newAssistantTokenAction(_p: State, _fd: FormData): Promise<State> {
  const u = await requireOwner();
  const token = `asst_${randomBytes(24).toString("base64url")}`;
  await query(`UPDATE company_settings SET assistant_token_hash = $1, assistant_token_hint = $2 WHERE id = 1`, [hashToken(token), token.slice(-4)]);
  await log(u.id, "jeton de l'assistant WhatsApp renouvelé", "settings", 1);
  revalidatePath("/admin/parametres");
  return { ok: "Copiez ce jeton maintenant dans n8n (il ne sera plus affiché) :", secret: token };
}

export async function revokeAssistantTokenAction(_p: State, _fd: FormData): Promise<State> {
  const u = await requireOwner();
  await query(`UPDATE company_settings SET assistant_token_hash = NULL, assistant_token_hint = NULL WHERE id = 1`);
  await log(u.id, "assistant WhatsApp désactivé", "settings", 1);
  revalidatePath("/admin/parametres");
  return { ok: "Assistant désactivé : n8n n'a plus accès." };
}
