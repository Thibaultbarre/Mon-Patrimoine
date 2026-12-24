import { test } from "node:test";
import assert from "node:assert/strict";
import { appliquerCours, estSymbole, lireCours, totalTitres } from "./etf.ts";
import { type Cagnotte, empreinte } from "./placements.ts";

const reponse = (meta: object) => ({ chart: { result: [{ meta }] } });

test("total du PEA à partir des quantités et des cours", () => {
  const titres = appliquerCours(
    [{ symbole: "ESE.PA", quantite: 472 }, { symbole: "PSP5.PA", quantite: 101 }],
    { "ESE.PA": { prix: 34.8922, prixLe: 1 }, "PSP5.PA": { prix: 60.5, prixLe: 1 } });
  assert.ok(Math.abs(totalTitres(titres)! - 22579.62) < 0.01);
});

test("cours manquant : pas de total partiel, et l'ancien cours est gardé", () => {
  assert.equal(totalTitres([{ symbole: "A", quantite: 1, prix: 10 }, { symbole: "B", quantite: 1 }]), null);
  assert.equal(totalTitres([]), null);
  assert.equal(appliquerCours([{ symbole: "A", quantite: 1, prix: 10 }], {})[0].prix, 10);
});

test("réponse Yahoo : euros seulement, cours valide seulement", () => {
  assert.deepEqual(lireCours(reponse({ currency: "EUR", regularMarketPrice: 60.5, regularMarketTime: 2 })), { prix: 60.5, prixLe: 2000 });
  assert.equal(lireCours(reponse({ currency: "USD", regularMarketPrice: 60.5, regularMarketTime: 2 })), null);
  assert.equal(lireCours(reponse({ currency: "EUR", regularMarketPrice: 0, regularMarketTime: 2 })), null);
  assert.equal(lireCours({ chart: { result: null } }), null);
  assert.equal(estSymbole("../x"), false);
});

test("un nouveau cours ne compte pas comme une modification, une nouvelle quantité si", () => {
  const c: Cagnotte = { id: 1, name: "PEA", montant: 10, mensuel: 0, taux: 8, titres: [{ symbole: "A", quantite: 1, prix: 10 }] };
  assert.equal(empreinte(c), empreinte({ ...c, montant: 12, titres: [{ symbole: "A", quantite: 1, prix: 12 }] }));
  assert.notEqual(empreinte(c), empreinte({ ...c, titres: [{ symbole: "A", quantite: 2, prix: 10 }] }));
});
