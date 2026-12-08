import { requirePerm, can } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { logoutAction } from "../actions";
import AdminNav from "@/components/AdminNav";
import NotificationBell from "@/components/NotificationBell";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const u = await requirePerm(undefined, { allowPasswordChange: true });
  const s = await getSettings();
  const links = [
    { href: "/admin", label: "Tableau de bord", show: true },
    { href: "/admin/planning", label: "Planning", show: can(u, "bookings.view") },
    { href: "/admin/reservations", label: "Réservations", show: can(u, "bookings.view") },
    { href: "/admin/clients", label: "Clients", show: can(u, "clients.manage") },
    { href: "/admin/appartements", label: "Appartements", show: can(u, "apartments.view") },
    { href: "/admin/residences", label: "Résidences", show: can(u, "apartments.manage") },
    { href: "/admin/menage", label: "Ménage", show: can(u, "housekeeping.view") || can(u, "housekeeping.manage") },
    { href: "/admin/maintenance", label: "Maintenance", show: can(u, "maintenance.manage") },
    { href: "/admin/tarifs", label: "Tarifs et promos", show: can(u, "pricing.manage") },
    { href: "/admin/avis", label: "Avis clients", show: can(u, "reviews.manage") },
    { href: "/admin/finances", label: "Finances", show: can(u, "finance.view") || can(u, "expenses.manage") },
    { href: "/admin/employes", label: "Employés", show: can(u, "employees.manage") },
    { href: "/admin/journal", label: "Journal", show: can(u, "logs.view") },
    { href: "/admin/parametres", label: "Paramètres", show: can(u, "settings.manage") },
  ].filter((l) => l.show);

  return (
    <div className="admin">
      <aside className="admin-side">
        <div className="side-top">
          <div className="logo"><span className="logo-mark">{s.name.charAt(0)}</span>{s.name}</div>
          {!u.mustChangePassword && <NotificationBell scope="staff" allHref="/admin/notifications" variant="dark" />}
        </div>
        <AdminNav links={links} />
        <div className="who">
          <div style={{ color: "#fff", fontWeight: 600 }}>{u.name}</div>
          <div>{u.role}</div>
          <a href="/" target="_blank" style={{ color: "var(--side-ink)", display: "block", marginTop: 6 }}>Voir le site ↗</a>
          <a href="/admin/compte" style={{ color: "var(--side-ink)", display: "block", marginTop: 2 }}>Mon compte</a>
          <form action={logoutAction}><button>Se déconnecter</button></form>
        </div>
      </aside>
      <div className="admin-main">{children}</div>
    </div>
  );
}
