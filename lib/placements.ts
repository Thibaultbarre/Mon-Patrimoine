// Placements : types, projections, changements prévus et relevés mensuels.

import { type BienImmo, computeMensualite, capitalEmprunte, currentYM, estImmoComplet, projectImmobilier, shiftYM } from "./immobilier.ts";
import { type Scenario, tauxScenario } from "./scenarios.ts";

export interface CryptoHolding {
  id: string;
  name: string;
  symbol: string;
  quantity: number;
  price?: number;
  image?: string;
}

export interface MensuelSchedule {
  date: string;   // "YYYY-MM"
  montant: number;
  label?: string;
}

export interface Apport {
  date: string;   // "YYYY-MM"
  montant: number;
  label?: string;
}

export type TypePlacement = "epargne" | "immobilier" | "crypto";

export interface Cagnotte extends BienImmo {
  id: number;
  name: string;
  montant: number;
  mensuel: number;
  taux: number;
  visible?: boolean;
  type?: TypePlacement;
  bloque?: boolean;        // pas vendable rapidement
  tauxPrudent?: number;    // fourchette, automatique si absente
  tauxOptimiste?: number;
  holdings?: CryptoHolding[];
  mensuelSchedule?: MensuelSchedule[];
  apports?: Apport[];
  color?: string;
}

// Taux réglementé, révisé en février et en août. Source : service-public.gouv.fr
export const LIVRET_A = { taux: 1.7, valableJusque: "2027-01" };

export const TAUX_PRESETS: Record<TypePlacement, { label: string; value: number }[]> = {
  epargne: [
    { label: "Livret A", value: LIVRET_A.taux },
    { label: "Conservateur", value: 5 },
    { label: "Historique", value: 8 },
    { label: "Optimiste", value: 12 },
  ],
  immobilier: [
    { label: "Baisse", value: -1 },
    { label: "Stable", value: 0 },
    { label: "Modéré", value: 1 },
    { label: "Optimiste", value: 3 },
  ],
  // Personne ne connaît le rendement futur des cryptos : ces repères restent tenables sur 20 ans.
  crypto: [
    { label: "Baisse", value: -10 },
    { label: "Stable", value: 0 },
    { label: "Modéré", value: 5 },
    { label: "Optimiste", value: 15 },
  ],
};

// Un placement nommé « Livret A » dont le taux n'est plus le taux officiel
export function livretAPerime(c: Pick<Cagnotte, "name" | "taux" | "type">, now: string = currentYM()): boolean {
  return (c.type ?? "epargne") === "epargne" && /^\s*livret\s+a\b/i.test(c.name)
    && c.taux !== LIVRET_A.taux && now <= LIVRET_A.valableJusque;
}

export function nouveauPlacement(id: number, type: TypePlacement): Cagnotte {
  const commun = { id, name: "", montant: 0, mensuel: 0 };
  if (type === "immobilier") return { ...commun, type, taux: 1, prixBien: 0, tauxPret: 0, dureePret: 20, dateAchat: currentYM() };
  if (type === "crypto") return { ...commun, type, taux: 5, holdings: [] };
  return { ...commun, taux: 5 };
}

const NOMS: Record<TypePlacement, string> = { epargne: "Nouveau placement", immobilier: "Résidence principale", crypto: "Crypto" };

// Complète un placement avant de l'enregistrer
export function finaliser(c: Cagnotte): Cagnotte {
  const fini = { ...c, name: c.name.trim() || NOMS[c.type ?? "epargne"] };
  if (estImmoComplet(c)) fini.mensuel = computeMensualite(capitalEmprunte(c), c.tauxPret!, c.dureePret! * 12);
  if (!fini.mensuelSchedule?.length) delete fini.mensuelSchedule;
  if (!fini.apports?.length) delete fini.apports;
  return fini;
}

// Empreinte d'un placement sans les cours crypto, qui changent tout seuls
export function empreinte(c: Cagnotte): string {
  const { holdings, montant, ...reste } = c;
  const saisi = holdings?.length
    ? { ...reste, holdings: holdings.map(({ id, quantity }) => ({ id, quantity })) }
    : { ...reste, montant };
  return JSON.stringify(Object.entries(saisi)
    .filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0))
    .sort(([a], [b]) => a.localeCompare(b)));
}

export function totalCrypto(holdings: CryptoHolding[]): number {
  return holdings.reduce((s, h) => s + h.quantity * (h.price ?? 0), 0);
}

