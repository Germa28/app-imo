// Charte : à partir de deux couleurs (principale + accent), on calcule toutes les nuances utilisées par le site.
// Quand l'entreprise aura ses couleurs officielles, il suffira de les saisir dans Paramètres → Identité visuelle.

export const DEFAULT_BRAND = "#262A7A";  // indigo profond
export const DEFAULT_ACCENT = "#E2A33B"; // or saffran

export const PRESETS: { name: string; brand: string; accent: string }[] = [
  { name: "Indigo & or", brand: "#262A7A", accent: "#E2A33B" },
  { name: "Indigo & terracotta", brand: "#3B3FB5", accent: "#EE7B45" },
  { name: "Bleu nuit & or", brand: "#1E3A5F", accent: "#D9A441" },
  { name: "Bordeaux & sable", brand: "#7A2E3B", accent: "#D4A373" },
  { name: "Ardoise & corail", brand: "#334155", accent: "#F2705B" },
  { name: "Prune & mangue", brand: "#5B2A86", accent: "#F4A259" },
  { name: "Pétrole & cuivre", brand: "#0F5C6E", accent: "#C8743A" },
];

type RGB = [number, number, number];
const valid = (h?: string | null) => !!h && /^#[0-9a-fA-F]{6}$/.test(h);
const rgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const hex = (c: RGB) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return hex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB); };
const rgba = (h: string, a: number) => `rgba(${rgb(h).join(", ")}, ${a})`;

/** Luminance relative (WCAG) : sert à choisir un texte blanc ou foncé sur la couleur. */
function luminance(h: string) {
  const [r, g, b] = rgb(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

export function palette(brandIn?: string | null, accentIn?: string | null) {
  let brand = valid(brandIn) ? brandIn! : DEFAULT_BRAND;
  const accent = valid(accentIn) ? accentIn! : DEFAULT_ACCENT;
  // une couleur trop claire rendrait les boutons illisibles : on l'assombrit jusqu'à un contraste suffisant
  for (let i = 0; i < 12 && contrast(brand, "#ffffff") < 4.5; i++) brand = mix(brand, "#000000", 0.12);
  return {
    brand,
    brand2: mix(brand, "#000000", 0.18),
    brandDeep: mix(brand, "#0b0c18", 0.55),   // fond de la barre latérale, dégradés
    brandSoft: mix(brand, "#ffffff", 0.9),
    brandTint: mix(brand, "#ffffff", 0.95),
    brandRing: rgba(brand, 0.16),
    brandMuted: mix(brand, "#ffffff", 0.55), // bouton désactivé
    accent,
    accentSoft: mix(accent, "#ffffff", 0.86),
    accentInk: contrast(accent, "#ffffff") >= 3 ? mix(accent, "#000000", 0.15) : mix(accent, "#000000", 0.42),
    sideInk: mix(brand, "#ffffff", 0.82),
  };
}

/** Duos de polices proposés dans Paramètres → Identité visuelle (servies par le site, sans appel à Google). */
export const FONT_PAIRS: Record<string, { name: string; display: string; body: string; note: string }> = {
  couture: { name: "Haute couture", display: "'Bodoni Moda Variable'", body: "'Manrope Variable'", note: "Bodoni Moda + Manrope : luxe, mode" },
  elegance: { name: "Élégance", display: "'Cormorant Garamond Variable'", body: "'Jost Variable'", note: "Cormorant Garamond + Jost : raffiné, hôtelier" },
  moderne: { name: "Classique moderne", display: "'DM Serif Display'", body: "'DM Sans Variable'", note: "DM Serif Display + DM Sans : chaleureux, lisible" },
  audace: { name: "Contemporain", display: "'Syne Variable'", body: "'Inter Variable'", note: "Syne + Inter : graphique, jeune" },
};
export const DEFAULT_FONT = "couture";

export function themeCss(brand?: string | null, accent?: string | null, font?: string | null): string {
  const p = palette(brand, accent);
  const f = FONT_PAIRS[font ?? ""] ?? FONT_PAIRS[DEFAULT_FONT];
  const fonts = `--serif:${f.display}, Georgia, serif;--sans:${f.body}, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;`;
  return `:root{${fonts}--brand:${p.brand};--brand-2:${p.brand2};--brand-deep:${p.brandDeep};--brand-soft:${p.brandSoft};--brand-tint:${p.brandTint};--brand-ring:${p.brandRing};--brand-muted:${p.brandMuted};--sand:${p.accent};--sand-soft:${p.accentSoft};--accent-ink:${p.accentInk};--side-ink:${p.sideInk};}`;
}
