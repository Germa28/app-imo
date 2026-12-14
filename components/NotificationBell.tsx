"use client";
import { useI18n } from "./Prefs";
// Cloche de notifications (comme RILS) : compteur, panneau, actualisation toutes les 30 s et au retour sur l'onglet.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import NotifIcon, { timeAgo } from "./NotifIcon";
import { markReadAction } from "@/app/notification-actions";

type Item = { id: number; kind: string; title: string; body: string | null; link: string | null; urgent: boolean; read: boolean; at: string };

export default function NotificationBell({ scope, allHref, variant = "light" }: { scope: "client" | "staff"; allHref: string; variant?: "light" | "dark" }) {
  const en = useI18n().lang === "en";
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ unread: number; items: Item[] } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/notifications?scope=${scope}`, { cache: "no-store", credentials: "same-origin" });
      setData(r.ok ? await r.json() : null);
    } catch { /* hors ligne : on réessaiera */ }
  }, [scope]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    const onFocus = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onFocus);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onFocus); };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  if (!data) return null;

  async function openItem(it: Item) {
    setData((d) => d && { unread: Math.max(0, d.unread - (it.read ? 0 : 1)), items: d.items.map((x) => (x.id === it.id ? { ...x, read: true } : x)) });
    setOpen(false);
    await markReadAction(scope, it.id);
    if (it.link) router.push(it.link);
  }

  async function readAll() {
    setData((d) => d && { unread: 0, items: d.items.map((x) => ({ ...x, read: true })) });
    await markReadAction(scope, "all");
  }

  return (
    <div className={`bell ${variant}`} ref={box}>
      <button type="button" className="bell-btn" onClick={() => { setOpen((o) => !o); if (!open) load(); }}
        aria-label={`Notifications${data.unread ? ` : ${data.unread} non lue${data.unread > 1 ? "s" : ""}` : ""}`} aria-expanded={open}>
        <Bell width={19} height={19} strokeWidth={1.9} aria-hidden />
        {data.unread > 0 && <span className="bell-count">{data.unread > 99 ? "99+" : data.unread}</span>}
      </button>
      {open && (
        <div className="bell-panel" role="dialog" aria-label="Notifications">
          <div className="bell-head">
            <b>Notifications</b>
            {data.unread > 0 && <button type="button" onClick={readAll}><CheckCheck width={15} height={15} aria-hidden /> Tout marquer comme lu</button>}
          </div>
          <div className="bell-list">
            {data.items.length === 0 && <p className="bell-empty">Aucune notification pour le moment.</p>}
            {data.items.map((it) => (
              <button key={it.id} type="button" className={`bell-item ${it.read ? "" : "unread"}`} onClick={() => openItem(it)}>
                <NotifIcon kind={it.kind} urgent={it.urgent} />
                <span className="bell-txt">
                  <span className="bell-title">{it.title}</span>
                  {it.body && <span className="bell-body">{it.body}</span>}
                  <span className="bell-time">{timeAgo(it.at, en ? "en" : "fr")}</span>
                </span>
                {!it.read && <span className="bell-dot" aria-label={en ? "unread" : "non lue"} />}
              </button>
            ))}
          </div>
          <a className="bell-all" href={allHref}>{en ? "See all notifications" : "Voir toutes les notifications"}</a>
        </div>
      )}
    </div>
  );
}
