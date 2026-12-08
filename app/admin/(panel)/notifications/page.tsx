import { requirePerm } from "@/lib/auth";
import { inbox } from "@/lib/notify/inbox";
import NotificationList from "@/components/NotificationList";

export default async function StaffNotifications({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requirePerm();
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const data = (await inbox("staff", 50, (page - 1) * 50))!;
  return (
    <>
      <div className="admin-top"><h1>Notifications</h1></div>
      <div style={{ maxWidth: 760 }}><NotificationList scope="staff" items={data.items} unread={data.unread} page={page} base="/admin/notifications" /></div>
    </>
  );
}
