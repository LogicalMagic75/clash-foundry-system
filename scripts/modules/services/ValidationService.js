/**
 * CLASH System - Validation Service
 * Centralized validation for all user inputs and data integrity
 */

import { CLASH_CONSTANTS, isValidDieSize, isValidAttribute } from '../constants.js';

export class ValidationService {
  /**
   * Validate skill data
   * @param {object} skillData - The skill data to validate
   * @param {Actor} [actor] - The actor (for slot validation)
   * @returns {object} - {valid: boolean, errors: string[]}
   */
  static validateSkill(skillData, actor = null) {
    const errors = [];

    // Name validation
    if (!skillData.name || skillData.name.trim().length === 0) {
      errors.push('Skill name is required');
    } else if (skillData.name.length > CLASH_CONSTANTS.VALIDATION.NAME_MAX_LENGTH) {
      errors.push(`Skill name must be ${CLASH_CONSTANTS.VALIDATION.NAME_MAX_LENGTH} characters or less`);
    } else if (!/^[a-zA-Z0-9\s\-']+$/.test(skillData.name)) {
      errors.push('Skill name can only contain letters, numbers, spaces, hyphens, and apostrophes');
    }

    // Attribute validation
    if (!skillData.system?.attribute) {
      errors.push('Attribute is required');
    } else if (!isValidAttribute(skillData.system.attribute)) {
      errors.push(`Invalid attribute: ${skillData.system.attribute}`);
    }

    // Level validation
    const level = Number(skillData.system?.level);
    if (isNaN(level)) {
      errors.push('Skill level must be a number');
    } else if (level < CLASH_CONSTANTS.SKILL.LEVEL_MIN || level > CLASH_CONSTANTS.SKILL.LEVEL_MAX) {
      errors.push(`Skill level must be between ${CLASH_CONSTANTS.SKILL.LEVEL_MIN} and ${CLASH_CONSTANTS.SKILL.LEVEL_MAX}`);
    }

    // Category validation
    const validCategories = Object.values(CLASH_CONSTANTS.CATEGORIES);
    if (skillData.system?.category && !validCategories.includes(skillData.system.category)) {
      errors.push(`Invalid category: ${skillData.system.category}`);
    }

    // Range validation
    const validRanges = Object.values(CLASH_CONSTANTS.RANGES);
    if (skillData.system?.range && !validRanges.includes(skillData.system.range)) {
      errors.push(`Invalid range: ${skillData.system.range}`);
    }

    // Targets validation
    const validTargets = Object.values(CLASH_CONSTANTS.TARGETS);
    if (skillData.system?.targets && !validTargets.includes(skillData.system.targets)) {
      errors.push(`Invalid targets: ${skillData.system.targets}`);
    }

    // Source validation
    const validSources = Object.values(CLASH_CONSTANTS.SOURCES);
    if (skillData.system?.source && !validSources.includes(skillData.system.source)) {
      errors.push(`Invalid source: ${skillData.system.source}`);
    }

    // Slot availability validation (if actor provided)
    if (actor && skillData.system?.attribute) {
      const slotError = this.validateSlotAvailability(actor, skillData.system.attribute, 'skill');
      if (slotError) {
        errors.push(slotError);
      }
    }

    // Duplicate name check (if actor provided)
    if (actor && skillData.name) {
      const duplicate = actor.items.find(i => 
        i.type === 'skill' && 
        i.name.toLowerCase() === skillData.name.toLowerCase() &&
        i.id !== skillData._id // Don't count self if editing
      );
      if (duplicate) {
        errors.push(`A skill named "${skillData.name}" already exists`);
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors
    };
  }

  /**
   * Validate technique data
   * @param {object} techniqueData - The technique data to validate
   * @param {Actor} [actor] - The actor (for slot validation)
   * @returns {object} - {valid: boolean, errors: string[]}
   */
  static validateTechnique(techniqueData, actor = null) {
    const errors = [];

    // Name validation
    if (!techniqueData.name || techniqueData.name.trim().length === 0) {
      errors.push('Technique name is required');
    } else if (techniqueData.name.length > CLASH_CONSTANTS.VALIDATION.NAME_MAX_LENGTH) {
      errors.push(`Technique name must be ${CLASH_CONSTANTS.VALIDATION.NAME_MAX_LENGTH} characters or less`);
    }

    // Attribute validation
    if (!techniqueData.system?.attribute) {
      errors.push('Attribute is required');
    } else if (!isValidAttribute(techniqueData.system.attribute)) {
      errors.push(`Invalid attribute: ${techniqueData.system.attribute}`);
    }

    // Level validation
    const level = Number(techniqueData.system?.level);
    if (isNaN(level)) {
      errors.push('Technique level must be a number');
    } else if (level < CLASH_CONSTANTS.TECHNIQUE.LEVEL_MIN || level > CLASH_CONSTANTS.TECHNIQUE.LEVEL_MAX) {
      errors.push(`Technique level must be between ${CLASH_CONSTANTS.TECHNIQUE.LEVEL_MIN} and ${CLASH_CONSTANTS.TECHNIQUE.LEVEL_MAX}`);
    }

    // Technique type validation
    const validTypes = Object.values(CLASH_CONSTANTS.TECHNIQUE_TYPES);
    if (!techniqueData.system?.techniqueType) {
      errors.push('Technique type is required');
    } else if (!validTypes.includes(techniqueData.system.techniqueType)) {
      errors.push(`Invalid technique type: ${techniqueData.system.techniqueType}`);
    }

    // Exhaustive technique validation
    if (techniqueData.system?.techniqueType === 'exhaustive') {
      const cost = Number(techniqueData.system?.exhaustionCost);
      if (isNaN(cost) || cost < 1) {
        errors.push('Exhaustive techniques must have an exhaustion cost of at least 1');
      } else if (cost > CLASH_CONSTANTS.EXHAUSTION.MAX) {
        errors.push(`Exhaustion cost cannot exceed ${CLASH_CONSTANTS.EXHAUSTION.MAX}`);
      }
    }

    // Trade-off technique validation
    if (techniqueData.system?.techniqueType === 'tradeoff') {
      if (!techniqueData.system?.tradeoffDescription || techniqueData.system.tradeoffDescription.trim().length === 0) {
        errors.push('Trade-off techniques must have a trade-off description');
      }
    }

    // Duration validation
    const validDurations = Object.values(CLASH_CONSTANTS.DURATIONS);
    if (techniqueData.system?.duration && !validDurations.includes(techniqueData.system.duration)) {
      errors.push(`Invalid duration: ${techniqueData.system.duration}`);
    }

    // Modifier validation
    if (techniqueData.system?.modifiers) {
      const modErrors = this.validateModifiers(techniqueData.system.modifiers);
      errors.push(...modErrors);
    }

    // Slot availability validation (if actor provided)
    if (actor && techniqueData.system?.attribute) {
      const slotError = this.validateSlotAvailability(actor, techniqueData.system.attribute, 'technique');
      if (slotError) {
        errors.push(slotError);
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors
    };
  }

  /**
   * Validate technique modifiers
   * @param {object} modifiers - The modifiers object
   * @returns {string[]} - Array of error messages
   */
  static validateModifiers(modifiers) {
    const errors = [];

    // Bonus value validation
    if (modifiers.bonusValue !== undefined) {
      const bonus = Number(modifiers.bonusValue);
      if (isNaN(bonus)) {
        errors.push('Bonus value must be a number');
      } else if (bonus < -10 || bonus > 10) {
        errors.push('Bonus value must be between -10 and +10');
      }
    }

    // Extra dice validation
    if (modifiers.extraDice !== undefined) {
      const dice = Number(modifiers.extraDice);
      if (isNaN(dice)) {
        errors.push('Extra dice must be a number');
      } else if (dice < 0 || dice > 6) {
        errors.push('Extra dice must be between 0 and 6');
      }
    }

    // Upper Hand validation
    if (modifiers.grantsUpperHand !== undefined && typeof modifiers.grantsUpperHand !== 'boolean') {
      errors.push('Upper Hand grant must be true or false');
    }

    // AppliesTo validation
    if (modifiers.appliesTo !== undefined && typeof modifiers.appliesTo !== 'string') {
      errors.push('AppliesTo must be a string');
    }

    return errors;
  }

  /**
   * Validate slot availability for actor
   * @param {Actor} actor - The actor
   * @param {string} attribute - The attribute key
   * @param {string} itemType - 'skill' or 'technique'
   * @returns {string|null} - Error message or null if valid
   */
  static validateSlotAvailability(actor, attribute, itemType) {
    const dieSize = actor.system?.attributes?.[attribute]?.die;
    if (!dieSize) {
      return `Invalid attribute: ${attribute}`;
    }

    const maxSlots = CLASH_CONSTANTS.ATTRIBUTE_SLOTS[dieSize] || 5;

    // Count current usage
    const items = actor.items.filter(i => 
      (i.type === 'skill' || i.type === 'technique') &&
      i.system?.attribute?.toLowerCase() === attribute.toLowerCase()
    );

    if (items.length >= maxSlots) {
      return `No available ${attribute} slots (${items.length}/${maxSlots} used). Forget a skill/technique to make room.`;
    }

    return null;
  }

  /**
   * Validate actor data
   * @param {object} actorData - The actor data to validate
   * @returns {object} - {valid: boolean, errors: string[]}
   */
  static validateActor(actorData) {
    const errors = [];

    // Name validation
    if (!actorData.name || actorData.name.trim().length === 0) {
      errors.push('Actor name is required');
    } else if (actorData.name.length > CLASH_CONSTANTS.VALIDATION.NAME_MAX_LENGTH) {
      errors.push(`Actor name must be ${CLASH_CONSTANTS.VALIDATION.NAME_MAX_LENGTH} characters or less`);
    }

    // Attributes validation
    if (actorData.system?.attributes) {
      for (const [key, attr] of Object.entries(actorData.system.attributes)) {
        if (!isValidAttribute(key)) {
          errors.push(`Invalid attribute key: ${key}`);
        }
        if (!isValidDieSize(attr.die)) {
          errors.push(`Invalid die size for ${key}: ${attr.die}`);
        }
      }
    }

    // Resources validation
    if (actorData.system?.resources) {
      const res = actorData.system.resources;

      // Exhaustion validation
      if (res.exhaustionPoints !== undefined) {
        const ex = Number(res.exhaustionPoints);
        if (isNaN(ex) || ex < 0 || ex > CLASH_CONSTANTS.EXHAUSTION.MAX) {
          errors.push(`Exhaustion must be between 0 and ${CLASH_CONSTANTS.EXHAUSTION.MAX}`);
        }
      }

      // Injury penalty validation
      if (res.injuryPenalty !== undefined) {
        const penalty = Number(res.injuryPenalty);
        if (isNaN(penalty) || penalty < 0) {
          errors.push('Injury penalty must be 0 or greater');
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors
    };
  }

  /**
   * Validate string input
   * @param {string} input - The input string
   * @param {number} minLength - Minimum length
   * @param {number} maxLength - Maximum length
   * @param {RegExp} [pattern] - Optional pattern to match
   * @returns {object} - {valid: boolean, errors: string[]}
   */
  static validateString(input, minLength, maxLength, pattern = null) {
    const errors = [];

    if (typeof input !== 'string') {
      errors.push('Input must be a string');
      return { valid: false, errors };
    }

    const trimmed = input.trim();

    if (trimmed.length < minLength) {
      errors.push(`Must be at least ${minLength} character(s)`);
    }

    if (trimmed.length > maxLength) {
      errors.push(`Must be ${maxLength} characters or less`);
    }

    if (pattern && !pattern.test(trimmed)) {
      errors.push('Contains invalid characters');
    }

    return {
      valid: errors.length === 0,
      errors: errors
    };
  }

  /**
   * Validate number input
   * @param {any} input - The input to validate as number
   * @param {number} min - Minimum value
   * @param {number} max - Maximum value
   * @returns {object} - {valid: boolean, errors: string[], value: number}
   */
  static validateNumber(input, min, max) {
    const errors = [];
    const num = Number(input);

    if (isNaN(num)) {
      errors.push('Must be a valid number');
      return { valid: false, errors, value: null };
    }

    if (num < min) {
      errors.push(`Must be at least ${min}`);
    }

    if (num > max) {
      errors.push(`Must be ${max} or less`);
    }

    return {
      valid: errors.length === 0,
      errors: errors,
      value: num
    };
  }

  /**
   * Sanitize string input
   * @param {string} input - The input string
   * @param {number} maxLength - Maximum length
   * @returns {string} - Sanitized string
   */
  static sanitizeString(input, maxLength = CLASH_CONSTANTS.VALIDATION.NAME_MAX_LENGTH) {
    if (typeof input !== 'string') {
      return '';
    }
    return input.trim().substring(0, maxLength);
  }

  /**
   * Sanitize number input
   * @param {any} input - The input to sanitize
   * @param {number} min - Minimum value
   * @param {number} max - Maximum value
   * @param {number} defaultValue - Default if invalid
   * @returns {number} - Sanitized number
   */
  static sanitizeNumber(input, min, max, defaultValue = min) {
    const num = Number(input);
    if (isNaN(num)) {
      return defaultValue;
    }
    return Math.max(min, Math.min(max, Math.floor(num)));
  }

  /**
   * Display validation errors to user
   * @param {string[]} errors - Array of error messages
   * @param {string} [title] - Optional title for the notification
   */
  static displayErrors(errors, title = 'Validation Error') {
    if (errors.length === 0) {
      return;
    }

    const message = errors.length === 1 
      ? errors[0]
      : `<ul><li>${errors.join('</li><li>')}</li></ul>`;

    ui.notifications.error(`<strong>${title}</strong><br>${message}`, { permanent: errors.length > 3 });

    console.warn('CLASH Validation Errors:', errors);
  }
}

