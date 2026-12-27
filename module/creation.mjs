import { SYS } from "./constants.mjs";
import { CLASH } from "./config.mjs";

/**
 * Character-creation rules from Ch.2 of the Core Rules, as pure helpers.
 *
 * A starting character distributes **6 points** among six Attributes that all
 * begin at Feeble (d4); each point raises one Attribute one die step and the
 * starting maximum is Capable (d8). They then create **six Skills**, all at
 * Level 2, each occupying a slot of its Attribute. An Empower skill also
 * grants a Power Attack (Adjacent) and a Power Attack (Distant) beyond those
 * six (the reading of Appendix D recorded as A3 in the rules reference).
 */

export const CREATION_POINTS = 6;
export const CREATION_MAX_DIE = "d8";
export const CREATION_SKILL_COUNT = 6;

/** A die's index on the ladder (d4 = 0). */
export function dieStep(die) {
  return Math.max(0, CLASH.dieSteps.indexOf(die));
}

/** Strip HTML so a skill description can be edited as one line. */
export function plainDescription(html) {
  return String(html ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** Points spent above the d4 baseline. */
export function attributePointsSpent(attributes = {}) {
  return Object.values(attributes).reduce((sum, die) => sum + dieStep(die), 0);
}

/** Creation points still available (negative means over budget). */
export function attributePointsRemaining(attributes = {}) {
  return CREATION_POINTS - attributePointsSpent(attributes);
}

/** Whether one more point may be put into an Attribute. */
export function canRaiseAttribute(attributes, key) {
  const die = attributes?.[key] ?? "d4";
  return attributePointsRemaining(attributes) > 0 && dieStep(die) < dieStep(CREATION_MAX_DIE);
}

/** Whether an Attribute point may be removed. */
export function canLowerAttribute(attributes, key) {
  return dieStep(attributes?.[key] ?? "d4") > 0;
}

/** Skill slots per Attribute for the given Attribute dice. */
export function slotsForAttributes(attributes = {}) {
  return Object.fromEntries(
    Object.keys(CLASH.attributes).map(key => [key, CLASH.slotsForDie[attributes?.[key] ?? "d4"] ?? 4])
  );
}

/** How many skills (including granted ones) each Attribute holds. */
export function skillUsage(skills = []) {
  const usage = Object.fromEntries(Object.keys(CLASH.attributes).map(key => [key, 0]));
  for (const skill of skills) {
    if (skill.attribute in usage) usage[skill.attribute] += 1;
  }
  return usage;
}

/**
 * The two Power Attacks every Empower skill grants. They are additional to
 * the six created skills and use the Empower skill's Base Attribute.
 * @param {object[]} skills
 * @returns {object[]}
 */
export function grantedPowerAttacks(skills = []) {
  const granted = [];
  for (const [index, skill] of skills.entries()) {
    if (skill.source !== "empower") continue;
    for (const [range, label] of [["adjacent", "Adjacent"], ["distant", "Distant"]]) {
      granted.push({
        key: `${index}-${range}`,
        name: `Power Attack (${label})`,
        attribute: skill.attribute,
        type: "attack",
        range,
        source: "power",
        level: 2,
        grantedBy: skill.name
      });
    }
  }
  return granted;
}

/**
 * Mirror the Path choice into the first skill row. An Empowered character's
 * gateway is row one; a mundane character keeps row one as a normal skill.
 * @param {object} draft  Mutated in place and returned.
 * @returns {object}
 */
export function syncGatewaySkill(draft) {
  if (draft.path === "empowered") {
    draft.skills[0] = {
      name: draft.empower.name,
      attribute: draft.empower.attribute,
      type: "other",
      range: "adjacent",
      source: "empower",
      description: draft.empower.description ?? ""
    };
  } else if (draft.skills[0]?.source === "empower") {
    draft.skills[0] = {
      name: "",
      attribute: "force",
      type: "other",
      range: "adjacent",
      source: "mundane",
      description: ""
    };
  }
  return draft;
}

/** Read a skill's granted-power-attack marker from Foundry flags (Document or plain object). */
function grantedPowerAttackMarker(item) {
  return item?.getFlag?.(SYS, "grantedPowerAttack") ?? item?.flags?.[SYS]?.grantedPowerAttack ?? null;
}

/** Whether a skill uses the default granted Power Attack name for `range`. */
function isDefaultGrantName(name, range) {
  const label = range === "adjacent" ? "adjacent" : "distant";
  return new RegExp(`power attack \\(${label}\\)$`, "i").test(String(name ?? "").trim());
}

/**
 * Partition an actor's existing skill items back into a wizard draft:
 * - Row 0 holds the Empower gateway when present.
 * - Up to two granted Power Attacks (adjacent / distant) populate `grants` so
 *   custom names and descriptions survive reopening.
 * - All other skills — including chosen Power skills like Fireshot — stay in
 *   the six player-chosen rows.
 * @param {object[]} items  Skill items belonging to the actor.
 * @returns {{gateway: object|null, skills: object[], grants: Record<string, {name: string, description: string}>}}
 */
export function seedCreationSkills(items = []) {
  const sorted = [...items]
    .filter(item => !item.type || item.type === "skill")
    .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? "")));
  const gateway = sorted.find(item => item.system?.source === "empower") ?? null;

  const grantedItems = new Set();
  const grants = {};
  if (gateway) {
    const gatewayAttr = gateway.system?.attribute;
    const isCandidate = (item, range) => item !== gateway
      && !grantedItems.has(item)
      && item.system?.source === "power"
      && item.system?.type === "attack"
      && item.system?.attribute === gatewayAttr
      && item.system?.range === range;

    for (const range of ["adjacent", "distant"]) {
      const flagged = sorted.find(item => {
        if (item === gateway || grantedItems.has(item)) return false;
        const marker = grantedPowerAttackMarker(item);
        return marker === range || (marker === true && item.system?.range === range);
      });
      const named = flagged ?? sorted.find(item => isCandidate(item, range) && isDefaultGrantName(item.name, range));
      const extra = named ?? (sorted.length > CREATION_SKILL_COUNT
        ? sorted.find(item => isCandidate(item, range))
        : null);
      if (extra) {
        grantedItems.add(extra);
        grants[`0-${range}`] = {
          name: extra.name,
          description: plainDescription(extra.system?.description)
        };
      }
    }
  }

  const remaining = sorted.filter(item => item !== gateway && !grantedItems.has(item));
  const ordered = gateway ? [gateway, ...remaining] : remaining;
  const skills = Array.from({ length: CREATION_SKILL_COUNT }, (_, index) => {
    const item = ordered[index];
    return item
      ? {
          name: item.name,
          attribute: item.system.attribute,
          type: item.system.type,
          range: item.system.range,
          source: item.system.source,
          description: plainDescription(item.system.description)
        }
      : { name: "", attribute: "force", type: "other", range: "adjacent", source: "mundane", description: "" };
  });

  return { gateway, skills, grants };
}

