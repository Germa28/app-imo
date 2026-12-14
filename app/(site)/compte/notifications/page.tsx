import Link from "next/link";
import type { Metadata } from "next";
import { requireClient } from "@/lib/client-auth";
import { inbox } from "@/lib/notify/inbox";
import NotificationList from "@/components/NotificationList";
import { getI18n } from "@/lib/prefs";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

export default async function ClientNotifications({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireClient();
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const data = (await inbox("client", 50, (page - 1) * 50))!;
  const { lang } = await getI18n();
  return (
    <div className="container" style={{ maxWidth: 760 }}>
      <div className="acct-head"><div><div className="breadcrumb"><Link href="/compte">{lang === "en" ? "My account" : "Mon compte"}</Link></div><h1>Notifications</h1></div></div>
      <NotificationList scope="client" items={data.items} unread={data.unread} page={page} base="/compte/notifications" lang={lang} />
    </div>
  );
}
