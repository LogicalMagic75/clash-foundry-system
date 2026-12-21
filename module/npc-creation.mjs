import { CLASH } from "./config.mjs";
import { dieStep } from "./creation.mjs";

/**
 * NPC creation rules from Ch.7 (Creating NPCs), as pure helpers.
 *
 * A Power Level sets the NPC's fixed Will die and a Build Point budget. All
 * Attributes start at Feeble (d4) and each Build Point raises one by a die
 * step. Skills share the same budget: a new skill at Level 2 costs 1 point and
 * each Level above 2 costs 1 more. The book sets no Skill Slot limit for NPCs
 * (recorded as A19 in the rules reference).
 */

/** The configured Power Level, falling back to Average. */
export function npcPowerLevel(powerLevel) {
  return CLASH.powerLevels[powerLevel] ?? CLASH.powerLevels.average;
}

/** The fixed Will die for a Power Level. */
export function npcWillDie(powerLevel) {
  return npcPowerLevel(powerLevel).die;
}

/** The Build Point budget for a Power Level. */
export function npcBuildPoints(powerLevel) {
  return npcPowerLevel(powerLevel).points;
}

/** Build Points spent on Attributes. Will is fixed and free. */
export function npcAttributeCost(attributes = {}) {
  return Object.entries(attributes)
    .filter(([key]) => key !== "will")
    .reduce((sum, [, die]) => sum + dieStep(die), 0);
}

/** Build Points for one skill: Level 2 costs 1, each Level above costs 1 more. */
export function npcSkillCost(skill) {
  const level = Math.min(6, Math.max(2, Number(skill?.level) || 2));
  return level - 1;
}

/** Total Build Points spent on Attributes and Skills. */
export function npcPointsSpent(attributes = {}, skills = []) {
  return npcAttributeCost(attributes) + skills.reduce((sum, skill) => sum + npcSkillCost(skill), 0);
}

/** Build Points left in the Power Level's budget (negative means overspent). */
export function npcPointsRemaining(powerLevel, attributes = {}, skills = []) {
  return npcBuildPoints(powerLevel) - npcPointsSpent(attributes, skills);
}

/** Whether an Attribute can take another Build Point. Will is fixed. */
export function canRaiseNpcAttribute(powerLevel, attributes, skills, key) {
  if (key === "will") return false;
  const die = attributes?.[key] ?? "d4";
  return npcPointsRemaining(powerLevel, attributes, skills) > 0
    && dieStep(die) < CLASH.dieSteps.length - 1;
}

/** Whether an Attribute point can be refunded. Will is fixed. */
export function canLowerNpcAttribute(attributes, key) {
  return key !== "will" && dieStep(attributes?.[key] ?? "d4") > 0;
}

/**
 * Validate an NPC creation draft.
 * @param {object} draft  `{ name, powerLevel, attributes, skills }`
 * @returns {object[]}  `{ key, params }` errors for `CLASH.NpcCreation.Errors.<key>`.
 */
export function validateNpcCreation({ name = "", powerLevel = "average", attributes = {}, skills = [] } = {}) {
  const errors = [];

  if (!String(name).trim()) errors.push({ key: "nameRequired" });
  if (!Object.hasOwn(CLASH.powerLevels, powerLevel)) errors.push({ key: "powerLevelInvalid" });

  for (const [key, die] of Object.entries(attributes)) {
    if (!Object.hasOwn(CLASH.attributes, key) || !CLASH.dieSteps.includes(die)) {
      errors.push({ key: "attributeInvalid", params: { attribute: key } });
    }
  }
  if (attributes.will !== npcWillDie(powerLevel)) {
    errors.push({ key: "willFixed", params: { die: npcWillDie(powerLevel) } });
  }

  const remaining = npcPointsRemaining(powerLevel, attributes, skills);
  if (remaining < 0) errors.push({ key: "overBudget", params: { amount: -remaining } });

  const names = new Set();
  for (const [index, skill] of skills.entries()) {
    const position = index + 1;
    if (!String(skill.name ?? "").trim()) {
      errors.push({ key: "skillNameRequired", params: { index: position } });
    } else {
      const normalized = skill.name.trim().toLowerCase();
      if (names.has(normalized)) errors.push({ key: "skillDuplicate", params: { name: skill.name.trim() } });
      names.add(normalized);
    }
    if (!CLASH.skillLevels.includes(Number(skill.level))) {
      errors.push({ key: "skillLevelInvalid", params: { index: position } });
    }
    if (!Object.hasOwn(CLASH.attributes, skill.attribute)) {
      errors.push({ key: "skillAttributeInvalid", params: { index: position } });
    }
    if (!Object.hasOwn(CLASH.skillTypes, skill.type)) {
      errors.push({ key: "skillTypeInvalid", params: { index: position } });
    }
    if (!Object.hasOwn(CLASH.skillRanges, skill.range)) {
      errors.push({ key: "skillRangeInvalid", params: { index: position } });
    }
    if (!Object.hasOwn(CLASH.skillSources, skill.source)) {
      errors.push({ key: "skillSourceInvalid", params: { index: position } });
    }
  }

  return errors;
}
