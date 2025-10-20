/**
 * CLASH System - Effect Manager Service
 * Manages Active Effects for techniques, Shake It Off, and other timed effects
 * Integrates with Foundry's Active Effects system
 */

import { CLASH_CONSTANTS } from '../constants.js';

export class EffectManager {
  /**
   * Create a Shake It Off effect
   * @param {Actor} actor - The actor using Shake It Off
   * @param {number} rounds - Duration in rounds (1 or 2)
   * @returns {Promise<ActiveEffect>} - The created effect
   */
  static async createShakeItOffEffect(actor, rounds = 1) {
    try {
      const effectData = {
        name: 'Shake It Off',
        icon: 'icons/svg/aura.svg', // Default icon, can be customized
        origin: actor.uuid,
        duration: {
          rounds: rounds,
          turns: 0
        },
        flags: {
          'clash-system': {
            type: 'shakeItOff',
            ignoresExhaustion: true
          }
        },
        changes: [
          // This is a custom effect - we'll handle it in our own code
          // rather than using Foundry's automatic changes system
        ]
      };

      const effect = await actor.createEmbeddedDocuments('ActiveEffect', [effectData]);
      
      ui.notifications.info(`Shake It Off active for ${rounds} round(s)!`);
      
      return effect[0];

    } catch (error) {
      console.error('CLASH: Error creating Shake It Off effect:', error);
      ui.notifications.error('Failed to create Shake It Off effect.');
      return null;
    }
  }

  /**
   * Create a technique duration effect
   * @param {Actor} actor - The actor using the technique
   * @param {Item} technique - The technique item
   * @returns {Promise<ActiveEffect|null>} - The created effect or null
   */
  static async createTechniqueEffect(actor, technique) {
    try {
      const duration = technique.system?.duration;
      
      if (!duration || duration === CLASH_CONSTANTS.DURATIONS.INSTANT) {
        return null; // Instant techniques don't create effects
      }

      // Parse duration
      let rounds = 0;
      switch (duration) {
        case CLASH_CONSTANTS.DURATIONS.ONE_ROUND:
          rounds = 1;
          break;
        case CLASH_CONSTANTS.DURATIONS.TWO_ROUNDS:
          rounds = 2;
          break;
        case CLASH_CONSTANTS.DURATIONS.THREE_ROUNDS:
          rounds = 3;
          break;
        case CLASH_CONSTANTS.DURATIONS.SCENE:
          rounds = 999; // Effectively permanent until scene ends
          break;
        default:
          rounds = 1;
      }

      const effectData = {
        name: technique.name,
        icon: technique.img || 'icons/svg/aura.svg',
        origin: technique.uuid,
        duration: {
          rounds: rounds,
          turns: 0
        },
        flags: {
          'clash-system': {
            type: 'technique',
            techniqueId: technique.id,
            techniqueType: technique.system.techniqueType,
            modifiers: technique.system.modifiers
          }
        },
        changes: []
      };

      // Add the effect
      const effect = await actor.createEmbeddedDocuments('ActiveEffect', [effectData]);
      
      const durationText = duration === CLASH_CONSTANTS.DURATIONS.SCENE ? 'scene' : `${rounds} round(s)`;
      ui.notifications.info(`${technique.name} active for ${durationText}!`);
      
      return effect[0];

    } catch (error) {
      console.error('CLASH: Error creating technique effect:', error);
      ui.notifications.error('Failed to create technique effect.');
      return null;
    }
  }

  /**
   * Create a trade-off technique effect
   * @param {Actor} actor - The actor
   * @param {Item} technique - The trade-off technique
   * @returns {Promise<ActiveEffect|null>}
   */
  static async createTradeOffEffect(actor, technique) {
    try {
      const tradeoffDesc = technique.system?.tradeoffDescription || 'Trade-off effect active';

      const effectData = {
        name: `${technique.name} (Trade-off)`,
        icon: technique.img || 'icons/svg/hazard.svg',
        origin: technique.uuid,
        duration: {
          rounds: 999 // Permanent until manually removed or scene ends
        },
        flags: {
          'clash-system': {
            type: 'tradeoff',
            techniqueId: technique.id,
            description: tradeoffDesc
          }
        },
        changes: []
      };

      const effect = await actor.createEmbeddedDocuments('ActiveEffect', [effectData]);
      
      ui.notifications.warn(`Trade-off active: ${tradeoffDesc}`);
      
      return effect[0];

    } catch (error) {
      console.error('CLASH: Error creating trade-off effect:', error);
      ui.notifications.error('Failed to create trade-off effect.');
      return null;
    }
  }

  /**
   * Check if actor has Shake It Off active
   * @param {Actor} actor - The actor to check
   * @returns {boolean}
   */
  static hasShakeItOffActive(actor) {
    return actor.effects.some(e => 
      e.getFlag('clash-system', 'type') === 'shakeItOff'
    );
  }

