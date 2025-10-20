/**
 * CLASH System - Utility Functions Module
 * Common utility functions used throughout the system
 */

export class CLASHUtils {
  /**
   * Get attribute die size for an actor
   */
  static attributeDie(actor, key) {
    return Number(actor?.system?.attributes?.[key]?.die || 0);
  }

  /**
   * Get skill level for an actor
   */
  static skillLevel(actor, name) {
    if (!name) return 0;
    const items = actor?.items || [];
    const item = items.find(i => 
      (i.type === "skill" || i.type === "technique") && 
      (i.name||"").toLowerCase() === String(name).toLowerCase()
    );
    return Number(item?.system?.level || 0);
  }

  /**
   * Compute attribute slots based on die size
   */
  static computeAttributeSlots(die) {
    // Per CLASH rules: d4 => 4 slots, +1 per step up to 9 at d20
    const map = {4:4, 6:5, 8:6, 10:7, 12:8, 20:9};
    return map[Number(die)||6] || 5;
  }

  /**
   * Clamp skill level to valid range
   */
  static clampSkillLevel(raw) {
    const n = Number(raw || 0);
    if (!isFinite(n)) return 0;
    return Math.max(0, Math.min(6, Math.floor(n)));
  }

  /**
   * Calculate global penalty for an actor
   */
  static globalPenalty(actor) {
    const injuryPenalty = Number(actor?.system?.resources?.injuryPenalty || 0);
    const exhaustionPoints = Number(actor?.system?.resources?.exhaustionPoints || 0);
    const exhaustionPenalty = Math.floor(exhaustionPoints / 3);
    return injuryPenalty + exhaustionPenalty;
  }

  /**
   * Roll dice and send to chat
   */
  static async rollToChat(formula, flavor) {
    try {
      const roll = await new Roll(formula).evaluate();
      await roll.toMessage({flavor});
      return roll.total;
    } catch (error) {
      console.error("CLASH: Error in rollToChat:", error);
      return 0;
    }
  }

  /**
   * Generate unique ID using Foundry's built-in utility
   * Replaces timestamp-based method with proper random ID generation
   */
  static generateId() {
    return foundry.utils.randomID();
  }

  /**
   * Validate actor data
   */
  static validateActorData(actor) {
    const errors = [];
    
    if (!actor) {
      errors.push("Actor is null or undefined");
      return errors;
    }
    
    if (!actor.system) {
      errors.push("Actor system data is missing");
      return errors;
    }
    
    // Check attributes
    const requiredAttributes = ['force', 'resilience', 'deftness', 'reason', 'will', 'acuity'];
    for (const attr of requiredAttributes) {
      if (!actor.system.attributes?.[attr]) {
        errors.push(`Missing ${attr} attribute`);
      } else if (!actor.system.attributes[attr].die) {
        errors.push(`Missing die size for ${attr} attribute`);
      }
    }
    
    // Check resources
    if (!actor.system.resources) {
      errors.push("Missing resources data");
    } else {
      if (typeof actor.system.resources.injuryPenalty !== 'number') {
        errors.push("Invalid injury penalty value");
      }
      if (typeof actor.system.resources.exhaustionPoints !== 'number') {
        errors.push("Invalid exhaustion points value");
      }
      if (typeof actor.system.resources.shineAvailable !== 'boolean') {
        errors.push("Invalid shine available value");
      }
    }
    
    return errors;
  }

  /**
   * Validate item data
   */
  static validateItemData(item) {
    const errors = [];
    
    if (!item) {
      errors.push("Item is null or undefined");
      return errors;
    }
    
    if (!item.system) {
      errors.push("Item system data is missing");
      return errors;
    }
    
    // Check required fields
    if (!item.name) {
      errors.push("Item name is missing");
    }
    
    if (!item.system.attribute) {
      errors.push("Item attribute is missing");
    }
    
    if (typeof item.system.level !== 'number') {
      errors.push("Invalid item level");
    }
    
    // Type-specific validation
    if (item.type === 'technique') {
      if (!item.system.techniqueType) {
        errors.push("Technique type is missing");
      }
      if (!item.system.duration) {
        errors.push("Technique duration is missing");
      }
    }
    
    return errors;
  }

  /**
   * Sanitize string input
   */
  static sanitizeString(input, maxLength = 100) {
    if (typeof input !== 'string') return '';
    return input.trim().substring(0, maxLength);
  }

