/**
 * CLASH System - Healing Module
 * Handles stabilization, healing, and injury management
 */

import { CLASHUtils } from './utils.js';
import { CLASHInjuries } from './injuries.js';

export class CLASHHealing {
  /**
   * Perform stabilization on an injury
   */
  static async performStabilization(healer, target, stabilizationSkill, injury) {
    try {
      if (!healer || !target || !stabilizationSkill || !injury) {
        ui.notifications.error("Missing required parameters for stabilization.");
        return false;
      }

      // Check if injury can be stabilized (lethal injuries cannot be stabilized)
      if (!injury.injuryDie) {
        ui.notifications.error("Lethal injuries cannot be stabilized through normal means.");
        return false;
      }

      // Calculate injury die based on the specific injury being treated
      const totalInjuryPenalty = CLASHInjuries.getTotalInjuryPenalty(target);
      const injuryDie = injury.injuryDie || CLASHUtils.getInjuryDieSize(injury.penalty);

      // Get healer's stabilization skill dice
      const healerLevel = stabilizationSkill.system?.level || 0;
      const healerDice = Math.max(1, healerLevel);
      const healerDie = CLASHUtils.attributeDie(healer, stabilizationSkill.system.attribute) || 6;
      
      // Get healer's penalties
      const healerModifiers = game.clash.getApplicableModifiers(healer, "healing");
      const finalPenalty = healerModifiers.injuryPenalty + healerModifiers.exhaustionPenalty;

      // Perform CLASH: Stabilization skill vs Injury severity
      const healerFormula = CLASHUtils.formatDiceFormula(healerDice, healerDie, 0, finalPenalty);
      const injuryFormula = `1d${injuryDie}`;
      
      const healerRoll = await new Roll(healerFormula).evaluate();
      const injuryRoll = await new Roll(injuryFormula).evaluate();

      const healerTotal = healerRoll.total;
      const injuryTotal = injuryRoll.total;
      const success = healerTotal > injuryTotal;

      // Show results in chat
      await this.displayStabilizationResults({
        healer: healer,
        target: target,
        stabilizationSkill: stabilizationSkill,
        healerTotal: healerTotal,
        injuryTotal: injuryTotal,
        success: success,
        healerFormula: healerFormula,
        injuryDie: injuryDie,
        totalInjuryPenalty: totalInjuryPenalty
      });

      // Apply stabilization result
      if (success) {
        await this.applyStabilizationSuccess(target, injury);
      } else {
        await this.applyStabilizationFailure(target, injury);
      }

      return success;
      
    } catch (error) {
      console.error("CLASH: Error in performStabilization:", error);
      ui.notifications.error("Failed to perform stabilization. Please try again.");
      return false;
    }
  }

