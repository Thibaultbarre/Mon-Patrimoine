import { test } from "node:test";
import assert from "node:assert/strict";
import {
  type Cagnotte, LIVRET_A, TAUX_PRESETS, ajouterChangement, auRecordBtc, empreinte, finaliser,
  listeChangements, livretAPerime, modifierChangement, nouveauPlacement, projectCagnotte,
  retirerChangement,
} from "./placements.ts";

const base: Cagnotte = { id: 1, name: "Bourse", montant: 1000, mensuel: 100, taux: 0 };

test("projection : versement, changement de versement et apport ponctuel tombent le bon mois", () => {
  const c = { ...base, mensuelSchedule: [{ date: "2027-02", montant: 200 }], apports: [{ date: "2027-01", montant: 50 }] };
  assert.deepEqual(projectCagnotte(c, 1, {}, "2026-12").slice(0, 4), [1000, 1150, 1350, 1550]);
});

test("projection sans épargne mensuelle : seuls les apports ponctuels restent", () => {
  const c = { ...base, mensuelSchedule: [{ date: "2027-01", montant: 200 }], apports: [{ date: "2027-01", montant: 50 }] };
  assert.deepEqual(projectCagnotte(c, 1, { noSavings: true }, "2026-12").slice(0, 3), [1000, 1050, 1050]);
});

test("un taux annuel de 12 % donne bien +12 % au bout d’un an", () => {
  const pts = projectCagnotte({ ...base, mensuel: 0, taux: 12 }, 1, {}, "2026-12");
  assert.ok(Math.abs(pts[12] - 1120) < 1e-6);
});

test("changements : une seule liste triée, modifiable sans toucher aux autres", () => {
  let c = { ...base, ...ajouterChangement(base, "mensuel", { date: "2028-01", montant: 300 }) };
  c = { ...c, ...ajouterChangement(c, "ponctuel", { date: "2027-06", montant: 5000 }) };
  assert.deepEqual(listeChangements(c).map((x) => [x.genre, x.date]), [["ponctuel", "2027-06"], ["mensuel", "2028-01"]]);
  c = { ...c, ...modifierChangement(c, "ponctuel", 0, { montant: 6000 }) };
  assert.equal(c.apports![0].montant, 6000);
  c = { ...c, ...retirerChangement(c, "mensuel", 0) };
  assert.deepEqual(listeChangements(c).map((x) => x.genre), ["ponctuel"]);
});

test("Livret A : raccourci au taux officiel, ancien taux signalé jusqu'à la prochaine révision", () => {
  assert.equal(TAUX_PRESETS.epargne[0].value, LIVRET_A.taux);
  assert.equal(livretAPerime({ name: "Livret A", taux: 3 }, "2026-12"), true);
  assert.equal(livretAPerime({ name: "Livret A", taux: 1.7 }, "2026-12"), false);
  assert.equal(livretAPerime({ name: "Bourse", taux: 3 }, "2026-12"), false);
  assert.equal(livretAPerime({ name: "Livret A", taux: 3 }, "2027-02"), false);
});

test("un cours crypto qui bouge n'est pas une modification, une quantité si", () => {
  const h = { id: "bitcoin", name: "Bitcoin", symbol: "BTC", quantity: 1, price: 100 };
  const c: Cagnotte = { ...base, type: "crypto", montant: 100, holdings: [h] };
  assert.equal(empreinte(c), empreinte({ ...c, montant: 120, holdings: [{ ...h, price: 120 }] }));
  assert.notEqual(empreinte(c), empreinte({ ...c, holdings: [{ ...h, quantity: 2 }] }));
});

test("remettre un champ facultatif à vide revient à l'état de départ", () => {
  assert.equal(empreinte(base), empreinte({ ...base, tauxPrudent: undefined, apports: [] }));
});

test("un nouveau placement sans nom en reçoit un, et un bien reçoit sa mensualité", () => {
  assert.equal(finaliser(nouveauPlacement(1, "epargne")).name, "Nouveau placement");
  const bien = finaliser({ ...nouveauPlacement(2, "immobilier"), prixBien: 200000, tauxPret: 3 });
  assert.equal(Math.round(bien.mensuel), 1109);
});

test("bitcoin à son record : seul le bitcoin change, et l'original reste intact", () => {
  const h = (id: string, quantity: number, price?: number) => ({ id, name: id, symbol: id, quantity, price });
  const c: Cagnotte = { ...base, type: "crypto", montant: 700, holdings: [h("bitcoin", 0.5, 1000), h("solana", 2, 100)] };
  assert.equal(auRecordBtc(c, 3000).montant, 1700);
  assert.equal(c.montant, 700);
  assert.equal(auRecordBtc(c, 900), c);     // record déjà dépassé
  assert.equal(auRecordBtc(base, 3000), base);
  const sansCours = { ...c, holdings: [h("bitcoin", 0.5)] };
  assert.equal(auRecordBtc(sansCours, 3000), sansCours);
});
