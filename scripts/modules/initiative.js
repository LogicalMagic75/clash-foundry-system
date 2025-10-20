/**
 * CLASH System - Initiative Module
 * Handles initiative management and reroll functionality
 * REFACTORED to use skill's attribute die instead of always Deftness
 */

import { CLASHUtils } from './utils.js';
import { CLASH_CONSTANTS } from './constants.js';

export class CLASHInitiative {
  /**
   * Reroll initiative for all combatants
   */
  static async rerollInitiative() {
    try {
      const combat = game.combat;
      if (!combat) {
        ui.notifications.warn("No active combat found.");
        return;
      }

      if (!combat.started) {
        ui.notifications.warn("Combat has not been started yet.");
        return;
      }

      const combatants = combat.combatants;
      if (combatants.length === 0) {
        ui.notifications.warn("No combatants found in combat.");
        return;
      }

      // Show initiative reroll announcement
      await ChatMessage.create({
        content: `
          <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #ff8844; padding: 15px; border-radius: 8px; margin: 10px 0;">
            <h3 style="color: #ff8844; margin: 0 0 10px 0; text-align: center;">🎲 REROLLING INITIATIVE</h3>
            <div style="text-align: center; color: #aaa;">
              Initiative is being rerolled for all ${combatants.length} combatants
            </div>
          </div>
        `
      });

      // Reroll initiative for each combatant
      for (const combatant of combatants) {
        const actor = combatant.actor;
        if (!actor) continue;

        const initiativeData = this.calculateInitiative(actor);
        const { formula, total, skillUsed } = initiativeData;

        // Roll and display
        const roll = await new Roll(formula).evaluate();
        await roll.toMessage({
          flavor: `Initiative – ${actor.name}${skillUsed ? ` (Skill: ${skillUsed})` : " (Default Deftness)"}`,
          speaker: ChatMessage.getSpeaker({actor: actor})
        });

        // Set initiative in combat tracker
        await combat.setInitiative(combatant.id, roll.total);
      }

      // Sort combat by new initiative
      await combat.resetAll();
      
      ui.notifications.info(`Initiative rerolled for ${combatants.length} combatants.`);
      
    } catch (error) {
      console.error("CLASH: Error rerolling initiative:", error);
      ui.notifications.error("Failed to reroll initiative. Please try again.");
    }
  }

  /**
   * Calculate initiative for an actor
   * FIXED to use skill's attribute die instead of always Deftness
   */
  static calculateInitiative(actor) {
    try {
      if (!actor) {
        return { formula: "1d6", total: 0, skillUsed: null };
      }

      const penalty = CLASHUtils.globalPenalty(actor);
      const chosenSkillName = (actor.system?.initiativeSkill || "").trim();
      
      let diceCount = 1;
      let die = 6;
      let skillUsed = null;
      let attributeUsed = CLASH_CONSTANTS.INITIATIVE.DEFAULT_ATTRIBUTE;
      
      // If a skill is chosen, use that skill's level and attribute die
      if (chosenSkillName && chosenSkillName !== 'deftness') {
        const skill = actor.items.find(i => 
          i.type === 'skill' && 
          i.name.toLowerCase() === chosenSkillName.toLowerCase()
        );
        
        if (skill) {
          diceCount = skill.system.level || 1;
          attributeUsed = skill.system.attribute || 'deftness';
          die = CLASHUtils.attributeDie(actor, attributeUsed) || 6;
          skillUsed = skill.name;
        } else {
          // Skill not found, fall back to deftness
          die = CLASHUtils.attributeDie(actor, 'deftness') || 6;
          attributeUsed = 'deftness';
        }
      } else {
        // Default to deftness attribute
        die = CLASHUtils.attributeDie(actor, 'deftness') || 6;
        attributeUsed = 'deftness';
      }
      
      let formula = `${diceCount}d${die}`;
      if (penalty > 0) {
        formula += ` - ${Math.abs(penalty)}`;
      }
      
      return {
        formula: formula,
        diceCount: diceCount,
        die: die,
        penalty: penalty,
        skillUsed: skillUsed,
        attributeUsed: attributeUsed
      };
      
    } catch (error) {
      console.error("CLASH: Error calculating initiative:", error);
      return { formula: "1d6", total: 0, skillUsed: null, attributeUsed: 'deftness' };
    }
  }

