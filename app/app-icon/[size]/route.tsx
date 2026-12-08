import { ImageResponse } from "next/og";
import { getSettings } from "@/lib/data";
import { palette } from "@/lib/theme";

// Icônes PNG de l'application installée (écran d'accueil du téléphone), aux couleurs de la charte.
const SIZES = [180, 192, 512];
export async function GET(_: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  if (!SIZES.includes(size)) return new Response("Not found", { status: 404 });
  const s = await getSettings();
  const p = palette(s.brand_color, s.accent_color);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
        background: p.brand, color: "#fff", fontSize: size * 0.5, fontWeight: 700 }}>
        <div style={{ display: "flex", position: "absolute", right: size * 0.16, top: size * 0.16, width: size * 0.12, height: size * 0.12, borderRadius: 999, background: p.accent }} />
        {s.name.charAt(0).toUpperCase()}
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
