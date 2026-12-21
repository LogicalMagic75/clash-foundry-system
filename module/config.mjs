/**
 * CLASH system configuration constants.
 * All labels are localization keys resolved at render time.
 */
export const CLASH = {};

/** The six core attributes. */
CLASH.attributes = {
  force: "CLASH.Attribute.force",
  resilience: "CLASH.Attribute.resilience",
  deftness: "CLASH.Attribute.deftness",
  reason: "CLASH.Attribute.reason",
  will: "CLASH.Attribute.will",
  acuity: "CLASH.Attribute.acuity"
};

/** Attribute die ladder, in ascending order. */
CLASH.dieSteps = ["d4", "d6", "d8", "d10", "d12", "d20"];

/** Descriptive rank for each die size. */
CLASH.dieRanks = {
  d4: "CLASH.DieRank.d4",
  d6: "CLASH.DieRank.d6",
  d8: "CLASH.DieRank.d8",
  d10: "CLASH.DieRank.d10",
  d12: "CLASH.DieRank.d12",
  d20: "CLASH.DieRank.d20"
};

/** Skill slots provided by an attribute at each die size (4 at d4, +1 per step, max 9). */
CLASH.slotsForDie = {
  d4: 4,
  d6: 5,
  d8: 6,
  d10: 7,
  d12: 8,
  d20: 9
};

/** Skill classification. */
CLASH.skillTypes = {
  attack: "CLASH.SkillType.attack",
  defense: "CLASH.SkillType.defense",
  initiative: "CLASH.SkillType.initiative",
  stabilization: "CLASH.SkillType.stabilization",
  other: "CLASH.SkillType.other"
};

CLASH.skillRanges = {
  adjacent: "CLASH.SkillRange.adjacent",
  distant: "CLASH.SkillRange.distant"
};

CLASH.skillSources = {
  mundane: "CLASH.SkillSource.mundane",
  power: "CLASH.SkillSource.power",
  empower: "CLASH.SkillSource.empower"
};

/** Skill levels roll that many dice. */
CLASH.skillLevels = [2, 3, 4, 5, 6];

/** Injury severity table. Index = severity level. Lethal (6) has no injury die. */
CLASH.injuries = {
  1: { label: "CLASH.Injury.minor", die: "d4", damage: "1-4" },
  2: { label: "CLASH.Injury.moderate", die: "d6", damage: "5-8" },
  3: { label: "CLASH.Injury.serious", die: "d8", damage: "9-12" },
  4: { label: "CLASH.Injury.severe", die: "d10", damage: "13-16" },
  5: { label: "CLASH.Injury.critical", die: "d12", damage: "17-20" },
  6: { label: "CLASH.Injury.lethal", die: null, damage: "21+" }
};

/** Cumulative injury penalty at which a character dies. */
CLASH.deathThreshold = 6;

/** Burn system. */
CLASH.maxBurnCharges = 6;
CLASH.burnEffects = {
  potency: "CLASH.Burn.potency",
  scale: "CLASH.Burn.scale",
  reach: "CLASH.Burn.reach",
  duration: "CLASH.Burn.duration",
  restoration: "CLASH.Burn.restoration"
};

/** Equipment. */
CLASH.maxEquipped = 3;
CLASH.rarities = {
  common: "CLASH.Rarity.common",
  rare: "CLASH.Rarity.rare",
  legendary: "CLASH.Rarity.legendary"
};
CLASH.effectTypes = {
  bonus: "CLASH.EffectType.bonus",
  enhancement: "CLASH.EffectType.enhancement",
  advantage: "CLASH.EffectType.advantage",
  empowerment: "CLASH.EffectType.empowerment",
  grant: "CLASH.EffectType.grant",
  recovery: "CLASH.EffectType.recovery",
  protection: "CLASH.EffectType.protection",
  utility: "CLASH.EffectType.utility"
};
CLASH.usageTypes = {
  passive: "CLASH.UsageType.passive",
  refresh: "CLASH.UsageType.refresh",
  charges: "CLASH.UsageType.charges"
};

/** NPC power levels: fixed Will die and Build Point budget. */
CLASH.powerLevels = {
  feeble: { label: "CLASH.PowerLevel.feeble", die: "d4", points: 0 },
  average: { label: "CLASH.PowerLevel.average", die: "d6", points: 6 },
  capable: { label: "CLASH.PowerLevel.capable", die: "d8", points: 12 },
  exceptional: { label: "CLASH.PowerLevel.exceptional", die: "d10", points: 18 },
  heroic: { label: "CLASH.PowerLevel.heroic", die: "d12", points: 24 },
  pinnacle: { label: "CLASH.PowerLevel.pinnacle", die: "d20", points: 30 }
};

/**
 * `DialogV2.confirm` button overrides for "do the thing" prompts.
 * V14 builds the helper with the **No** button autofocused, so pressing Enter
 * declines. Spreading this into the config makes **Yes** the default instead.
 */
export const CONFIRM_YES_DEFAULT = {
  yes: { default: true },
  no: { default: false }
};

/**
 * Determine injury severity level (1-6) for an amount of damage.
 * @param {number} damage
 * @returns {number}
 */
export function severityForDamage(damage) {
  if (damage <= 0) return 0;
  return Math.min(6, Math.ceil(damage / 4));
}

/**
 * Injury Die for a given injury level (0 = none, 6+ = lethal / untreatable).
 * @param {number} level
 * @returns {string|null}
 */
export function injuryDieForLevel(level) {
  if (level <= 0) return null;
  return CLASH.injuries[Math.min(6, level)]?.die ?? null;
}

/**
 * Localization key for the severity label matching an injury level.
 * @param {number} level
 * @returns {string|null}
 */
export function injuryLabelKeyForLevel(level) {
  if (level <= 0) return null;
  return CLASH.injuries[Math.min(6, level)]?.label ?? null;
}

/**
 * Numeric size of a die string ("d8" -> 8).
 * @param {string} die
 * @returns {number}
 */
export function dieSize(die) {
  return parseInt(String(die).replace(/\D/g, ""), 10) || 4;
}
