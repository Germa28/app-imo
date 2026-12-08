"use server";
import { revalidatePath } from "next/cache";
import { markRead, type Scope } from "@/lib/notify/inbox";

// Actions serveur (protégées contre les requêtes d'un autre site par Next.js)
export async function markReadAction(scope: Scope, id: number | "all") {
  await markRead(scope === "staff" ? "staff" : "client", id === "all" ? "all" : Number(id));
  if (id === "all") revalidatePath(scope === "staff" ? "/admin/notifications" : "/compte/notifications");
}

export async function markAllReadFormAction(fd: FormData) {
  await markReadAction(fd.get("scope") === "staff" ? "staff" : "client", "all");
}