  /**
   * Sanitize number input
   */
  static sanitizeNumber(input, min = 0, max = 100) {
    const num = Number(input);
    if (!isFinite(num)) return min;
    return Math.max(min, Math.min(max, Math.floor(num)));
  }

  /**
   * Deep clone object
   */
  static deepClone(obj) {
    try {
      return JSON.parse(JSON.stringify(obj));
    } catch (error) {
      console.error("CLASH: Error in deepClone:", error);
      return {};
    }
  }

  /**
   * Merge objects safely
   */
  static safeMerge(target, source) {
    try {
      return foundry.utils.mergeObject(target, source, {inplace: false});
    } catch (error) {
      console.error("CLASH: Error in safeMerge:", error);
      return target;
    }
  }

  /**
   * Format dice formula for display
   */
  static formatDiceFormula(dice, die, bonus = 0, penalty = 0) {
    let formula = `${dice}d${die}`;
    if (penalty > 0) formula += ` - ${penalty}`;
    if (bonus > 0) formula += ` + ${bonus}`;
    return formula;
  }

  /**
   * Calculate exhaustion penalty
   */
  static calculateExhaustionPenalty(exhaustionPoints) {
    return Math.floor(Number(exhaustionPoints || 0) / 3);
  }

  /**
   * Get injury die size based on injury penalty (CLASH Rules)
   * Each injury has its own die size based on its severity
   */
  static getInjuryDieSize(injuryPenalty) {
    // CLASH Rules: Injury die size based on individual injury penalty
    switch (injuryPenalty) {
      case 1: return 4;  // Minor injury - d4
      case 2: return 6;  // Moderate injury - d6
      case 3: return 8;  // Serious injury - d8
      case 4: return 10; // Severe injury - d10
      case 5: return 12; // Critical injury - d12
      case 6: return null; // Lethal injury - cannot be healed
      default: return 6; // Default fallback
    }
  }

  /**
   * Check if user has permission to modify actor
   */
  static canModifyActor(actor, user = game.user) {
    if (!actor || !user) return false;
    return actor.testUserPermission(user, "OWNER");
  }

  /**
   * Get actor's initiative skill
   */
  static getInitiativeSkill(actor) {
    const initiativeSkillName = actor.system?.initiativeSkill || 'deftness';
    const initiativeSkill = actor.items.find(i => 
      i.type === 'skill' && 
      i.name.toLowerCase() === initiativeSkillName.toLowerCase()
    );
    return initiativeSkill || null;
  }

  /**
   * Calculate initiative value
   */
  static calculateInitiative(actor) {
    const initiativeSkill = this.getInitiativeSkill(actor);
    if (initiativeSkill) {
      const level = initiativeSkill.system.level || 0;
      const die = this.attributeDie(actor, initiativeSkill.system.attribute) || 6;
      return `${level}d${die}`;
    } else {
      // Fallback to attribute die
      const attr = actor.system?.initiativeSkill || 'deftness';
      const die = this.attributeDie(actor, attr) || 6;
      return `1d${die}`;
    }
  }

  /**
   * Validate modifier structure for techniques
   * @param {object} modifiers - The modifiers object to validate
   * @returns {boolean} - True if valid
   */
  static validateModifierStructure(modifiers) {
    if (!modifiers || typeof modifiers !== 'object') {
      return false;
    }

    // Check required fields exist
    const requiredFields = ['appliesTo', 'bonusType', 'bonusValue', 'grantsUpperHand', 'extraDice'];
    for (const field of requiredFields) {
      if (!(field in modifiers)) {
        return false;
      }
    }

    // Type checks
    if (typeof modifiers.appliesTo !== 'string') return false;
    if (typeof modifiers.bonusType !== 'string') return false;
    if (typeof modifiers.bonusValue !== 'number') return false;
    if (typeof modifiers.grantsUpperHand !== 'boolean') return false;
    if (typeof modifiers.extraDice !== 'number') return false;

    return true;
  }

