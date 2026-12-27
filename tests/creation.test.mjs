import test from "node:test";
import assert from "node:assert/strict";
import {
  CREATION_POINTS,
  attributePointsRemaining,
  attributePointsSpent,
  canLowerAttribute,
  canRaiseAttribute,
  grantedPowerAttacks,
  seedCreationSkills,
  skillUsage,
  slotsForAttributes,
  syncGatewaySkill,
  validateCreation
} from "../module/creation.mjs";

const skill = (name, overrides = {}) => ({
  name,
  attribute: "force",
  type: "other",
  range: "adjacent",
  source: "mundane",
  ...overrides
});

const VALID_ATTRIBUTES = {
  force: "d8",
  resilience: "d8",
  deftness: "d6",
  reason: "d6",
  will: "d4",
  acuity: "d4"
};

const VALID_SKILLS = [
  skill("Swordplay", { type: "attack" }),
  skill("Shield Block", { attribute: "resilience", type: "defense" }),
  skill("Athletics"),
  skill("Battle Instincts", { attribute: "deftness", type: "initiative" }),
  skill("Intimidation", { attribute: "will" }),
  skill("Arcana", { attribute: "reason" })
];

const VALID_DRAFT = {
  name: "Kael",
  concept: "I am a(n) Jaded Human Pilot who secretly dreams of becoming a chef.",
  attributes: VALID_ATTRIBUTES,
  skills: VALID_SKILLS
};

test("six creation points are spent above the d4 baseline", () => {
  assert.equal(CREATION_POINTS, 6);
  assert.equal(attributePointsSpent({}), 0);
  assert.equal(attributePointsSpent({ force: "d4", reason: "d8" }), 2);
  assert.equal(attributePointsRemaining({ force: "d8", resilience: "d8", deftness: "d6", reason: "d6", will: "d4", acuity: "d4" }), 0);
});

test("attributes stop at the starting cap and the point budget", () => {
  const attributes = { force: "d8", resilience: "d4" };
  assert.equal(canRaiseAttribute(attributes, "force"), false, "d8 is the creation cap");
  assert.equal(canRaiseAttribute(attributes, "resilience"), true);
  assert.equal(canRaiseAttribute({ force: "d4", resilience: "d8", deftness: "d8", reason: "d6", will: "d6" }, "will"), false, "no points left");
  assert.equal(canLowerAttribute(attributes, "force"), true);
  assert.equal(canLowerAttribute(attributes, "resilience"), false, "d4 cannot go lower");
});

test("skill slots follow the attribute die ladder", () => {
  assert.deepEqual(slotsForAttributes({ force: "d4", reason: "d8" }), {
    force: 4, resilience: 4, deftness: 4, reason: 6, will: 4, acuity: 4
  });
});

test("skill usage counts each attribute separately", () => {
  assert.deepEqual(skillUsage([
    skill("A"), skill("B"), skill("C", { attribute: "will" })
  ]), { force: 2, resilience: 0, deftness: 0, reason: 0, will: 1, acuity: 0 });
});

test("an Empower skill grants two Power Attacks in its own attribute", () => {
  const granted = grantedPowerAttacks([skill("Wizardry", { attribute: "reason", source: "empower" })]);
  assert.equal(granted.length, 2);
  assert.deepEqual(granted.map(g => g.range), ["adjacent", "distant"]);
  assert.deepEqual(granted.map(g => g.key), ["0-adjacent", "0-distant"]);
  assert.ok(granted.every(g => g.attribute === "reason" && g.source === "power" && g.type === "attack" && g.level === 2));
  assert.equal(grantedPowerAttacks([skill("Swordplay")]).length, 0);
});

test("the Path choice owns the first skill row", () => {
  const empowered = {
    path: "empowered",
    empower: { name: "Wizardry", attribute: "reason" },
    skills: [skill("Old"), skill("Second")]
  };
  syncGatewaySkill(empowered);
  assert.deepEqual(empowered.skills[0], {
    name: "Wizardry", attribute: "reason", type: "other", range: "adjacent", source: "empower", description: ""
  });
  assert.equal(empowered.skills[1].name, "Second");

  const mundane = {
    path: "mundane",
    empower: { name: "Wizardry", attribute: "reason" },
    skills: [{ ...empowered.skills[0] }, skill("Second")]
  };
  syncGatewaySkill(mundane);
  assert.equal(mundane.skills[0].source, "mundane");
  assert.equal(mundane.skills[0].name, "");

  const untouched = { path: "mundane", empower: {}, skills: [skill("Swordplay")] };
  syncGatewaySkill(untouched);
  assert.equal(untouched.skills[0].name, "Swordplay");
});

test("descriptions can be required without changing the base rules", () => {
  assert.deepEqual(validateCreation(VALID_DRAFT), []);
  const errors = validateCreation(VALID_DRAFT, { requireDescriptions: true });
  assert.equal(errors.filter(error => error.key === "skillDescriptionRequired").length, 6);

  const described = {
    ...VALID_DRAFT,
    skills: VALID_SKILLS.map(entry => ({ ...entry, description: "Covers something narrow." }))
  };
  assert.deepEqual(validateCreation(described, { requireDescriptions: true }), []);
});

test("a legal starting character has no errors", () => {
  assert.deepEqual(validateCreation(VALID_DRAFT), []);
});

test("name and concept are required", () => {
  const keys = validateCreation({ ...VALID_DRAFT, name: " ", concept: "" }).map(error => error.key);
  assert.ok(keys.includes("nameRequired"));
  assert.ok(keys.includes("conceptRequired"));
});

