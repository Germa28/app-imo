// Dates en chaînes ISO "YYYY-MM-DD", calculées en UTC pour éviter tout décalage.

export function parseISO(d: string): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: string, n: number): string {
  const x = parseISO(d);
  x.setUTCDate(x.getUTCDate() + n);
  return toISO(x);
}

/** Ajoute n mois ; le 31 janvier + 1 mois donne le 28 ou 29 février. */
export function addMonths(d: string, n: number): string {
  const x = parseISO(d);
  const day = x.getUTCDate();
  x.setUTCDate(1);
  x.setUTCMonth(x.getUTCMonth() + n);
  const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(day, last));
  return toISO(x);
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86400000);
}

/** Aujourd'hui à Cotonou (UTC+1). */
export function todayISO(): string {
  return toISO(new Date(Date.now() + 3600 * 1000));
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];

export function formatDate(d: string, withDay = false): string {
  const x = parseISO(d);
  const s = `${x.getUTCDate()} ${MOIS[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
  return withDay ? `${JOURS[x.getUTCDay()]} ${s}` : s;
}

export function monthLabel(y: number, m: number): string {
  return `${MOIS[m].charAt(0).toUpperCase()}${MOIS[m].slice(1)} ${y}`;
}

/** Deux plages [a1, a2[ et [b1, b2[ se chevauchent-elles ? */
export function overlaps(a1: string, a2: string, b1: string, b2: string): boolean {
  return a1 < b2 && a2 > b1;
}
