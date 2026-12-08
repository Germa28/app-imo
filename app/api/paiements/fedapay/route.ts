import { query } from "@/lib/db";
import { settleTransaction, verifyWebhook } from "@/lib/gateway";

// Webhook FedaPay : à déclarer dans le tableau de bord FedaPay avec l'adresse
//   https://VOTRE-DOMAINE/api/paiements/fedapay
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 100_000) return new Response("Trop volumineux", { status: 413 });
  let event: any;
  try {
    event = await verifyWebhook(raw, req.headers.get("x-fedapay-signature"));
  } catch {
    await query(`INSERT INTO gateway_events (provider, verified, outcome) VALUES ('FEDAPAY', false, 'signature invalide')`);
    return new Response("Signature invalide", { status: 400 });
  }
  const name = String(event?.name ?? event?.type ?? "");
  const txId = event?.entity?.id ?? event?.object?.id ?? event?.data?.id;
  let outcome = "ignoré";
  if (txId && name.startsWith("transaction.")) {
    try { outcome = await settleTransaction(String(txId)); }
    catch (e) { outcome = `erreur : ${e instanceof Error ? e.message : "inconnue"}`.slice(0, 300); }
  }
  await query(`INSERT INTO gateway_events (provider, event_name, tx_id, verified, outcome) VALUES ('FEDAPAY', $1, $2, true, $3)`,
    [name.slice(0, 80), txId ? String(txId) : null, outcome]);
  // 200 pour que FedaPay n'insiste pas ; les cas « à traiter » apparaissent dans l'administration
  return Response.json({ received: true });
}
