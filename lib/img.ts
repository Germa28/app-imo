// Tailles d'une photo du site : -m (720 px, cartes et vignettes), -l (1400 px, téléphone et grandes vues).
// Le fichier d'origine (2400 px) reste pour les grands écrans. Les tailles manquantes sont créées à la demande.
export function variant(url: string, v: "m" | "l"): string {
  if (!url || !url.startsWith("/uploads/") || url.startsWith("/uploads/private/")) return url;
  const base = url.replace(/-(m|l)\.webp$/i, ".webp");
  return base.replace(/\.(webp|jpe?g|png)$/i, `-${v}.webp`);
}

export function srcSet(url: string): string | undefined {
  if (!url || !url.startsWith("/uploads/")) return undefined;
  return `${variant(url, "m")} 720w, ${variant(url, "l")} 1400w, ${url.replace(/-(m|l)\.webp$/i, ".webp")} 2400w`;
}