  /**
   * Set initiative skill for an actor
   */
  static async setInitiativeSkill(actor, skillName) {
    try {
      if (!actor) {
        ui.notifications.warn("No actor specified.");
        return;
      }

      // Validate skill exists
      if (skillName && skillName.trim()) {
        const skill = actor.items.find(i => i.type === "skill" && i.name.toLowerCase() === skillName.toLowerCase());
        if (!skill) {
          ui.notifications.warn(`Skill "${skillName}" not found on ${actor.name}.`);
          return;
        }
      }

      await actor.update({
        "system.initiativeSkill": skillName ? skillName.trim() : ""
      });

      const message = skillName 
        ? `${actor.name}'s initiative skill set to "${skillName}".`
        : `${actor.name}'s initiative skill cleared (will use default Deftness).`;
      
      ui.notifications.info(message);
      
    } catch (error) {
      console.error("CLASH: Error setting initiative skill:", error);
      ui.notifications.error("Failed to set initiative skill. Please try again.");
    }
  }

  /**
   * Initiative skill selection dialog
   */
  static async initiativeSkillDialog(actor) {
    try {
      if (!actor) {
        ui.notifications.warn("No actor specified for initiative skill selection.");
        return;
      }

      // Get available skills
      const skills = actor.items.filter(i => i.type === "skill");
      const currentSkill = actor.system?.initiativeSkill || "";

      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: `Set Initiative Skill - ${actor.name}`,
          content: `
            <form>
              <div class="form-group">
                <label>Current Initiative Skill</label>
                <input type="text" value="${currentSkill || 'None (uses Deftness)'}" readonly style="background: #333; color: #aaa;"/>
              </div>
              <div class="form-group">
                <label>Select Initiative Skill</label>
                <select name="initiativeSkill">
                  <option value="">None (use default Deftness)</option>
                  ${skills.map(skill => 
                    `<option value="${skill.name}" ${skill.name === currentSkill ? 'selected' : ''}>${skill.name} (Level ${skill.system.level})</option>`
                  ).join('')}
                </select>
              </div>
              <div class="form-group">
                <label>Preview Initiative Formula</label>
                <input type="text" id="previewFormula" readonly style="background: #333; color: #aaa;"/>
              </div>
            </form>
          `,
          render: html => {
            const skillSelect = html.find('[name="initiativeSkill"]');
            const previewField = html.find('#previewFormula');
            
            const updatePreview = () => {
              const selectedSkill = skillSelect.val();
              if (selectedSkill) {
                const skill = skills.find(s => s.name === selectedSkill);
                if (skill) {
                  const deftDie = CLASHUtils.attributeDie(actor, "deftness") || 6;
                  const penalty = CLASHUtils.globalPenalty(actor);
                  let formula = `${skill.system.level}d${deftDie}`;
                  if (penalty > 0) formula += ` - ${Math.abs(penalty)}`;
                  previewField.val(formula);
                }
              } else {
                const deftDie = CLASHUtils.attributeDie(actor, "deftness") || 6;
                const penalty = CLASHUtils.globalPenalty(actor);
                let formula = `1d${deftDie}`;
                if (penalty > 0) formula += ` - ${Math.abs(penalty)}`;
                previewField.val(formula);
              }
            };
            
            skillSelect.on('change', updatePreview);
            updatePreview();
          },
          buttons: {
            set: {
              label: "Set Initiative Skill",
              callback: html => { submitted = true; resolve(html); }
            },
            cancel: {
              label: "Cancel",
              callback: () => resolve(null)
            }
          },
          close: () => { if (!submitted) resolve(null); }
        }).render(true);
      });
      
      if (!dlg) return;
      
      const selectedSkill = dlg.find('[name="initiativeSkill"]').val();
      await this.setInitiativeSkill(actor, selectedSkill);
      
    } catch (error) {
      console.error("CLASH: Error in initiative skill dialog:", error);
      ui.notifications.error("Failed to open initiative skill dialog. Please try again.");
    }
  }

  /**
   * Roll initiative for a single combatant
   */
  static async rollInitiativeForCombatant(combatant) {
    try {
      if (!combatant || !combatant.actor) {
        ui.notifications.warn("Invalid combatant specified.");
        return;
      }

      const actor = combatant.actor;
      const initiativeData = this.calculateInitiative(actor);
      const { formula, skillUsed } = initiativeData;

      // Roll initiative
      const roll = await new Roll(formula).evaluate();
      await roll.toMessage({
        flavor: `Initiative – ${actor.name}${skillUsed ? ` (Skill: ${skillUsed})` : " (Default Deftness)"}`,
        speaker: ChatMessage.getSpeaker({actor: actor})
      });

      // Set initiative in combat tracker
      const combat = game.combat;
      if (combat) {
        await combat.setInitiative(combatant.id, roll.total);
      }

      return roll.total;
      
    } catch (error) {
      console.error("CLASH: Error rolling initiative for combatant:", error);
      ui.notifications.error("Failed to roll initiative. Please try again.");
      return 0;
    }
  }

  /**
   * Get initiative order for current combat
   */
  static getInitiativeOrder() {
    try {
      const combat = game.combat;
      if (!combat || !combat.started) {
        return [];
      }

      return combat.combatants
        .sort((a, b) => (b.initiative || 0) - (a.initiative || 0))
        .map(combatant => ({
          id: combatant.id,
          name: combatant.actor?.name || "Unknown",
          initiative: combatant.initiative || 0,
          actor: combatant.actor
        }));
        
    } catch (error) {
      console.error("CLASH: Error getting initiative order:", error);
      return [];
    }
  }

  /**
   * Display current initiative order
   */
  static async displayInitiativeOrder() {
    try {
      const initiativeOrder = this.getInitiativeOrder();
      
      if (initiativeOrder.length === 0) {
        ui.notifications.warn("No active combat or combatants found.");
        return;
      }

      let content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #ff8844; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h3 style="color: #ff8844; margin: 0 0 15px 0; text-align: center;">📋 INITIATIVE ORDER</h3>
          <div style="display: flex; flex-direction: column; gap: 5px;">
      `;

      initiativeOrder.forEach((combatant, index) => {
        const isCurrent = game.combat?.current?.id === combatant.id;
        const currentStyle = isCurrent ? "background: rgba(255, 136, 68, 0.2); border: 1px solid #ff8844;" : "";
        
        content += `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px; background: rgba(255, 255, 255, 0.05); border-radius: 4px; ${currentStyle}">
            <div style="display: flex; align-items: center; gap: 10px;">
              <span style="color: #aaa; font-weight: bold; min-width: 20px;">${index + 1}.</span>
              <span style="color: #e8f4fd;">${combatant.name}</span>
              ${isCurrent ? '<span style="color: #ff8844; font-weight: bold;">← CURRENT</span>' : ''}
            </div>
            <span style="color: #4a9eff; font-weight: bold;">${combatant.initiative}</span>
          </div>
        `;
      });

      content += `
          </div>
        </div>
      `;

      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker()
      });
      
    } catch (error) {
      console.error("CLASH: Error displaying initiative order:", error);
      ui.notifications.error("Failed to display initiative order. Please try again.");
    }
  }

  /**
   * Clear all initiative values
   */
  static async clearInitiative() {
    try {
      const combat = game.combat;
      if (!combat) {
        ui.notifications.warn("No active combat found.");
        return;
      }

      for (const combatant of combat.combatants) {
        await combat.setInitiative(combatant.id, null);
      }

      ui.notifications.info("All initiative values cleared.");
      
    } catch (error) {
      console.error("CLASH: Error clearing initiative:", error);
      ui.notifications.error("Failed to clear initiative. Please try again.");
    }
  }
}
