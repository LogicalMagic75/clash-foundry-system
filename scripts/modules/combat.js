/**
 * CLASH System - Combat Module
 * Handles combat mechanics, defense requests, and CLASH resolution
 * REFACTORED to use CLASHResolver service for proper CLASH mechanics
 */

import { CLASHUtils } from './utils.js';
import { CLASHInjuries } from './injuries.js';
import { CLASH_CONSTANTS } from './constants.js';
import { CLASHResolver } from './services/CLASHResolver.js';
import { ModifierCalculator } from './services/ModifierCalculator.js';

export class CLASHCombat {
  /**
   * Request defense from GM for untrained CLASH
   */
  static async requestDefenseFromGM({attacker, attackItem, attackTotal = null, attackerFormula = null, isUntrained = false}) {
    try {
      if (!attacker || !attackItem) {
        ui.notifications.warn("Missing required parameters for GM defense request.");
        return;
      }

      // Check if GM is available to handle this defense
      const gmUser = game.users.find(u => u.isGM && u.active);
      if (!gmUser) {
        ui.notifications.warn("No active GM available to handle this defense.");
        return;
      }

      const attackerName = attacker.name;
      const attackName = attackItem.name;
      const actionType = isUntrained ? "untrained action" : "action";

      // Get all GM users to whisper to
      const gmUsers = game.users.filter(u => u.isGM);
      const gmUserIds = gmUsers.map(u => u.id);

      // Create response request message for GM (whispered only to GMs)
      const requestMsg = await ChatMessage.create({
        content: `
          <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #ff8844; padding: 15px; border-radius: 8px; margin: 10px 0;">
            <h2 style="color: #ff8844; margin: 0 0 10px 0; text-align: center;">🎯 GM CLASH RESPONSE</h2>
            <div style="text-align: center; margin-bottom: 15px;">
              <div style="font-size: 1.1em; margin-bottom: 5px;"><strong>${attackerName}</strong> attempts ${actionType}</div>
              <div style="color: #aaa; font-size: 0.9em;">Action: ${attackName}</div>
              ${attackerFormula ? `<div style="color: #4a9eff; font-weight: bold; margin-top: 5px;">Attacker Formula: ${attackerFormula}</div>` : ''}
              ${attackTotal ? `<div style="color: #4a9eff; font-weight: bold; margin-top: 5px;">Attacker Total: ${attackTotal}</div>` : ''}
            </div>
            <div style="text-align: center; color: #ff8844; font-weight: bold;">
              GM, please roll opposition dice simultaneously!
            </div>
          </div>
        `,
        whisper: gmUserIds,
        speaker: ChatMessage.getSpeaker({actor: attacker}),
        flags: {
          'clash-system': {
            gmDefenseRequest: {
              attacker: attacker.id,
              attackItem: attackItem,
              attackTotal: attackTotal,
              isUntrained: isUntrained,
              timestamp: foundry.utils.randomID()
            }
          }
        }
      });

      // Create a special chat message that will trigger the GM dialog
      console.log("CLASH: Creating GM dialog trigger message");
      await ChatMessage.create({
        content: `<div style="display: none;">GM_DIALOG_TRIGGER</div>`,
        whisper: gmUserIds,
        flags: {
          'clash-system': {
            gmDialogTrigger: {
              type: "showGMDefenseDialog",
              attacker: attacker.id,
              attackItem: attackItem,
              attackTotal: attackTotal,
              attackerFormula: attackerFormula,
              isUntrained: isUntrained
            }
          }
        }
      });
      console.log("CLASH: GM dialog trigger message sent");

    } catch (error) {
      console.error("CLASH: Error in requestDefenseFromGM:", error);
      ui.notifications.error("Failed to request GM defense. Please try again.");
    }
  }

