import { test } from "node:test";
import assert from "node:assert/strict";
import { computeMensualite, projectImmobilier, resumeImmo, simulerPret, type BienImmo } from "./immobilier.ts";

// Bien fictif : 200 000 € + 20 000 € de frais, 20 000 € d'apport, donc 200 000 € empruntés
const bien: BienImmo = {
  montant: 20000, prixBien: 200000, fraisAchat: 20000, tauxPret: 3, dureePret: 20, taux: 0, dateAchat: "2025-01",
};
const pause = { pauseDebut: "2026-01", pauseFin: "2027-01" };
const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test("mensualité : valeur de référence et taux nul", () => {
  near(computeMensualite(200000, 3, 240), 1109.2, 0.01);
  assert.equal(computeMensualite(1200, 0, 12), 100);
});

test("les frais financés à crédit rendent la valeur nette négative", () => {
  const b = { ...bien, montant: 5000 };
  near(projectImmobilier(b, 0, 0, "2025-01")[0], -15000);
});

test("sans les nouveaux champs : emprunt = prix − apport", () => {
  near(simulerPret({ ...bien, fraisAchat: undefined }, 0, "2025-01").soldes[0], 180000);
});

test("le montant emprunté saisi est prioritaire", () => {
  near(simulerPret({ ...bien, montantEmprunte: 150000 }, 0, "2025-01").soldes[0], 150000);
});

test("sans pause, le prêt se termine à l'échéance", () => {
  const { soldes } = simulerPret(bien, 241, "2025-01");
  assert.ok(soldes[239] > 0);
  assert.equal(soldes[240], 0);
});

test("pause d'un an : intérêts capitalisés, 240 échéances payées, fin décalée de 12 mois", () => {
  const { soldes, mensualites } = simulerPret({ ...bien, ...pause }, 260, "2025-01");
  near(soldes[23], soldes[11] * Math.pow(1 + 0.03 / 12, 12));
  assert.equal(mensualites.slice(12, 24).every((x) => x === 0), true);
  assert.ok(mensualites[24] > mensualites[11]);
  near(mensualites[24], mensualites[251]);
  assert.equal(mensualites.filter((x) => x > 0).length, 240);
  assert.ok(soldes[251] > 0);
  assert.equal(soldes[252], 0);
});

test("le capital restant dû de la banque remplace le calcul, avant, pendant et après la pause", () => {
  for (const [date, now, mois] of [["2025-07", "2025-07", 6], ["2026-06", "2026-06", 17], ["2028-01", "2028-01", 36]] as const) {
    const { soldes } = simulerPret({ ...bien, ...pause, capitalRestant: 150000, capitalRestantDate: date }, 260, now);
    assert.equal(soldes[mois], 150000);
    assert.ok(soldes[251] > 0);
    assert.equal(soldes[252], 0);
  }
});

test("un prêt remboursé (capital restant 0) ne coûte plus rien", () => {
  const r = resumeImmo({ ...bien, assuranceMensuelle: 20, capitalRestant: 0, capitalRestantDate: "2027-06" }, "2027-06");
  assert.equal(r.mensualite, 0);
  near(r.valeurNette, 200000);
});

test("l'estimation du bien sert de base, et le taux futur ne change pas la valeur d'aujourd'hui", () => {
  const b = { ...bien, taux: 2, valeurActuelle: 190000, valeurDate: "2026-01" };
  const avec = projectImmobilier(b, 1, 2, "2026-01");
  const sans = projectImmobilier(b, 1, 0, "2026-01");
  assert.equal(avec[0], sans[0]);
  near(avec[12] - sans[12], 190000 * 0.02);
});

test("résumé pendant la pause : reprise, assurance, trésorerie et fin du prêt", () => {
  const r = resumeImmo({ ...bien, ...pause, assuranceMensuelle: 15, loyerMensuel: 900, chargesMensuelles: 150 }, "2026-06");
  assert.equal(r.pauseEnCours, true);
  assert.equal(r.reprise, "2027-01");
  assert.equal(r.finPret, "2046-01");
  near(r.tresorerie!, 900 - 150 - r.mensualite);
});

test("un relevé daté dans le futur est ignoré", () => {
  const r = resumeImmo({ ...bien, capitalRestant: 1, capitalRestantDate: "2030-01" }, "2025-06");
  assert.ok(r.solde > 190000);
});
