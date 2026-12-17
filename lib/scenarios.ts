// Fourchette de projection : un taux prudent et un taux optimiste autour du taux choisi.

export const INFLATION = 2; // % par an, objectif de la BCE

export type Scenario = "prudent" | "probable" | "optimiste";

export interface Hypotheses {
  type?: "epargne" | "immobilier" | "crypto";
  taux: number;
  bloque?: boolean;        // pas vendable rapidement (ex. actions non cotées)
  tauxPrudent?: number;    // si absents : écart par défaut ci-dessous
  tauxOptimiste?: number;
}

export function estBloque(p: Hypotheses): boolean {
  return p.bloque ?? p.type === "immobilier";
}

// Écarts par défaut, volontairement simples. Ce sont des hypothèses, pas des probabilités.
export function bornesAuto(p: Hypotheses): [number, number] {
  const t = p.taux;
  if (p.type === "immobilier") return [t - 1, t + 1];
  if (p.type === "crypto") return [Math.min(0, t), t > 0 ? t * 1.5 : t + 5];
  if (p.bloque) return [t - 10, t + 10];           // non coté : peut s'effondrer comme tripler
  if (t <= 4) return [Math.max(0, t - 1), t + 0.5]; // livrets
  return [t - 3, t + 2];                           // bourse
}

export function tauxScenario(p: Hypotheses, s: Scenario): number {
  if (s === "probable") return p.taux;
  const [bas, haut] = bornesAuto(p);
  return s === "prudent"
    ? Math.min(p.taux, p.tauxPrudent ?? bas)
    : Math.max(p.taux, p.tauxOptimiste ?? haut);
}

// Convertit un montant futur en euros d'aujourd'hui
export function enEurosConstants(montant: number, mois: number): number {
  return montant / Math.pow(1 + INFLATION / 100, mois / 12);
}
