export const MONTHS_FR = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
export const MONTHS_SHORT_FR = ["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Aoû","Sep","Oct","Nov","Déc"];

export function fmt(n: number): string {
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toFixed(2).replace(".", ",") + " M€";
  return (Math.round(n) || 0).toLocaleString("fr-FR") + " €";
}

export function fmtEcart(n: number): string {
  const r = Math.round(n);
  return r === 0 ? "Inchangé" : `${r > 0 ? "+" : "−"} ${fmt(Math.abs(r))}`;
}

export function fmtShort(n: number): string {
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(".", ",") + "\u00a0M€";
  if (Math.abs(n) >= 1_000) return (n / 1_000).toFixed(0) + "\u00a0k€";
  return Math.round(n) + "€";
}

export const fmtTaux = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " %";

export const duree = (years: number) => `${years} an${years > 1 ? "s" : ""}`;

// "2027-03" → "mars 2027"
export function ymLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS_FR[m - 1]} ${y}`;
}

export const moisSeul = (ym: string) => MONTHS_FR[Number(ym.split("-")[1]) - 1];

// "de décembre", "d'avril"
export function deMois(ym: string): string {
  const m = moisSeul(ym);
  return /^[ao]/.test(m) ? `d'${m}` : `de ${m}`;
}
