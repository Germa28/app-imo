"use server";
import { tx } from "@/lib/db";
import { onReviewPosted } from "@/lib/notify/events";
import { kickOutbox } from "@/lib/notify/kick";
import { publicName } from "@/lib/reviews";

export type ReviewState = { error?: string; done?: boolean } | undefined;
const star = (fd: FormData, k: string) => { const n = Number(fd.get(k)); return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null; };

export async function submitReviewAction(_p: ReviewState, fd: FormData): Promise<ReviewState> {
  const token = String(fd.get("token") ?? "");
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return { error: "Lien invalide." };
  const rating = star(fd, "rating");
  if (!rating) return { error: "Choisissez une note de 1 à 5 étoiles." };
  const comment = String(fd.get("comment") ?? "").trim().slice(0, 1500) || null;
  return tx(async (c) => {
    const { rows: [b] } = await c.query(`SELECT b.id, b.apartment_id, b.status, b.end_date, cl.full_name FROM bookings b JOIN clients cl ON cl.id = b.client_id
      WHERE b.review_token = $1 FOR UPDATE OF b`, [token]);
    if (!b) return { error: "Lien invalide." };
    if (!["TERMINEE", "CONFIRMEE"].includes(b.status)) return { error: "Ce séjour ne peut pas recevoir d'avis." };
    const name = String(fd.get("name") ?? "").trim().slice(0, 40) || publicName(b.full_name);
    const { rows: [r] } = await c.query(`INSERT INTO reviews (booking_id, apartment_id, rating, cleanliness, location, value, comment, author_name)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (booking_id) DO NOTHING RETURNING id`,
      [b.id, b.apartment_id, rating, star(fd, "cleanliness"), star(fd, "location"), star(fd, "value"), comment, name]);
    if (!r) return { error: "Vous avez déjà donné votre avis pour ce séjour. Merci !" };
    await onReviewPosted(c, r.id);
    kickOutbox();
    return { done: true };
  });
}
