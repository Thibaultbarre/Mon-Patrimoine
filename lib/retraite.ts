// Ce que le capital pourrait verser chaque mois à la retraite. Les pensions n'en font pas partie.
import { currentYM, monthsBetween, resumeImmo, shiftYM } from "./immobilier.ts";
import { type Cagnotte } from "./placements.ts";
import { estBloque } from "./scenarios.ts";

export const AGES_RETRAITE = [64, 65, 66, 67];
export const RETRAITS = [
  { taux: 3, effet: "Prudent : le capital a de bonnes chances de durer plus de 30 ans." },
  { taux: 4, effet: "Repère courant : le capital est prévu pour durer environ 30 ans." },
  { taux: 5, effet: "Plus confortable au début, mais le capital risque de s'épuiser." },
];

// Mois qui restent avant d'atteindre cet âge
export function moisAvantAge(naissance: string, age: number, now: string = currentYM()): number {
  return Math.max(0, monthsBetween(now, shiftYM(naissance, age * 12)));
}

// Un logement loué rapporte son loyer : on ne compte pas en plus sa valeur, ni les actions impossibles à vendre
export const estPlacable = (c: Cagnotte) => c.type !== "immobilier" && !estBloque(c);

// Loyer moins charges, et moins la mensualité si le prêt court encore. En euros d'aujourd'hui.
export function loyerNet(c: Cagnotte, date: string, now: string = currentYM()): number | null {
  if (c.type !== "immobilier" || c.loyerMensuel === undefined) return null;
  const { finPret, mensualite } = resumeImmo(c, now);
  return c.loyerMensuel - (c.chargesMensuelles ?? 0) - (finPret && finPret > date ? mensualite : 0);
}

// Sommes attendues après cette date, donc pas encore dans le capital
export function apportsApres(cagnottes: Cagnotte[], date: string) {
  return cagnottes.filter(estPlacable).flatMap((c) => (c.apports ?? []).filter((a) => a.date > date).map((a) => ({ nom: a.label || c.name, date: a.date })));
}
