/**
 * CLASH System - Modifier Calculator Service
 * Centralized calculation of all modifiers from techniques, items, and actor state
 * This fixes the critical bug where modifiers were hardcoded to 0
 */

import { CLASH_CONSTANTS } from '../constants.js';

export class ModifierCalculator {
  /**
   * Create a new modifier calculator for an actor and roll type
   * @param {Actor} actor - The actor performing the action
   * @param {string|object} rollType - Type of roll or specific item being used
   */
  constructor(actor, rollType = 'any') {
    this.actor = actor;
    this.rollType = rollType;
    this.cache = null;
  }

  /**
   * Calculate all applicable modifiers
   * @returns {object} - {bonuses, extraDice, upperHand, penalties, sources, totalModifier}
   */
  calculate() {
    // Return cached result if available
    if (this.cache) {
      return this.cache;
    }

    const result = {
      bonuses: 0,
      extraDice: 0,
      upperHand: false,
      penalties: 0,
      sources: [],
      totalModifier: 0
    };

    // Check global Upper Hand from character sheet
    if (this.actor.system?.upperHand) {
      result.upperHand = true;
      result.extraDice += 1;
      result.sources.push({ name: 'Upper Hand (global)', dice: 1 });
    }

    // Scan all techniques for applicable modifiers
    const techniques = this.actor.items.filter(i => i.type === 'technique');
    
    for (const technique of techniques) {
      const mods = this.getTechniqueModifiers(technique);
      if (mods) {
        // Add bonuses
        result.bonuses += mods.bonuses || 0;
        result.extraDice += mods.extraDice || 0;
        result.penalties += mods.penalties || 0;
        
        // Upper Hand is boolean - once granted, it's true
        if (mods.upperHand) {
          result.upperHand = true;
        }
        
        // Track source for transparency
        if (mods.bonuses || mods.extraDice || mods.upperHand || mods.penalties) {
          result.sources.push({
            name: technique.name,
            bonuses: mods.bonuses,
            dice: mods.extraDice,
            upperHand: mods.upperHand,
            penalties: mods.penalties
          });
        }
      }
    }

    // Calculate total modifier (for display)
    result.totalModifier = result.bonuses - result.penalties;

    // Cache the result
    this.cache = result;
    
    return result;
  }

  /**
   * Get modifiers from a specific technique if applicable
   * @param {Item} technique - The technique to check
   * @returns {object|null} - Modifier object or null if not applicable
   */
  getTechniqueModifiers(technique) {
    // Only passive and trade-off techniques provide modifiers automatically
    // Exhaustive techniques are handled separately when activated
    const type = technique.system?.techniqueType;
    if (type === 'exhaustive') {
      return null; // Exhaustive modifiers handled on activation
    }

    // Get the technique's modifiers
    const modifiers = technique.system?.modifiers;
    if (!modifiers) {
      return null;
    }

    // Check if this technique applies to the current roll
    if (!this.appliesTo(technique, modifiers.appliesTo)) {
      return null;
    }

    // Return the modifiers
    return {
      bonuses: Number(modifiers.bonusValue) || 0,
      extraDice: Number(modifiers.extraDice) || 0,
      upperHand: Boolean(modifiers.grantsUpperHand),
      penalties: 0 // Trade-off penalties handled separately
    };
  }

