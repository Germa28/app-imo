"use client";
// En-tête Horizon : discret sur la couverture, fond ivoire et filet dès qu'on défile ;
// sur téléphone, un menu plein écran vert forêt (titres en serif).
// Structure inspirée des « Navbar » minimalistes de 21st.dev (logo, liens, actions à droite, tiroir mobile).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type L = { href: string; label: string };

export default function SiteHeader({ brand, links, account, extras, menuLabels, switches }: {
  brand: string; links: L[]; account: L; extras?: React.ReactNode;
  menuLabels: { open: string; close: string; nav: string }; switches: React.ReactNode;
}) {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const f = () => setSolid(window.scrollY > 24);
    f(); window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    document.documentElement.classList.toggle("hz-lock", open);
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h.split("#")[0]) && h.split("#")[0] !== "/");
  const [first, ...rest] = brand.split(" ");
  return (
    <header className={`hz-head${solid ? " is-solid" : ""}${open ? " is-open" : ""}`}>
      <div className="hz-head-in">
        <Link href="/" className="hz-logo" aria-label={brand}>
          <span className="hz-logo-a">{first}</span>{rest.length > 0 && <span className="hz-logo-b">{rest.join(" ")}</span>}
        </Link>
        <nav className="hz-nav" aria-label={menuLabels.nav}>
          {links.map((l) => <Link key={l.href} href={l.href} className={active(l.href) ? "on" : ""} aria-current={active(l.href) ? "page" : undefined}>{l.label}</Link>)}
        </nav>
        <div className="hz-actions">
          <div className="hz-switches">{switches}</div>
          {extras}
          <Link href={account.href} className="hz-account">{account.label}</Link>
          <button type="button" className="hz-burger" aria-expanded={open} aria-controls="hz-menu" onClick={() => setOpen((v) => !v)}>
            <span className="sr">{open ? menuLabels.close : menuLabels.open}</span>
            <i aria-hidden /><i aria-hidden />
          </button>
        </div>
      </div>
      {/* le menu n'existe dans la page que lorsqu'il est ouvert (un seul sélecteur de langue à la fois) */}
      {open && <div id="hz-menu" className="hz-menu">
        <nav aria-label={menuLabels.nav}>
          {links.map((l, k) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} style={{ ["--k" as string]: k }}><small>{String(k + 1).padStart(2, "0")}</small>{l.label}</Link>
          ))}
          <Link href={account.href} onClick={() => setOpen(false)} style={{ ["--k" as string]: links.length }}><small>{String(links.length + 1).padStart(2, "0")}</small>{account.label}</Link>
        </nav>
        <div className="hz-menu-foot">{switches}</div>
      </div>}
    </header>
  );
}
