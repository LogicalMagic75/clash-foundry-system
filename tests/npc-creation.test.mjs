import test from "node:test";
import assert from "node:assert/strict";
import {
  canLowerNpcAttribute,
  canRaiseNpcAttribute,
  npcAttributeCost,
  npcBuildPoints,
  npcPointsRemaining,
  npcPointsSpent,
  npcSkillCost,
  npcWillDie,
  validateNpcCreation
} from "../module/npc-creation.mjs";

const skill = (name, overrides = {}) => ({
  name,
  attribute: "force",
  level: 2,
  type: "other",
  range: "adjacent",
  source: "mundane",
  ...overrides
});

const ATTRIBUTES = { force: "d6", resilience: "d4", deftness: "d6", reason: "d4", will: "d6", acuity: "d4" };
const SKILLS = [skill("Swordplay", { type: "attack" }), skill("Dodging", { attribute: "deftness", level: 3 })];

test("a Power Level sets the fixed Will die and the Build Point budget", () => {
  assert.equal(npcWillDie("average"), "d6");
  assert.equal(npcWillDie("pinnacle"), "d20");
  assert.equal(npcWillDie("unknown"), "d6", "falls back to Average");
  assert.equal(npcBuildPoints("average"), 6);
  assert.equal(npcBuildPoints("pinnacle"), 30);
});

test("Will costs no Build Points", () => {
  assert.equal(npcAttributeCost({ force: "d6", will: "d20" }), 1);
  assert.equal(npcAttributeCost({}), 0);
});

test("skills cost one point at Level 2 and one more per Level", () => {
  assert.equal(npcSkillCost({ level: 2 }), 1);
  assert.equal(npcSkillCost({ level: 3 }), 2);
  assert.equal(npcSkillCost({ level: 6 }), 5);
  assert.equal(npcSkillCost({ level: 99 }), 5, "clamped");
  assert.equal(npcSkillCost({}), 1, "defaults to Level 2");
});

test("spent and remaining Build Points combine attributes and skills", () => {
  assert.equal(npcPointsSpent(ATTRIBUTES, SKILLS), 5);
  assert.equal(npcPointsRemaining("average", ATTRIBUTES, SKILLS), 1);
  assert.equal(npcPointsRemaining("feeble", ATTRIBUTES, SKILLS), -5);
});

test("attribute raises are limited by the budget, the ladder, and fixed Will", () => {
  assert.equal(canRaiseNpcAttribute("average", ATTRIBUTES, SKILLS, "will"), false);
  assert.equal(canRaiseNpcAttribute("average", ATTRIBUTES, SKILLS, "acuity"), true);
  assert.equal(canRaiseNpcAttribute("average", ATTRIBUTES, [], "acuity"), true);
  assert.equal(canRaiseNpcAttribute("feeble", ATTRIBUTES, SKILLS, "acuity"), false, "overspent");
  assert.equal(canRaiseNpcAttribute("average", { ...ATTRIBUTES, acuity: "d20" }, [], "acuity"), false, "ladder top");
  assert.equal(canLowerNpcAttribute(ATTRIBUTES, "force"), true);
  assert.equal(canLowerNpcAttribute(ATTRIBUTES, "resilience"), false);
  assert.equal(canLowerNpcAttribute(ATTRIBUTES, "will"), false);
});

test("a legal NPC has no errors", () => {
  assert.deepEqual(validateNpcCreation({
    name: "Goblin Raider",
    powerLevel: "average",
    attributes: ATTRIBUTES,
    skills: SKILLS
  }), []);
});

test("the wizard reports an invalid name, Power Level, Will die, budget or skill row", () => {
  const keys = validateNpcCreation({
    name: " ",
    powerLevel: "nonsense",
    attributes: { ...ATTRIBUTES, will: "d4", force: "d7" },
    skills: [
      { ...SKILLS[0], name: "", level: 9, attribute: "nope", type: "nope", range: "nope", source: "nope" },
      skill("Second")
    ]
  }).map(error => error.key);
  for (const key of [
    "nameRequired", "powerLevelInvalid", "attributeInvalid", "willFixed", "overBudget",
    "skillNameRequired", "skillLevelInvalid", "skillAttributeInvalid", "skillTypeInvalid",
    "skillRangeInvalid", "skillSourceInvalid"
  ]) {
    assert.ok(keys.includes(key), `missing ${key}`);
  }
});
