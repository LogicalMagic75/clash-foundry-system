/**
 * CLASH System - Injury and Exhaustion Module
 * Handles automatic injury application, exhaustion tracking, and damage resolution
 * REFACTORED to use constants and proper incapacitation enforcement
 */

import { CLASHUtils } from './utils.js';
import { CLASH_CONSTANTS, getInjurySeverityFromDamage } from './constants.js';

export class CLASHInjuries {
  /**
   * Apply damage to a defender and determine if injuries are sustained
   */
  static async applyDamage(defender, damage, attackItem, source = "") {
    try {
      console.log(`CLASH: applyDamage called - Defender: ${defender?.name}, Damage: ${damage}, Type: ${defender?.type}, User is GM: ${game.user.isGM}`);
      
      if (!defender || damage <= 0) {
        console.log(`CLASH: Skipping damage application - no defender or damage <= 0`);
        return;
      }

      // Check permissions - only GM can apply injuries to NPCs
      if (defender.type === "npc" && !game.user.isGM) {
        console.warn("CLASH: Non-GM user attempted to apply damage to NPC. Skipping injury application.");
        ui.notifications.warn("Only the GM can apply injuries to NPCs.");
        return;
      }

      console.log(`CLASH: Calculating injury severity for ${damage} damage`);
      
      // Calculate injury severity based on damage
      const injuryData = this.calculateInjurySeverity(damage, defender);
      
      if (injuryData.severity) {
        await this.applyInjury({
          actor: defender,
          severity: injuryData.severity,
          penalty: injuryData.penalty,
          injuryDie: injuryData.injuryDie,
          source: source || attackItem?.name || "Unknown"
        });
      }

      // Display damage notification
      await this.displayDamageNotification(defender, damage, attackItem, injuryData);
      
    } catch (error) {
      console.error("CLASH: Error applying damage:", error);
    }
  }

  /**
   * Calculate injury severity based on damage dealt (CLASH Rules)
   * Direct damage-to-injury conversion as per CLASH core rules
   * REFACTORED to use constants module
   */
  static calculateInjurySeverity(damage, defender) {
    // Use centralized function from constants module
    return getInjurySeverityFromDamage(damage);
  }

  /**
   * Apply injury to an actor
   */
  static async applyInjury({actor, severity, penalty, injuryDie, source}) {
    try {
      if (!actor || !severity) {
        return;
      }

      // Check permissions - only GM can apply injuries to NPCs
      if (actor.type === "npc" && !game.user.isGM) {
        console.warn("CLASH: Non-GM user attempted to apply injury to NPC. Skipping injury application.");
        ui.notifications.warn("Only the GM can apply injuries to NPCs.");
        return;
      }

      // Create injury object
      const injury = {
        id: CLASHUtils.generateId(),
        description: `${severity} injury from ${source}`,
        severity: severity,
        penalty: penalty,
        injuryDie: injuryDie,
        treated: false,
        stabilized: false,
        healed: false,
        timestamp: foundry.utils.randomID()
      };

      // Add injury to actor - create a NEW array to ensure Foundry detects the change
      const currentInjuries = actor.system.injuries || [];
      const injuries = [...currentInjuries, injury];
      
      // Calculate new total injury penalty
      const totalPenalty = injuries.reduce((sum, i) => sum + i.penalty, 0);
      
      console.log(`CLASH: Applying injury to ${actor.name}: ${severity} (penalty: ${penalty}, total: ${totalPenalty})`);
      console.log(`CLASH: Actor type: ${actor.type}, ID: ${actor.id}, UUID: ${actor.uuid}`);
      console.log(`CLASH: Is token actor: ${actor.isToken}`);
      console.log(`CLASH: Current injuries before update:`, actor.system.injuries);
      console.log(`CLASH: New injuries array:`, injuries);
      
      // Update actor - handle both token actors and base actors
      const updateData = {
        "system.injuries": injuries,
        "system.resources.injuryPenalty": totalPenalty
      };
      console.log(`CLASH: Update data:`, updateData);
      
      let result;
      if (actor.isToken) {
        // For unlinked tokens, we need to update via the token's actor delta
        console.log(`CLASH: Updating unlinked token actor via actor.update()`);
        result = await actor.update(updateData);
      } else {
        // For linked actors or base actors
        console.log(`CLASH: Updating base/linked actor via actor.update()`);
        result = await actor.update(updateData);
      }
      
      console.log(`CLASH: Update result:`, result);
      
      // Force refresh the actor data to verify
      const updatedInjuries = actor.system.injuries;
      const updatedPenalty = actor.system.resources.injuryPenalty;
      console.log(`CLASH: After update - Injuries:`, updatedInjuries);
      console.log(`CLASH: After update - Penalty: ${updatedPenalty}`);

      // Check for incapacitation
      if (totalPenalty >= 4) {
        await this.handleIncapacitation(actor, totalPenalty);
      }

      // Display injury notification
      await this.displayInjuryNotification(actor, injury, totalPenalty);
      
      // Notify GM if this is an unlinked token
      if (actor.isToken && game.user.isGM) {
        ui.notifications.info(`⚠️ Injury applied to UNLINKED token: ${actor.name}. Check the token's sheet, not the base actor sheet!`);
      }
      
    } catch (error) {
      console.error("CLASH: Error applying injury:", error);
    }
  }

