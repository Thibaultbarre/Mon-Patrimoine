// ETF suivis automatiquement : quantité saisie × dernier cours de bourse.

export interface Titre {
  symbole: string;   // symbole Yahoo Finance, ex. "PSP5.PA"
  quantite: number;
  prix?: number;     // dernier cours connu, en euros
  prixLe?: number;   // date de ce cours (ms)
}

export type Cours = Record<string, { prix: number; prixLe: number }>;

export const ETFS = [
  { symbole: "PSP5.PA",  nom: "Amundi PEA S&P 500" },
  { symbole: "ESE.PA",   nom: "BNP Easy S&P 500" },
  { symbole: "PAEEM.PA", nom: "Amundi PEA Émergents" },
];

export const nomEtf = (symbole: string) => ETFS.find((e) => e.symbole === symbole)?.nom ?? symbole;

export const estSymbole = (s: string) => /^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(s);

export function appliquerCours(titres: Titre[], cours: Cours): Titre[] {
  return titres.map((t) => (cours[t.symbole] ? { ...t, ...cours[t.symbole] } : t));
}

// Total, ou null s'il manque un cours : mieux vaut garder l'ancien montant qu'en afficher un trop bas
export function totalTitres(titres: Titre[]): number | null {
  if (!titres.length || titres.some((t) => t.quantite > 0 && !t.prix)) return null;
  return titres.reduce((s, t) => s + t.quantite * (t.prix ?? 0), 0);
}

// Lit une réponse de Yahoo Finance. Refuse un cours absent, nul ou dans une autre devise que l'euro.
export function lireCours(json: any): { prix: number; prixLe: number } | null {
  const m = json?.chart?.result?.[0]?.meta;
  if (m?.currency !== "EUR" || !(m.regularMarketPrice > 0) || !(m.regularMarketTime > 0)) return null;
  return { prix: m.regularMarketPrice, prixLe: m.regularMarketTime * 1000 };
}

export async function fetchCours(symboles: string[]): Promise<Cours> {
  if (!symboles.length) return {};
  const res = await fetch(`/api/cours?symboles=${encodeURIComponent(symboles.join(","))}`);
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}