  /**
   * Check if a technique applies to the current roll
   * @param {Item} technique - The technique
   * @param {string} appliesTo - The appliesTo string from technique modifiers
   * @returns {boolean} - True if technique applies
   */
  appliesTo(technique, appliesTo) {
    if (!appliesTo || appliesTo.trim() === '') {
      return false; // No target specified
    }

    // Normalize for comparison
    const target = appliesTo.toLowerCase().trim();

    // Check for universal application
    if (target === 'all' || target === 'any' || target === '*') {
      return true;
    }

    // If rollType is a string (category like 'attack', 'defense', etc.)
    if (typeof this.rollType === 'string') {
      // Check if it matches the category
      if (target === this.rollType.toLowerCase()) {
        return true;
      }

      // Check for common aliases
      if (this.matchesAlias(target, this.rollType)) {
        return true;
      }
    }

    // If rollType is an item (skill or technique being used)
    if (typeof this.rollType === 'object' && this.rollType !== null) {
      const item = this.rollType;
      
      // Check if it matches the specific skill/technique name
      if (item.name && target === item.name.toLowerCase()) {
        return true;
      }

      // Check if it matches the category
      if (item.system?.category && target === item.system.category.toLowerCase()) {
        return true;
      }

      // Check for partial name match (e.g., "dodge" applies to "Dodging")
      if (item.name && item.name.toLowerCase().includes(target)) {
        return true;
      }

      // Check for wildcard patterns (e.g., "melee*" matches "Melee Combat")
      if (target.includes('*')) {
        const pattern = target.replace(/\*/g, '.*');
        const regex = new RegExp(`^${pattern}$`, 'i');
        if (item.name && regex.test(item.name)) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Check for common aliases (e.g., "attacks" = "attack", "defenses" = "defense")
   * @param {string} target - The target from appliesTo
   * @param {string} rollType - The current roll type
   * @returns {boolean}
   */
  matchesAlias(target, rollType) {
    const aliases = {
      'attack': ['attacks', 'attacking', 'offensive'],
      'defense': ['defenses', 'defending', 'defensive', 'dodge', 'dodging', 'block', 'blocking'],
      'healing': ['heal', 'heals'],
      'stabilization': ['stabilize', 'stabilizing'],
      'initiative': ['init']
    };

    const normalizedRollType = rollType.toLowerCase();
    
    for (const [key, aliasList] of Object.entries(aliases)) {
      if (key === normalizedRollType && aliasList.includes(target)) {
        return true;
      }
      if (key === target && aliasList.includes(normalizedRollType)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Get modifiers for a specific item being rolled
   * Convenience method for when you know the exact item
   * @param {Actor} actor - The actor
   * @param {Item} item - The item being rolled
   * @returns {object} - Modifier object
   */
  static forItem(actor, item) {
    const calculator = new ModifierCalculator(actor, item);
    return calculator.calculate();
  }

  /**
   * Get modifiers for a roll category
   * @param {Actor} actor - The actor
   * @param {string} category - Category like 'attack', 'defense', etc.
   * @returns {object} - Modifier object
   */
  static forCategory(actor, category) {
    const calculator = new ModifierCalculator(actor, category);
    return calculator.calculate();
  }

  /**
   * Clear cache (call when actor's techniques change)
   */
  clearCache() {
    this.cache = null;
  }

  /**
   * Format modifiers for display
   * @returns {string} - Human-readable modifier string
   */
  formatForDisplay() {
    const mods = this.calculate();
    const parts = [];

    if (mods.extraDice > 0) {
      parts.push(`+${mods.extraDice} dice`);
    }

    if (mods.bonuses > 0) {
      parts.push(`+${mods.bonuses}`);
    }

    if (mods.penalties > 0) {
      parts.push(`-${mods.penalties}`);
    }

    if (mods.upperHand && mods.extraDice === 0) {
      parts.push('Upper Hand');
    }

    return parts.length > 0 ? parts.join(', ') : 'No modifiers';
  }

  /**
   * Get detailed breakdown for tooltip/chat
   * @returns {string} - HTML formatted breakdown
   */
  getBreakdown() {
    const mods = this.calculate();
    
    if (mods.sources.length === 0) {
      return '<em>No active modifiers</em>';
    }

    let html = '<div class="modifier-breakdown"><strong>Active Modifiers:</strong><ul>';
    
    for (const source of mods.sources) {
      const parts = [];
      if (source.dice) parts.push(`+${source.dice} dice`);
      if (source.bonuses) parts.push(`+${source.bonuses}`);
      if (source.penalties) parts.push(`-${source.penalties}`);
      if (source.upperHand) parts.push('Upper Hand');
      
      html += `<li>${source.name}: ${parts.join(', ')}</li>`;
    }
    
    html += '</ul></div>';
    return html;
  }
}

