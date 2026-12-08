// Jeton de session signé (compatible middleware). Aucun accès base ici.
import { SignJWT, jwtVerify } from "jose";

export const COOKIE = "immo_session";

function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32 || s.startsWith("change-moi") || s === "a-remplacer") {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET manquant ou trop faible (32 caractères minimum).");
    return new TextEncoder().encode("dev-secret-uniquement-pour-le-developpement-local");
  }
  return new TextEncoder().encode(s);
}

export async function signSession(userId: number, version: number): Promise<string> {
  return new SignJWT({ uid: userId, sv: version })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(key());
}

export async function readSession(token: string | undefined): Promise<{ uid: number; sv: number } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (payload.typ !== undefined || typeof payload.uid !== "number" || typeof payload.sv !== "number") return null;
    return { uid: payload.uid, sv: payload.sv };
  } catch {
    return null;
  }
}

// Étape intermédiaire de connexion : mot de passe vérifié, code à 6 chiffres attendu (5 minutes).
export const COOKIE_2FA = "immo_2fa";

export async function sign2fa(userId: number, version: number): Promise<string> {
  return new SignJWT({ uid: userId, sv: version, typ: "2fa" })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("5m").sign(key());
}

export async function read2fa(token: string | undefined): Promise<{ uid: number; sv: number } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (payload.typ !== "2fa" || typeof payload.uid !== "number" || typeof payload.sv !== "number") return null;
    return { uid: payload.uid, sv: payload.sv };
  } catch { return null; }
}
