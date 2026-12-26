import { test } from "node:test";
import assert from "node:assert/strict";
import { type Cagnotte } from "./placements.ts";
import { apportsApres, estPlacable, loyerNet, moisAvantAge } from "./retraite.ts";

const base: Cagnotte = { id: 1, name: "Bourse", montant: 1000, mensuel: 0, taux: 5 };
const appart: Cagnotte = { ...base, type: "immobilier", prixBien: 100_000, montant: 0, montantEmprunte: 100_000, tauxPret: 3, dureePret: 20, dateAchat: "2025-02", taux: 1, loyerMensuel: 700, chargesMensuelles: 200 };

test("mois avant un âge", () => {
  assert.equal(moisAvantAge("1990-06", 64, "2026-06"), 28 * 12);
  assert.equal(moisAvantAge("1950-01", 64, "2026-06"), 0);
});

test("loyer net : la mensualité n'est retirée que tant que le prêt court", () => {
  assert.equal(loyerNet(appart, "2050-01", "2026-12"), 500);
  assert.ok(Math.abs(loyerNet(appart, "2030-01", "2026-12")! - (500 - 554.6)) < 0.1);
  assert.equal(loyerNet(base, "2050-01"), null);
  assert.equal(loyerNet({ ...appart, loyerMensuel: undefined }, "2050-01", "2026-12"), null);
});

test("ni logement ni actions bloquées dans le capital, et un apport tardif est signalé", () => {
  assert.deepEqual([base, appart, { ...base, bloque: true }].map(estPlacable), [true, false, false]);
  const heritage = { ...base, name: "Héritage", apports: [{ date: "2056-12", montant: 10 }] };
  assert.equal(apportsApres([heritage], "2056-02")[0].nom, "Héritage");
  assert.equal(apportsApres([heritage], "2056-12").length, 0);
});