  /**
   * Parse modifier appliesTo field
   * Returns structured information about what the modifier applies to
   * @param {string} appliesTo - The appliesTo string
   * @returns {object} - {type: 'all'|'category'|'skill'|'pattern', value: string}
   */
  static parseModifierAppliesTo(appliesTo) {
    if (!appliesTo || appliesTo.trim() === '') {
      return { type: 'none', value: '' };
    }

    const normalized = appliesTo.toLowerCase().trim();

    // Check for universal
    if (normalized === 'all' || normalized === 'any' || normalized === '*') {
      return { type: 'all', value: normalized };
    }

    // Check for category
    const categories = ['attack', 'defense', 'healing', 'stabilization', 'initiative', 'other'];
    if (categories.includes(normalized)) {
      return { type: 'category', value: normalized };
    }

    // Check for wildcard pattern
    if (normalized.includes('*')) {
      return { type: 'pattern', value: normalized };
    }

    // Specific skill name
    return { type: 'skill', value: normalized };
  }

  /**
   * Calculate slot usage with overflow detection
   * @param {Actor} actor - The actor
   * @returns {object} - Slot usage by attribute with overflow flags
   */
  static calculateSlotUsage(actor) {
    const usage = {};
    const skills = actor.items.filter(i => i.type === 'skill');
    const techniques = actor.items.filter(i => i.type === 'technique');

    // Group by attribute
    const skillsByAttr = {};
    const techniquesByAttr = {};

    for (const attr of ['force', 'resilience', 'deftness', 'reason', 'will', 'acuity']) {
      skillsByAttr[attr] = skills.filter(s => 
        s.system?.attribute?.toLowerCase() === attr
      );
      techniquesByAttr[attr] = techniques.filter(t => 
        t.system?.attribute?.toLowerCase() === attr
      );

      const die = actor.system?.attributes?.[attr]?.die || 6;
      const limit = this.computeAttributeSlots(die);
      const used = skillsByAttr[attr].length + techniquesByAttr[attr].length;

      usage[attr] = {
        used: used,
        limit: limit,
        available: limit - used,
        overflow: used > limit,
        skills: skillsByAttr[attr],
        techniques: techniquesByAttr[attr]
      };
    }

    return usage;
  }

  /**
   * Format chat message HTML with consistent styling
   * @param {object} options - Message options
   * @param {string} options.title - Message title
   * @param {string} options.content - Message content (HTML)
   * @param {string} [options.color] - Border/header color
   * @param {string} [options.icon] - Icon/emoji for title
   * @returns {string} - Formatted HTML
   */
  static formatChatMessage(options) {
    const {
      title = 'CLASH',
      content = '',
      color = '#ff8844',
      icon = '⚔️'
    } = options;

    return `
      <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid ${color}; padding: 15px; border-radius: 8px; margin: 10px 0;">
        <h3 style="color: ${color}; margin: 0 0 10px 0; text-align: center;">${icon} ${title}</h3>
        <div style="text-align: center;">
          ${content}
        </div>
      </div>
    `;
  }

  /**
   * Format dice formula for display
   * Enhanced version with modifier breakdown
   * @param {number} dice - Number of dice
   * @param {number} die - Die size
   * @param {number} bonus - Bonus modifier
   * @param {number} penalty - Penalty modifier
   * @param {object} [extras] - Extra info {upperHand, source}
   * @returns {string} - Formatted formula
   */
  static formatDiceFormula(dice, die, bonus = 0, penalty = 0, extras = {}) {
    let formula = `${dice}d${die}`;
    
    const netModifier = bonus - penalty;
    
    if (netModifier > 0) {
      formula += ` + ${netModifier}`;
    } else if (netModifier < 0) {
      formula += ` - ${Math.abs(netModifier)}`;
    }

    // Add source information if provided
    if (extras.source) {
      formula += ` (${extras.source})`;
    }

    return formula;
  }

  /**
   * Enhanced error logging with context
   * @param {string} context - Where the error occurred
   * @param {Error} error - The error object
   * @param {object} [data] - Additional data to log
   */
  static logError(context, error, data = {}) {
    console.error(`CLASH: Error in ${context}:`, error);
    if (Object.keys(data).length > 0) {
      console.error('CLASH: Additional context:', data);
    }
    if (error.stack) {
      console.error('CLASH: Stack trace:', error.stack);
    }
  }

  /**
   * Deep clone an object safely
   * Enhanced version with error handling
   * @param {object} obj - Object to clone
   * @returns {object} - Cloned object
   */
  static deepClone(obj) {
    try {
      // Use Foundry's built-in utility if available
      if (foundry?.utils?.deepClone) {
        return foundry.utils.deepClone(obj);
      }
      // Fallback to JSON method
      return JSON.parse(JSON.stringify(obj));
    } catch (error) {
      this.logError('deepClone', error, { obj });
      return {};
    }
  }
}
