import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { query } from "@/lib/db";
import { getPaymentMethods } from "@/lib/data";
import StaffBookingForm from "@/components/StaffBookingForm";
import { getPricingRules } from "@/lib/pricing-db";

export default async function NewBooking({ searchParams }: { searchParams: Promise<{ apt?: string; debut?: string }> }) {
  await requirePerm("bookings.manage");
  const sp = await searchParams;
  const [apts, methods] = await Promise.all([
    query(`SELECT id, code, name, capacity, nightly_price, monthly_price, cleaning_fee, deposit, advance_months, min_nights, allow_short, allow_monthly
           FROM apartments WHERE NOT archived ORDER BY code`),
    getPaymentMethods(false),
  ]);
  return (
    <>
      <div className="breadcrumb"><Link href="/admin/reservations">Réservations</Link></div>
      <h1>Nouvelle réservation</h1>
      <p className="muted">Pour un client en agence, au téléphone ou venu d'une autre plateforme. Les mêmes règles de disponibilité s'appliquent : aucun chevauchement possible.</p>
      <StaffBookingForm apts={apts} methods={methods.map((m) => m.label)} rules={Object.fromEntries(await Promise.all(apts.map(async (a: any) => [a.id, await getPricingRules(a.id)])))}
        defaultApt={Number(sp.apt) || undefined} defaultStart={/^\d{4}-\d{2}-\d{2}$/.test(sp.debut ?? "") ? sp.debut : undefined} />
    </>
  );
}