  /**
   * Show GM defense dialog for untrained CLASH
   */
  static async showGMDefenseDialog({attacker, attackItem, attackTotal = null, attackerFormula = null, isUntrained = false}) {
    try {
      // Only show dialog to GM users
      if (!game.user.isGM) {
        console.log("CLASH: Non-GM user attempted to show GM defense dialog, ignoring");
        return;
      }

      const attackerName = attacker.name;
      const attackName = attackItem.name;
      const actionType = isUntrained ? "untrained action" : "action";

      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: `GM Response - ${actionType}`,
          content: `
            <div style="margin-bottom: 15px;">
              <p><strong>${attackerName}</strong> attempts ${actionType}: <strong>${attackName}</strong></p>
              ${attackerFormula ? `<p>Attacker Formula: <strong style="color: #4a9eff;">${attackerFormula}</strong></p>` : ''}
              ${attackTotal ? `<p>Attacker Total: <strong style="color: #4a9eff;">${attackTotal}</strong></p>` : ''}
            </div>
            <form>
              <div class="form-group">
                <label>Challenge Type</label>
                <select name="challengeType" id="challengeTypeSelect">
                  <option value="combat">Combat (Damage/Injury)</option>
                  <option value="environmental">Environmental (Success/Failure)</option>
                  <option value="social">Social (Influence/Resistance)</option>
                  <option value="investigation">Investigation (Discovery/Clue)</option>
                  <option value="other">Other Challenge</option>
                </select>
              </div>
              
              <div class="form-group">
                <label>Opposition Type</label>
                <select name="defenseType" id="defenseTypeSelect">
                  <option value="skill">Opposing Skill</option>
                  <option value="attribute">Opposing Attribute</option>
                  <option value="fixed">Fixed Difficulty</option>
                  <option value="none">No Opposition (Auto Success)</option>
                </select>
              </div>
              
              <div id="skillDefenseOptions">
                <div class="form-group">
                  <label>Opposing Skill Level</label>
                  <input type="number" name="defenseSkill" value="2" min="1" max="6"/>
                </div>
                <div class="form-group">
                  <label>Opposing Attribute Die</label>
                  <select name="defenseDie">
                    <option value="4">d4</option>
                    <option value="6" selected>d6</option>
                    <option value="8">d8</option>
                    <option value="10">d10</option>
                    <option value="12">d12</option>
                    <option value="20">d20</option>
                  </select>
                </div>
              </div>
              
              <div id="attributeDefenseOptions" style="display: none;">
                <div class="form-group">
                  <label>Opposing Attribute Die</label>
                  <select name="defenseAttributeDie">
                    <option value="4">d4</option>
                    <option value="6" selected>d6</option>
                    <option value="8">d8</option>
                    <option value="10">d10</option>
                    <option value="12">d12</option>
                    <option value="20">d20</option>
                  </select>
                </div>
              </div>
              
              <div id="fixedDefenseOptions" style="display: none;">
                <div class="form-group">
                  <label>Fixed Difficulty Value</label>
                  <input type="number" name="fixedDefense" value="3" min="1" max="20"/>
                </div>
              </div>
              
              <div id="noOppositionOptions" style="display: none;">
                <div class="form-group">
                  <label>Success Description</label>
                  <textarea name="successDescription" rows="3" placeholder="Describe what happens when they succeed..."></textarea>
                </div>
              </div>
              
              <div class="form-group">
                <label>Success Description</label>
                <textarea name="successDescription" rows="2" placeholder="What happens if they succeed? (optional)"></textarea>
              </div>
              
              <div class="form-group">
                <label>Failure Description</label>
                <textarea name="failureDescription" rows="2" placeholder="What happens if they fail? (optional)"></textarea>
              </div>
            </form>
          `,
          buttons: {
            respond: {
              label: "Respond",
              callback: html => { submitted = true; resolve(html); }
            },
            cancel: {
              label: "Cancel",
              callback: () => resolve(null)
            }
          },
          close: () => { if (!submitted) resolve(null); },
          render: (html) => {
            // Add event listener for defense type switching
            html.find('[name="defenseType"]').on('change', function() {
              const defenseType = $(this).val();
              const skillOptions = html.find('#skillDefenseOptions');
              const attributeOptions = html.find('#attributeDefenseOptions');
              const fixedOptions = html.find('#fixedDefenseOptions');
              const noOppositionOptions = html.find('#noOppositionOptions');
              
              skillOptions.hide();
              attributeOptions.hide();
              fixedOptions.hide();
              noOppositionOptions.hide();
              
              if (defenseType === 'skill') {
                skillOptions.show();
              } else if (defenseType === 'attribute') {
                attributeOptions.show();
              } else if (defenseType === 'fixed') {
                fixedOptions.show();
              } else if (defenseType === 'none') {
                noOppositionOptions.show();
              }
            });
          }
        }).render(true);
      });

      if (!dlg) return;

      // Process the response
      const challengeType = dlg.find('[name="challengeType"]').val();
      const defenseType = dlg.find('[name="defenseType"]').val();
      const successDescription = dlg.find('[name="successDescription"]').val() || "";
      const failureDescription = dlg.find('[name="failureDescription"]').val() || "";
      
      let attackerTotal = 0;
      let defenseTotal = 0;
      let isSuccess = false;

      // Roll attacker dice if not already rolled
      if (!attackTotal && attackerFormula) {
        const attackerRoll = await new Roll(attackerFormula).evaluate();
        attackerTotal = attackerRoll.total;
        
        await attackerRoll.toMessage({
          flavor: `Untrained ${attackName} – ${attackerName}`,
          speaker: ChatMessage.getSpeaker({actor: attacker})
        });
      } else {
        attackerTotal = attackTotal;
      }

      if (defenseType === 'none') {
        // No opposition - auto success
        defenseTotal = 0;
        isSuccess = true;
        
        await ChatMessage.create({
          content: `
            <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #4a9eff; padding: 15px; border-radius: 8px; margin: 10px 0;">
              <h3 style="color: #4a9eff; margin: 0 0 10px 0; text-align: center;">✅ SUCCESS</h3>
              <div style="text-align: center; margin-bottom: 10px;">
                <div style="font-size: 1.1em; margin-bottom: 5px;"><strong>${attackerName}</strong> succeeds at <strong>${attackName}</strong></div>
                <div style="color: #aaa; font-size: 0.9em;">Action: ${attackerTotal} vs No Opposition</div>
              </div>
              ${successDescription ? `<div style="text-align: center; color: #4a9eff; font-style: italic;">${successDescription}</div>` : ''}
            </div>
          `,
          speaker: ChatMessage.getSpeaker()
        });
      } else {
        // Calculate opposition
        if (defenseType === 'skill') {
          const skillLevel = Number(dlg.find('[name="defenseSkill"]').val() || 2);
          const die = Number(dlg.find('[name="defenseDie"]').val() || 6);
          const formula = `${skillLevel}d${die}`;
          const roll = await new Roll(formula).evaluate();
          defenseTotal = roll.total;
          
          await roll.toMessage({
            flavor: `GM Opposition (Skill) – ${attackerName}`,
            speaker: ChatMessage.getSpeaker()
          });
        } else if (defenseType === 'attribute') {
          const die = Number(dlg.find('[name="defenseAttributeDie"]').val() || 6);
          const formula = `1d${die}`;
          const roll = await new Roll(formula).evaluate();
          defenseTotal = roll.total;
          
          await roll.toMessage({
            flavor: `GM Opposition (Attribute) – ${attackerName}`,
            speaker: ChatMessage.getSpeaker()
          });
        } else if (defenseType === 'fixed') {
          defenseTotal = Number(dlg.find('[name="fixedDefense"]').val() || 3);
          
          await ChatMessage.create({
            content: `<div style="text-align: center; color: #4a9eff; font-weight: bold;">GM Opposition (Fixed): ${defenseTotal}</div>`,
            speaker: ChatMessage.getSpeaker()
          });
        }

        // Determine success
        isSuccess = attackerTotal > defenseTotal;
        
        // Display result
        const resultColor = isSuccess ? "#4a9eff" : "#ff8844";
        const resultIcon = isSuccess ? "✅" : "❌";
        const resultText = isSuccess ? "SUCCESS" : "FAILURE";
        const resultDescription = isSuccess ? successDescription : failureDescription;
        
        await ChatMessage.create({
          content: `
            <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid ${resultColor}; padding: 15px; border-radius: 8px; margin: 10px 0;">
              <h3 style="color: ${resultColor}; margin: 0 0 10px 0; text-align: center;">${resultIcon} ${resultText}</h3>
              <div style="text-align: center; margin-bottom: 10px;">
                <div style="font-size: 1.1em; margin-bottom: 5px;"><strong>${attackerName}</strong> ${isSuccess ? 'succeeds' : 'fails'} at <strong>${attackName}</strong></div>
                <div style="color: #aaa; font-size: 0.9em;">Action: ${attackerTotal} vs Opposition: ${defenseTotal}</div>
              </div>
              ${resultDescription ? `<div style="text-align: center; color: ${resultColor}; font-style: italic;">${resultDescription}</div>` : ''}
            </div>
          `,
          speaker: ChatMessage.getSpeaker()
        });
      }

      // Handle different challenge types
      if (challengeType === 'combat' && isSuccess) {
        // For combat, apply damage if successful
        const damage = Math.max(1, attackerTotal - defenseTotal);
        await this.applyDamage(null, damage, attackItem); // No specific defender for GM defense
      }

      // Check for untrained skill creation opportunity (only on success)
      if (attackItem && attackItem.name && attackItem.name.startsWith("Untrained ") && isSuccess) {
        const attributeKey = attackItem.system.attribute;
        const attrName = attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1);
        
        // Import and call skill creation
        const { CLASHRolls } = await import('./rolls.js');
        await CLASHRolls.offerSkillCreation(attacker, attributeKey, attrName);
      }

    } catch (error) {
      console.error("CLASH: Error in showGMDefenseDialog:", error);
      ui.notifications.error("Failed to show GM defense dialog. Please try again.");
    }
  }

  /**
   * Request defense from the owner of a defender via flag-based system
   * FIXED: Now properly handles untrained defense when defenseItems is empty
   */
  static async requestDefenseFromOwner({defender, defenseItems, attackerName, attackName, defenderTokenId = null, defenderSceneId = null, attackerFormula = null}) {
    try {
      // CRITICAL FIX: Do NOT return null if defenseItems is empty
      // The defender might have no defense skills and need to use untrained defense
      if (!defender) {
        console.error("CLASH: No defender provided to requestDefenseFromOwner");
        return null;
      }

      const requestId = foundry.utils.randomID();
      
      // Find the defender's owner(s) based on defender type
      let defenderOwners = [];
      
      console.log(`CLASH: Defender ${defender.name} has type: ${defender.type}`);
      console.log(`CLASH: Defender.id: ${defender.id}, Defender.isToken: ${defender.isToken}, Defender.uuid: ${defender.uuid}`);
      console.log(`CLASH: defenderTokenId: ${defenderTokenId}, defenderSceneId: ${defenderSceneId}`);
      
      if (defender.type === "npc") {
        // NPCs should always be controlled by GM
        console.log(`CLASH: NPC detected, routing to GM`);
        const gm = game.users.find(u => u.isGM && u.active);
        if (!gm) {
          ui.notifications.warn(`No active GM to control ${defender.name}!`);
          return null;
        }
        defenderOwners = [gm];
      } else {
        // Player characters should be controlled by their owners
        console.log(`CLASH: Player character detected, finding owners`);
        defenderOwners = game.users.filter(u => !u.isGM && defender.testUserPermission(u, "OWNER"));
        console.log(`CLASH: Found player owners:`, defenderOwners.map(u => u.name));
        
        // If no player owners, send to GM as fallback
        if (defenderOwners.length === 0) {
          console.log(`CLASH: No player owners, falling back to GM`);
          const gm = game.users.find(u => u.isGM && u.active);
          if (!gm) {
            ui.notifications.warn(`No active GM to control ${defender.name}!`);
            return null;
          }
          defenderOwners = [gm];
        }
      }
      
      console.log(`CLASH: Final defender owners:`, defenderOwners.map(u => u.name));
      
      // Store the defense request on each owner's User (they can read/write their own user flags)
      const requestData = {
        requestId: requestId,
        defenderId: defender.id,
        defenderTokenId: defenderTokenId,
        defenderSceneId: defenderSceneId,
        defenseItems: defenseItems.map(i => ({id: i.id, name: i.name})),
        attackerName: attackerName,
        attackName: attackName,
        attackerFormula: attackerFormula,
        timestamp: foundry.utils.randomID()
      };
      
      // Post to chat with the request embedded (whispered to defender's owners)
      const defenderOwnerNames = defenderOwners.map(u => u.name).join(', ');
      console.log(`CLASH: Whispering defense request to: ${defenderOwnerNames}`);
      
      await ChatMessage.create({
        content: `<div style="background: #1a2332; border: 2px solid #4a9eff; padding: 10px; border-radius: 5px;">
          <h3 style="color: #4a9eff; margin: 0 0 10px 0;">⚔️ DEFENSE NEEDED!</h3>
          <p style="margin: 5px 0;"><strong>${attackerName}</strong> is attacking <strong>${defender.name}</strong> with <strong>${attackName}</strong>!</p>
          <p style="margin: 10px 0 5px 0; color: #6bb6ff;">Defense dialog will appear automatically...</p>
          ${defenseItems.length === 0 ? '<p style="margin: 5px 0; color: #ffaa00; font-size: 0.9em;">⚠️ No defense skills - Untrained defense options available</p>' : ''}
        </div>`,
        whisper: defenderOwners.map(u => u.id),
        flags: {
          'clash-system': {
            defenseRequest: requestData
          }
        }
      });
      
      // Show notification to the user who initiated the request (not the defender)
      // This will be shown to the attacker, not the defender
      const defenderOwnerType = defender.type === "npc" ? "GM" : `${defender.name}'s player`;
      ui.notifications.info(`Waiting for ${defenderOwnerType} to choose defense...`);
      
      // Poll for response with timeout
      return new Promise((resolve) => {
        let attempts = 0;
        const maxAttempts = 120; // 60 seconds (120 * 500ms)
        
        const checkInterval = setInterval(async () => {
          attempts++;
          
          // Check chat messages for response
          const messages = game.messages.contents.slice(-20);
          const responseMsg = messages.find(m => {
            const response = m.getFlag('clash-system', 'defenseResponse');
            return response && response.requestId === requestId;
          });
          
          if (responseMsg) {
            clearInterval(checkInterval);
            
            const response = responseMsg.getFlag('clash-system', 'defenseResponse');
            
            // Convert response back to expected format
            const defenseItem = defender.items.get(response.itemId);
            
            // Try to delete the response message - only if we have permission
            if (responseMsg.canUserModify(game.user, "delete")) {
              try {
                await responseMsg.delete();
              } catch (e) {
                // Ignore delete errors
                console.log("CLASH: Could not delete response message:", e);
              }
            }
            
            // Note: Injuries are applied by the GM when they create the defense response in system.js
            // This prevents permission issues and ensures injuries are applied immediately
            
            resolve({
              total: response.total,
              item: defenseItem,
              attackerTotal: response.attackerTotal,
              isSuccess: response.isSuccess,
              damage: response.damage
            });
          } else if (attempts >= maxAttempts) {
            clearInterval(checkInterval);
            ui.notifications.warn(`${defender.name}'s player did not respond to defense request.`);
            resolve(null);
          }
        }, 500);
      });
      
    } catch (error) {
      console.error("CLASH: Error in requestDefenseFromOwner:", error);
      return null;
    }
  }

  /**
   * Request GM to handle defense for NPCs when attacked by players
   */
  static async requestGMDefenseForNPC({defender, defenseItems, attackerName, attackName}) {
    try {
      // Create a chat message requesting GM response
      await ChatMessage.create({
        content: `
          <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #ff8844; padding: 15px; border-radius: 8px; margin: 10px 0;">
            <h2 style="color: #ff8844; margin: 0 0 10px 0; text-align: center;">🎯 GM DEFENSE REQUEST</h2>
            <div style="text-align: center; margin-bottom: 15px;">
              <div style="font-size: 1.1em; margin-bottom: 5px;"><strong>${attackerName}</strong> attacks <strong>${defender.name}</strong></div>
              <div style="color: #aaa; font-size: 0.9em;">Attack: ${attackName}</div>
              <div style="color: #aaa; font-size: 0.9em;">Defender: NPC (${defender.type})</div>
            </div>
            <div style="text-align: center; color: #ff8844; font-weight: bold;">
              GM, please select a defense skill and roll for ${defender.name}!
            </div>
          </div>
        `,
        speaker: ChatMessage.getSpeaker({actor: defender}),
        flags: {
          'clash-system': {
            gmDefenseRequest: {
              defenderId: defender.id,
              attackerName: attackerName,
              attackName: attackName,
              defenseItems: defenseItems.map(i => ({id: i.id, name: i.name})),
              timestamp: foundry.utils.randomID()
            }
          }
        }
      });

      // Show notification to GM
      ui.notifications.info(`GM: ${attackerName} attacked ${defender.name}. Please handle the defense.`);
      
    } catch (error) {
      console.error("CLASH: Error requesting GM defense for NPC:", error);
    }
  }

  /**
   * Perform untrained defense roll when defender has no defense skills
   * Reuses existing untrained roll infrastructure from CLASHRolls
   */
  static async performUntrainedDefense({defender, attackerName, attackName}) {
    try {
      console.log(`CLASH: Performing untrained defense for ${defender.name}`);
      
      // Use the existing promptForAttribute from CLASHRolls
      const { CLASHRolls } = await import('./rolls.js');
      const attributeKey = await CLASHRolls.promptForAttribute();
      
      if (!attributeKey) {
        console.log(`CLASH: No attribute selected, defaulting to 0 defense`);
        return { total: 0, attribute: null };
      }
      
      // Get attribute die size
      const die = CLASHUtils.attributeDie(defender, attributeKey) || 6;
      
      // Get modifiers (injuries/exhaustion still apply)
      const modifiers = game.clash.getApplicableModifiers(defender, "defense");
      const finalPenalty = modifiers.injuryPenalty + modifiers.exhaustionPenalty;
      
      // Untrained = 1 die
      let formula = `1d${die}`;
      if (finalPenalty > 0) formula += ` - ${finalPenalty}`;
      
      // Perform roll
      const roll = await new Roll(formula).evaluate();
      
      // Display results
      await roll.toMessage({
        flavor: `${defender.name} defends (Untrained ${attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1)})`,
        speaker: ChatMessage.getSpeaker({actor: defender})
      });
      
      return {
        total: roll.total,
        attribute: attributeKey,
        roll: roll
      };
      
    } catch (error) {
      console.error("CLASH: Error in performUntrainedDefense:", error);
      return { total: 0, attribute: null };
    }
  }

  /**
   * Get default defense for NPCs when no player can control them
   */
  static async getDefaultDefense(defender, defenseItems) {
    try {
      // Use the first available defense item
      const defenseItem = defenseItems[0];
      if (!defenseItem) {
        return { total: 0, item: null };
      }

      // Calculate defense roll automatically
      const attrKey = defenseItem.system.attribute;
      const die = CLASHUtils.attributeDie(defender, attrKey) || 6;
      const level = defenseItem.system.level || 0;
      const diceCount = Math.max(1, level);
      
      // Get modifiers
      const modifiers = game.clash.getApplicableModifiers(defender, "defense");
      const finalPenalty = modifiers.injuryPenalty + modifiers.exhaustionPenalty;
      const finalBonus = modifiers.bonuses;
      
      // Build roll formula
      let formula = `${diceCount}d${die}`;
      if (finalPenalty > 0) formula += ` - ${finalPenalty}`;
      if (finalBonus > 0) formula += ` + ${finalBonus}`;
      
      // Perform roll
      const roll = await new Roll(formula).evaluate();
      
      // Display results
      await roll.toMessage({
        flavor: `${defender.name} defends with ${defenseItem.name} (GM-controlled)`,
        speaker: ChatMessage.getSpeaker({actor: defender})
      });
      
      return {
        total: roll.total,
        item: defenseItem,
        roll: roll
      };
      
    } catch (error) {
      console.error("CLASH: Error in getDefaultDefense:", error);
      return { total: 0, item: null };
    }
  }

  /**
   * Wait for defense response (simplified implementation)
   */
  static async waitForDefenseResponse(requestMsgId, defenseItems) {
    // This is a simplified implementation
    // In a full implementation, you'd want to use a proper event system
    // For now, we'll return a default response
    return {
      total: 10, // Placeholder
      item: defenseItems[0] // Use first defense item
    };
  }

  /**
   * Prompt defender for defense choice
   * FIXED: Always offers untrained defense option when no defense skills available
   */
  static async promptDefender({defender, defenseItems, attackerName, attackName, attackerFormula = null}) {
    try {
      // CRITICAL FIX: Don't return null if no defense items - offer untrained defense!
      if (!defender) {
        return null;
      }

      // Ensure defenseItems is an array
      defenseItems = defenseItems || [];

      // Check if the current user is the owner of this defender
      const isOwner = defender.testUserPermission(game.user, "OWNER");
      if (!isOwner) {
        // If not the owner, check if this is a GM controlling an NPC
        if (!game.user.isGM || defender.type !== "npc") {
          ui.notifications.warn(`You don't have permission to control ${defender.name}.`);
          return null;
        }
      }

      return new Promise((resolve) => {
        let submitted = false;
        
        // Build defense options - ALWAYS include untrained options
        let defenseOptions = '';
        
        if (defenseItems.length > 0) {
          defenseOptions = defenseItems.map(item => 
            `<option value="skill:${item.id}">${item.name} (${item.system.level}d${CLASHUtils.attributeDie(defender, item.system.attribute)})</option>`
          ).join('');
        }
        
        // ALWAYS add untrained defense options for each attribute
        const attributes = ['deftness', 'resilience', 'force', 'reason', 'will', 'acuity'];
        const untrainedOptions = attributes.map(attr => {
          const die = CLASHUtils.attributeDie(defender, attr) || 6;
          return `<option value="untrained:${attr}">Untrained ${attr.charAt(0).toUpperCase() + attr.slice(1)} (1d${die})</option>`;
        }).join('');

        const dialogTitle = game.user.isGM && defender.type === "npc" 
          ? `GM: Defend ${defender.name} Against ${attackerName}`
          : `Defend Against ${attackerName}`;

        const hasSkills = defenseItems.length > 0;

        new Dialog({
          title: dialogTitle,
          content: `
            <form>
              <div class="form-group">
                <label>Choose Defense for ${defender.name}</label>
                <select name="defenseChoice" style="width: 100%;">
                  ${defenseOptions}
                  ${hasSkills ? '<option disabled>───── Untrained Options ─────</option>' : ''}
                  ${untrainedOptions}
                </select>
              </div>
              ${!hasSkills ? '<div style="background: rgba(255, 170, 0, 0.2); padding: 8px; border-radius: 4px; margin-top: 10px;"><strong style="color: #ffaa00;">⚠️ No Defense Skills!</strong><br/><span style="color: #aaa; font-size: 0.9em;">Using untrained defense. On success, you may learn a defense skill!</span></div>' : ''}
              ${game.user.isGM ? '<div style="color: #aaa; font-size: 0.9em; margin-top: 10px;">GM controlling this character</div>' : ''}
            </form>
          `,
          buttons: {
            defend: {
              label: "Defend",
              callback: async (html) => {
                submitted = true;
                const choice = html.find('[name="defenseChoice"]').val();
                
                if (choice.startsWith('skill:')) {
                  // Using a defense skill - return choice for system to resolve
                  const defenseItemId = choice.substring(6);
                  const defenseItem = defenseItems.find(i => i.id === defenseItemId);
                  
                  if (defenseItem) {
                    const die = CLASHUtils.attributeDie(defender, defenseItem.system.attribute) || 6;
                    const modifiers = game.clash.getApplicableModifiers(defender, 'defense');
                    const penalty = modifiers.totalPenalty;
                    
                    let defenderFormula = `${defenseItem.system.level}d${die}`;
                    if (penalty > 0) defenderFormula += ` - ${penalty}`;
                    
                    resolve({
                      type: 'skilled',
                      defenseItem: defenseItem,
                      defenseFormula: defenderFormula
                    });
                  } else {
                    resolve(null);
                  }
                } else if (choice.startsWith('untrained:')) {
                  // Using untrained defense - return choice for system to resolve
                  const attributeKey = choice.substring(10);
                  const die = CLASHUtils.attributeDie(defender, attributeKey) || 6;
                  const modifiers = game.clash.getApplicableModifiers(defender, 'defense');
                  const penalty = modifiers.totalPenalty;
                  
                  let defenderFormula = `1d${die}`;
                  if (penalty > 0) defenderFormula += ` - ${penalty}`;
                  
                  resolve({
                    type: 'untrained',
                    attribute: attributeKey,
                    defenseFormula: defenderFormula,
                    untrained: true
                  });
                } else {
                  resolve(null);
                }
              }
            },
            cancel: {
              label: "Cancel",
              callback: () => resolve(null)
            }
          },
          close: () => { if (!submitted) resolve(null); }
        }, {
          width: 450
        }).render(true);
      });
      
    } catch (error) {
      console.error("CLASH: Error in promptDefender:", error);
      return null;
    }
  }

  /**
   * Resolve CLASH following proper CLASH rules - system performs both rolls
   * NEW: This is the proper way to resolve CLASH according to the flowchart
   */
  static async resolveClashFromChoice({attackerFormula, attackerName, attackName, defender, defenseChoice}) {
    try {
      const { CLASHResolver } = await import('./services/CLASHResolver.js');
      
      // Build defender formula from choice
      let defenderFormula = defenseChoice.defenseFormula;
      let defenseName = '';
      
      if (defenseChoice.type === 'skilled') {
        defenseName = defenseChoice.defenseItem.name;
      } else if (defenseChoice.type === 'untrained') {
        const attrName = defenseChoice.attribute.charAt(0).toUpperCase() + defenseChoice.attribute.slice(1);
        defenseName = `Untrained ${attrName}`;
      }
      
      // Use CLASHResolver to perform proper CLASH resolution
      const result = await CLASHResolver.resolve({
        attackerFormula: attackerFormula,
        attackerName: attackerName,
        attackName: attackName,
        defenderFormula: defenderFormula,
        defenderName: defender.name,
        defenseName: defenseName
      });
      
      // Return in the expected format
      return {
        total: result.defenderTotal,
        attackerTotal: result.attackerTotal,
        isSuccess: result.attackerWins,
        damage: result.attackerWins ? result.damage : 0,
        tieAttempts: result.tieAttempts,
        item: defenseChoice.type === 'skilled' ? defenseChoice.defenseItem : null,
        untrained: defenseChoice.type === 'untrained',
        attribute: defenseChoice.attribute
      };
      
    } catch (error) {
      console.error("CLASH: Error in resolveClashFromChoice:", error);
      return null;
    }
  }

  /**
   * Perform simultaneous CLASH with both attacker and defender rolling
   * REFACTORED to use CLASHResolver service with automatic tie handling
   */
  static async performSimultaneousClash(defender, defenseItem, attackerFormula, attackerName, attackName, attacker = null, attackItem = null) {
    try {
      // Note: This function is called from defense response, so we may not have full attacker data
      // If we have the actual attacker and attackItem, use CLASHResolver
      // Otherwise, fall back to manual resolution with the pre-built formula
      
      if (attacker && attackItem) {
        // Use CLASHResolver for proper CLASH mechanics including tie handling
        const resolver = new CLASHResolver({
          attacker: attacker,
          defender: defender,
          attackItem: attackItem,
          defenseItem: defenseItem,
          autoRerollTies: true,
          simultaneous: true
        });

        const result = await resolver.resolve();
        
        // Display the result
        await resolver.displayResult();
        
        // Apply damage if successful (GM only)
        if (result.damage > 0) {
          console.log(`CLASH: Attack successful, damage: ${result.damage}, injury application will be handled by GM`);
        }
        
        return {
          total: result.defenderTotal,
          item: defenseItem,
          attackerTotal: result.attackerTotal,
          isSuccess: result.attackerWins,
          damage: result.damage,
          wasTied: result.wasTied,
          tieAttempts: result.tieAttempts
        };
      } else {
        // Fallback to manual resolution (when full attacker data not available)
        // Roll attacker dice
        const attackerRoll = await new Roll(attackerFormula).evaluate();
        const attackerTotal = attackerRoll.total;
        
        // Build defender formula
        const attrKey = defenseItem.system.attribute;
        const die = CLASHUtils.attributeDie(defender, attrKey) || 6;
        const level = defenseItem.system.level || 0;
        const diceCount = Math.max(1, level);
        
        // Get modifiers using ModifierCalculator
        const modifiers = game.clash.getApplicableModifiers(defender, defenseItem);
        const finalPenalty = modifiers.totalPenalty;
        const finalBonus = modifiers.bonuses;
        const extraDice = modifiers.extraDice || 0;
        
        // Build defender formula with modifiers
        const totalDice = diceCount + extraDice;
        let defenderFormula = `${totalDice}d${die}`;
        if (finalPenalty > 0) defenderFormula += ` - ${finalPenalty}`;
        if (finalBonus > 0) defenderFormula += ` + ${finalBonus}`;
        
        // Roll defender dice
        const defenderRoll = await new Roll(defenderFormula).evaluate();
        let defenderTotal = defenderRoll.total;
        
        // Check for ties and reroll (CLASH rules)
        let tieAttempts = 0;
        let attackerCurrentTotal = attackerTotal;
        let defenderCurrentTotal = defenderTotal;
        
        while (attackerCurrentTotal === defenderCurrentTotal && tieAttempts < 10) {
          tieAttempts++;
          
          // Post tie notification
          await ChatMessage.create({
            content: `
              <div style="background: rgba(255, 136, 68, 0.2); border: 1px solid #ff8844; padding: 10px; border-radius: 4px; margin: 5px 0; text-align: center;">
                <strong style="color: #ff8844;">⚔️ TIE! Both rolled ${attackerCurrentTotal}</strong>
                <div style="color: #aaa; font-size: 0.9em;">Rerolling... (Attempt ${tieAttempts})</div>
              </div>
            `
          }          );
          
          // Reroll both
          const newAttackerRoll = await new Roll(attackerFormula).evaluate();
          const newDefenderRoll = await new Roll(defenderFormula).evaluate();
          
          attackerCurrentTotal = newAttackerRoll.total;
          defenderCurrentTotal = newDefenderRoll.total;
        }
        
        // Use final totals
        const finalAttackerTotal = attackerCurrentTotal;
        const finalDefenderTotal = defenderCurrentTotal;
        
        // Display both rolls
        await ChatMessage.create({
          content: `<div class="dice-roll"><div class="dice-formula">${attackerFormula}</div><div class="dice-total">${finalAttackerTotal}</div><div class="dice-flavor">${attackName} – ${attackerName}</div></div>`,
          sound: CONFIG.sounds.dice
        });
        
        await ChatMessage.create({
          content: `<div class="dice-roll"><div class="dice-formula">${defenderFormula}</div><div class="dice-total">${finalDefenderTotal}</div><div class="dice-flavor">${defender.name} defends with ${defenseItem.name}</div></div>`,
          speaker: ChatMessage.getSpeaker({actor: defender}),
          sound: CONFIG.sounds.dice
        });
        
        // Determine result
        const isSuccess = finalAttackerTotal > finalDefenderTotal;
        const damage = isSuccess ? Math.max(1, finalAttackerTotal - finalDefenderTotal) : 0;
        
        // Display CLASH result
        await this.displayClashResult({
          attackerName: attackerName,
          attackName: attackName,
          attackerTotal: finalAttackerTotal,
          defenderName: defender.name,
          defenseName: defenseItem.name,
          defenderTotal: finalDefenderTotal,
          isSuccess: isSuccess,
          damage: damage,
          wasTied: tieAttempts > 0,
          tieAttempts: tieAttempts
        });
        
        // Apply damage if successful (GM only)
        if (isSuccess && damage > 0) {
          console.log(`CLASH: Attack successful, damage: ${damage}, injury application will be handled by GM`);
        }
        
        return {
          total: finalDefenderTotal,
          item: defenseItem,
          attackerTotal: finalAttackerTotal,
          isSuccess: isSuccess,
          damage: damage,
          wasTied: tieAttempts > 0,
          tieAttempts: tieAttempts
        };
      }
      
    } catch (error) {
      console.error("CLASH: Error in performSimultaneousClash:", error);
      return null;
    }
  }

  /**
   * Perform defense roll
   */
  static async performDefenseRoll(defender, defenseItem) {
    try {
      const attrKey = defenseItem.system.attribute;
      const die = CLASHUtils.attributeDie(defender, attrKey) || 6;
      const level = defenseItem.system.level || 0;
      const diceCount = Math.max(1, level);
      
      // Get modifiers
      const modifiers = game.clash.getApplicableModifiers(defender, "defense");
      const finalPenalty = modifiers.injuryPenalty + modifiers.exhaustionPenalty;
      const finalBonus = modifiers.bonuses;
      
      // Build roll formula
      let formula = `${diceCount}d${die}`;
      if (finalPenalty > 0) formula += ` - ${finalPenalty}`;
      if (finalBonus > 0) formula += ` + ${finalBonus}`;
      
      // Perform roll
      const roll = await new Roll(formula).evaluate();
      
      // Display results
      await roll.toMessage({
        flavor: `${defender.name} defends with ${defenseItem.name}`,
        speaker: ChatMessage.getSpeaker({actor: defender})
      });
      
      return {
        total: roll.total,
        item: defenseItem,
        roll: roll
      };
      
    } catch (error) {
      console.error("CLASH: Error in performDefenseRoll:", error);
      return null;
    }
  }

  /**
   * Resolve a CLASH between attacker and defender
   */
  static async resolveClash({attacker, attackItem, attackTotal, defender, defenseItem, defenseTotal, defenderToken}) {
    try {
      // Check for ties and reroll if necessary
      const clashResult = await this.resolveClashWithTies({
        attacker: attacker,
        attackItem: attackItem,
        initialAttackTotal: attackTotal,
        defender: defender,
        defenseItem: defenseItem,
        initialDefenseTotal: defenseTotal,
        defenderToken: defenderToken
      });
      
      // Apply damage if hit
      if (clashResult.hit && clashResult.damage > 0) {
        await this.applyDamage(defender, clashResult.damage, attackItem);
      }
      
      // Check for untrained skill creation opportunity
      if (attackItem && attackItem.name && attackItem.name.startsWith("Untrained ") && clashResult.hit) {
        const attributeKey = attackItem.system.attribute;
        const attrName = attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1);
        
        // Import and call skill creation
        const { CLASHRolls } = await import('./rolls.js');
        await CLASHRolls.offerSkillCreation(attacker, attributeKey, attrName);
      }
      
    } catch (error) {
      console.error("CLASH: Error in resolveClash:", error);
    }
  }

  /**
   * Resolve CLASH with tie handling (reroll on ties)
   */
  static async resolveClashWithTies({attacker, attackItem, initialAttackTotal, defender, defenseItem, initialDefenseTotal, defenderToken}) {
    try {
      let attackTotal = initialAttackTotal;
      let defenseTotal = initialDefenseTotal;
      let round = 1;
      const rollHistory = [];
      
      // If initial rolls are tied, we need to reroll
      if (attackTotal === defenseTotal) {
        ui.notifications.info("Tie detected! Rerolling CLASH...");
        
        // Roll until no tie
        do {
          round++;
          
          // Roll attacker
          const attackerDice = attackItem.system.level || 1;
          const attackerDie = CLASHUtils.attributeDie(attacker, attackItem.system.attribute) || 6;
          const modifiers = game.clash.getApplicableModifiers(attacker, "attack");
          const attackerPenalty = modifiers.injuryPenalty + modifiers.exhaustionPenalty;
          const attackerBonus = modifiers.bonuses;
          const attackerExtraDice = modifiers.extraDice || 0;
          
          // Build attack formula (include extra dice from upper hand)
          const totalDice = attackerDice + attackerExtraDice;
          let attackFormula = `${totalDice}d${attackerDie}`;
          if (attackerPenalty > 0) attackFormula += ` - ${attackerPenalty}`;
          if (attackerBonus > 0) attackFormula += ` + ${attackerBonus}`;
          
          const attackRoll = await new Roll(attackFormula).evaluate();
          attackTotal = attackRoll.total;
          
          // Roll defender
          const defenderDice = defenseItem.system.level || 1;
          const defenderDie = CLASHUtils.attributeDie(defender, defenseItem.system.attribute) || 6;
          const defenderModifiers = game.clash.getApplicableModifiers(defender, "defense");
          const defenderPenalty = defenderModifiers.injuryPenalty + defenderModifiers.exhaustionPenalty;
          const defenderBonus = defenderModifiers.bonuses;
          
          let defenseFormula = `${defenderDice}d${defenderDie}`;
          if (defenderPenalty > 0) defenseFormula += ` - ${defenderPenalty}`;
          if (defenderBonus > 0) defenseFormula += ` + ${defenderBonus}`;
          
          const defenseRoll = await new Roll(defenseFormula).evaluate();
          defenseTotal = defenseRoll.total;
          
          rollHistory.push({
            round,
            attackRoll,
            attackTotal,
            defenseRoll,
            defenseTotal
          });
          
          // Display reroll messages
          await attackRoll.toMessage({
            flavor: `${attacker.name} - ${attackItem.name} (Reroll - Tie)`,
            speaker: ChatMessage.getSpeaker({actor: attacker})
          });
          
          await defenseRoll.toMessage({
            flavor: `${defender.name} - ${defenseItem.name} (Reroll - Tie)`,
            speaker: ChatMessage.getSpeaker({actor: defender})
          });
          
          if (attackTotal === defenseTotal) {
            ui.notifications.info("Another tie! Rerolling again...");
          }
          
        } while (attackTotal === defenseTotal);
      }
      
      // Determine final outcome
      const hit = attackTotal > defenseTotal;
      const damage = hit ? attackTotal - defenseTotal : 0;
      
      // Track successes for progress/advancement
      if (game.clash?.progress?.trackSuccess) {
        if (hit && attackItem) {
          // Attacker succeeded - track success
          await game.clash.progress.trackSuccess(attacker, attackItem, null, { silent: true });
        } else if (!hit && defenseItem) {
          // Defender succeeded - track success
          await game.clash.progress.trackSuccess(defender, defenseItem, null, { silent: true });
        } else if (!hit && !defenseItem && defender) {
          // Defender succeeded with untrained defense - track attribute success
          const defenseAttr = attackItem?.system?.attribute || 'deftness';
          await game.clash.progress.trackSuccess(defender, null, defenseAttr, { silent: true });
        }
      }
      
      // Display CLASH results
      await this.displayClashResults({
        attacker: attacker,
        attackItem: attackItem,
        attackTotal: attackTotal,
        defender: defender,
        defenseItem: defenseItem,
        defenseTotal: defenseTotal,
        hit: hit,
        damage: damage,
        defenderToken: defenderToken,
        rollHistory: rollHistory
      });
      
      return {
        hit: hit,
        damage: damage,
        attackTotal: attackTotal,
        defenseTotal: defenseTotal,
        rollHistory: rollHistory
      };
      
    } catch (error) {
      console.error("CLASH: Error in resolveClashWithTies:", error);
      return {
        hit: false,
        damage: 0,
        attackTotal: initialAttackTotal,
        defenseTotal: initialDefenseTotal,
        rollHistory: []
      };
    }
  }

  /**
   * Display CLASH results
   */
  static async displayClashResults({attacker, attackItem, attackTotal, defender, defenseItem, defenseTotal, hit, damage, defenderToken, rollHistory = []}) {
    try {
      // Use standardized display for consistency
      await this.displayClashResult({
        attackerName: attacker.name,
        attackName: attackItem.name,
        attackerTotal: attackTotal,
        defenderName: defender.name,
        defenseName: defenseItem ? defenseItem.name : 'No Defense',
        defenderTotal: defenseTotal,
        isSuccess: hit, // hit = attacker won
        damage: damage,
        wasTied: rollHistory.length > 0,
        tieAttempts: rollHistory.length
      });
      
    } catch (error) {
      console.error("CLASH: Error displaying CLASH results:", error);
    }
  }

  /**
   * Display CLASH result - STANDARDIZED for all CLASH types
   * @param {object} options - {attackerName, attackName, attackerTotal, defenderName, defenseName, defenderTotal, isSuccess, damage, wasTied, tieAttempts}
   */
  static async displayClashResult({attackerName, attackName, attackerTotal, defenderName, defenseName, defenderTotal, isSuccess, damage, wasTied = false, tieAttempts = 0}) {
    try {
      // STANDARDIZED: Use same colors and text for all CLASH results
      const resultColor = isSuccess ? "#cc6666" : "#6bb66b"; // Red if attack hits, green if defense succeeds
      const resultIcon = isSuccess ? "❌" : "✅";
      const resultText = isSuccess ? "ATTACK HITS" : "DEFENSE SUCCEEDS";
      
      await ChatMessage.create({
        content: `
          <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid ${resultColor}; padding: 15px; border-radius: 8px; margin: 10px 0;">
            <h3 style="color: ${resultColor}; margin: 0 0 10px 0; text-align: center;">${resultIcon} ${resultText}</h3>
            <div style="text-align: center; margin-bottom: 10px;">
              <div style="font-size: 1.1em; margin-bottom: 5px;"><strong>${attackerName}</strong> vs <strong>${defenderName}</strong></div>
              <div style="color: #aaa; font-size: 0.9em;">${attackName} vs ${defenseName || 'Defense'}</div>
              ${wasTied ? `<div style="color: #ff8844; font-size: 0.8em; margin-top: 5px;">Rerolled ${tieAttempts} time(s) due to ties</div>` : ''}
            </div>
            <div style="display: flex; justify-content: space-between; margin: 10px 0;">
              <div style="text-align: center; flex: 1;">
                <div style="color: #4a9eff; font-weight: bold; font-size: 1.2em;">${attackerTotal}</div>
                <div style="color: #aaa; font-size: 0.8em;">Attack</div>
              </div>
              <div style="text-align: center; font-size: 1.2em; color: #ff8844;">VS</div>
              <div style="text-align: center; flex: 1;">
                <div style="color: #ff8844; font-weight: bold; font-size: 1.2em;">${defenderTotal}</div>
                <div style="color: #aaa; font-size: 0.8em;">Defense</div>
              </div>
            </div>
            ${isSuccess && damage > 0 ? `<div style="text-align: center; color: #cc6666; font-weight: bold; margin-top: 10px;">💥 Damage: ${damage}</div>` : `<div style="text-align: center; color: #6bb66b; font-weight: bold; margin-top: 10px;">🛡️ Defense Successful!</div>`}
          </div>
        `,
        speaker: ChatMessage.getSpeaker()
      });
      
    } catch (error) {
      console.error("CLASH: Error displaying CLASH result:", error);
    }
  }

  /**
   * Apply damage to a defender
   */
  static async applyDamage(defender, damage, attackItem) {
    try {
      // Check permissions - only GM can apply injuries to NPCs
      if (defender && defender.type === "npc" && !game.user.isGM) {
        console.warn("CLASH: Non-GM user attempted to apply damage to NPC. Skipping injury application.");
        ui.notifications.warn("Only the GM can apply injuries to NPCs.");
        return;
      }

      // Use the comprehensive injury system
      await CLASHInjuries.applyDamage(defender, damage, attackItem, attackItem?.name || "Unknown attack");
      
    } catch (error) {
      console.error("CLASH: Error applying damage:", error);
    }
  }
}
