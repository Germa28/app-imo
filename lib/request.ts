import { headers } from "next/headers";

/** Adresse IP du visiteur (derrière Nginx : X-Forwarded-For / X-Real-IP). */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim().slice(0, 64);
  return h.get("x-real-ip")?.slice(0, 64) ?? null;
}
