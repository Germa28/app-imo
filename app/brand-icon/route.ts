import { getSettings } from "@/lib/data";
import { palette } from "@/lib/theme";

// Icône du site aux couleurs de la charte
export async function GET() {
  const s = await getSettings();
  const p = palette(s.brand_color, s.accent_color);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${p.brand}"/><path d="M14 33 32 17l18 16v17H39V39H25v11H14z" fill="#fff"/><circle cx="47" cy="17" r="6" fill="${p.accent}"/></svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=300" } });
}
