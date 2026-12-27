import test from "node:test";
import assert from "node:assert/strict";
import {
  canUseGambit,
  eligibleRestorationCasters,
  hasRestorationPower,
  maxRestorationLevels
} from "../module/burns.mjs";

const makeActor = (id, name, { type = "character", burn = 6, skills = [] } = {}) => ({
  id,
  uuid: `Actor.${id}`,
  name,
  type,
  system: { burn: { value: burn, max: 6 } },
  items: skills.map(source => ({ type: "skill", system: { source } }))
});

test("Gambit is allowed only at 0 Burn Charges with a positive Burn cost", () => {
  assert.equal(canUseGambit(0, 1), true);
  assert.equal(canUseGambit(0, 3), true);
  assert.equal(canUseGambit(0, 0), false);
  assert.equal(canUseGambit(1, 2), false);
  assert.equal(canUseGambit(6, 1), false);
});

test("Restoration power requires an Empower or Power skill", () => {
  assert.equal(hasRestorationPower(makeActor("a", "Wizard", { skills: ["empower"] })), true);
  assert.equal(hasRestorationPower(makeActor("b", "Mage", { skills: ["mundane", "power"] })), true);
  assert.equal(hasRestorationPower(makeActor("c", "Warrior", { skills: ["mundane"] })), false);
  assert.equal(hasRestorationPower(makeActor("d", "Empty", { skills: [] })), false);
  assert.equal(hasRestorationPower({ items: [{ type: "equipment", system: { source: "power" } }] }), false);
  assert.equal(hasRestorationPower(null), false);
});

test("maxRestorationLevels caps by injury level and 2 Burn Charges per level", () => {
  assert.equal(maxRestorationLevels(3, 6), 3);
  assert.equal(maxRestorationLevels(4, 5), 2);
  assert.equal(maxRestorationLevels(2, 6), 2);
  assert.equal(maxRestorationLevels(3, 1), 0);
  assert.equal(maxRestorationLevels(0, 6), 0);
});

test("eligibleRestorationCasters filters mundane actors, prefers target then characters, and defaults to first caster with >= 2 Burn", () => {
  const warrior = makeActor("w", "The Warrior", { burn: 6, skills: ["mundane"] });
  const wizardEmpty = makeActor("z", "The Wizard", { burn: 1, skills: ["empower"] });
  const hacker = makeActor("h", "The Hacker", { burn: 4, skills: ["empower", "power"] });
  const npcHealer = makeActor("n", "Acolyte", { type: "npc", burn: 6, skills: ["power"] });

  const forWarrior = eligibleRestorationCasters(warrior, [npcHealer, wizardEmpty, hacker, warrior]);
  assert.deepEqual(forWarrior.casters.map(a => a.id), ["h", "z", "n"]);
  assert.equal(forWarrior.defaultCaster?.id, "h");

  // When the target itself is Empowered with >= 2 Burn, it comes first and is selected by default.
  const forHacker = eligibleRestorationCasters(hacker, [npcHealer, wizardEmpty, hacker]);
  assert.deepEqual(forHacker.casters.map(a => a.id), ["h", "z", "n"]);
  assert.equal(forHacker.defaultCaster?.id, "h");

  // When the target is Empowered with < 2 Burn, it still comes first in the list,
  // while defaultCaster falls through to the first caster that can afford Restoration.
  const forWizard = eligibleRestorationCasters(wizardEmpty, [npcHealer, wizardEmpty]);
  assert.deepEqual(forWizard.casters.map(a => a.id), ["z", "n"]);
  assert.equal(forWizard.defaultCaster?.id, "n");
});
