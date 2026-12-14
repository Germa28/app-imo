import FACES from "./font-faces.json";
// Charte : à partir de deux couleurs (principale + accent), on calcule toutes les nuances utilisées par le site.
// Quand l'entreprise aura ses couleurs officielles, il suffira de les saisir dans Paramètres → Identité visuelle.

export const DEFAULT_BRAND = "#172B26";  // vert forêt profond (charte Horizon)
export const DEFAULT_ACCENT = "#B99A70"; // bronze champagne

export const PRESETS: { name: string; brand: string; accent: string; ambiance?: string }[] = [
  { name: "Horizon · forêt & bronze", brand: "#172B26", accent: "#B99A70", ambiance: "ivoire" },
  { name: "Indigo & or", brand: "#262A7A", accent: "#E2A33B" },
  { name: "Lagune & corail", brand: "#0E6E7A", accent: "#FF7A59", ambiance: "lagune" },
  { name: "Émeraude & laiton", brand: "#0F5B46", accent: "#D4A23C", ambiance: "sable" },
  { name: "Bleu roi & citron", brand: "#2140C8", accent: "#F2C230" },
  { name: "Bordeaux & champagne", brand: "#7A1F35", accent: "#E8C07A", ambiance: "sable" },
  { name: "Prune & mangue", brand: "#5B2A86", accent: "#F4A259", ambiance: "rose" },
  { name: "Encre & fuchsia", brand: "#1C1F3B", accent: "#E5417A" },
  { name: "Cacao & safran", brand: "#5A3422", accent: "#F0A530", ambiance: "sable" },
  { name: "Ardoise & menthe", brand: "#2F3E52", accent: "#3CCB9A", ambiance: "lagune" },
  { name: "Pétrole & cuivre", brand: "#0F5C6E", accent: "#C8743A" },
];

/** Ambiance : le fond du site et des cartes, pour donner du relief à la charte. */
export const AMBIANCES: Record<string, { name: string; bg: string; surface: string; note: string }> = {
  ivoire: { name: "Ivoire", bg: "#F4F0E8", surface: "#FFFFFF", note: "Ivoire naturel, éditorial (charte Horizon)" },
  lumiere: { name: "Lumière", bg: "#F4F6FB", surface: "#ffffff", note: "Fond gris-bleu très clair" },
  sable: { name: "Sable", bg: "#F6F1E9", surface: "#FFFDF9", note: "Fond chaud, beige doux" },
  lagune: { name: "Lagune", bg: "#EEF6F5", surface: "#ffffff", note: "Fond vert d'eau" },
  rose: { name: "Poudré", bg: "#F8F1F3", surface: "#ffffff", note: "Fond rosé" },
  teinte: { name: "Teinté", bg: "", surface: "#ffffff", note: "Fond teinté de la couleur principale" },
};
export const DEFAULT_AMBIANCE = "ivoire";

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

/** Polices proposées dans Paramètres → Identité visuelle (servies par le site, sans appel à Google).
 *  weight / tracking : graisse et interlettrage des titres, propres à chaque famille. */
export const FONT_PAIRS: Record<string, { name: string; display: string; body: string; note: string; weight: number; tracking: string }> = {
  horizon: { name: "Horizon", display: "'Cormorant Garamond Variable'", body: "'Manrope Variable'", note: "Cormorant Garamond + Manrope : éditorial, magazine d'architecture", weight: 500, tracking: "-0.015em" },
  jakarta: { name: "Lumière", display: "'Plus Jakarta Sans Variable'", body: "'Plus Jakarta Sans Variable'", note: "Plus Jakarta Sans : moderne, net, haut de gamme", weight: 750, tracking: "-0.03em" },
  bricolage: { name: "Signature", display: "'Bricolage Grotesque Variable'", body: "'Inter Variable'", note: "Bricolage Grotesque + Inter : caractère, original", weight: 700, tracking: "-0.035em" },
  poppins: { name: "Populaire", display: "'Poppins'", body: "'Poppins'", note: "Poppins : rond, très lisible, familier", weight: 700, tracking: "-0.02em" },
  sora: { name: "Tech chic", display: "'Sora Variable'", body: "'Inter Variable'", note: "Sora + Inter : géométrique, actuel", weight: 650, tracking: "-0.03em" },
  outfit: { name: "Douceur", display: "'Outfit Variable'", body: "'Outfit Variable'", note: "Outfit : formes douces, accueillant", weight: 650, tracking: "-0.02em" },
  urbanist: { name: "Urbain", display: "'Urbanist Variable'", body: "'DM Sans Variable'", note: "Urbanist + DM Sans : élancé, citadin", weight: 800, tracking: "-0.03em" },
  fraunces: { name: "Boutique", display: "'Fraunces Variable'", body: "'Plus Jakarta Sans Variable'", note: "Fraunces + Jakarta : chaleureux, éditorial", weight: 600, tracking: "-0.02em" },
  playfair: { name: "Prestige", display: "'Playfair Display Variable'", body: "'Manrope Variable'", note: "Playfair Display + Manrope : classique, luxe", weight: 600, tracking: "-0.01em" },
  couture: { name: "Haute couture", display: "'Bodoni Moda Variable'", body: "'Manrope Variable'", note: "Bodoni Moda + Manrope : mode", weight: 500, tracking: "-0.01em" },
  audace: { name: "Contemporain", display: "'Syne Variable'", body: "'Inter Variable'", note: "Syne + Inter : graphique, jeune", weight: 700, tracking: "-0.02em" },
};
export const DEFAULT_FONT = "horizon";

const fam = (stack: string) => stack.replace(/'/g, "").trim();
/** @font-face de la police choisie uniquement (caractères latins : français, anglais). */
export function fontFaceCss(font?: string | null): string {
  const f = FONT_PAIRS[font ?? ""] ?? FONT_PAIRS[DEFAULT_FONT];
  const names = [...new Set([fam(f.display), fam(f.body)])];
  return names.map((n) => (FACES as Record<string, string>)[n] ?? "").join("");
}
/** Fichiers à précharger : le jeu latin de base de chaque famille de la police choisie. */
export function fontPreloads(font?: string | null): string[] {
  const css = fontFaceCss(font);
  const files = [...css.matchAll(/url\((\/fonts\/[^)]+-latin-(?:wght|\d+)-normal\.woff2)\)/g)].map((m) => m[1]);
  return [...new Set(files)].slice(0, 2);
}

export function themeCss(brand?: string | null, accent?: string | null, font?: string | null, ambiance?: string | null): string {
  const p = palette(brand, accent);
  const f = FONT_PAIRS[font ?? ""] ?? FONT_PAIRS[DEFAULT_FONT];
  const am = AMBIANCES[ambiance ?? ""] ?? AMBIANCES[DEFAULT_AMBIANCE];
  const bg = am.bg || mix(p.brand, "#ffffff", 0.93);
  const fonts = `--serif:${f.display}, system-ui, sans-serif;--sans:${f.body}, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;--dw:${f.weight};--dt:${f.tracking};`;
  return `${fontFaceCss(font)}:root{${fonts}--bg:${bg};--surface:${am.surface};--brand:${p.brand};--brand-2:${p.brand2};--brand-deep:${p.brandDeep};--brand-soft:${p.brandSoft};--brand-tint:${p.brandTint};--brand-ring:${p.brandRing};--brand-muted:${p.brandMuted};--brand-lite:${mix(p.brand, "#ffffff", 0.38)};--sand:${p.accent};--sand-soft:${p.accentSoft};--accent-ink:${p.accentInk};--side-ink:${p.sideInk};}`;
}
