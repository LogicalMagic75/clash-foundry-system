/**
 * CLASH System - GM Management Module
 * Handles GM tools for manually managing NPC injuries and exhaustion
 */

import { CLASHUtils } from './utils.js';
import { CLASHInjuries } from './injuries.js';

export class CLASHGMManagement {
  /**
   * GM: Open injury management dialog for an actor
   */
  static async manageInjuries(actor = null) {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can access injury management.");
        return;
      }

      // If no actor specified, let GM choose
      if (!actor) {
        await this.selectActorForInjuryManagement();
        return;
      }

      await this.showInjuryManagementDialog(actor);
      
    } catch (error) {
      console.error("CLASH: Error in manageInjuries:", error);
      ui.notifications.error("Failed to open injury management. Please try again.");
    }
  }

  /**
   * GM: Open exhaustion management dialog for an actor
   */
  static async manageExhaustion(actor = null) {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can access exhaustion management.");
        return;
      }

      // If no actor specified, let GM choose
      if (!actor) {
        await this.selectActorForExhaustionManagement();
        return;
      }

      await this.showExhaustionManagementDialog(actor);
      
    } catch (error) {
      console.error("CLASH: Error in manageExhaustion:", error);
      ui.notifications.error("Failed to open exhaustion management. Please try again.");
    }
  }

  /**
   * GM: Reset all injuries for an actor
   */
  static async resetAllInjuries(actor) {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can reset injuries.");
        return;
      }

      if (!actor) {
        ui.notifications.warn("No actor specified for injury reset.");
        return;
      }

      // Clear all injuries
      await actor.update({
        "system.injuries": [],
        "system.resources.injuryPenalty": 0
      });

      ui.notifications.info(`All injuries cleared for ${actor.name}.`);
      
    } catch (error) {
      console.error("CLASH: Error resetting injuries:", error);
      ui.notifications.error("Failed to reset injuries. Please try again.");
    }
  }

  /**
   * GM: Reset exhaustion for an actor
   */
  static async resetExhaustion(actor) {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can reset exhaustion.");
        return;
      }

      if (!actor) {
        ui.notifications.warn("No actor specified for exhaustion reset.");
        return;
      }

      // Reset exhaustion to 0
      await actor.update({
        "system.resources.exhaustionPoints": 0
      });

      ui.notifications.info(`Exhaustion reset for ${actor.name}.`);
      
    } catch (error) {
      console.error("CLASH: Error resetting exhaustion:", error);
      ui.notifications.error("Failed to reset exhaustion. Please try again.");
    }
  }

  /**
   * GM: Add custom injury to an actor
   */
  static async addCustomInjury(actor, severity, penalty, description = "") {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can add custom injuries.");
        return;
      }

      if (!actor || !severity || !penalty) {
        ui.notifications.warn("Missing required parameters for custom injury.");
        return;
      }

      // Calculate injury die based on penalty
      const injuryDie = CLASHUtils.getInjuryDieSize(penalty);

      // Create custom injury
      const injury = {
        id: CLASHUtils.generateId(),
        description: description || `${severity} injury (GM added)`,
        severity: severity,
        penalty: penalty,
        injuryDie: injuryDie,
        treated: false,
        stabilized: false,
        healed: false,
        timestamp: foundry.utils.randomID()
      };

      // Add injury to actor
      const injuries = actor.system.injuries || [];
      injuries.push(injury);
      
      // Calculate new total injury penalty
      const totalPenalty = injuries.reduce((sum, i) => sum + i.penalty, 0);
      
      // Update actor
      await actor.update({
        "system.injuries": injuries,
        "system.resources.injuryPenalty": totalPenalty
      });

      ui.notifications.info(`Custom ${severity} injury added to ${actor.name} (Penalty: -${penalty}).`);
      
    } catch (error) {
      console.error("CLASH: Error adding custom injury:", error);
      ui.notifications.error("Failed to add custom injury. Please try again.");
    }
  }

  /**
   * GM: Set custom exhaustion for an actor
   */
  static async setCustomExhaustion(actor, points) {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can set custom exhaustion.");
        return;
      }

      if (!actor || points < 0) {
        ui.notifications.warn("Invalid parameters for custom exhaustion.");
        return;
      }

      // Clamp exhaustion to maximum of 12
      const clampedPoints = Math.min(12, Math.max(0, points));

      // Update actor
      await actor.update({
        "system.resources.exhaustionPoints": clampedPoints
      });

      ui.notifications.info(`Exhaustion set to ${clampedPoints} for ${actor.name}.`);
      
    } catch (error) {
      console.error("CLASH: Error setting custom exhaustion:", error);
      ui.notifications.error("Failed to set custom exhaustion. Please try again.");
    }
  }

  /**
   * Select actor for injury management
   */
  static async selectActorForInjuryManagement() {
    try {
      const actors = game.actors.filter(a => a.type === "character" || a.type === "npc");
      
      if (actors.length === 0) {
        ui.notifications.warn("No actors found for injury management.");
        return;
      }

      const actorOptions = actors.map(actor => 
        `<option value="${actor.id}">${actor.name} (${actor.type})</option>`
      ).join('');

      new Dialog({
        title: "GM: Select Actor for Injury Management",
        content: `
          <form>
            <div class="form-group">
              <label>Select Actor</label>
              <select name="actorId" required>
                <option value="">Choose an actor...</option>
                ${actorOptions}
              </select>
            </div>
          </form>
        `,
        buttons: {
          manage: {
            label: "Manage Injuries",
            callback: async html => {
              const actorId = html.find('[name="actorId"]').val();
              if (!actorId) {
                ui.notifications.warn("Please select an actor.");
                return;
              }
              
              const actor = game.actors.get(actorId);
              if (actor) {
                await this.showInjuryManagementDialog(actor);
              }
            }
          },
          cancel: {
            label: "Cancel"
          }
        }
      }).render(true);
      
    } catch (error) {
      console.error("CLASH: Error selecting actor for injury management:", error);
    }
  }

  /**
   * Select actor for exhaustion management
   */
  static async selectActorForExhaustionManagement() {
    try {
      const actors = game.actors.filter(a => a.type === "character" || a.type === "npc");
      
      if (actors.length === 0) {
        ui.notifications.warn("No actors found for exhaustion management.");
        return;
      }

      const actorOptions = actors.map(actor => 
        `<option value="${actor.id}">${actor.name} (${actor.type})</option>`
      ).join('');

      new Dialog({
        title: "GM: Select Actor for Exhaustion Management",
        content: `
          <form>
            <div class="form-group">
              <label>Select Actor</label>
              <select name="actorId" required>
                <option value="">Choose an actor...</option>
                ${actorOptions}
              </select>
            </div>
          </form>
        `,
        buttons: {
          manage: {
            label: "Manage Exhaustion",
            callback: async html => {
              const actorId = html.find('[name="actorId"]').val();
              if (!actorId) {
                ui.notifications.warn("Please select an actor.");
                return;
              }
              
              const actor = game.actors.get(actorId);
              if (actor) {
                await this.showExhaustionManagementDialog(actor);
              }
            }
          },
          cancel: {
            label: "Cancel"
          }
        }
      }).render(true);
      
    } catch (error) {
      console.error("CLASH: Error selecting actor for exhaustion management:", error);
    }
  }

  /**
   * Show injury management dialog
   */
  static async showInjuryManagementDialog(actor) {
    try {
      const injuries = actor.system.injuries || [];
      const totalPenalty = CLASHInjuries.getTotalInjuryPenalty(actor);

      let injuryList = "";
      if (injuries.length === 0) {
        injuryList = "<div style='color: #aaa; font-style: italic;'>No injuries</div>";
      } else {
        injuryList = injuries.map((injury, index) => `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 5px; background: rgba(255, 255, 255, 0.05); border-radius: 3px; margin: 3px 0;">
            <div>
              <strong>${injury.severity}</strong> - ${injury.description}
              <br><small style="color: #aaa;">Penalty: -${injury.penalty}</small>
            </div>
            <button type="button" class="delete-small-btn" onclick="game.clash.gmManagement.removeSpecificInjury('${actor.id}', '${injury.id}')" title="Remove Injury">×</button>
          </div>
        `).join('');
      }

      new Dialog({
        title: `GM: Manage Injuries - ${actor.name}`,
        content: `
          <div style="margin-bottom: 15px;">
            <h3>Current Injuries</h3>
            <div style="margin-bottom: 10px;">
              <strong>Total Injury Penalty: -${totalPenalty}</strong>
            </div>
            <div style="max-height: 200px; overflow-y: auto; border: 1px solid rgba(255, 255, 255, 0.1); padding: 10px; border-radius: 4px;">
              ${injuryList}
            </div>
          </div>
          
          <div style="margin-bottom: 15px;">
            <h3>Add Custom Injury</h3>
            <form id="customInjuryForm">
              <div class="form-group">
                <label>Severity</label>
                <select name="severity" required>
                  <option value="Minor">Minor</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Serious">Serious</option>
                  <option value="Severe">Severe</option>
                  <option value="Critical">Critical</option>
                  <option value="Lethal">Lethal</option>
                </select>
              </div>
              <div class="form-group">
                <label>Penalty</label>
                <input type="number" name="penalty" min="1" max="6" value="1" required/>
              </div>
              <div class="form-group">
                <label>Description (optional)</label>
                <input type="text" name="description" placeholder="e.g., Broken leg, Concussion, etc."/>
              </div>
            </form>
          </div>
        `,
        buttons: {
          addInjury: {
            label: "Add Injury",
            callback: async html => {
              const severity = html.find('[name="severity"]').val();
              const penalty = parseInt(html.find('[name="penalty"]').val());
              const description = html.find('[name="description"]').val();
              
              if (!severity || !penalty) {
                ui.notifications.warn("Please fill in all required fields.");
                return;
              }
              
              await this.addCustomInjury(actor, severity, penalty, description);
            }
          },
          resetAll: {
            label: "Reset All Injuries",
            callback: async () => {
              await this.resetAllInjuries(actor);
            }
          },
          close: {
            label: "Close"
          }
        }
      }).render(true);
      
    } catch (error) {
      console.error("CLASH: Error showing injury management dialog:", error);
    }
  }

  /**
   * Show exhaustion management dialog
   */
  static async showExhaustionManagementDialog(actor) {
    try {
      const currentExhaustion = CLASHInjuries.getTotalExhaustion(actor);
      const exhaustionPenalty = CLASHUtils.calculateExhaustionPenalty(currentExhaustion);

      new Dialog({
        title: `GM: Manage Exhaustion - ${actor.name}`,
        content: `
          <div style="margin-bottom: 15px;">
            <h3>Current Exhaustion</h3>
            <div style="margin-bottom: 10px;">
              <strong>Exhaustion Points: ${currentExhaustion}</strong>
              <br><small style="color: #aaa;">Penalty: -${exhaustionPenalty}</small>
            </div>
          </div>
          
          <div style="margin-bottom: 15px;">
            <h3>Modify Exhaustion</h3>
            <form id="exhaustionForm">
              <div class="form-group">
                <label>Set Exhaustion Points (0-12)</label>
                <input type="number" name="exhaustionPoints" min="0" max="12" value="${currentExhaustion}" required/>
              </div>
            </form>
          </div>
        `,
        buttons: {
          setExhaustion: {
            label: "Set Exhaustion",
            callback: async html => {
              const points = parseInt(html.find('[name="exhaustionPoints"]').val());
              
              if (isNaN(points) || points < 0) {
                ui.notifications.warn("Please enter a valid exhaustion value (0-12).");
                return;
              }
              
              await this.setCustomExhaustion(actor, points);
            }
          },
          reset: {
            label: "Reset to 0",
            callback: async () => {
              await this.resetExhaustion(actor);
            }
          },
          close: {
            label: "Close"
          }
        }
      }).render(true);
      
    } catch (error) {
      console.error("CLASH: Error showing exhaustion management dialog:", error);
    }
  }

  /**
   * Remove specific injury by ID
   */
  static async removeSpecificInjury(actorId, injuryId) {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can remove injuries.");
        return;
      }

      const actor = game.actors.get(actorId);
      if (!actor) {
        ui.notifications.warn("Actor not found.");
        return;
      }

      await CLASHInjuries.removeInjury(actor, injuryId);
      ui.notifications.info(`Injury removed from ${actor.name}.`);
      
    } catch (error) {
      console.error("CLASH: Error removing specific injury:", error);
      ui.notifications.error("Failed to remove injury. Please try again.");
    }
  }

  /**
   * GM: Manually adjust attribute die sizes
   */
  static async adjustAttributeDie(actor = null) {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can adjust attribute dice.");
        return;
      }

      if (!actor) {
        ui.notifications.warn("No actor selected.");
        return;
      }

      const result = await new Promise((resolve) => {
        let submitted = false;
        const attributes = ['force', 'resilience', 'deftness', 'reason', 'will', 'acuity'];

        new Dialog({
          title: `Adjust Attributes: ${actor.name}`,
          content: `
            <div style="max-height: 400px; overflow-y: auto;">
              <p style="margin-bottom: 15px;">Manually adjust attribute die sizes for <strong>${actor.name}</strong>.</p>
              <form>
                ${attributes.map(attr => {
                  const currentDie = actor.system?.attributes?.[attr]?.die || 6;
                  return `
                    <div class="form-group" style="margin-bottom: 10px;">
                      <label style="font-weight: bold;">${attr.charAt(0).toUpperCase() + attr.slice(1)}</label>
                      <select name="${attr}" style="width: 100%;">
                        <option value="4" ${currentDie === 4 ? 'selected' : ''}>d4</option>
                        <option value="6" ${currentDie === 6 ? 'selected' : ''}>d6</option>
                        <option value="8" ${currentDie === 8 ? 'selected' : ''}>d8</option>
                        <option value="10" ${currentDie === 10 ? 'selected' : ''}>d10</option>
                        <option value="12" ${currentDie === 12 ? 'selected' : ''}>d12</option>
                        <option value="20" ${currentDie === 20 ? 'selected' : ''}>d20</option>
                      </select>
                    </div>
                  `;
                }).join('')}
              </form>
            </div>
          `,
          buttons: {
            apply: {
              label: 'Apply Changes',
              callback: html => {
                submitted = true;
                const updates = {};
                attributes.forEach(attr => {
                  const newDie = parseInt(html.find(`[name="${attr}"]`).val());
                  updates[`system.attributes.${attr}.die`] = newDie;
                });
                resolve(updates);
              }
            },
            cancel: {
              label: 'Cancel',
              callback: () => resolve(null)
            }
          },
          default: 'apply',
          close: () => { if (!submitted) resolve(null); }
        }, {
          width: 500,
          height: 'auto',
          resizable: true
        }).render(true);
      });

      if (!result) return;

      await actor.update(result);
      ui.notifications.info(`Updated attributes for ${actor.name}`);

    } catch (error) {
      console.error("CLASH: Error in adjustAttributeDie:", error);
      ui.notifications.error("Failed to adjust attributes.");
    }
  }

  /**
   * GM: Manually adjust skill/technique levels
   */
  static async adjustSkillLevel(actor = null) {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can adjust skill levels.");
        return;
      }

      if (!actor) {
        ui.notifications.warn("No actor selected.");
        return;
      }

      const skills = actor.items.filter(i => i.type === 'skill' || i.type === 'technique');

      if (skills.length === 0) {
        ui.notifications.warn(`${actor.name} has no skills or techniques.`);
        return;
      }

      const result = await new Promise((resolve) => {
        let submitted = false;

        new Dialog({
          title: `Adjust Skill Levels: ${actor.name}`,
          content: `
            <div style="max-height: 400px; overflow-y: auto;">
              <p style="margin-bottom: 15px;">Manually adjust skill/technique levels for <strong>${actor.name}</strong>.</p>
              <form>
                ${skills.map(item => `
                  <div class="form-group" style="margin-bottom: 10px;">
                    <label style="font-weight: bold;">${item.name} (${item.type})</label>
                    <input type="number" name="${item.id}" value="${item.system?.level || 2}" min="1" max="6" style="width: 100%;"/>
                  </div>
                `).join('')}
              </form>
            </div>
          `,
          buttons: {
            apply: {
              label: 'Apply Changes',
              callback: html => {
                submitted = true;
                const updates = [];
                skills.forEach(item => {
                  const newLevel = parseInt(html.find(`[name="${item.id}"]`).val());
                  if (newLevel !== item.system?.level) {
                    updates.push({
                      _id: item.id,
                      'system.level': newLevel
                    });
                  }
                });
                resolve(updates);
              }
            },
            cancel: {
              label: 'Cancel',
              callback: () => resolve(null)
            }
          },
          default: 'apply',
          close: () => { if (!submitted) resolve(null); }
        }, {
          width: 600,
          height: 600,
          resizable: true
        }).render(true);
      });

      if (!result || result.length === 0) return;

      await actor.updateEmbeddedDocuments('Item', result);
      ui.notifications.info(`Updated skill levels for ${actor.name}`);

    } catch (error) {
      console.error("CLASH: Error in adjustSkillLevel:", error);
      ui.notifications.error("Failed to adjust skill levels.");
    }
  }

  /**
   * GM: Bulk clear all successes for an actor
   */
  static async clearAllSuccesses(actor = null) {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can clear successes.");
        return;
      }

      if (!actor) {
        ui.notifications.warn("No actor selected.");
        return;
      }

      const skills = actor.items.filter(i => i.type === 'skill' || i.type === 'technique');
      const attributes = ['force', 'resilience', 'deftness', 'reason', 'will', 'acuity'];

      // Count how many successes will be cleared
      let itemSuccessCount = 0;
      let attrSuccessCount = 0;

      skills.forEach(item => {
        if ((item.system?.successes || 0) > 0) itemSuccessCount++;
      });

      attributes.forEach(attr => {
        if ((actor.system?.attributes?.[attr]?.successes || 0) > 0) attrSuccessCount++;
      });

      const totalToClear = itemSuccessCount + attrSuccessCount;

      if (totalToClear === 0) {
        ui.notifications.info(`${actor.name} has no successes to clear.`);
        return;
      }

      // Confirmation dialog
      const confirmed = await Dialog.confirm({
        title: 'Clear All Successes',
        content: `
          <div style="margin-bottom: 15px;">
            <p><strong>⚠️ Warning:</strong> This will clear all success counts for <strong>${actor.name}</strong>.</p>
            <div style="background: rgba(255, 170, 0, 0.1); border: 1px solid #ffaa00; border-radius: 4px; padding: 10px; margin: 10px 0;">
              <strong>Items to clear:</strong><br/>
              • Skills/Techniques: ${itemSuccessCount}<br/>
              • Untrained Attributes: ${attrSuccessCount}<br/>
              <strong>Total: ${totalToClear}</strong>
            </div>
            <p style="color: #aaa; font-size: 0.9em;">This action cannot be undone. Use this at the start of a new session or after breakthroughs have been processed.</p>
          </div>
        `,
        yes: () => true,
        no: () => false
      });

      if (!confirmed) return;

      // Clear all item successes
      const itemUpdates = skills.map(item => ({
        _id: item.id,
        'system.successes': 0
      }));

      // Clear all attribute successes
      const actorUpdates = {};
      attributes.forEach(attr => {
        actorUpdates[`system.attributes.${attr}.successes`] = 0;
      });

      // Apply updates
      if (itemUpdates.length > 0) {
        await actor.updateEmbeddedDocuments('Item', itemUpdates);
      }

      if (Object.keys(actorUpdates).length > 0) {
        await actor.update(actorUpdates);
      }

      ui.notifications.info(`✓ Cleared all successes for ${actor.name}`);

      // Post to chat
      await ChatMessage.create({
        content: `
          <div style="background: rgba(74, 158, 255, 0.1); border: 1px solid #4a9eff; border-radius: 4px; padding: 10px; text-align: center;">
            <strong>${actor.name}</strong> - All successes cleared by GM<br/>
            <span style="color: #aaa; font-size: 0.9em;">${totalToClear} success counters reset to 0</span>
          </div>
        `,
        whisper: [game.user.id]
      });

    } catch (error) {
      console.error("CLASH: Error in clearAllSuccesses:", error);
      ui.notifications.error("Failed to clear successes.");
    }
  }

  /**
   * GM: Clear all successes for all player characters (party-wide)
   */
  static async clearAllPartySuccesses() {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can clear party successes.");
        return;
      }

      const playerCharacters = game.actors.filter(a => a.type === 'character');

      if (playerCharacters.length === 0) {
        ui.notifications.warn("No player characters found.");
        return;
      }

      // Count total successes across all characters
      let totalCharactersWithSuccesses = 0;
      let totalSuccessesToClear = 0;

      playerCharacters.forEach(actor => {
        const skills = actor.items.filter(i => i.type === 'skill' || i.type === 'technique');
        const attributes = ['force', 'resilience', 'deftness', 'reason', 'will', 'acuity'];
        
        let actorHasSuccesses = false;

        skills.forEach(item => {
          if ((item.system?.successes || 0) > 0) {
            totalSuccessesToClear++;
            actorHasSuccesses = true;
          }
        });

        attributes.forEach(attr => {
          if ((actor.system?.attributes?.[attr]?.successes || 0) > 0) {
            totalSuccessesToClear++;
            actorHasSuccesses = true;
          }
        });

        if (actorHasSuccesses) totalCharactersWithSuccesses++;
      });

      if (totalSuccessesToClear === 0) {
        ui.notifications.info("No party members have successes to clear.");
        return;
      }

      // Confirmation dialog
      const confirmed = await Dialog.confirm({
        title: 'Clear All Party Successes',
        content: `
          <div style="margin-bottom: 15px;">
            <h3 style="color: #ffaa00; margin-bottom: 10px;">⚠️ Warning: Party-Wide Clear</h3>
            <p>This will clear <strong>all success counts</strong> for <strong>all player characters</strong>.</p>
            <div style="background: rgba(255, 170, 0, 0.1); border: 2px solid #ffaa00; border-radius: 4px; padding: 15px; margin: 15px 0;">
              <strong>Summary:</strong><br/>
              • Characters affected: <strong>${totalCharactersWithSuccesses}</strong> of ${playerCharacters.length}<br/>
              • Total successes to clear: <strong>${totalSuccessesToClear}</strong>
            </div>
            <p style="color: #aaa; font-size: 0.9em;">This action cannot be undone. Typically used at the start of a new session after breakthroughs have been processed.</p>
          </div>
        `,
        yes: () => true,
        no: () => false
      });

      if (!confirmed) return;

      // Clear successes for each character
      let clearedCount = 0;
      for (const actor of playerCharacters) {
        const skills = actor.items.filter(i => i.type === 'skill' || i.type === 'technique');
        const attributes = ['force', 'resilience', 'deftness', 'reason', 'will', 'acuity'];

        // Clear item successes
        const itemUpdates = skills.filter(item => (item.system?.successes || 0) > 0).map(item => ({
          _id: item.id,
          'system.successes': 0
        }));

        // Clear attribute successes
        const actorUpdates = {};
        let hasAttrUpdates = false;
        attributes.forEach(attr => {
          if ((actor.system?.attributes?.[attr]?.successes || 0) > 0) {
            actorUpdates[`system.attributes.${attr}.successes`] = 0;
            hasAttrUpdates = true;
          }
        });

        // Apply updates if any
        if (itemUpdates.length > 0 || hasAttrUpdates) {
          if (itemUpdates.length > 0) {
            await actor.updateEmbeddedDocuments('Item', itemUpdates);
          }
          if (hasAttrUpdates) {
            await actor.update(actorUpdates);
          }
          clearedCount++;
        }
      }

      ui.notifications.info(`✓ Cleared all successes for ${clearedCount} character(s)`);

      // Post to chat
      await ChatMessage.create({
        content: `
          <div style="background: rgba(74, 158, 255, 0.1); border: 2px solid #4a9eff; border-radius: 4px; padding: 15px; text-align: center;">
            <h3 style="color: #4a9eff; margin: 0 0 10px 0;">🧹 Party Successes Cleared</h3>
            <strong>GM cleared all success counters for the party</strong><br/>
            <div style="margin-top: 10px; color: #aaa; font-size: 0.9em;">
              ${clearedCount} character(s) affected<br/>
              ${totalSuccessesToClear} success counters reset to 0
            </div>
          </div>
        `
      });

    } catch (error) {
      console.error("CLASH: Error in clearAllPartySuccesses:", error);
      ui.notifications.error("Failed to clear party successes.");
    }
  }

  /**
   * GM: Manually adjust successes on skills/techniques/attributes
   */
  static async adjustSuccesses(actor = null) {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can adjust successes.");
        return;
      }

      if (!actor) {
        ui.notifications.warn("No actor selected.");
        return;
      }

      const skills = actor.items.filter(i => i.type === 'skill' || i.type === 'technique');
      const attributes = ['force', 'resilience', 'deftness', 'reason', 'will', 'acuity'];

      const result = await new Promise((resolve) => {
        let submitted = false;

        new Dialog({
          title: `Adjust Successes: ${actor.name}`,
          content: `
            <div style="max-height: 500px; overflow-y: auto;">
              <p style="margin-bottom: 15px;">Manually adjust success counts for <strong>${actor.name}</strong>.</p>
              
              <h4 style="margin: 15px 0 10px 0; color: #4a9eff;">Skills & Techniques</h4>
              <form>
                ${skills.length > 0 ? skills.map(item => `
                  <div class="form-group" style="margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between;">
                    <label style="flex: 1;">${item.name}</label>
                    <input type="number" name="item_${item.id}" value="${item.system?.successes || 0}" min="0" max="99" style="width: 80px;"/>
                  </div>
                `).join('') : '<p style="color: #aaa; font-style: italic;">No skills or techniques</p>'}
                
                <h4 style="margin: 20px 0 10px 0; color: #4a9eff;">Untrained Attributes</h4>
                ${attributes.map(attr => {
                  const successes = actor.system?.attributes?.[attr]?.successes || 0;
                  return `
                    <div class="form-group" style="margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between;">
                      <label style="flex: 1;">${attr.charAt(0).toUpperCase() + attr.slice(1)}</label>
                      <input type="number" name="attr_${attr}" value="${successes}" min="0" max="99" style="width: 80px;"/>
                    </div>
                  `;
                }).join('')}
              </form>
            </div>
          `,
          buttons: {
            apply: {
              label: 'Apply Changes',
              callback: html => {
                submitted = true;
                const itemUpdates = [];
                const actorUpdates = {};

                skills.forEach(item => {
                  const newSuccesses = parseInt(html.find(`[name="item_${item.id}"]`).val());
                  if (newSuccesses !== (item.system?.successes || 0)) {
                    itemUpdates.push({
                      _id: item.id,
                      'system.successes': newSuccesses
                    });
                  }
                });

                attributes.forEach(attr => {
                  const newSuccesses = parseInt(html.find(`[name="attr_${attr}"]`).val());
                  const currentSuccesses = actor.system?.attributes?.[attr]?.successes || 0;
                  if (newSuccesses !== currentSuccesses) {
                    actorUpdates[`system.attributes.${attr}.successes`] = newSuccesses;
                  }
                });

                resolve({ itemUpdates, actorUpdates });
              }
            },
            cancel: {
              label: 'Cancel',
              callback: () => resolve(null)
            }
          },
          default: 'apply',
          close: () => { if (!submitted) resolve(null); }
        }, {
          width: 650,
          height: 650,
          resizable: true
        }).render(true);
      });

      if (!result) return;

      if (result.itemUpdates.length > 0) {
        await actor.updateEmbeddedDocuments('Item', result.itemUpdates);
      }

      if (Object.keys(result.actorUpdates).length > 0) {
        await actor.update(result.actorUpdates);
      }

      ui.notifications.info(`Updated successes for ${actor.name}`);

    } catch (error) {
      console.error("CLASH: Error in adjustSuccesses:", error);
      ui.notifications.error("Failed to adjust successes.");
    }
  }

  /**
   * GM: Open comprehensive progress management panel
   */
  static async manageProgress(actor = null) {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can access progress management.");
        return;
      }

      if (!actor) {
        // Let GM select an actor
        const actors = game.actors.filter(a => a.type === 'character');
        if (actors.length === 0) {
          ui.notifications.warn("No character actors found.");
          return;
        }

        const selectedActor = await new Promise((resolve) => {
          let submitted = false;

          new Dialog({
            title: 'Select Character',
            content: `
              <form>
                <div class="form-group">
                  <label>Select Character</label>
                  <select name="actorId" style="width: 100%;">
                    ${actors.map(a => `<option value="${a.id}">${a.name}</option>`).join('')}
                  </select>
                </div>
              </form>
            `,
            buttons: {
              select: {
                label: 'Select',
                callback: html => {
                  submitted = true;
                  const actorId = html.find('[name="actorId"]').val();
                  resolve(game.actors.get(actorId));
                }
              },
              cancel: {
                label: 'Cancel',
              callback: () => resolve(null)
            }
          },
          close: () => { if (!submitted) resolve(null); }
        }, {
          width: 450,
          height: 'auto'
        }).render(true);
        });

        if (!selectedActor) return;
        actor = selectedActor;
      }

      // Show progress management options
      const choice = await new Promise((resolve) => {
        let submitted = false;
        const breakthrough = actor.system?.progress?.pendingBreakthrough;

        new Dialog({
          title: `Progress Management: ${actor.name}`,
          content: `
            <div style="max-height: 500px; overflow-y: auto; padding: 5px;">
              <div style="margin-bottom: 20px;">
                <h3 style="margin-bottom: 15px; text-align: center; color: #4a9eff;">Progress Management Options</h3>
                ${breakthrough ? `
                  <div style="background: rgba(255, 215, 0, 0.1); border: 2px solid #ffd700; border-radius: 4px; padding: 15px; margin-bottom: 20px;">
                    <strong style="color: #ffd700;">⭐ Pending Breakthrough:</strong><br/>
                    <span style="margin-left: 15px; font-size: 1.1em;">${breakthrough.name}</span><br/>
                    <span style="margin-left: 15px; color: #aaa; font-size: 0.9em;">Attribute: ${breakthrough.attribute}</span>
                  </div>
                ` : '<p style="color: #aaa; font-style: italic; text-align: center; margin-bottom: 20px;">No pending breakthrough</p>'}
              </div>
              
              <div style="display: flex; flex-direction: column; gap: 10px;">
                <button type="button" class="progress-option-btn" data-action="attributes" style="
                  width: 100%;
                  padding: 15px;
                  background: linear-gradient(135deg, #4a9eff 0%, #3a7ecf 100%);
                  border: 2px solid #6bb6ff;
                  border-radius: 6px;
                  color: white;
                  font-size: 1.1em;
                  font-weight: bold;
                  cursor: pointer;
                  text-align: left;
                  transition: all 0.2s;
                ">
                  <div style="display: flex; align-items: center;">
                    <span style="font-size: 1.3em; margin-right: 10px;">🎲</span>
                    <div>
                      <div>Adjust Attributes</div>
                      <div style="font-size: 0.8em; font-weight: normal; opacity: 0.9;">Manually set attribute die sizes (d4 through d20)</div>
                    </div>
                  </div>
                </button>
                
                <button type="button" class="progress-option-btn" data-action="skills" style="
                  width: 100%;
                  padding: 15px;
                  background: linear-gradient(135deg, #4a9eff 0%, #3a7ecf 100%);
                  border: 2px solid #6bb6ff;
                  border-radius: 6px;
                  color: white;
                  font-size: 1.1em;
                  font-weight: bold;
                  cursor: pointer;
                  text-align: left;
                  transition: all 0.2s;
                ">
                  <div style="display: flex; align-items: center;">
                    <span style="font-size: 1.3em; margin-right: 10px;">📊</span>
                    <div>
                      <div>Adjust Skill Levels</div>
                      <div style="font-size: 0.8em; font-weight: normal; opacity: 0.9;">Manually set skill and technique levels (1-6)</div>
                    </div>
                  </div>
                </button>
                
                <button type="button" class="progress-option-btn" data-action="successes" style="
                  width: 100%;
                  padding: 15px;
                  background: linear-gradient(135deg, #4a9eff 0%, #3a7ecf 100%);
                  border: 2px solid #6bb6ff;
                  border-radius: 6px;
                  color: white;
                  font-size: 1.1em;
                  font-weight: bold;
                  cursor: pointer;
                  text-align: left;
                  transition: all 0.2s;
                ">
                  <div style="display: flex; align-items: center;">
                    <span style="font-size: 1.3em; margin-right: 10px;">✓</span>
                    <div>
                      <div>Adjust Successes</div>
                      <div style="font-size: 0.8em; font-weight: normal; opacity: 0.9;">Edit individual success counts for skills and attributes</div>
                    </div>
                  </div>
                </button>
                
                <button type="button" class="progress-option-btn" data-action="clearSuccesses" style="
                  width: 100%;
                  padding: 15px;
                  background: linear-gradient(135deg, #ff8844 0%, #e67030 100%);
                  border: 2px solid #ffaa66;
                  border-radius: 6px;
                  color: white;
                  font-size: 1.1em;
                  font-weight: bold;
                  cursor: pointer;
                  text-align: left;
                  transition: all 0.2s;
                ">
                  <div style="display: flex; align-items: center;">
                    <span style="font-size: 1.3em; margin-right: 10px;">🧹</span>
                    <div>
                      <div>Clear All Successes</div>
                      <div style="font-size: 0.8em; font-weight: normal; opacity: 0.9;">Reset all success counts for this character to 0</div>
                    </div>
                  </div>
                </button>
                
                <button type="button" class="progress-option-btn" data-action="training" style="
                  width: 100%;
                  padding: 15px;
                  background: linear-gradient(135deg, #ffd700 0%, #d4af00 100%);
                  border: 2px solid #ffe44d;
                  border-radius: 6px;
                  color: #1a1a1a;
                  font-size: 1.1em;
                  font-weight: bold;
                  cursor: pointer;
                  text-align: left;
                  transition: all 0.2s;
                ">
                  <div style="display: flex; align-items: center;">
                    <span style="font-size: 1.3em; margin-right: 10px;">🎓</span>
                    <div>
                      <div>Trigger Training</div>
                      <div style="font-size: 0.8em; font-weight: normal; opacity: 0.9;">Open training dialog for pending breakthrough</div>
                    </div>
                  </div>
                </button>
                
                <button type="button" class="progress-option-btn" data-action="clear" style="
                  width: 100%;
                  padding: 15px;
                  background: linear-gradient(135deg, #cc6666 0%, #aa5050 100%);
                  border: 2px solid #dd8888;
                  border-radius: 6px;
                  color: white;
                  font-size: 1.1em;
                  font-weight: bold;
                  cursor: pointer;
                  text-align: left;
                  transition: all 0.2s;
                ">
                  <div style="display: flex; align-items: center;">
                    <span style="font-size: 1.3em; margin-right: 10px;">🗑️</span>
                    <div>
                      <div>Clear Breakthrough</div>
                      <div style="font-size: 0.8em; font-weight: normal; opacity: 0.9;">Remove the pending breakthrough (with confirmation)</div>
                    </div>
                  </div>
                </button>
              </div>
            </div>
          `,
          buttons: {
            cancel: {
              label: 'Cancel',
              callback: () => resolve(null)
            }
          },
          render: (html) => {
            // Add hover effects
            html.find('.progress-option-btn').on('mouseenter', function() {
              $(this).css({
                'transform': 'translateX(5px)',
                'box-shadow': '0 4px 8px rgba(0, 0, 0, 0.3)'
              });
            }).on('mouseleave', function() {
              $(this).css({
                'transform': 'translateX(0)',
                'box-shadow': 'none'
              });
            });
            
            // Handle button clicks
            html.find('.progress-option-btn').on('click', function(e) {
              e.preventDefault();
              submitted = true;
              const action = $(this).data('action');
              resolve(action);
              // Close the dialog
              html.closest('.dialog').find('.close').click();
            });
          },
          close: () => { if (!submitted) resolve(null); }
        }, {
          width: 600,
          height: 650,
          resizable: true
        }).render(true);
      });

      if (!choice) return;

      switch (choice) {
        case 'attributes':
          await this.adjustAttributeDie(actor);
          break;
        case 'skills':
          await this.adjustSkillLevel(actor);
          break;
        case 'successes':
          await this.adjustSuccesses(actor);
          break;
        case 'clearSuccesses':
          await this.clearAllSuccesses(actor);
          break;
        case 'training':
          if (game.clash?.showTrainingDialog) {
            await game.clash.showTrainingDialog(actor);
          }
          break;
        case 'clear':
          if (game.clash?.clearBreakthrough) {
            await game.clash.clearBreakthrough(actor);
          }
          break;
      }

    } catch (error) {
      console.error("CLASH: Error in manageProgress:", error);
      ui.notifications.error("Failed to manage progress.");
    }
  }
}