  /**
   * Perform powered healing on an injury
   */
  static async performPoweredHealing(healer, target, healingTechnique, injury) {
    try {
      if (!healer || !target || !healingTechnique || !injury) {
        ui.notifications.error("Missing required parameters for powered healing.");
        return false;
      }

      // Check if injury can be healed (lethal injuries cannot be healed)
      if (!injury.injuryDie) {
        ui.notifications.error("Lethal injuries cannot be healed through normal means.");
        return false;
      }

      // Calculate injury die based on the specific injury being treated
      const totalInjuryPenalty = CLASHInjuries.getTotalInjuryPenalty(target);
      const injuryDie = injury.injuryDie || CLASHUtils.getInjuryDieSize(injury.penalty);

      // Get healer's technique dice
      const healerLevel = healingTechnique.system?.level || 0;
      const healerDice = Math.max(1, healerLevel);
      const healerDie = CLASHUtils.attributeDie(healer, healingTechnique.system.attribute) || 6;
      
      // Get healer's penalties
      const healerModifiers = game.clash.getApplicableModifiers(healer, "healing");
      const finalPenalty = healerModifiers.injuryPenalty + healerModifiers.exhaustionPenalty;

      // Perform CLASH: Healing technique vs Injury severity
      const healerFormula = CLASHUtils.formatDiceFormula(healerDice, healerDie, 0, finalPenalty);
      const injuryFormula = `1d${injuryDie}`;
      
      const healerRoll = await new Roll(healerFormula).evaluate();
      const injuryRoll = await new Roll(injuryFormula).evaluate();

      const healerTotal = healerRoll.total;
      const injuryTotal = injuryRoll.total;
      const success = healerTotal > injuryTotal;

      if (success) {
        // Calculate healing amount and exhaustion costs
        const healingAmount = 1; // Can be modified based on technique
        const currentPenalty = injury.penalty || 1;
        const newPenalty = Math.max(0, currentPenalty - healingAmount);

        // Calculate exhaustion costs
        const healerExhaustionCost = 3 * healingAmount; // 3 points per penalty level healed
        const recipientExhaustionCost = healingAmount; // 1 point per penalty level healed
        const totalHealerExhaustion = healerExhaustionCost + (healer === target ? recipientExhaustionCost : 0);

        // Apply exhaustion costs
        const newHealerExhaustion = Math.min(12, healer.system?.resources?.exhaustionPoints + totalHealerExhaustion);
        const newRecipientExhaustion = healer === target ? newHealerExhaustion : 
          Math.min(12, target.system?.resources?.exhaustionPoints + recipientExhaustionCost);

        await healer.update({"system.resources.exhaustionPoints": newHealerExhaustion});
        if (healer !== target) {
          await target.update({"system.resources.exhaustionPoints": newRecipientExhaustion});
        }

        // Update injury or remove if completely healed
        if (newPenalty <= 0) {
          // Injury is completely healed, remove it
          await CLASHInjuries.removeInjury(target, injury.id);
        } else {
          // Injury is partially healed, update it
          await this.updateInjury(target, injury, newPenalty, true);
        }

        // Show success results
        await this.displayHealingResults({
          healer: healer,
          target: target,
          healingTechnique: healingTechnique,
          healerTotal: healerTotal,
          injuryTotal: injuryTotal,
          success: success,
          healerFormula: healerFormula,
          injuryDie: injuryDie,
          healingAmount: healingAmount,
          healerExhaustionCost: healerExhaustionCost,
          recipientExhaustionCost: recipientExhaustionCost
        });
      } else {
        // Show failure results
        await this.displayHealingResults({
          healer: healer,
          target: target,
          healingTechnique: healingTechnique,
          healerTotal: healerTotal,
          injuryTotal: injuryTotal,
          success: success,
          healerFormula: healerFormula,
          injuryDie: injuryDie
        });
      }

      return success;
      
    } catch (error) {
      console.error("CLASH: Error in performPoweredHealing:", error);
      ui.notifications.error("Failed to perform powered healing. Please try again.");
      return false;
    }
  }

