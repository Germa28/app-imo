import { timingSafeEqual } from "node:crypto";
import { runScheduler } from "@/lib/scheduler";

// Déclenchement manuel ou externe (n8n, cron) : POST /api/cron avec « Authorization: Bearer CRON_SECRET ».
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret)))
    return new Response("Non autorisé", { status: 401 });
  return Response.json(await runScheduler());
}
