import { redirect } from "next/navigation";
import type { Metadata } from "next";
import AuthShell from "@/components/AuthShell";
import { SignupForm } from "@/components/AuthForms";
import { getHeroPhoto, getSettings } from "@/lib/data";
import { currentClient } from "@/lib/client-auth";
import { one } from "@/lib/db";
import { getI18n } from "@/lib/prefs";

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getI18n();
  return { title: lang === "en" ? "Create an account" : "Créer un compte", robots: { index: false } };
}

export default async function Inscription({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  if (await currentClient()) redirect("/compte");
  const ref = (await searchParams).ref?.toUpperCase();
  // depuis une page de réservation : seul le nom est prérempli ; le téléphone saisi sert de preuve pour rattacher la réservation
  const b = ref && /^RES-[A-Z0-9]{6}$/.test(ref)
    ? await one(`SELECT c.full_name FROM bookings b JOIN clients c ON c.id = b.client_id
                 WHERE b.reference = $1 AND c.password_hash IS NULL`, [ref]) : null;
  const [s, photo] = await Promise.all([getSettings(), getHeroPhoto()]);
  return (
    <AuthShell brand={s.name} photo={photo}>
      <SignupForm reference={b ? ref : undefined} name={b?.full_name} />
    </AuthShell>
  );
}
