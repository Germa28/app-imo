import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { one } from "@/lib/db";
import { getI18n } from "@/lib/prefs";
import { publicName } from "@/lib/reviews";
import ReviewForm from "@/components/ReviewForm";

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getI18n();
  return { title: lang === "en" ? "Your review" : "Votre avis", robots: { index: false } };
}

export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) notFound();
  const b = await one(`SELECT b.id, b.start_date, b.end_date, a.name AS apt, a.slug, cl.full_name,
      (SELECT url FROM apartment_photos ph WHERE ph.apartment_id = a.id ORDER BY sort_order, id LIMIT 1) AS cover,
      EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS done
    FROM bookings b JOIN apartments a ON a.id = b.apartment_id JOIN clients cl ON cl.id = b.client_id WHERE b.review_token = $1`, [token]);
  if (!b) notFound();
  const { t, date } = await getI18n();
  return (
    <div className="container" style={{ maxWidth: 620, padding: "40px 20px 70px" }}>
      <div className="review-head">
        {b.cover && <img src={b.cover} alt="" />}
        <div><h1 style={{ fontWeight: 500, margin: 0 }}>{t.yourStayAt(b.apt)}</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>{t.fromTo(date(b.start_date), date(b.end_date))}</p></div>
      </div>
      {b.done ? <div className="card pad">{t.alreadyReviewed}</div>
        : <ReviewForm token={token} defaultName={publicName(b.full_name)} aptSlug={b.slug} />}
    </div>
  );
}
