"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, CalendarRange, ClipboardList, Users, Building, Landmark, Wrench, Wallet, UserCog, ScrollText, Settings, Sparkles, Tags, Star, Images, ConciergeBell, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  "/admin": LayoutDashboard, "/admin/planning": CalendarRange, "/admin/reservations": ClipboardList, "/admin/clients": Users,
  "/admin/appartements": Building, "/admin/residences": Landmark, "/admin/maintenance": Wrench, "/admin/finances": Wallet,
  "/admin/employes": UserCog, "/admin/journal": ScrollText, "/admin/parametres": Settings,
  "/admin/menage": Sparkles, "/admin/tarifs": Tags, "/admin/avis": Star, "/admin/photos": Images, "/admin/services": ConciergeBell,
};

export type NavGroup = { title: string; links: { href: string; label: string }[] };

export default function AdminNav({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  return (
    <nav className="side-nav">
      {groups.filter((g) => g.links.length).map((g) => (
        <div key={g.title} className="side-group">
          <div className="side-title">{g.title}</div>
          {g.links.map((l) => {
            const on = l.href === "/admin" ? path === "/admin" : path.startsWith(l.href);
            const I = ICONS[l.href];
            return (
              <Link key={l.href} href={l.href} className={on ? "on" : ""} title={l.label} aria-current={on ? "page" : undefined}>
                {I && <I width={17} height={17} strokeWidth={1.8} aria-hidden />}<span className="lbl">{l.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
