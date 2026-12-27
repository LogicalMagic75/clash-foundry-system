import test from "node:test";
import assert from "node:assert/strict";
import {
  buildInitiativeRows, compareInitiative, expectedInitiative, groupOf, hasInitiative, initiativeFormula,
  initiativePool, needsInitiative, pendingInitiative, pickGroupRoller, publicInitiativeRolls
} from "../module/initiative.mjs";

/** A combatant-shaped stand-in. */
function combatant(id, initiative, extra = {}) {
  return { id, name: id, initiative, isDefeated: false, hasPlayerOwner: false, ...extra };
}

/** An actor exposing just what `initiativePool` reads. */
function actor({ skill = null, dies = {}, penalty = 0 } = {}) {
  return {
    initiativeSkill: skill ? { system: { level: skill.level, attribute: skill.attribute } } : null,
    attributeDie: attribute => dies[attribute] ?? "d4",
    injuryPenalty: penalty
  };
}

test("a combatant owes a roll until it has a score; defeated combatants never do", () => {
  assert.equal(hasInitiative(combatant("a", 0)), true, "zero is a score");
  assert.equal(hasInitiative(combatant("a", null)), false);
  assert.equal(hasInitiative(combatant("a", undefined)), false);

  assert.equal(needsInitiative(combatant("a", null)), true);
  assert.equal(needsInitiative(combatant("a", 12)), false);
  assert.equal(needsInitiative(combatant("a", null, { isDefeated: true })), false);

  const pending = pendingInitiative([
    combatant("rolled", 7), combatant("waiting", null), combatant("down", null, { isDefeated: true })
  ]);
  assert.deepEqual(pending.map(c => c.id), ["waiting"]);
});

test("tracker order is highest initiative first, players before NPCs on a tie, then name", () => {
  const order = [
    combatant("Zed", 9, { hasPlayerOwner: true }),
    combatant("Borin", 12),
    combatant("unrolled", null),
    combatant("Ada", 12),
    combatant("Goblin", 9),
    combatant("down", null, { isDefeated: true })
  ].sort(compareInitiative);

  assert.deepEqual(order.map(c => c.id), ["Ada", "Borin", "Zed", "Goblin", "down", "unrolled"]);
});

test("group members stay consecutive on tied initiative", () => {
  const gang = { id: "g1", name: "Gang", initiative: 4, members: new Set() };
  const pack = { id: "g2", name: "Pack", initiative: 4, members: new Set() };
  const order = [
    combatant("Goblin B", 4, { group: gang }),
    combatant("Goblin A", 4, { group: gang }),
    combatant("Aargh", 4),
    combatant("Pack A", 4, { group: pack }),
    combatant("Zed", 4)
  ].sort(compareInitiative);

  // Groups come first (by name), ungrouped combatants after, members alphabetical.
  assert.deepEqual(order.map(c => c.name), ["Goblin A", "Goblin B", "Pack A", "Aargh", "Zed"]);
  const positions = name => order.map(c => c.name).indexOf(name);
  assert.equal(positions("Goblin B") - positions("Goblin A"), 1, "Gang members act one after the other");
});

test("player characters beat NPC groups on a tie while keeping group members consecutive", () => {
  const npcGang = { id: "g1", name: "Gang", initiative: 8, members: new Set() };
  const goblinA = combatant("Goblin A", 8, { group: npcGang });
  const goblinB = combatant("Goblin B", 8, { group: npcGang });
  npcGang.members.add(goblinA);
  npcGang.members.add(goblinB);

  const pcSquad = { id: "g2", name: "Squad", initiative: 8, members: new Set() };
  const pc1 = combatant("Cara", 8, { hasPlayerOwner: true, group: pcSquad });
  const allyNpc = combatant("Scout", 8, { hasPlayerOwner: false, group: pcSquad });
  pcSquad.members.add(pc1);
  pcSquad.members.add(allyNpc);

  const soloPc = combatant("Zed", 8, { hasPlayerOwner: true });
  const soloNpc = combatant("Aargh", 8, { hasPlayerOwner: false });

  const order = [soloNpc, goblinB, soloPc, allyNpc, goblinA, pc1].sort(compareInitiative);

  assert.deepEqual(order.map(c => c.name), ["Cara", "Scout", "Zed", "Goblin A", "Goblin B", "Aargh"]);
});

