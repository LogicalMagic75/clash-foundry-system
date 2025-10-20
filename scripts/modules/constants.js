/**
 * CLASH System - Constants Module
 * Centralized constants for CLASH rules and mechanics
 * All magic numbers and thresholds are defined here for easy maintenance
 */

export const CLASH_CONSTANTS = {
  /**
   * Injury thresholds based on damage dealt
   * Per CLASH rules, damage directly determines injury severity
   */
  INJURY_THRESHOLDS: {
    LETHAL: 21,
    CRITICAL: 17,
    SEVERE: 13,
    SERIOUS: 9,
    MODERATE: 5,
    MINOR: 1
  },

  /**
   * Injury die sizes based on injury penalty level
   * Used for stabilization and healing CLASH rolls
   */
  INJURY_DIE_SIZES: {
    1: 4,   // Minor injury - d4
    2: 6,   // Moderate injury - d6
    3: 8,   // Serious injury - d8
    4: 10,  // Severe injury - d10
    5: 12,  // Critical injury - d12
    6: null // Lethal injury - cannot be healed normally
  },

  /**
   * Injury severity names for display
   */
  INJURY_SEVERITY: {
    1: "Minor",
    2: "Moderate",
    3: "Serious",
    4: "Severe",
    5: "Critical",
    6: "Lethal"
  },

  /**
   * Exhaustion system constants
   */
  EXHAUSTION: {
    MAX: 12,                    // Maximum exhaustion points
    PENALTY_DIVISOR: 3,         // Points per -1 penalty (every 3 points = -1)
    BREAK_MINIMUM: 3,           // Minimum exhaustion after BREAK
    BREAK_REDUCTION: 0.5,       // BREAK reduces by half (50%)
    SHAKE_IT_OFF_BASE: 1,       // Base rounds for Shake It Off
    SHAKE_IT_OFF_EXTENDED: 2    // Extended rounds on Resilience success
  },

  /**
   * Skill level constraints
   */
  SKILL: {
    LEVEL_MIN: 2,               // Starting skill level
    LEVEL_MAX: 6,               // Maximum skill level
    UNTRAINED_DICE: 1,          // Dice for untrained rolls
    DEFAULT_LEVEL: 2            // Default level for new skills
  },

  /**
   * Technique constraints
   */
  TECHNIQUE: {
    LEVEL_MIN: 1,               // Minimum technique level
    LEVEL_MAX: 6,               // Maximum technique level
    DEFAULT_LEVEL: 2            // Default level for new techniques
  },

  /**
   * Attribute slot allocation based on die size
   * Per CLASH rules: d4 = 4 slots, +1 per die size up to d20 = 9 slots
   */
  ATTRIBUTE_SLOTS: {
    4: 4,   // Feeble (d4) = 4 slots
    6: 5,   // Average (d6) = 5 slots
    8: 6,   // Capable (d8) = 6 slots
    10: 7,  // Exceptional (d10) = 7 slots
    12: 8,  // Heroic (d12) = 8 slots
    20: 9   // Superhuman (d20) = 9 slots
  },

  /**
   * Valid die sizes for the system
   */
  DICE_SIZES: [4, 6, 8, 10, 12, 20],

  /**
   * Valid attribute keys
   */
  ATTRIBUTES: ['force', 'resilience', 'deftness', 'reason', 'will', 'acuity'],

  /**
   * Skill and technique categories
   */
  CATEGORIES: {
    ATTACK: 'attack',
    DEFENSE: 'defense',
    STABILIZATION: 'stabilization',
    HEALING: 'healing',
    INITIATIVE: 'initiative',
    OTHER: 'other'
  },

  /**
   * Technique types
   */
  TECHNIQUE_TYPES: {
    PASSIVE: 'passive',
    TRADEOFF: 'tradeoff',
    EXHAUSTIVE: 'exhaustive'
  },

  /**
   * Range types
   */
  RANGES: {
    ADJACENT: 'adjacent',
    DISTANT: 'distant',
    SCENE: 'scene'
  },

  /**
   * Target types
   */
  TARGETS: {
    SINGLE: 'single',
    MULTIPLE: 'multiple'
  },

  /**
   * Source types
   */
  SOURCES: {
    MUNDANE: 'mundane',
    POWER: 'power'
  },

  /**
   * Duration types for techniques
   */
  DURATIONS: {
    INSTANT: 'instant',
    ONE_ROUND: '1round',
    TWO_ROUNDS: '2rounds',
    THREE_ROUNDS: '3rounds',
    SCENE: 'scene'
  },

  /**
   * Incapacitation threshold
   * When total injury penalty reaches this value, character is incapacitated
   */
  INCAPACITATION_THRESHOLD: 6,

  /**
   * Healing costs (powered healing)
   * Per CLASH rules: healer gains 3 exhaustion per level healed, patient gains 1
   */
  HEALING_COSTS: {
    HEALER_PER_LEVEL: 3,
    PATIENT_PER_LEVEL: 1
  },

  /**
   * Group CLASH mechanics
   */
  GROUP_CLASH: {
    CUTOFF_DIVISOR: 2,          // Support cutoff = opposition die / 2
    COMPLICATION_THRESHOLD: 0.5 // Complication if >50% supporters fail
  },

  /**
   * Initiative defaults
   */
  INITIATIVE: {
    DEFAULT_ATTRIBUTE: 'deftness',
    DECIMALS: 0
  },

  /**
   * Character creation defaults
   */
  CHARACTER_CREATION: {
    ATTRIBUTE_POINTS: 6,        // Points to distribute
    STARTING_SKILLS: 6,         // Number of starting skills
    STARTING_TECHNIQUES: 2,     // Number of starting techniques
    MAX_STARTING_ATTRIBUTE: 8   // Max die size at creation (d8)
  },

  /**
   * Advancement thresholds (can be configured per campaign)
   */
  ADVANCEMENT: {
    SKILL_SUCCESSES_PER_LEVEL: {
      2: 10,  // 10 successes to reach level 3
      3: 15,  // 15 more successes to reach level 4
      4: 20,  // 20 more successes to reach level 5
      5: 25   // 25 more successes to reach level 6
    },
    ATTRIBUTE_COST: {
      6: 10,  // d6 -> d8
      8: 15,  // d8 -> d10
      10: 20, // d10 -> d12
      12: 30  // d12 -> d20 (prestige)
    }
  },

  /**
   * Chat message styling
   */
  CHAT: {
    COLORS: {
      SUCCESS: '#6bb66b',
      FAILURE: '#cc6666',
      INFO: '#4a9eff',
      WARNING: '#ffaa00',
      DANGER: '#cc6666',
      CLASH: '#ff8844',
      SHINE: '#ffd700'
    }
  },

  /**
   * Validation limits
   */
  VALIDATION: {
    NAME_MAX_LENGTH: 100,
    DESCRIPTION_MAX_LENGTH: 1000,
    NAME_MIN_LENGTH: 1
  }
};

