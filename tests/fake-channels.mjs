// Faux Resend + faux webhook n8n pour les tests. Vérifie la signature HMAC comme le ferait n8n.
import http from "node:http";
import { createHmac } from "node:crypto";
const SECRET = process.env.NOTIFY_WEBHOOK_SECRET || "test-webhook-secret-0123456789";
const log = []; let failEmails = 0;
http.createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
    if (req.method === "POST" && req.url === "/emails") {
      if (req.headers.authorization !== "Bearer re_test_key") return send(401, { message: "bad key" });
      if (failEmails > 0) { failEmails--; return send(500, { message: "panne simulée" }); }
      const p = JSON.parse(body); log.push({ channel: "email", to: p.to[0], subject: p.subject, html: p.html, from: p.from });
      return send(200, { id: `email_${log.length}` });
    }
    if (req.method === "POST" && req.url === "/webhook") {
      const m = /^t=(\d+),s=([0-9a-f]+)$/.exec(req.headers["x-immo-signature"] || "");
      const expected = m && createHmac("sha256", SECRET).update(`${m[1]}.${body}`).digest("hex");
      if (!m || expected !== m[2]) return send(401, { error: "signature invalide" });
      const p = JSON.parse(body); log.push({ channel: "whatsapp", to: p.to, text: p.text, kind: p.kind, ref: p.booking_reference });
      return send(200, { ok: true });
    }
    if (req.method === "GET" && req.url === "/log") return send(200, log);
    if (req.method === "POST" && req.url === "/reset") { log.length = 0; return send(200, {}); }
    if (req.method === "POST" && req.url.startsWith("/fail-emails/")) { failEmails = Number(req.url.split("/")[2]); return send(200, {}); }
    send(404, {});
  });
}).listen(3998, () => console.log("faux canaux sur 3998"));
