// Montant en toutes lettres (reçus, quittances) : 125 000 → « cent vingt-cinq mille ».
const U = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
const T = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];

function below100(n: number, last = true): string {
  if (n < 20) return U[n];
  const t = Math.floor(n / 10), u = n % 10;
  if (t === 7 || t === 9) return `${T[t]}${t === 7 && u === 1 ? " et " : "-"}${U[10 + u]}`;
  if (t === 8) return u === 0 ? (last ? "quatre-vingts" : "quatre-vingt") : `quatre-vingt-${U[u]}`;
  if (u === 0) return T[t];
  return u === 1 ? `${T[t]} et un` : `${T[t]}-${U[u]}`;
}

function below1000(n: number, last: boolean): string {
  const c = Math.floor(n / 100), r = n % 100;
  let s = "";
  if (c === 1) s = "cent";
  else if (c > 1) s = `${U[c]} cent${r === 0 && last ? "s" : ""}`;
  if (r) s += (s ? " " : "") + below100(r, last);
  return s;
}

export function numberToFrench(n: number): string {
  n = Math.round(Math.abs(n));
  if (n === 0) return "zéro";
  const parts: string[] = [];
  const billions = Math.floor(n / 1e9), millions = Math.floor((n % 1e9) / 1e6), thousands = Math.floor((n % 1e6) / 1000), rest = n % 1000;
  if (billions) parts.push(`${below1000(billions, true)} milliard${billions > 1 ? "s" : ""}`);
  if (millions) parts.push(`${below1000(millions, true)} million${millions > 1 ? "s" : ""}`);
  if (thousands) parts.push(thousands === 1 ? "mille" : `${below1000(thousands, false)} mille`);
  if (rest) parts.push(below1000(rest, true));
  return parts.join(" ");
}

export const amountInWords = (n: number) => {
  const w = numberToFrench(n);
  return `${w.charAt(0).toUpperCase()}${w.slice(1)} francs CFA`;
};