test("an untrained initiative roll is one Deftness die minus the injury penalty", () => {
  const pool = initiativePool(actor({ dies: { deftness: "d8" }, penalty: 2 }));
  assert.deepEqual(pool, { level: 1, die: "d8", penalty: 2, skill: null });
  assert.equal(initiativeFormula(pool), "1d8 - 2");

  // Untrained initiative is raw Deftness even if another attribute is higher.
  assert.equal(initiativeFormula(initiativePool(actor({ dies: { deftness: "d6", force: "d20" } }))), "1d6");

  // No actor at all still yields a rollable pool.
  assert.equal(initiativeFormula(initiativePool(null)), "1d4");
});

test("a trained initiative roll uses the best Initiative skill's pool", () => {
  const skill = { level: 3, attribute: "acuity" };
  const pool = initiativePool(actor({ skill, dies: { acuity: "d10" } }));
  assert.equal(initiativeFormula(pool), "3d10");
  assert.equal(pool.skill.system.level, 3);

  assert.equal(initiativeFormula(initiativePool(actor({ skill, dies: { acuity: "d10" }, penalty: 1 }))), "3d10 - 1");
});

test("the member with the highest average total rolls for a group", () => {
  const poolOf = member => initiativePool(member.actor);
  const goblin = { id: "goblin", isDefeated: false, actor: actor({ dies: { deftness: "d6" } }) };
  const brute = { id: "brute", isDefeated: false, actor: actor({ skill: { level: 2, attribute: "will" }, dies: { will: "d12" } }) };
  const archer = { id: "archer", isDefeated: false, actor: actor({ skill: { level: 2, attribute: "acuity" }, dies: { acuity: "d12" } }) };

  assert.equal(pickGroupRoller([goblin, brute], poolOf), brute, "2d12 averages higher than 1d6");
  assert.equal(pickGroupRoller([brute, archer], poolOf), brute, "an equal pool keeps the earlier member");
  assert.equal(pickGroupRoller([brute, { ...archer, isDefeated: true }], poolOf), brute);

  assert.equal(pickGroupRoller([{ ...brute, isDefeated: true }], poolOf), null, "nobody undefeated rolls");
  assert.equal(pickGroupRoller([], poolOf), null);

  assert.equal(expectedInitiative({ level: 2, die: "d12", penalty: 1 }), 12);
});

test("groupOf tells members from ungrouped combatants and stale group ids", () => {
  const group = { id: "g", name: "Gang", initiative: 4, members: new Set() };
  assert.equal(groupOf({ group }), group);
  assert.equal(groupOf({ group: null }), null);
  assert.equal(groupOf({ group: "deleted-group-id" }), null, "a deleted group leaves its id behind");
  assert.equal(groupOf(null), null);
});

test("summary rows follow tracker order, skip hidden and unrolled combatants, and name groups", () => {
  const group = { id: "g", name: "Gang", initiative: 4, members: new Set() };
  const turns = [
    combatant("Ada", 12, { hasPlayerOwner: true, img: "ada.webp" }),
    combatant("spy", 30, { hidden: true }),
    combatant("Goblin", 4, { group }),
    combatant("Goblin 2", 4, { group }),
    combatant("unrolled", null)
  ];
  const rows = buildInitiativeRows(turns, { formulas: new Map([["Goblin", "2d6 - 1"]]) });

  assert.deepEqual(rows, [
    { id: "Ada", name: "Ada", img: "ada.webp", initiative: 12, first: true, playerOwned: true, formula: null, group: null },
    { id: "Goblin", name: "Goblin", img: undefined, initiative: 4, first: false, playerOwned: false, formula: "2d6 - 1", group: "Gang" },
    { id: "Goblin 2", name: "Goblin 2", img: undefined, initiative: 4, first: false, playerOwned: false, formula: null, group: "Gang" }
  ]);
});

test("publicInitiativeRolls excludes hidden combatants and fully hidden groups", () => {
  const combatants = [
    combatant("visible", 8),
    combatant("hidden-solo", 10, { hidden: true }),
    combatant("ambush-1", 6, { hidden: true }),
    combatant("ambush-2", 6, { hidden: true }),
    combatant("mixed-hidden", 5, { hidden: true }),
    combatant("mixed-visible", 5, { hidden: false })
  ];
  const rolled = [
    { roll: { id: "r-visible" }, combatantIds: ["visible"] },
    { roll: { id: "r-hidden" }, combatantIds: ["hidden-solo"] },
    { roll: { id: "r-ambush" }, combatantIds: ["ambush-1", "ambush-2"] },
    { roll: { id: "r-mixed" }, combatantIds: ["mixed-hidden", "mixed-visible"] },
    { roll: { id: "r-removed" }, combatantIds: ["deleted-id"] }
  ];

  assert.deepEqual(
    publicInitiativeRolls(rolled, combatants).map(roll => roll.id),
    ["r-visible", "r-mixed"]
  );
});