test("attributes must spend exactly six points and stay at or below d8", () => {
  const under = validateCreation({ ...VALID_DRAFT, attributes: { ...VALID_ATTRIBUTES, force: "d6" } });
  assert.ok(under.some(error => error.key === "attributePoints"));

  const over = validateCreation({ ...VALID_DRAFT, attributes: { ...VALID_ATTRIBUTES, force: "d10" } });
  assert.ok(over.some(error => error.key === "attributeCap"));
});

test("exactly six skills are required and names must be unique", () => {
  const five = validateCreation({ ...VALID_DRAFT, skills: VALID_SKILLS.slice(0, 5) });
  assert.ok(five.some(error => error.key === "skillCount"));

  const duplicate = validateCreation({
    ...VALID_DRAFT,
    skills: VALID_SKILLS.map((entry, index) => index === 1 ? { ...entry, name: "swordplay" } : entry)
  });
  assert.ok(duplicate.some(error => error.key === "skillDuplicate"));
});

test("Power skills need an Empower gateway of the same attribute", () => {
  const noGateway = validateCreation({
    ...VALID_DRAFT,
    skills: VALID_SKILLS.map((entry, index) => index === 0 ? { ...entry, source: "power" } : entry)
  });
  assert.ok(noGateway.some(error => error.key === "powerNeedsEmpower"));

  const wrongAttribute = validateCreation({
    ...VALID_DRAFT,
    skills: VALID_SKILLS.map((entry, index) => index === 0
      ? { ...entry, source: "power" }
      : index === 1 ? { ...entry, source: "empower", attribute: "reason" } : entry)
  });
  assert.ok(wrongAttribute.some(error => error.key === "powerAttribute"));
});

test("granted Power Attacks count against the Empower attribute's slots", () => {
  const skills = Array.from({ length: 6 }, (_, index) => skill(`Force ${index}`, {
    source: index === 0 ? "empower" : "mundane"
  }));
  const errors = validateCreation({ ...VALID_DRAFT, skills });
  const overflow = errors.find(error => error.key === "slotOverflow");
  assert.ok(overflow, "six chosen skills plus two granted must overflow d8's six slots");
  assert.equal(overflow.params.attribute, "force");
  assert.equal(overflow.params.used, 8);
  assert.equal(overflow.params.max, 6);
});

test("reopening creation preserves chosen Power skills and custom granted Power Attacks", () => {
  const item = (name, system, flags = {}) => ({ name, type: "skill", system, flags });
  const wizardItems = [
    item("Wizardry", { attribute: "reason", type: "other", range: "adjacent", source: "empower", description: "<p>Arcane arts.</p>" }),
    item("Fireshot", { attribute: "reason", type: "attack", range: "distant", source: "power", description: "<p>Fiery bolt.</p>" }),
    item("Arcana", { attribute: "reason", type: "other", range: "adjacent", source: "mundane", description: "" }),
    item("History", { attribute: "reason", type: "other", range: "adjacent", source: "mundane", description: "" }),
    item("Resolve", { attribute: "will", type: "defense", range: "adjacent", source: "mundane", description: "" }),
    item("Quarterstaff", { attribute: "force", type: "attack", range: "adjacent", source: "mundane", description: "" }),
    item("Shocking Touch", { attribute: "reason", type: "attack", range: "adjacent", source: "power", description: "<p>Melee shock.</p>" }, { "clash-system": { grantedPowerAttack: "adjacent" } }),
    item("Arcing Bolt", { attribute: "reason", type: "attack", range: "distant", source: "power", description: "<p>Ranged lightning.</p>" }, { "clash-system": { grantedPowerAttack: "distant" } })
  ];

  const seeded = seedCreationSkills(wizardItems);
  assert.equal(seeded.gateway?.name, "Wizardry");
  assert.deepEqual(
    seeded.skills.map(entry => entry.name),
    ["Wizardry", "Arcana", "Fireshot", "History", "Quarterstaff", "Resolve"]
  );
  assert.equal(seeded.skills.find(entry => entry.name === "Fireshot")?.source, "power");
  assert.deepEqual(seeded.grants, {
    "0-adjacent": { name: "Shocking Touch", description: "Melee shock." },
    "0-distant": { name: "Arcing Bolt", description: "Ranged lightning." }
  });

  // Unflagged characters with default granted names also keep chosen Power skills.
  const legacyItems = [
    item("Wizardry", { attribute: "reason", type: "other", range: "adjacent", source: "empower", description: "" }),
    item("Fireshot", { attribute: "reason", type: "attack", range: "distant", source: "power", description: "" }),
    item("Arcana", { attribute: "reason", type: "other", range: "adjacent", source: "mundane", description: "" }),
    item("Power Attack (Adjacent)", { attribute: "reason", type: "attack", range: "adjacent", source: "power", description: "<p>Close strike.</p>" }),
    item("Power Attack (Distant)", { attribute: "reason", type: "attack", range: "distant", source: "power", description: "<p>Ranged blast.</p>" })
  ];
  const legacy = seedCreationSkills(legacyItems);
  assert.deepEqual(legacy.skills.slice(0, 3).map(entry => entry.name), ["Wizardry", "Arcana", "Fireshot"]);
  assert.equal(legacy.grants["0-adjacent"].name, "Power Attack (Adjacent)");
  assert.equal(legacy.grants["0-distant"].description, "Ranged blast.");
});
