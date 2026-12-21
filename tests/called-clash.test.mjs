import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCalledClashRows,
  calledClashOutcome,
  canDeclareShine
} from "../module/apps/called-clash.mjs";

test("calledClashOutcome passes only above the opposition", () => {
  assert.deepEqual(calledClashOutcome(12, 15), { passed: true, margin: 3 });
  assert.deepEqual(calledClashOutcome(12, 12), { passed: false, margin: 0 });
  assert.deepEqual(calledClashOutcome(12, 9), { passed: false, margin: -3 });
  assert.deepEqual(calledClashOutcome("12", "20"), { passed: true, margin: 8 });
});

test("buildCalledClashRows keeps roster order and adds margins", () => {
  const entries = [
    { uuid: "Actor.a", name: "Ayla", img: "a.svg", formula: "2d8", total: 14, rerolls: 0, shine: false },
    { uuid: "Actor.b", name: "Borin", img: "b.svg", formula: "1d6", total: 9, rerolls: 1, shine: false },
    { uuid: "Actor.c", name: "Cira", img: "c.svg", formula: "3d10", total: "21", rerolls: 0, shine: false }
  ];
  const rows = buildCalledClashRows(entries, 12);

  assert.deepEqual(rows.map(row => row.name), ["Ayla", "Borin", "Cira"]);
  assert.deepEqual(rows.map(row => row.index), [0, 1, 2]);
  assert.deepEqual(rows.map(row => row.passed), [true, false, true]);
  assert.deepEqual(rows.map(row => row.marginLabel), ["+2", "-3", "+9"]);
  assert.equal(rows[2].total, 21);
});

test("buildCalledClashRows treats Shine as an automatic pass with no total", () => {
  const rows = buildCalledClashRows([
    { uuid: "Actor.a", name: "Ayla", img: "a.svg", formula: null, total: null, rerolls: 0, shine: true },
    { uuid: "Actor.b", name: "Borin", img: "b.svg", formula: "1d6", total: 4, rerolls: 0, shine: false }
  ], 15);

  assert.equal(rows[0].passed, true);
  assert.equal(rows[0].total, null);
  assert.equal(rows[0].marginLabel, null);
  assert.equal(rows[1].passed, false);
});

test("buildCalledClashRows leaves an unanswered row pending", () => {
  const [row] = buildCalledClashRows([
    { uuid: "Actor.a", name: "Ayla", img: "a.svg", formula: null, total: null, rerolls: 0, shine: false }
  ], 12);

  assert.equal(row.total, null);
  assert.equal(row.margin, null);
  assert.equal(row.passed, false);
});

test("buildCalledClashRows does not mutate its entries", () => {
  const entry = { uuid: "Actor.a", name: "Ayla", img: "a.svg", formula: "1d8", total: 8, rerolls: 0, shine: false };
  buildCalledClashRows([entry], 5);
  assert.ok(!Object.hasOwn(entry, "passed"));
  assert.ok(!Object.hasOwn(entry, "margin"));
});

test("canDeclareShine allows one pending responder and one Shine per CLASH", () => {
  const pending = [
    { uuid: "Actor.a", formula: null, shine: false },
    { uuid: "Actor.b", formula: null, shine: false }
  ];
  assert.equal(canDeclareShine(pending, "Actor.a"), true);
  assert.equal(canDeclareShine(pending, "Actor.b"), true);

  const shone = [
    { uuid: "Actor.a", formula: null, shine: true },
    { uuid: "Actor.b", formula: null, shine: false }
  ];
  assert.equal(canDeclareShine(shone, "Actor.a"), false, "already shone");
  assert.equal(canDeclareShine(shone, "Actor.b"), false, "another player already shone");

  const locked = [
    { uuid: "Actor.a", formula: "2d8", shine: false },
    { uuid: "Actor.b", formula: null, shine: false }
  ];
  assert.equal(canDeclareShine(locked, "Actor.a"), false, "a locked pool cannot shine");
  assert.equal(canDeclareShine(locked, "Actor.b"), true);
  assert.equal(canDeclareShine(pending, "Actor.missing"), false);
  assert.equal(canDeclareShine(null, "Actor.a"), false);
});
