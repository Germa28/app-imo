// Faux serveur FedaPay pour les tests : imite les réponses de l'API v1 utilisées par le SDK officiel.
import http from "node:http";
const txs = new Map(); let next = 9001;
const send = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
const wrap = (t) => ({ "v1/transaction": { klass: "v1/transaction", ...t } });
http.createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    const auth = req.headers.authorization ?? "";
    console.log(req.method, req.url, auth.slice(0, 20));
    if (req.url.startsWith("/v1/") && !auth.startsWith("Bearer sk_sandbox_")) return send(res, 401, { message: "Unauthorized" });
    let m;
    if (req.method === "POST" && req.url === "/v1/transactions") {
      const p = JSON.parse(body || "{}"); const id = next++;
      const t = { id, amount: p.amount, status: "pending", description: p.description, callback_url: p.callback_url, merchant_reference: p.merchant_reference, custom_metadata: p.custom_metadata, mode: null, reference: `trx_${id}` };
      txs.set(id, t); return send(res, 200, wrap(t));
    }
    if (req.method === "POST" && (m = req.url.match(/^\/v1\/transactions\/(\d+)\/token$/)))
      return send(res, 200, { token: `tok_${m[1]}`, url: `http://localhost:3999/checkout/${m[1]}` });
    if (req.method === "GET" && (m = req.url.match(/^\/v1\/transactions\/(\d+)/))) {
      const t = txs.get(Number(m[1])); return t ? send(res, 200, wrap(t)) : send(res, 404, { message: "not found" });
    }
    if (req.method === "GET" && (m = req.url.match(/^\/checkout\/(\d+)/))) {
      const t = txs.get(Number(m[1]));
      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end(`<html><body><h1>Faux FedaPay</h1><p>Montant ${t.amount}</p><a id="ok" href="/approve/${t.id}">Payer</a></body></html>`);
    }
    if (req.method === "GET" && (m = req.url.match(/^\/approve\/(\d+)/))) {
      const t = txs.get(Number(m[1])); t.status = "approved"; t.mode = "mtn_open";
      res.writeHead(302, { Location: t.callback_url + "&id=" + t.id + "&status=approved" }); return res.end();
    }
    // outil de test : forcer un statut
    if (req.method === "POST" && (m = req.url.match(/^\/force\/(\d+)\/(\w+)$/))) { const t = txs.get(Number(m[1])); t.status = m[2]; return send(res, 200, t); }
    send(res, 404, { message: "?" });
  });
}).listen(3999, () => console.log("fake fedapay on 3999"));