/**
 * Validate a creation draft against the Ch.2 rules.
 * Errors are `{ key, params }`; the UI localizes them under
 * `CLASH.Creation.Errors.<key>`.
 * @param {object} draft  `{ name, concept, attributes, skills }`
 * @param {object} [options]
 * @param {boolean} [options.requireDescriptions]  Require a short description per skill.
 * @returns {object[]}
 */
export function validateCreation({ name = "", concept = "", attributes = {}, skills = [] } = {}, { requireDescriptions = false } = {}) {
  const errors = [];

  if (!String(name).trim()) errors.push({ key: "nameRequired" });
  if (!String(concept).trim()) errors.push({ key: "conceptRequired" });

  const remaining = attributePointsRemaining(attributes);
  if (remaining !== 0) errors.push({ key: "attributePoints", params: { remaining } });
  for (const [key, die] of Object.entries(attributes)) {
    if (dieStep(die) > dieStep(CREATION_MAX_DIE)) {
      errors.push({ key: "attributeCap", params: { attribute: key, max: CREATION_MAX_DIE } });
    }
  }

  if (skills.length !== CREATION_SKILL_COUNT) {
    errors.push({ key: "skillCount", params: { count: skills.length, required: CREATION_SKILL_COUNT } });
  }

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
    if (requireDescriptions && !String(skill.description ?? "").trim()) {
      errors.push({ key: "skillDescriptionRequired", params: { index: position } });
    }
    if (!Object.hasOwn(CLASH.attributes, skill.attribute)) {
      errors.push({ key: "skillAttribute", params: { index: position } });
    }
    if (!Object.hasOwn(CLASH.skillTypes, skill.type)) {
      errors.push({ key: "skillType", params: { index: position } });
    }
    if (!Object.hasOwn(CLASH.skillRanges, skill.range)) {
      errors.push({ key: "skillRange", params: { index: position } });
    }
    if (!Object.hasOwn(CLASH.skillSources, skill.source)) {
      errors.push({ key: "skillSource", params: { index: position } });
    }
  }

  const empower = skills.filter(skill => skill.source === "empower");
  for (const [index, skill] of skills.entries()) {
    if (skill.source !== "power") continue;
    if (!empower.length) {
      errors.push({ key: "powerNeedsEmpower", params: { index: index + 1 } });
    } else if (!empower.some(gateway => gateway.attribute === skill.attribute)) {
      errors.push({ key: "powerAttribute", params: { index: index + 1 } });
    }
  }

  const usage = skillUsage([...skills, ...grantedPowerAttacks(skills)]);
  const slots = slotsForAttributes(attributes);
  for (const [key, used] of Object.entries(usage)) {
    if (used > (slots[key] ?? 0)) {
      errors.push({ key: "slotOverflow", params: { attribute: key, used, max: slots[key] } });
    }
  }

  return errors;
}
