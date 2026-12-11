import { cookies } from "next/headers";
import { ExternalLink, UserRound, LogOut } from "lucide-react";
import { requirePerm, can } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { logoutAction } from "../actions";
import AdminNav, { type NavGroup } from "@/components/AdminNav";
import AdminShell from "@/components/AdminShell";
import NotificationBell from "@/components/NotificationBell";
import "../admin.css";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const u = await requirePerm(undefined, { allowPasswordChange: true });
  const s = await getSettings();
  const collapsed = (await cookies()).get("admin_side")?.value === "1";
  const g = (title: string, links: { href: string; label: string; show: boolean }[]) => ({ title, links: links.filter((l) => l.show) });
  const groups: NavGroup[] = [
    g("Activité", [
      { href: "/admin", label: "Tableau de bord", show: true },
      { href: "/admin/planning", label: "Planning", show: can(u, "bookings.view") },
      { href: "/admin/reservations", label: "Réservations", show: can(u, "bookings.view") },
      { href: "/admin/clients", label: "Clients", show: can(u, "clients.manage") },
    ]),
    g("Biens", [
      { href: "/admin/appartements", label: "Appartements", show: can(u, "apartments.view") },
      { href: "/admin/photos", label: "Photos et vidéos", show: can(u, "media.manage") || can(u, "apartments.manage") },
      { href: "/admin/residences", label: "Résidences", show: can(u, "apartments.manage") },
      { href: "/admin/menage", label: "Ménage", show: can(u, "housekeeping.view") || can(u, "housekeeping.manage") },
      { href: "/admin/maintenance", label: "Maintenance", show: can(u, "maintenance.manage") },
    ]),
    g("Ventes", [
      { href: "/admin/tarifs", label: "Tarifs et promos", show: can(u, "pricing.manage") },
      { href: "/admin/services", label: "Services en plus", show: can(u, "services.manage") },
      { href: "/admin/avis", label: "Avis clients", show: can(u, "reviews.manage") },
      { href: "/admin/finances", label: "Finances", show: can(u, "finance.view") || can(u, "expenses.manage") },
    ]),
    g("Entreprise", [
      { href: "/admin/employes", label: "Employés", show: can(u, "employees.manage") },
      { href: "/admin/journal", label: "Journal", show: can(u, "logs.view") },
      { href: "/admin/parametres", label: "Paramètres", show: can(u, "settings.manage") },
    ]),
  ];

  const side = (
    <>
      <div className="side-top">
        <div className="logo" title={s.name}><span className="logo-mark">{s.name.charAt(0)}</span><span className="lbl">{s.name}</span></div>
        {!u.mustChangePassword && <NotificationBell scope="staff" allHref="/admin/notifications" variant="dark" />}
      </div>
      <AdminNav groups={groups} />
      <div className="who">
        <div className="who-id" title={`${u.name} · ${u.role}`}>
          <span className="who-av">{u.name.charAt(0).toUpperCase()}</span>
          <span className="lbl"><b>{u.name}</b><small>{u.role}</small></span>
        </div>
        <div className="who-links">
          <a href="/" target="_blank" title="Voir le site"><ExternalLink width={15} height={15} aria-hidden /><span className="lbl">Voir le site</span></a>
          <a href="/admin/compte" title="Mon compte"><UserRound width={15} height={15} aria-hidden /><span className="lbl">Mon compte</span></a>
          <form action={logoutAction}><button title="Se déconnecter"><LogOut width={15} height={15} aria-hidden /><span className="lbl">Se déconnecter</span></button></form>
        </div>
      </div>
    </>
  );
  return <AdminShell collapsed={collapsed} side={side}>{children}</AdminShell>;
}