/**
 * Helper function to get injury severity from damage
 * @param {number} damage - Damage dealt
 * @returns {object} - {severity, penalty, injuryDie}
 */
export function getInjurySeverityFromDamage(damage) {
  const thresholds = CLASH_CONSTANTS.INJURY_THRESHOLDS;
  
  if (damage >= thresholds.LETHAL) {
    return { severity: 'Lethal', penalty: 6, injuryDie: null };
  } else if (damage >= thresholds.CRITICAL) {
    return { severity: 'Critical', penalty: 5, injuryDie: 12 };
  } else if (damage >= thresholds.SEVERE) {
    return { severity: 'Severe', penalty: 4, injuryDie: 10 };
  } else if (damage >= thresholds.SERIOUS) {
    return { severity: 'Serious', penalty: 3, injuryDie: 8 };
  } else if (damage >= thresholds.MODERATE) {
    return { severity: 'Moderate', penalty: 2, injuryDie: 6 };
  } else if (damage >= thresholds.MINOR) {
    return { severity: 'Minor', penalty: 1, injuryDie: 4 };
  }
  
  return { severity: null, penalty: 0, injuryDie: null };
}

/**
 * Helper function to get injury die from penalty
 * @param {number} penalty - Injury penalty level
 * @returns {number|null} - Die size or null for lethal
 */
export function getInjuryDieFromPenalty(penalty) {
  return CLASH_CONSTANTS.INJURY_DIE_SIZES[penalty] || null;
}

/**
 * Helper function to get attribute slots from die size
 * @param {number} dieSize - Attribute die size
 * @returns {number} - Number of skill slots
 */
export function getAttributeSlots(dieSize) {
  return CLASH_CONSTANTS.ATTRIBUTE_SLOTS[dieSize] || 5;
}

/**
 * Helper function to calculate exhaustion penalty
 * @param {number} exhaustionPoints - Current exhaustion points
 * @returns {number} - Penalty value
 */
export function calculateExhaustionPenalty(exhaustionPoints) {
  return Math.floor((exhaustionPoints || 0) / CLASH_CONSTANTS.EXHAUSTION.PENALTY_DIVISOR);
}

/**
 * Validate if die size is valid
 * @param {number} dieSize - Die size to validate
 * @returns {boolean}
 */
export function isValidDieSize(dieSize) {
  return CLASH_CONSTANTS.DICE_SIZES.includes(Number(dieSize));
}

/**
 * Validate if attribute key is valid
 * @param {string} attribute - Attribute key to validate
 * @returns {boolean}
 */
export function isValidAttribute(attribute) {
  return CLASH_CONSTANTS.ATTRIBUTES.includes(attribute?.toLowerCase());
}

/**
 * Get default values for creating new items
 */
export const DEFAULTS = {
  SKILL: {
    level: CLASH_CONSTANTS.SKILL.DEFAULT_LEVEL,
    category: CLASH_CONSTANTS.CATEGORIES.OTHER,
    range: CLASH_CONSTANTS.RANGES.ADJACENT,
    targets: CLASH_CONSTANTS.TARGETS.SINGLE,
    source: CLASH_CONSTANTS.SOURCES.MUNDANE,
    attribute: 'force',
    successes: 0
  },
  TECHNIQUE: {
    level: CLASH_CONSTANTS.TECHNIQUE.DEFAULT_LEVEL,
    category: CLASH_CONSTANTS.CATEGORIES.OTHER,
    techniqueType: CLASH_CONSTANTS.TECHNIQUE_TYPES.PASSIVE,
    range: CLASH_CONSTANTS.RANGES.ADJACENT,
    targets: CLASH_CONSTANTS.TARGETS.SINGLE,
    duration: CLASH_CONSTANTS.DURATIONS.INSTANT,
    attribute: 'force',
    exhaustionCost: 0,
    successes: 0,
    modifiers: {
      appliesTo: '',
      bonusType: '',
      bonusValue: 0,
      grantsUpperHand: false,
      extraDice: 0
    }
  }
};