  /**
   * Get all active technique effects on an actor
   * @param {Actor} actor - The actor
   * @returns {Array<ActiveEffect>}
   */
  static getActiveTechniqueEffects(actor) {
    return actor.effects.filter(e => 
      e.getFlag('clash-system', 'type') === 'technique'
    );
  }

  /**
   * Remove all effects of a specific type
   * @param {Actor} actor - The actor
   * @param {string} type - Effect type ('shakeItOff', 'technique', 'tradeoff')
   * @returns {Promise<void>}
   */
  static async removeEffectsByType(actor, type) {
    try {
      const effects = actor.effects.filter(e => 
        e.getFlag('clash-system', 'type') === type
      );

      const ids = effects.map(e => e.id);
      if (ids.length > 0) {
        await actor.deleteEmbeddedDocuments('ActiveEffect', ids);
        console.log(`CLASH: Removed ${ids.length} ${type} effect(s)`);
      }

    } catch (error) {
      console.error(`CLASH: Error removing ${type} effects:`, error);
    }
  }

  /**
   * Clean up expired effects (called on turn end, etc.)
   * @param {Actor} actor - The actor
   * @returns {Promise<void>}
   */
  static async cleanupExpiredEffects(actor) {
    try {
      // Foundry handles duration countdown automatically
      // This is for any manual cleanup needed
      
      const expiredEffects = actor.effects.filter(e => {
        const clashType = e.getFlag('clash-system', 'type');
        if (!clashType) return false;
        
        // Check if duration has expired
        if (e.duration?.remaining <= 0) {
          return true;
        }
        
        return false;
      });

      if (expiredEffects.length > 0) {
        const ids = expiredEffects.map(e => e.id);
        await actor.deleteEmbeddedDocuments('ActiveEffect', ids);
        console.log(`CLASH: Cleaned up ${ids.length} expired effect(s)`);
      }

    } catch (error) {
      console.error('CLASH: Error cleaning up effects:', error);
    }
  }

  /**
   * Get effect summary for display
   * @param {Actor} actor - The actor
   * @returns {string} - HTML formatted summary
   */
  static getEffectSummary(actor) {
    const clashEffects = actor.effects.filter(e => 
      e.getFlag('clash-system', 'type')
    );

    if (clashEffects.length === 0) {
      return '<em>No active effects</em>';
    }

    let html = '<div class="clash-effects-summary"><ul>';
    
    for (const effect of clashEffects) {
      const type = effect.getFlag('clash-system', 'type');
      const remaining = effect.duration?.remaining || 0;
      const rounds = Math.ceil(remaining / 6); // Assuming 6 seconds per round
      
      html += `<li><strong>${effect.name}</strong> (${rounds} rounds remaining)</li>`;
    }
    
    html += '</ul></div>';
    return html;
  }

  /**
   * Apply exhaustion penalty, accounting for Shake It Off
   * @param {Actor} actor - The actor
   * @returns {number} - Exhaustion penalty (0 if Shake It Off active)
   */
  static getEffectiveExhaustionPenalty(actor) {
    // Check if Shake It Off is active
    if (this.hasShakeItOffActive(actor)) {
      return 0; // No exhaustion penalty while Shake It Off is active
    }

    // Normal exhaustion calculation
    const exhaustionPoints = Number(actor.system?.resources?.exhaustionPoints) || 0;
    return Math.floor(exhaustionPoints / CLASH_CONSTANTS.EXHAUSTION.PENALTY_DIVISOR);
  }

  /**
   * Hook handler for turn end
   * Call this from a Foundry hook to auto-manage effects
   * @param {Combat} combat - The combat instance
   * @param {object} updateData - The update data
   * @param {object} options - Update options
   */
  static async onCombatTurnEnd(combat, updateData, options) {
    try {
      const combatant = combat.combatant;
      if (!combatant || !combatant.actor) return;

      await this.cleanupExpiredEffects(combatant.actor);

    } catch (error) {
      console.error('CLASH: Error in turn end effect cleanup:', error);
    }
  }

  /**
   * Hook handler for combat end
   * Remove scene-duration effects
   * @param {Combat} combat - The combat instance
   */
  static async onCombatEnd(combat) {
    try {
      for (const combatant of combat.combatants) {
        if (!combatant.actor) continue;

        // Remove all CLASH effects when combat ends
        const clashEffects = combatant.actor.effects.filter(e => 
          e.getFlag('clash-system', 'type')
        );

        if (clashEffects.length > 0) {
          const ids = clashEffects.map(e => e.id);
          await combatant.actor.deleteEmbeddedDocuments('ActiveEffect', ids);
          console.log(`CLASH: Removed ${ids.length} effect(s) from ${combatant.actor.name} at combat end`);
        }
      }

    } catch (error) {
      console.error('CLASH: Error in combat end effect cleanup:', error);
    }
  }
}

