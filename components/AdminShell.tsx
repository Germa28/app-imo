"use client";
// Cadre de l'administration : barre latérale repliable (icônes seules), qui défile indépendamment de la page.
// Structure inspirée de « Sidebar » (21st.dev, wensity) : rail d'icônes, sections, pied avec l'utilisateur.
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Menu, X } from "lucide-react";

export default function AdminShell({ collapsed: initial, side, children }: { collapsed: boolean; side: React.ReactNode; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(initial);
  const [open, setOpen] = useState(false); // tiroir sur téléphone
  const path = usePathname();
  useEffect(() => { setOpen(false); }, [path]);
  function toggle() {
    const v = !collapsed;
    setCollapsed(v);
    document.cookie = `admin_side=${v ? 1 : 0}; path=/admin; max-age=31536000; samesite=lax`;
  }
  return (
    <div className={`admin ${collapsed ? "is-collapsed" : ""} ${open ? "is-open" : ""}`}>
      <div className="admin-mbar">
        <button type="button" className="side-btn" onClick={() => setOpen(true)} aria-label="Ouvrir le menu"><Menu width={20} height={20} /></button>
      </div>
      <div className="admin-scrim" onClick={() => setOpen(false)} aria-hidden />
      <aside className="admin-side">
        <button type="button" className="side-btn side-close" onClick={() => setOpen(false)} aria-label="Fermer le menu"><X width={18} height={18} /></button>
        {side}
        <button type="button" className="side-btn side-fold" onClick={toggle} aria-label={collapsed ? "Déplier le menu" : "Replier le menu"} title={collapsed ? "Déplier le menu" : "Replier le menu"}>
          {collapsed ? <PanelLeftOpen width={18} height={18} /> : <PanelLeftClose width={18} height={18} />}
          <span className="lbl">Replier</span>
        </button>
      </aside>
      <div className="admin-main">{children}</div>
    </div>
  );
}
