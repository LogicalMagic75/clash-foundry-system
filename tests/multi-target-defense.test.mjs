import test from "node:test";
import assert from "node:assert/strict";
import { buildDefenseRows, defenseOutcome } from "../module/apps/multi-target-defense.mjs";
import { DEFENDER_TYPES, isPoolFormula, scaleTargetCap, selectScaleTargets } from "../module/pools.mjs";

test("DEFENDER_TYPES includes characters and NPCs", () => {
  assert.deepEqual([...DEFENDER_TYPES].sort(), ["character", "npc"]);
});

test("defenseOutcome handles a defender who beats the fixed attacker total", () => {
  assert.deepEqual(defenseOutcome(15, 18), { passed: true, damage: 0, severity: 0 });
});

test("defenseOutcome turns a failed defense into damage and severity", () => {
  assert.deepEqual(defenseOutcome(15, 10), { passed: false, damage: 5, severity: 2 });
  assert.deepEqual(defenseOutcome(15, 12), { passed: false, damage: 3, severity: 1 });
  assert.deepEqual(defenseOutcome(15, 7), { passed: false, damage: 8, severity: 2 });
});

test("defenseOutcome treats a tie as no damage before the live reroll", () => {
  assert.deepEqual(defenseOutcome(15, 15), { passed: false, damage: 0, severity: 0 });
});

test("defenseOutcome caps severity at lethal for massive damage", () => {
  assert.deepEqual(defenseOutcome(30, 0), { passed: false, damage: 30, severity: 6 });
});

test("buildDefenseRows preserves checklist order and marks pending rows", () => {
  const defenders = [
    { uuid: "Actor.a", name: "Ayla", img: "a.svg", total: 12 },
    { uuid: "Actor.b", name: "Borin", img: "b.svg", total: null },
    { uuid: "Actor.c", name: "Cira", img: "c.svg", total: "18" }
  ];
  const rows = buildDefenseRows(defenders, 15);

  assert.deepEqual(rows.map(row => row.name), ["Ayla", "Borin", "Cira"]);
  assert.deepEqual(rows.map(row => row.rolled), [true, false, true]);
  assert.deepEqual(rows.map(row => row.total), [12, null, 18]);
  assert.equal(rows[0].damage, 3);
  assert.equal(rows[0].passed, false);
  assert.equal(rows[1].damage, 0);
  assert.equal(rows[1].passed, false);
  assert.equal(rows[2].passed, true);
});

test("isPoolFormula accepts plain CLASH pools and rejects arbitrary formulas", () => {
  assert.equal(isPoolFormula("3d8"), true);
  assert.equal(isPoolFormula("2d6 + 1"), true);
  assert.equal(isPoolFormula("1d20 - 2"), true);
  assert.equal(isPoolFormula(" 4d10 "), true);
  assert.equal(isPoolFormula("999d20"), false);
  assert.equal(isPoolFormula("3d8 + 2d6"), false);
  assert.equal(isPoolFormula(""), false);
  assert.equal(isPoolFormula(null), false);
  assert.equal(isPoolFormula("99d20"), true);
  assert.equal(isPoolFormula("100d20"), false);
  assert.equal(isPoolFormula("2d6 + 999"), true);
  assert.equal(isPoolFormula("2d6 + 1000"), false);
});

test("scaleTargetCap allows four enemies per Scale charge", () => {
  assert.equal(scaleTargetCap(0), 4);
  assert.equal(scaleTargetCap(1), 4);
  assert.equal(scaleTargetCap(2), 8);
  assert.equal(scaleTargetCap("3"), 12);
});

test("selectScaleTargets drops the attacker, duplicates and non-defenders, then caps", () => {
  const attacker = { uuid: "Actor.a", type: "character" };
  const actors = [
    attacker,
    { uuid: "Actor.b", type: "character" },
    { uuid: "Actor.b", type: "character" },
    { uuid: "Actor.c", type: "npc" },
    { uuid: "Actor.d", type: "equipment" },
    { uuid: "Actor.e", type: "npc" },
    { uuid: "Actor.f", type: "character" }
  ];

  const one = selectScaleTargets(actors, attacker, 1);
  assert.deepEqual(one.targets.map(actor => actor.uuid), ["Actor.b", "Actor.c", "Actor.e", "Actor.f"]);
  assert.equal(one.dropped, 0);

  const capped = selectScaleTargets(actors, attacker, 0);
  assert.equal(capped.targets.length, 4);
});

test("selectScaleTargets reports targets over the Scale cap", () => {
  const attacker = { uuid: "Actor.a", type: "character" };
  const actors = Array.from({ length: 6 }, (_, i) => ({ uuid: `Actor.${i}`, type: "character" }));
  const { targets, dropped } = selectScaleTargets(actors, attacker, 1);
  assert.equal(targets.length, 4);
  assert.equal(dropped, 2);
});

test("buildDefenseRows keeps the original index for per-row apply buttons", () => {
  const rows = buildDefenseRows([
    { uuid: "Actor.a", name: "Ayla", total: 20 },
    { uuid: "Actor.b", name: "Borin", total: null },
    { uuid: "Actor.c", name: "Cira", total: 8 }
  ], 15);

  assert.deepEqual(rows.map(row => row.index), [0, 1, 2]);
  assert.equal(rows[2].damage, 7);
  assert.equal(rows[2].severity, 2);
});
