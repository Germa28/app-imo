// Défilement automatique des photos : autorisé seulement si la charte le permet
// et si le visiteur n'a pas demandé à réduire les animations.
export function motionAllowed(): boolean {
  if (typeof window === "undefined") return false;
  if (document.documentElement.dataset.motion === "off") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
