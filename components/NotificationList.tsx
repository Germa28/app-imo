import Link from "next/link";
import NotifIcon, { timeAgo } from "./NotifIcon";
import type { InboxItem } from "@/lib/notify/inbox";
import { markAllReadFormAction } from "@/app/notification-actions";

export default function NotificationList({ scope, items, unread, page, base, lang = "fr" }: { scope: "client" | "staff"; items: InboxItem[]; unread: number; page: number; base: string; lang?: "fr" | "en" }) {
  const en = lang === "en";
  return (
    <div className="notif-page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
        <span className="muted small">{unread ? (en ? `${unread} unread` : `${unread} non lue${unread > 1 ? "s" : ""}`) : en ? "All read" : "Tout est lu"}</span>
        {unread > 0 && <form action={markAllReadFormAction}><input type="hidden" name="scope" value={scope} /><button className="btn btn-ghost btn-sm">{en ? "Mark all as read" : "Tout marquer comme lu"}</button></form>}
      </div>
      {items.length === 0 && <div className="empty" style={{ marginTop: 0 }}><p className="muted" style={{ margin: 0 }}>{en ? "No notifications." : "Aucune notification."}</p></div>}
      {items.map((it) => {
        const inner = <>
          <NotifIcon kind={it.kind} urgent={it.urgent} />
          <span className="bell-txt"><span className="bell-title">{it.title}</span>{it.body && <span className="bell-body">{it.body}</span>}
            <span className="bell-time">{timeAgo(it.at, lang)}</span></span>
          {!it.read && <span className="bell-dot" aria-label={en ? "unread" : "non lue"} />}
        </>;
        return it.link
          ? <Link key={it.id} href={it.link} className={`bell-item ${it.read ? "" : "unread"}`}>{inner}</Link>
          : <div key={it.id} className={`bell-item ${it.read ? "" : "unread"}`}>{inner}</div>;
      })}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        {page > 1 && <Link className="btn btn-ghost btn-sm" href={`${base}?page=${page - 1}`}>‹ {en ? "Newer" : "Plus récentes"}</Link>}
        {items.length === 50 && <Link className="btn btn-ghost btn-sm" href={`${base}?page=${page + 1}`}>{en ? "Older" : "Plus anciennes"} ›</Link>}
      </div>
    </div>
  );
}