  /**
   * Display stabilization results
   */
  static async displayStabilizationResults({healer, target, stabilizationSkill, healerTotal, injuryTotal, success, healerFormula, injuryDie, totalInjuryPenalty}) {
    try {
      const content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid ${success ? '#6bb66b' : '#cc6666'}; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h2 style="color: ${success ? '#6bb66b' : '#cc6666'}; margin: 0 0 10px 0; text-align: center;">${success ? '✅' : '❌'} STABILIZATION ${success ? 'SUCCESS' : 'FAILURE'}</h2>
          <div style="text-align: center; margin-bottom: 15px;">
            <div style="font-size: 1.1em; margin-bottom: 5px;"><strong>${healer.name}</strong> stabilizing <strong>${target.name}</strong></div>
            <div style="color: #aaa; font-size: 0.9em;">Using ${stabilizationSkill.name} vs Injury Severity</div>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
            <div style="text-align: center; flex: 1;">
              <div style="color: #6bb6ff; font-weight: bold; font-size: 1.2em;">${healerTotal}</div>
              <div style="color: #aaa; font-size: 0.8em;">${healerFormula}</div>
              <div style="color: #6bb6ff; font-size: 0.9em;">${stabilizationSkill.name}</div>
            </div>
            <div style="text-align: center; font-size: 1.5em; color: #ff8844;">VS</div>
            <div style="text-align: center; flex: 1;">
              <div style="color: #ff8844; font-weight: bold; font-size: 1.2em;">${injuryTotal}</div>
              <div style="color: #aaa; font-size: 0.8em;">1d${injuryDie}</div>
              <div style="color: #ff8844; font-size: 0.9em;">Injury Die (Penalty ${totalInjuryPenalty})</div>
            </div>
          </div>
          <div style="text-align: center; color: ${success ? '#6bb66b' : '#cc6666'}; font-weight: bold;">
            ${success ? 'Injury stabilized! Will improve by 1 level per CORE REST.' : 'Stabilization failed! Injury will worsen by 1 level each CORE REST until stabilized.'}
          </div>
        </div>
      `;
      
      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker({actor: healer})
      });
      
    } catch (error) {
      console.error("CLASH: Error displaying stabilization results:", error);
    }
  }

  /**
   * Display healing results
   */
  static async displayHealingResults({healer, target, healingTechnique, healerTotal, injuryTotal, success, healerFormula, injuryDie, healingAmount, healerExhaustionCost, recipientExhaustionCost}) {
    try {
      const content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid ${success ? '#6bb66b' : '#cc6666'}; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h2 style="color: ${success ? '#6bb66b' : '#cc6666'}; margin: 0 0 10px 0; text-align: center;">${success ? '✨' : '❌'} POWERED HEALING ${success ? 'SUCCESS' : 'FAILURE'}</h2>
          <div style="text-align: center; margin-bottom: 15px;">
            <div style="font-size: 1.1em; margin-bottom: 5px;"><strong>${healer.name}</strong> ${success ? 'heals' : 'attempts to heal'} <strong>${target.name}</strong></div>
            <div style="color: #aaa; font-size: 0.9em;">Using ${healingTechnique.name}</div>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
            <div style="text-align: center; flex: 1;">
              <div style="color: #6bb6ff; font-weight: bold; font-size: 1.2em;">${healerTotal}</div>
              <div style="color: #aaa; font-size: 0.8em;">${healerFormula}</div>
              <div style="color: #6bb6ff; font-size: 0.9em;">${healingTechnique.name}</div>
            </div>
            <div style="text-align: center; font-size: 1.5em; color: #ff8844;">VS</div>
            <div style="text-align: center; flex: 1;">
              <div style="color: #ff8844; font-weight: bold; font-size: 1.2em;">${injuryTotal}</div>
              <div style="color: #aaa; font-size: 0.8em;">1d${injuryDie}</div>
              <div style="color: #ff8844; font-size: 0.9em;">Injury Die</div>
            </div>
          </div>
          ${success ? `
            <div style="text-align: center; color: #6bb66b; font-weight: bold; margin-bottom: 10px;">
              Healed ${healingAmount} penalty level(s)!
            </div>
            <div style="text-align: center; color: #aaa; font-size: 0.9em;">
              Exhaustion costs: Healer +${healerExhaustionCost}, ${healer === target ? 'Self' : 'Recipient'} +${recipientExhaustionCost}
            </div>
          ` : `
            <div style="text-align: center; color: #cc6666; font-weight: bold;">
              Healing failed! No effect.
            </div>
          `}
        </div>
      `;
      
      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker({actor: healer})
      });
      
    } catch (error) {
      console.error("CLASH: Error displaying healing results:", error);
    }
  }

  /**
   * Apply stabilization success
   */
  static async applyStabilizationSuccess(target, injury) {
    try {
      // Mark injury as stabilized
      await this.updateInjury(target, injury, injury.penalty || 1, false, true);
      ui.notifications.info(`Injury stabilized! ${target.name}'s injury will improve with rest.`);
    } catch (error) {
      console.error("CLASH: Error applying stabilization success:", error);
    }
  }

  /**
   * Apply stabilization failure
   */
  static async applyStabilizationFailure(target, injury) {
    try {
      // Mark injury as failed stabilization
      await this.updateInjury(target, injury, injury.penalty || 1, false, false, true);
      ui.notifications.warn(`Stabilization failed! ${target.name}'s injury will worsen without proper care.`);
    } catch (error) {
      console.error("CLASH: Error applying stabilization failure:", error);
    }
  }

  /**
   * Update injury data
   */
  static async updateInjury(target, injury, newPenalty, healed = false, stabilized = false, stabilizationFailed = false) {
    try {
      const injuries = target.system.injuries || [];
      const injuryIndex = injuries.findIndex(i => i.id === injury.id);
      
      if (injuryIndex >= 0) {
        const updatedInjury = {
          ...injuries[injuryIndex],
          penalty: newPenalty,
          healed: healed,
          stabilized: stabilized,
          stabilizationFailed: stabilizationFailed
        };
        
        injuries[injuryIndex] = updatedInjury;
        
        // Recalculate total injury penalty
        const totalPenalty = injuries.reduce((sum, i) => sum + i.penalty, 0);
        
        // Update actor with new injuries and total penalty
        await target.update({
          "system.injuries": injuries,
          "system.resources.injuryPenalty": totalPenalty
        });
      }
    } catch (error) {
      console.error("CLASH: Error updating injury:", error);
    }
  }

  /**
   * Treat injury dialog
   */
  static async treatInjury(actor, injuryId) {
    try {
      if (!actor || !injuryId) {
        ui.notifications.warn("Missing actor or injury ID for treatment.");
        return;
      }

      const injury = actor.system.injuries?.find(i => i.id === injuryId);
      if (!injury) {
        ui.notifications.warn("Injury not found.");
        return;
      }

      // Find stabilization skills
      const stabilizationSkills = actor.items.filter(i => 
        i.type === "skill" && i.system.category === "stabilization"
      );

      if (stabilizationSkills.length === 0) {
        ui.notifications.warn("No stabilization skills available.");
        return;
      }

      // Show stabilization dialog
      await this.showStabilizationDialog(actor, injury, stabilizationSkills);
      
    } catch (error) {
      console.error("CLASH: Error in treatInjury:", error);
      ui.notifications.error("Failed to treat injury. Please try again.");
    }
  }

  /**
   * Show stabilization dialog
   */
  static async showStabilizationDialog(actor, injury, stabilizationSkills) {
    try {
      const skillOptions = stabilizationSkills.map(skill => 
        `<option value="${skill.id}">${skill.name} (${skill.system.level}d${CLASHUtils.attributeDie(actor, skill.system.attribute)})</option>`
      ).join('');

      return new Promise((resolve) => {
        let submitted = false;
        
        new Dialog({
          title: `Stabilize ${injury.description}`,
          content: `
            <form>
              <div class="form-group">
                <label>Choose Stabilization Skill</label>
                <select name="stabilizationSkill">
                  ${skillOptions}
                </select>
              </div>
            </form>
          `,
          buttons: {
            stabilize: {
              label: "Stabilize",
              callback: async (html) => {
                submitted = true;
                const skillId = html.find('[name="stabilizationSkill"]').val();
                const skill = stabilizationSkills.find(s => s.id === skillId);
                
                if (skill) {
                  await this.performStabilization(actor, actor, skill, injury);
                }
                resolve();
              }
            },
            cancel: {
              label: "Cancel",
              callback: () => resolve()
            }
          },
          close: () => { if (!submitted) resolve(); }
        }).render(true);
      });
      
    } catch (error) {
      console.error("CLASH: Error in showStabilizationDialog:", error);
    }
  }
}
