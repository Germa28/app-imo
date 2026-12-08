import { redirect } from "next/navigation";
import type { Metadata } from "next";
import AuthShell from "@/components/AuthShell";
import { LoginForm } from "@/components/AuthForms";
import { getHeroPhoto, getSettings } from "@/lib/data";
import { currentClient } from "@/lib/client-auth";

export const metadata: Metadata = { title: "Connexion", robots: { index: false } };

export default async function Connexion({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = (await searchParams).next;
  if (await currentClient()) redirect(next && next.startsWith("/") ? next : "/compte");
  const [s, photo] = await Promise.all([getSettings(), getHeroPhoto()]);
  return <AuthShell brand={s.name} photo={photo}><LoginForm next={next} wa={s.whatsapp ? `https://wa.me/${s.whatsapp}` : null} /></AuthShell>;
}
