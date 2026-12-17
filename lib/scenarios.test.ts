import { test } from "node:test";
import assert from "node:assert/strict";
import { bornesAuto, enEurosConstants, estBloque, tauxScenario } from "./scenarios.ts";

test("la fourchette encadre toujours le taux choisi", () => {
  for (const type of ["epargne", "immobilier", "crypto"] as const)
    for (const taux of [-5, 0, 1, 3, 8, 40])
      for (const bloque of [true, false]) {
        const p = { type, taux, bloque };
        assert.ok(tauxScenario(p, "prudent") <= taux && taux <= tauxScenario(p, "optimiste"), JSON.stringify(p));
      }
});

test("les taux saisis remplacent les écarts par défaut, sans passer de l'autre côté du taux choisi", () => {
  const p = { taux: 8, tauxPrudent: 2, tauxOptimiste: 11 };
  assert.deepEqual([tauxScenario(p, "prudent"), tauxScenario(p, "optimiste")], [2, 11]);
  assert.equal(tauxScenario({ taux: 8, tauxPrudent: 9 }, "prudent"), 8);
});

test("écarts par défaut", () => {
  assert.deepEqual(bornesAuto({ taux: 8 }), [5, 10]);
  assert.deepEqual(bornesAuto({ taux: 3 }), [2, 3.5]);
  assert.deepEqual(bornesAuto({ taux: 0, bloque: true }), [-10, 10]);
});

test("l'immobilier est bloqué par défaut, pas l'épargne", () => {
  assert.equal(estBloque({ type: "immobilier", taux: 1 }), true);
  assert.equal(estBloque({ taux: 3 }), false);
  assert.equal(estBloque({ taux: 3, bloque: true }), true);
});

test("euros d'aujourd'hui", () => {
  assert.equal(enEurosConstants(100, 0), 100);
  assert.ok(Math.abs(enEurosConstants(102, 12) - 100) < 1e-9);
});