  /**
   * Add exhaustion points to an actor
   */
  static async addExhaustion(actor, points, source = "") {
    try {
      if (!actor || points <= 0) {
        return;
      }

      const currentExhaustion = actor.system?.resources?.exhaustionPoints || 0;
      const newExhaustion = Math.min(12, currentExhaustion + points);
      
      await actor.update({
        "system.resources.exhaustionPoints": newExhaustion
      });

      // Display exhaustion notification
      await this.displayExhaustionNotification(actor, points, newExhaustion, source);
      
    } catch (error) {
      console.error("CLASH: Error adding exhaustion:", error);
    }
  }

  /**
   * Handle actor incapacitation
   * ENHANCED with mechanical enforcement
   */
  static async handleIncapacitation(actor, totalPenalty) {
    try {
      // Mark actor as incapacitated
      await actor.update({
        "system.incapacitated": true,
        "system.incapacitationLevel": totalPenalty >= CLASH_CONSTANTS.INCAPACITATION_THRESHOLD ? "incapacitated" : "dying"
      });

      const isDying = totalPenalty >= CLASH_CONSTANTS.INCAPACITATION_THRESHOLD;
      const statusText = isDying ? "DYING" : "INCAPACITATED";
      const statusIcon = isDying ? "💀" : "⚠️";

      const content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #cc6666; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h2 style="color: #cc6666; margin: 0 0 10px 0; text-align: center;">${statusIcon} ${statusText}</h2>
          <div style="text-align: center; margin-bottom: 15px;">
            <div style="font-size: 1.2em; margin-bottom: 5px;"><strong>${actor.name}</strong> has been incapacitated!</div>
            <div style="color: #aaa; font-size: 0.9em;">Total injury penalty: -${totalPenalty}</div>
          </div>
          <div style="text-align: center; color: #cc6666; font-weight: bold;">
            This character is unable to take actions until injuries are treated.
          </div>
        </div>
      `;
      
      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker({actor: actor})
      });

      ui.notifications.warn(`${statusIcon} ${actor.name} has been incapacitated! (Total injury penalty: -${totalPenalty})`);
      
    } catch (error) {
      console.error("CLASH: Error handling incapacitation:", error);
    }
  }

  /**
   * Check if an actor is incapacitated
   * @param {Actor} actor - The actor to check
   * @returns {boolean} - True if incapacitated
   */
  static isIncapacitated(actor) {
    const totalPenalty = this.getTotalInjuryPenalty(actor);
    return totalPenalty >= CLASH_CONSTANTS.INCAPACITATION_THRESHOLD || actor.system?.incapacitated;
  }

  /**
   * Clear incapacitation status
   * @param {Actor} actor - The actor
   */
  static async clearIncapacitation(actor) {
    try {
      await actor.update({
        "system.incapacitated": false,
        "system.incapacitationLevel": ""
      });
    } catch (error) {
      console.error("CLASH: Error clearing incapacitation:", error);
    }
  }

  /**
   * Display damage notification
   */
  static async displayDamageNotification(defender, damage, attackItem, injuryData) {
    try {
      const injuryText = injuryData.severity 
        ? ` (${injuryData.severity} injury: -${injuryData.penalty} penalty)`
        : " (no injury)";
      
      const content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #ff8844; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h3 style="color: #ff8844; margin: 0 0 10px 0; text-align: center;">⚔️ DAMAGE DEALT</h3>
          <div style="text-align: center;">
            <div style="font-size: 1.1em; margin-bottom: 5px;">
              <strong>${defender.name}</strong> takes <strong>${damage} damage</strong>
            </div>
            <div style="color: #aaa; font-size: 0.9em;">
              ${attackItem?.name || "Unknown attack"}${injuryText}
            </div>
          </div>
        </div>
      `;
      
      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker({actor: defender})
      });
      
    } catch (error) {
      console.error("CLASH: Error displaying damage notification:", error);
    }
  }

  /**
   * Display injury notification
   */
  static async displayInjuryNotification(actor, injury, totalPenalty) {
    try {
      const content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #cc6666; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h3 style="color: #cc6666; margin: 0 0 10px 0; text-align: center;">🩹 INJURY SUSTAINED</h3>
          <div style="text-align: center;">
            <div style="font-size: 1.1em; margin-bottom: 5px;">
              <strong>${actor.name}</strong> suffers a <strong>${injury.severity}</strong> injury
            </div>
            <div style="color: #aaa; font-size: 0.9em;">
              Penalty: -${injury.penalty} | Total: -${totalPenalty} | Injury Die: ${injury.injuryDie ? `d${injury.injuryDie}` : 'Cannot be healed'}
            </div>
            <div style="color: #aaa; font-size: 0.8em; margin-top: 5px;">
              Source: ${injury.description}
            </div>
          </div>
        </div>
      `;
      
      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker({actor: actor})
      });
      
    } catch (error) {
      console.error("CLASH: Error displaying injury notification:", error);
    }
  }

  /**
   * Display exhaustion notification
   */
  static async displayExhaustionNotification(actor, points, totalExhaustion, source) {
    try {
      const exhaustionPenalty = CLASHUtils.calculateExhaustionPenalty(totalExhaustion);
      
      const content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #ffaa00; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h3 style="color: #ffaa00; margin: 0 0 10px 0; text-align: center;">😴 EXHAUSTION GAINED</h3>
          <div style="text-align: center;">
            <div style="font-size: 1.1em; margin-bottom: 5px;">
              <strong>${actor.name}</strong> gains <strong>+${points}</strong> exhaustion
            </div>
            <div style="color: #aaa; font-size: 0.9em;">
              Total: ${totalExhaustion}/12 | Penalty: -${exhaustionPenalty}
            </div>
            ${source ? `<div style="color: #aaa; font-size: 0.8em; margin-top: 5px;">Source: ${source}</div>` : ''}
          </div>
        </div>
      `;
      
      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker({actor: actor})
      });
      
    } catch (error) {
      console.error("CLASH: Error displaying exhaustion notification:", error);
    }
  }

  /**
   * Remove injury from an actor
   */
  static async removeInjury(actor, injuryId) {
    try {
      if (!actor || !injuryId) {
        return;
      }

      const currentInjuries = actor.system.injuries || [];
      // Create a NEW array to ensure Foundry detects the change
      const updatedInjuries = currentInjuries.filter(i => i.id !== injuryId);
      
      // Recalculate total penalty
      const totalPenalty = updatedInjuries.reduce((sum, i) => sum + i.penalty, 0);
      
      console.log(`CLASH: Removing injury from ${actor.name}. New total penalty: ${totalPenalty}`);
      
      await actor.update({
        "system.injuries": updatedInjuries,
        "system.resources.injuryPenalty": totalPenalty
      });
      
    } catch (error) {
      console.error("CLASH: Error removing injury:", error);
    }
  }

  /**
   * Reduce exhaustion points
   */
  static async reduceExhaustion(actor, points) {
    try {
      if (!actor || points <= 0) {
        return;
      }

      const currentExhaustion = actor.system?.resources?.exhaustionPoints || 0;
      const newExhaustion = Math.max(0, currentExhaustion - points);
      
      await actor.update({
        "system.resources.exhaustionPoints": newExhaustion
      });
      
    } catch (error) {
      console.error("CLASH: Error reducing exhaustion:", error);
    }
  }

  /**
   * Get injury die size based on total penalty
   */
  static getInjuryDieSize(totalPenalty) {
    return CLASHUtils.getInjuryDieSize(totalPenalty);
  }

  /**
   * Calculate total injury penalty for an actor
   */
  static getTotalInjuryPenalty(actor) {
    const injuries = actor.system?.injuries || [];
    return injuries.reduce((sum, injury) => sum + (injury.penalty || 0), 0);
  }

  /**
   * Calculate total exhaustion points for an actor
   */
  static getTotalExhaustion(actor) {
    return actor.system?.resources?.exhaustionPoints || 0;
  }
}
