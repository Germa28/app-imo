import { ImageResponse } from "next/og";
import { getSettings } from "@/lib/data";
import { one } from "@/lib/db";
import { palette } from "@/lib/theme";

// Image d'aperçu du site (1200×630) quand l'accueil est partagé sur WhatsApp, Facebook…
export async function GET() {
  const s = await getSettings();
  const p = palette(s.brand_color, s.accent_color);
  const r = await one<{ n: number }>(`SELECT count(*)::int AS n FROM apartments WHERE published AND NOT archived`);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
        padding: 72, background: `linear-gradient(135deg, ${p.brandDeep} 0%, ${p.brand} 60%, ${p.accent} 140%)`, color: "#fff" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 18, background: p.accent, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 42, fontWeight: 700 }}>
            {s.name.charAt(0)}
          </div>
          <div style={{ fontSize: 38, fontWeight: 700 }}>{s.name}</div>
        </div>
        <div style={{ fontSize: 62, fontWeight: 700, lineHeight: 1.1, maxWidth: 1000 }}>{s.tagline ?? "Appartements meublés à Cotonou"}</div>
        <div style={{ display: "flex", gap: 18, fontSize: 28 }}>
          <div style={{ background: "rgba(255,255,255,.16)", padding: "10px 22px", borderRadius: 999 }}>{`${r?.n ?? 0} appartements`}</div>
          <div style={{ background: "rgba(255,255,255,.16)", padding: "10px 22px", borderRadius: 999 }}>Réservation sans compte</div>
          <div style={{ background: "rgba(255,255,255,.16)", padding: "10px 22px", borderRadius: 999 }}>Règlement sécurisé</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
