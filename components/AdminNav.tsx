"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, CalendarRange, ClipboardList, Users, Building, Landmark, Wrench, Wallet, UserCog, ScrollText, Settings, Sparkles, Tags, Star, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  "/admin": LayoutDashboard, "/admin/planning": CalendarRange, "/admin/reservations": ClipboardList, "/admin/clients": Users,
  "/admin/appartements": Building, "/admin/residences": Landmark, "/admin/maintenance": Wrench, "/admin/menage": Sparkles, "/admin/tarifs": Tags, "/admin/avis": Star, "/admin/finances": Wallet,
  "/admin/employes": UserCog, "/admin/journal": ScrollText, "/admin/parametres": Settings,
};

export default function AdminNav({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav>
      {links.map((l) => {
        const on = l.href === "/admin" ? path === "/admin" : path.startsWith(l.href);
        const I = ICONS[l.href];
        return (
          <Link key={l.href} href={l.href} className={on ? "on" : ""} style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {I && <I width={17} height={17} strokeWidth={1.8} aria-hidden />}{l.label}
          </Link>
        );
      })}
    </nav>
  );
}
