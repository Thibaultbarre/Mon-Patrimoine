// Calculs immobiliers : valeur du bien, prêt (avec pause) et valeur nette.
// Les mois sont comptés depuis l'achat : mois 0 = achat, mois 1 = première mensualité.

export interface BienImmo {
  montant: number;             // apport personnel
  prixBien?: number;           // prix d'achat hors frais
  fraisAchat?: number;         // notaire, agence, courtier, garantie…
  montantEmprunte?: number;    // si absent : prix + frais − apport
  tauxPret?: number;
  dureePret?: number;          // en années
  taux: number;                // évolution annuelle du prix, en %
  dateAchat?: string;          // toutes les dates : "YYYY-MM"
  pauseDebut?: string;
  pauseFin?: string;           // mois de reprise des mensualités
  assuranceMensuelle?: number;
  capitalRestant?: number;     // relevé sur l'échéancier de la banque
  capitalRestantDate?: string;
  valeurActuelle?: number;     // estimation du bien
  valeurDate?: string;
  loyerMensuel?: number;
  chargesMensuelles?: number;  // copropriété, taxe foncière, assurance…
}

export function currentYM(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Nombre de mois entre deux dates "YYYY-MM" (peut être négatif)
export function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

export function shiftYM(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

export function computeMensualite(capital: number, tauxAnnuel: number, mois: number): number {
  if (capital <= 0 || mois <= 0) return 0;
  const r = tauxAnnuel / 100 / 12;
  if (r === 0) return capital / mois;
  return (capital * r) / (1 - Math.pow(1 + r, -mois));
}

export function estImmoComplet(b: BienImmo & { type?: string }): boolean {
  return b.type === "immobilier" && b.prixBien !== undefined && b.tauxPret !== undefined && b.dureePret !== undefined;
}

export function empruntAuto(b: BienImmo): number {
  return Math.max(0, (b.prixBien ?? 0) + (b.fraisAchat ?? 0) - b.montant);
}

export function capitalEmprunte(b: BienImmo): number {
  return b.montantEmprunte ?? empruntAuto(b);
}

// Mois d'un relevé daté, ou null s'il est absent, antérieur à l'achat ou dans le futur
function moisReleve(valeur: number | undefined, date: string | undefined, achat: string, now: string): number | null {
  if (valeur === undefined) return null;
  const m = monthsBetween(achat, date || now);
  return m >= 0 && m <= Math.max(0, monthsBetween(achat, now)) ? m : null;
}

// Simule le prêt mois par mois. Pendant la pause, rien n'est payé et les intérêts s'ajoutent au capital.
// À la reprise, la mensualité est recalculée sur les échéances restantes : le prêt finit plus tard, de la
// durée de la pause. Un capital restant dû relevé à la banque remplace le solde calculé à sa date.
export function simulerPret(b: BienImmo, maxMonth: number, now: string = currentYM()) {
  const achat = b.dateAchat || now;
  const r = (b.tauxPret ?? 0) / 100 / 12;
  const duree = Math.round((b.dureePret ?? 0) * 12);

  let pauseStart = 0, pauseEnd = 0; // pause = [pauseStart, pauseEnd[
  if (b.pauseDebut && b.pauseFin) {
    const s = Math.max(1, monthsBetween(achat, b.pauseDebut));
    const e = monthsBetween(achat, b.pauseFin);
    if (e > s && s <= duree) { pauseStart = s; pauseEnd = e; }
  }
  const finPrevue = duree + (pauseEnd - pauseStart);
  const enPause = (m: number) => m >= pauseStart && m < pauseEnd;
  // Échéances encore à payer après le mois m
  const restantes = (m: number) =>
    finPrevue - m - Math.max(0, pauseEnd - Math.max(pauseStart, m + 1));

  const releve = moisReleve(b.capitalRestant, b.capitalRestantDate, achat, now);
  let solde = releve === 0 ? b.capitalRestant! : capitalEmprunte(b);
  let mensualite = computeMensualite(solde, b.tauxPret ?? 0, duree);
  const soldes = [solde];
  const mensualites = [0];
  for (let m = 1; m <= maxMonth; m++) {
    const interets = solde * r;
    let paye = 0;
    if (enPause(m)) {
      solde += interets;
    } else if (solde > 0) {
      if ((pauseEnd && m === pauseEnd) || (releve !== null && m === releve + 1)) {
        mensualite = computeMensualite(solde, b.tauxPret ?? 0, restantes(m - 1));
      }
      const du = solde + interets;
      paye = m >= finPrevue ? du : Math.min(mensualite, du);
      solde = du - paye;
      if (solde < 0.005) solde = 0;
    }
    if (m === releve) solde = b.capitalRestant!;
    soldes.push(solde);
    mensualites.push(paye);
  }
  return { soldes, mensualites, enPause, finPrevue };
}

// Valeur nette (valeur du bien − capital restant dû) d'aujourd'hui à `years` ans. Elle peut être négative.
// `tauxFutur` ne s'applique qu'à partir d'aujourd'hui.
export function projectImmobilier(b: BienImmo, years: number, tauxFutur: number = b.taux, now: string = currentYM()): number[] {
  const ecoules = Math.max(0, monthsBetween(b.dateAchat || now, now));
  const { soldes } = simulerPret(b, ecoules + years * 12, now);
  const valeur = valeurAujourdhui(b, now);
  return Array.from({ length: years * 12 + 1 }, (_, m) =>
    valeur * Math.pow(1 + tauxFutur / 100, m / 12) - soldes[ecoules + m]);
}

export function valeurAujourdhui(b: BienImmo, now: string = currentYM()): number {
  const achat = b.dateAchat || now;
  const ecoules = Math.max(0, monthsBetween(achat, now));
  const releve = moisReleve(b.valeurActuelle, b.valeurDate, achat, now);
  const base = releve !== null ? b.valeurActuelle! : b.prixBien ?? 0;
  return base * Math.pow(1 + b.taux / 100, (ecoules - (releve ?? 0)) / 12);
}

export function resumeImmo(b: BienImmo, now: string = currentYM()) {
  const achat = b.dateAchat || now;
  const ecoules = Math.max(0, monthsBetween(achat, now));
  const horizon = ecoules + Math.round((b.dureePret ?? 0) * 12) + 600;
  const { soldes, mensualites, enPause } = simulerPret(b, horizon, now);
  const assurance = b.assuranceMensuelle ?? 0;
  const pauseEnCours = enPause(ecoules) && soldes[ecoules] > 0;
  // Prochaine échéance réellement payée (après la reprise si le prêt est en pause)
  let prochaine = ecoules + 1;
  while (prochaine < horizon && enPause(prochaine)) prochaine++;
  const solde = soldes[ecoules];
  const mensualite = solde > 0 ? mensualites[prochaine] + assurance : 0;
  const fin = soldes.findIndex((s, m) => m >= ecoules && s === 0);
  const valeur = valeurAujourdhui(b, now);
  const tresorerie = b.loyerMensuel !== undefined || b.chargesMensuelles !== undefined
    ? (b.loyerMensuel ?? 0) - (b.chargesMensuelles ?? 0) - mensualite
    : null;
  return {
    valeur, solde, valeurNette: valeur - solde, mensualite, pauseEnCours, tresorerie,
    reprise: pauseEnCours ? shiftYM(achat, prochaine) : null,
    finPret: solde > 0 && fin >= 0 ? shiftYM(achat, fin) : null,
  };
}
