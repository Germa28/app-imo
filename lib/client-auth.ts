// Comptes clients : session séparée de celle de l'équipe (cookie et type de jeton différents).
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { one } from "./db";

export const CLIENT_COOKIE = "immo_client";

function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET manquant ou trop faible.");
    return new TextEncoder().encode("dev-secret-uniquement-pour-le-developpement-local");
  }
  return new TextEncoder().encode(s);
}

export async function signClientSession(clientId: number, version: number) {
  return new SignJWT({ cid: clientId, sv: version, typ: "client" })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("30d").sign(key());
}

async function readClientSession(token?: string): Promise<{ cid: number; sv: number } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (payload.typ !== "client" || typeof payload.cid !== "number" || typeof payload.sv !== "number") return null;
    return { cid: payload.cid, sv: payload.sv };
  } catch { return null; }
}

export async function setClientCookie(clientId: number, version: number) {
  (await cookies()).set(CLIENT_COOKIE, await signClientSession(clientId, version), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIE !== "1",
    path: "/", maxAge: 30 * 24 * 3600,
  });
}

export type CurrentClient = { id: number; fullName: string; phone: string; email: string };

export const currentClient = cache(async (): Promise<CurrentClient | null> => {
  const s = await readClientSession((await cookies()).get(CLIENT_COOKIE)?.value);
  if (!s) return null;
  const c = await one(`SELECT id, full_name, phone, email, session_version FROM clients
                       WHERE id = $1 AND password_hash IS NOT NULL AND active`, [s.cid]);
  if (!c || c.session_version !== s.sv) return null;
  return { id: c.id, fullName: c.full_name, phone: c.phone, email: c.email };
});

export async function requireClient(): Promise<CurrentClient> {
  const c = await currentClient();
  if (!c) redirect("/compte/connexion");
  return c;
}

/** Deux numéros sont-ils le même ? On compare les 8 derniers chiffres (indicatif +229 facultatif). */
export function samePhone(a: string, b: string): boolean {
  const d = (x: string) => x.replace(/\D/g, "").slice(-8);
  return d(a).length === 8 && d(a) === d(b);
}