function versementEn(c: Pick<Cagnotte, "mensuel" | "mensuelSchedule">, ym: string): number {
  let result = c.mensuel;
  for (const s of [...(c.mensuelSchedule ?? [])].sort((a, b) => a.date.localeCompare(b.date))) {
    if (s.date <= ym) result = s.montant;
  }
  return result;
}

export function getCurrentMensuel(c: Cagnotte, now: string = currentYM()): number {
  return versementEn(c, now);
}

export function projectCagnotte(
  c: Cagnotte,
  years: number,
  opts?: { noInterest?: boolean; noSavings?: boolean; scenario?: Scenario },
  now: string = currentYM(),
): number[] {
  const taux = opts?.noInterest ? 0 : tauxScenario(c, opts?.scenario ?? "probable");
  if (estImmoComplet(c)) return projectImmobilier(c, years, taux, now);
  const plan = opts?.noSavings ? { mensuel: 0 } : { mensuel: c.mensuel, mensuelSchedule: c.mensuelSchedule };
  const changements = !!plan.mensuelSchedule?.length;
  const ponctuels = new Map<string, number>();
  for (const a of c.apports ?? []) ponctuels.set(a.date, (ponctuels.get(a.date) ?? 0) + a.montant);

  let val = c.montant;
  const pts = [val];
  for (let m = 1; m <= years * 12; m++) {
    const ym = changements || ponctuels.size ? shiftYM(now, m) : "";
    const verse = changements ? versementEn(plan, ym) : plan.mensuel;
    val = val * (1 + taux / 1200) + verse + (ponctuels.get(ym) ?? 0);
    pts.push(val);
  }
  return pts;
}

// Valeur nette "aujourd'hui" d'un placement (équité réelle pour l'immobilier, montant saisi sinon)
export function getCurrentValeur(c: Cagnotte): number {
  if (estImmoComplet(c)) return projectImmobilier(c, 0)[0];
  return c.montant;
}

// --- Changements prévus : nouveaux versements mensuels et apports ponctuels, dans une seule liste ---

export type GenreChangement = "mensuel" | "ponctuel";
export interface Changement { genre: GenreChangement; index: number; date: string; montant: number; label?: string }
type Plan = Pick<Cagnotte, "mensuelSchedule" | "apports">;

export function listeChangements(p: Plan): Changement[] {
  return [
    ...(p.mensuelSchedule ?? []).map((s, index) => ({ ...s, genre: "mensuel" as const, index })),
    ...(p.apports ?? []).map((a, index) => ({ ...a, genre: "ponctuel" as const, index })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

const champ = (g: GenreChangement) => (g === "mensuel" ? "mensuelSchedule" : "apports");

export function ajouterChangement(p: Plan, genre: GenreChangement, valeur: Apport): Plan {
  return { [champ(genre)]: [...(p[champ(genre)] ?? []), valeur] };
}

export function modifierChangement(p: Plan, genre: GenreChangement, index: number, patch: Partial<Apport>): Plan {
  return { [champ(genre)]: (p[champ(genre)] ?? []).map((x, i) => (i === index ? { ...x, ...patch } : x)) };
}

export function retirerChangement(p: Plan, genre: GenreChangement, index: number): Plan {
  return { [champ(genre)]: (p[champ(genre)] ?? []).filter((_, i) => i !== index) };
}

// --- Relevés mensuels ---

export interface Releve {
  mois: string;                       // "YYYY-MM"
  valeurs: Record<string, number>;    // valeur nette par identifiant de placement
}

// Un seul relevé par mois : le refaire remplace le précédent
export function ajouterReleve(historique: Releve[], releve: Releve): Releve[] {
  return [...historique.filter((r) => r.mois !== releve.mois), releve].sort((a, b) => a.mois.localeCompare(b.mois));
}

export function creerReleve(cagnottes: Cagnotte[], mois: string = currentYM()): Releve {
  return { mois, valeurs: Object.fromEntries(cagnottes.map((c) => [String(c.id), Math.round(getCurrentValeur(c))])) };
}

export function relevePrecedent(historique: Releve[], mois: string = currentYM()): Releve | null {
  return historique.filter((r) => r.mois < mois).at(-1) ?? null;
}

// Un placement masqué ne compte pas, un placement supprimé depuis compte encore pour ses mois passés
export function totalReleve(r: Releve, masques: number[] = []): number {
  return Object.entries(r.valeurs).reduce((s, [id, v]) => s + (masques.includes(Number(id)) ? 0 : v), 0);
}
