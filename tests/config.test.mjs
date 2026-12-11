import test from "node:test";
import assert from "node:assert/strict";
import {
  CLASH,
  dieSize,
  injuryDieForLevel,
  injuryLabelKeyForLevel,
  severityForDamage
} from "../module/config.mjs";

test("the six attributes use the ascending die ladder", () => {
  assert.deepEqual(Object.keys(CLASH.attributes), [
    "force", "resilience", "deftness", "reason", "will", "acuity"
  ]);
  assert.deepEqual(CLASH.dieSteps, ["d4", "d6", "d8", "d10", "d12", "d20"]);
  assert.deepEqual(Object.keys(CLASH.slotsForDie), CLASH.dieSteps);
  assert.deepEqual(CLASH.dieSteps.map(die => CLASH.slotsForDie[die]), [4, 5, 6, 7, 8, 9]);
});

test("trained skills are level 2-6", () => {
  assert.deepEqual(CLASH.skillLevels, [2, 3, 4, 5, 6]);
});

test("damage maps to the printed severity bands", () => {
  const expected = new Map([
    [-10, 0],
    [0, 0],
    [1, 1],
    [4, 1],
    [5, 2],
    [8, 2],
    [9, 3],
    [12, 3],
    [13, 4],
    [16, 4],
    [17, 5],
    [20, 5],
    [21, 6],
    [100, 6]
  ]);
  for (const [damage, severity] of expected) {
    assert.equal(severityForDamage(damage), severity, `damage ${damage}`);
  }
});

test("the injury table is a contiguous 1-6 ladder with Lethal having no die", () => {
  assert.deepEqual(Object.keys(CLASH.injuries), ["1", "2", "3", "4", "5", "6"]);
  assert.deepEqual([1, 2, 3, 4, 5].map(injuryDieForLevel), ["d4", "d6", "d8", "d10", "d12"]);
  assert.equal(injuryDieForLevel(6), null);
  assert.equal(injuryDieForLevel(0), null);
  assert.equal(injuryDieForLevel(99), null);

  assert.equal(injuryLabelKeyForLevel(1), "CLASH.Injury.minor");
  assert.equal(injuryLabelKeyForLevel(6), "CLASH.Injury.lethal");
  assert.equal(injuryLabelKeyForLevel(7), "CLASH.Injury.lethal");
  assert.equal(injuryLabelKeyForLevel(0), null);
});

test("death, burn and equipment limits match the rules", () => {
  assert.equal(CLASH.deathThreshold, 6);
  assert.equal(CLASH.maxBurnCharges, 6);
  assert.equal(CLASH.maxEquipped, 3);
});

test("NPC power levels pair each die with a six-point Build Point budget", () => {
  assert.deepEqual(Object.keys(CLASH.powerLevels), [
    "feeble", "average", "capable", "exceptional", "heroic", "pinnacle"
  ]);
  assert.deepEqual(Object.values(CLASH.powerLevels).map(level => level.die), CLASH.dieSteps);
  assert.deepEqual(Object.values(CLASH.powerLevels).map(level => level.points), [0, 6, 12, 18, 24, 30]);
});

test("empower is a Skill source, not an Item type", () => {
  assert.ok(Object.hasOwn(CLASH.skillSources, "empower"));
  assert.deepEqual(Object.keys(CLASH.skillSources), ["mundane", "power", "empower"]);
  assert.ok(!Object.hasOwn(CLASH.skillSources, "technique"));
});

test("equipment effect types match the printed list", () => {
  assert.deepEqual(Object.keys(CLASH.effectTypes), [
    "bonus", "enhancement", "advantage", "empowerment", "grant", "recovery", "protection", "utility"
  ]);
});

test("burn effects cover Potency, Scale, Reach, Duration and Restoration", () => {
  assert.deepEqual(Object.keys(CLASH.burnEffects), [
    "potency", "scale", "reach", "duration", "restoration"
  ]);
});

test("dieSize parses die strings and falls back to d4", () => {
  assert.equal(dieSize("d20"), 20);
  assert.equal(dieSize("d4"), 4);
  assert.equal(dieSize("d8x"), 8);
  assert.equal(dieSize("garbage"), 4);
});
