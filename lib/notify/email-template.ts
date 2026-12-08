// Modèle d'e-mail aux couleurs du site (HTML compatible avec les messageries : tableaux et styles en ligne).

export type EmailContent = {
  heading: string;
  intro: string;
  rows?: [string, string][];
  cta?: { label: string; url: string };
  outro?: string;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

import { palette } from "../theme";

export function renderEmail(c: EmailContent, brand: { name: string; phone?: string | null; whatsapp?: string | null; address?: string | null; brand_color?: string | null; accent_color?: string | null }) {
  const p = palette(brand.brand_color, brand.accent_color);
  const rows = (c.rows ?? []).map(([k, v]) => `
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #f0ebe2;color:#7b8582;font-size:14px;">${esc(k)}</td>
        <td style="padding:9px 0;border-bottom:1px solid #f0ebe2;color:#1c2626;font-size:14px;font-weight:600;text-align:right;">${esc(v)}</td>
      </tr>`).join("");
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(c.heading)}</title></head>
<body style="margin:0;padding:0;background:#faf8f4;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1c2626;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf8f4;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e7e1d6;border-radius:16px;overflow:hidden;">
        <tr><td style="background:${p.brand};padding:20px 28px;">
          <span style="display:inline-block;width:30px;height:30px;line-height:30px;text-align:center;border-radius:8px;background:${p.accent};color:#fff;font-weight:700;">${esc(brand.name.charAt(0))}</span>
          <span style="color:#ffffff;font-family:Georgia,serif;font-size:19px;vertical-align:middle;margin-left:8px;">${esc(brand.name)}</span>
        </td></tr>
        <tr><td style="padding:28px;">
          <h1 style="margin:0 0 12px;font-family:Georgia,serif;font-weight:500;font-size:24px;line-height:1.25;color:#1c2626;">${esc(c.heading)}</h1>
          <p style="margin:0 0 18px;font-size:15.5px;line-height:1.6;color:#4f5b59;">${esc(c.intro).replace(/\n/g, "<br>")}</p>
          ${rows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">${rows}</table>` : ""}
          ${c.cta ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;"><tr><td style="border-radius:10px;background:${p.brand};">
            <a href="${esc(c.cta.url)}" style="display:inline-block;padding:13px 22px;color:#ffffff;font-weight:600;font-size:15px;text-decoration:none;">${esc(c.cta.label)}</a>
          </td></tr></table>` : ""}
          ${c.outro ? `<p style="margin:0;font-size:14px;line-height:1.6;color:#7b8582;">${esc(c.outro).replace(/\n/g, "<br>")}</p>` : ""}
        </td></tr>
        <tr><td style="padding:18px 28px;background:#fbfaf7;border-top:1px solid #f0ebe2;font-size:12.5px;color:#7b8582;line-height:1.6;">
          ${esc(brand.name)}${brand.address ? ` · ${esc(brand.address)}` : ""}${brand.phone ? `<br>${esc(brand.phone)}` : ""}
          ${brand.whatsapp ? ` · <a href="https://wa.me/${esc(brand.whatsapp)}" style="color:${p.brand};">WhatsApp</a>` : ""}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  const text = [c.heading, "", c.intro, "", ...(c.rows ?? []).map(([k, v]) => `${k} : ${v}`),
    c.cta ? `\n${c.cta.label} : ${c.cta.url}` : "", c.outro ? `\n${c.outro}` : "", `\n— ${brand.name}${brand.phone ? ` · ${brand.phone}` : ""}`].join("\n");
  return { html, text };
}
