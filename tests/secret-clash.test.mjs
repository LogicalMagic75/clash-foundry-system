import test from "node:test";
import assert from "node:assert/strict";
import { buildSecretClashRows } from "../module/apps/secret-clash.mjs";
import { actorPoolFormula, poolFormula } from "../module/pools.mjs";

test("poolFormula builds D&D-free dice formulas with flat modifiers", () => {
  assert.equal(poolFormula(3, "d8"), "3d8");
  assert.equal(poolFormula(2, "d6", 2), "2d6 + 2");
  assert.equal(poolFormula(1, "d4", -2), "1d4 - 2");
  assert.equal(poolFormula("3", "d10", "4"), "3d10 + 4");
});

test("poolFormula clamps the dice count to at least one", () => {
  assert.equal(poolFormula(0, "d8"), "1d8");
  assert.equal(poolFormula(-5, "d8"), "1d8");
  assert.equal(poolFormula("nonsense", "d8"), "1d8");
});

test("actorPoolFormula is an untrained single die minus injury", () => {
  assert.equal(actorPoolFormula("d8", 0), "1d8");
  assert.equal(actorPoolFormula("d8", 3), "1d8 - 3");
  assert.equal(actorPoolFormula("d8", -2), "1d8");
});

test("buildSecretClashRows marks passes, margins and ranks", () => {
  const entries = [
    { actorUuid: "a", name: "Ayla", img: "a.svg", formula: "1d8", total: 12, rerolls: 0 },
    { actorUuid: "b", name: "Borin", img: "b.svg", formula: "1d6", total: 7, rerolls: 1 },
    { actorUuid: "c", name: "Cira", img: "c.svg", formula: "1d10", total: 9, rerolls: 0 }
  ];
  const rows = buildSecretClashRows(entries, 9);

  assert.deepEqual(rows.map(row => row.name), ["Ayla", "Cira", "Borin"]);
  assert.deepEqual(rows.map(row => row.rank), [1, 2, 3]);
  assert.deepEqual(rows.map(row => row.passed), [true, false, false]);
  assert.deepEqual(rows.map(row => row.marginLabel), ["+3", "0", "-2"]);
  assert.equal(rows[1].margin, 0);
});

test("buildSecretClashRows sorts equal totals by name", () => {
  const entries = [
    { actorUuid: "b", name: "Borin", img: "b.svg", formula: "1d8", total: 10, rerolls: 0 },
    { actorUuid: "a", name: "Ayla", img: "a.svg", formula: "1d8", total: 10, rerolls: 0 }
  ];
  const rows = buildSecretClashRows(entries, 5);
  assert.deepEqual(rows.map(row => row.name), ["Ayla", "Borin"]);
  assert.deepEqual(rows.map(row => row.rank), [1, 2]);
});

test("buildSecretClashRows does not mutate the rolled entries", () => {
  const entry = { actorUuid: "a", name: "Ayla", img: "a.svg", formula: "1d8", total: 8, rerolls: 0 };
  buildSecretClashRows([entry], 5);
  assert.ok(!Object.hasOwn(entry, "passed"));
  assert.ok(!Object.hasOwn(entry, "margin"));
});

test("buildSecretClashRows handles an empty list", () => {
  assert.deepEqual(buildSecretClashRows([], 9), []);
});
