/**
 * CLASH System - Progress & Breakthrough Module
 * Implements the complete CLASH advancement system with breakthrough mechanics
 * Per CLASH Core Rules Chapter 7: Advancement
 * 
 * This module handles:
 * - Automatic success tracking for skills, techniques, and attributes
 * - Manual success toggling for error correction
 * - Breakthrough CLASH mechanics
 * - Breakthrough storage and management
 * - Training and advancement dialogs
 * - GM override capabilities for manual adjustment
 */

import { CLASH_CONSTANTS } from './constants.js';
import { CLASHUtils } from './utils.js';
import { DialogBuilder } from './services/DialogBuilder.js';
import { ValidationService } from './services/ValidationService.js';

export class CLASHProgress {
  /**
   * Track a success on a skill, technique, or attribute
   * Automatically called after successful rolls
   * @param {Actor} actor - The actor who succeeded
   * @param {Item|null} item - The skill/technique used (null for untrained)
   * @param {string|null} attributeKey - The attribute used (for untrained rolls)
   * @param {object} options - Additional options
   */
  static async trackSuccess(actor, item = null, attributeKey = null, options = {}) {
    try {
      if (!actor) {
        console.warn('CLASH Progress: No actor provided for success tracking');
        return;
      }

      // Track skill/technique success
      if (item && (item.type === 'skill' || item.type === 'technique')) {
        const currentSuccesses = Number(item.system?.successes) || 0;
        await item.update({
          'system.successes': currentSuccesses + 1
        });

        // Notify player
        if (!options.silent) {
          ui.notifications.info(`✓ Success tracked for ${item.name} (${currentSuccesses + 1})`);
        }

        // Post to chat if configured
        if (game.settings.get('clash-system', 'announceSuccesses') !== false) {
          await ChatMessage.create({
            content: `<div style="text-align: center; padding: 5px; background: rgba(107, 182, 107, 0.1); border-radius: 4px;">
              <span style="color: #6bb66b;">✓</span> <strong>${actor.name}</strong> earned a success with <strong>${item.name}</strong>
            </div>`,
            whisper: [game.user.id]
          });
        }
      }

      // Track attribute success (for untrained rolls)
      if (attributeKey && !item) {
        const currentSuccesses = Number(actor.system?.attributes?.[attributeKey]?.successes) || 0;
        await actor.update({
          [`system.attributes.${attributeKey}.successes`]: currentSuccesses + 1
        });

        if (!options.silent) {
          const attrName = attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1);
          ui.notifications.info(`✓ Success tracked for untrained ${attrName} (${currentSuccesses + 1})`);
        }
      }

    } catch (error) {
      console.error('CLASH Progress: Error tracking success:', error);
      ui.notifications.error('Failed to track success');
    }
  }

  /**
   * Toggle success count manually (for error correction)
   * @param {Actor} actor - The actor
   * @param {Item|null} item - The skill/technique (null for attribute)
   * @param {string|null} attributeKey - The attribute key (null for skill/technique)
   * @param {number} delta - Amount to add (+1) or remove (-1)
   */
  static async toggleSuccess(actor, item = null, attributeKey = null, delta = 1) {
    try {
      if (!actor) return;

      // Check permissions
      const isGM = game.user.isGM;
      const isOwner = actor.testUserPermission(game.user, 'OWNER');

      if (!isGM && !isOwner) {
        ui.notifications.warn('You do not have permission to adjust success tracking');
        return;
      }

      // Toggle skill/technique success
      if (item) {
        const currentSuccesses = Number(item.system?.successes) || 0;
        const newSuccesses = Math.max(0, currentSuccesses + delta);
        await item.update({
          'system.successes': newSuccesses
        });

        const action = delta > 0 ? 'Added' : 'Removed';
        ui.notifications.info(`${action} success ${delta > 0 ? 'to' : 'from'} ${item.name} (now ${newSuccesses})`);
      }

      // Toggle attribute success
      if (attributeKey) {
        const currentSuccesses = Number(actor.system?.attributes?.[attributeKey]?.successes) || 0;
        const newSuccesses = Math.max(0, currentSuccesses + delta);
        await actor.update({
          [`system.attributes.${attributeKey}.successes`]: newSuccesses
        });

        const attrName = attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1);
        const action = delta > 0 ? 'Added' : 'Removed';
        ui.notifications.info(`${action} success ${delta > 0 ? 'to' : 'from'} ${attrName} (now ${newSuccesses})`);
      }

    } catch (error) {
      console.error('CLASH Progress: Error toggling success:', error);
      ui.notifications.error('Failed to toggle success');
    }
  }

  /**
   * Attempt a breakthrough CLASH at end of session
   * Per CLASH rules: Roll skill vs GM, if player wins they get breakthrough
   * @param {Actor} actor - The actor attempting breakthrough
   */
  static async attemptBreakthrough(actor) {
    try {
      if (!actor) return;

      // Check if actor already has a pending breakthrough
      if (actor.system?.progress?.pendingBreakthrough) {
        const replace = await Dialog.confirm({
          title: 'Existing Breakthrough',
          content: `<p><strong>${actor.name}</strong> already has a pending breakthrough:</p>
            <p style="margin: 10px 0; padding: 10px; background: rgba(74, 158, 255, 0.1); border-radius: 4px;">
              <strong>${actor.system.progress.pendingBreakthrough.name}</strong>
              <br/><span style="color: #aaa; font-size: 0.9em;">Attribute: ${actor.system.progress.pendingBreakthrough.attribute}</span>
            </p>
            <p>You can only have one breakthrough at a time. Do you want to replace it?</p>`,
          yes: () => true,
          no: () => false
        });

        if (!replace) return;
      }

      // Get skills and attributes with successes
      const skillsWithSuccesses = actor.items.filter(i => 
        (i.type === 'skill' || i.type === 'technique') && 
        Number(i.system?.successes) > 0
      );

      const attributesWithSuccesses = CLASH_CONSTANTS.ATTRIBUTES.filter(attr =>
        Number(actor.system?.attributes?.[attr]?.successes) > 0
      );

      if (skillsWithSuccesses.length === 0 && attributesWithSuccesses.length === 0) {
        ui.notifications.warn('No skills or attributes with successes to attempt breakthrough');
        return;
      }

      // Build selection dialog
      const selectedItem = await this._breakthroughSelectionDialog(actor, skillsWithSuccesses, attributesWithSuccesses);
      if (!selectedItem) return;

      // Perform the breakthrough CLASH
      await this._performBreakthroughClash(actor, selectedItem);

    } catch (error) {
      console.error('CLASH Progress: Error attempting breakthrough:', error);
      ui.notifications.error('Failed to attempt breakthrough');
    }
  }

  /**
   * Show breakthrough selection dialog
   * @private
   */
  static async _breakthroughSelectionDialog(actor, skills, attributes) {
    return new Promise((resolve) => {
      let submitted = false;

      const skillOptions = skills.map(s => 
        `<option value="skill:${s.id}">${s.name} (${s.system.successes} success${s.system.successes > 1 ? 'es' : ''}, ${s.system.attribute})</option>`
      ).join('');

      const attrOptions = attributes.map(attr => {
        const successes = actor.system.attributes[attr].successes || 0;
        const attrName = attr.charAt(0).toUpperCase() + attr.slice(1);
        return `<option value="attr:${attr}">Untrained ${attrName} (${successes} success${successes > 1 ? 'es' : ''})</option>`;
      }).join('');

      new Dialog({
        title: 'Attempt Breakthrough',
        content: `
          <div style="margin-bottom: 15px;">
            <p>Choose a skill or attribute with at least one success to attempt a breakthrough CLASH.</p>
            <p style="color: #aaa; font-size: 0.9em;">You'll roll against the GM. If you win, you achieve a breakthrough!</p>
          </div>
          <form>
            <div class="form-group">
              <label>Select Skill or Attribute</label>
              <select name="selection" style="width: 100%;">
                <optgroup label="Skills & Techniques">
                  ${skillOptions || '<option disabled>No skills with successes</option>'}
                </optgroup>
                <optgroup label="Untrained Attributes">
                  ${attrOptions || '<option disabled>No attributes with successes</option>'}
                </optgroup>
              </select>
            </div>
          </form>
        `,
        buttons: {
          attempt: {
            label: 'Attempt Breakthrough',
            icon: '<i class="fas fa-dice"></i>',
            callback: html => {
              submitted = true;
              const selection = html.find('[name="selection"]').val();
              if (!selection) {
                resolve(null);
                return;
              }

              const [type, id] = selection.split(':');
              if (type === 'skill') {
                resolve({ type: 'skill', item: actor.items.get(id) });
              } else if (type === 'attr') {
                resolve({ type: 'attribute', attributeKey: id });
              } else {
                resolve(null);
              }
            }
          },
          cancel: {
            label: 'Cancel',
            callback: () => resolve(null)
          }
        },
        close: () => { if (!submitted) resolve(null); }
      }, {
        width: 500
      }).render(true);
    });
  }

  /**
   * Perform the actual breakthrough CLASH
   * @private
   */
  static async _performBreakthroughClash(actor, selection) {
    try {
      let playerDice, playerDie, attributeKey, itemName, item;

      // Determine player's dice pool
      if (selection.type === 'skill') {
        item = selection.item;
        itemName = item.name;
        attributeKey = item.system.attribute;
        playerDice = Number(item.system.level) || 2;
        playerDie = CLASHUtils.attributeDie(actor, attributeKey) || 6;
      } else {
        attributeKey = selection.attributeKey;
        itemName = `Untrained ${attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1)}`;
        playerDice = 1; // Untrained = 1 die
        playerDie = CLASHUtils.attributeDie(actor, attributeKey) || 6;
      }

      // Get modifiers
      const modifiers = game.clash.getApplicableModifiers(actor, 'any');
      const penalty = modifiers.totalPenalty || 0;
      const bonus = modifiers.bonuses || 0;

      // Build player formula
      let playerFormula = `${playerDice}d${playerDie}`;
      if (penalty > 0) playerFormula += ` - ${penalty}`;
      if (bonus > 0) playerFormula += ` + ${bonus}`;

      // Roll player dice
      const playerRoll = await new Roll(playerFormula).evaluate();
      const playerTotal = playerRoll.total;

      await playerRoll.toMessage({
        flavor: `<strong>Breakthrough CLASH</strong> - ${actor.name} with ${itemName}`,
        speaker: ChatMessage.getSpeaker({ actor })
      });

      // Request GM opposition
      await this._requestGMBreakthroughOpposition(actor, selection, playerTotal, attributeKey, itemName);

    } catch (error) {
      console.error('CLASH Progress: Error performing breakthrough CLASH:', error);
      ui.notifications.error('Failed to perform breakthrough CLASH');
    }
  }

  /**
   * Request GM to provide breakthrough opposition
   * @private
   */
  static async _requestGMBreakthroughOpposition(actor, selection, playerTotal, attributeKey, itemName) {
    try {
      // Create chat message with flag for GM
      await ChatMessage.create({
        content: `
          <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 3px solid #ffd700; padding: 15px; border-radius: 8px;">
            <h2 style="color: #ffd700; margin: 0 0 10px 0; text-align: center;">⭐ BREAKTHROUGH CLASH</h2>
            <div style="text-align: center; margin-bottom: 15px;">
              <div style="font-size: 1.1em;"><strong>${actor.name}</strong> attempts breakthrough with <strong>${itemName}</strong></div>
              <div style="color: #aaa; font-size: 0.9em; margin-top: 5px;">Player Total: <strong style="color: #4a9eff;">${playerTotal}</strong></div>
            </div>
            <div style="text-align: center; color: #ffd700; font-style: italic;">
              GM: Provide opposition for this breakthrough CLASH
            </div>
          </div>
        `,
        flags: {
          'clash-system': {
            breakthroughRequest: {
              actorId: actor.id,
              playerTotal: playerTotal,
              attributeKey: attributeKey,
              itemName: itemName,
              selectionType: selection.type,
              itemId: selection.item?.id || null
            }
          }
        }
      });

      // If current user is GM, show dialog immediately
      if (game.user.isGM) {
        await this.showGMBreakthroughDialog({
          actorId: actor.id,
          playerTotal: playerTotal,
          attributeKey: attributeKey,
          itemName: itemName,
          selectionType: selection.type,
          itemId: selection.item?.id || null
        });
      }

    } catch (error) {
      console.error('CLASH Progress: Error requesting GM breakthrough opposition:', error);
    }
  }

  /**
   * Show GM breakthrough opposition dialog
   * @param {object} data - Breakthrough request data
   */
  static async showGMBreakthroughDialog(data) {
    if (!game.user.isGM) return;

    try {
      const actor = game.actors.get(data.actorId);
      if (!actor) return;

      const result = await new Promise((resolve) => {
        let submitted = false;

        new Dialog({
          title: 'GM Breakthrough Opposition',
          content: `
            <div style="margin-bottom: 15px;">
              <h3 style="color: #ffd700;">⭐ Breakthrough CLASH</h3>
              <p><strong>${actor.name}</strong> attempts breakthrough with <strong>${data.itemName}</strong></p>
              <p style="color: #4a9eff;">Player Total: <strong>${data.playerTotal}</strong></p>
            </div>
            <form>
              <div class="form-group">
                <label>GM Dice Count</label>
                <input type="number" name="gmDice" value="3" min="1" max="10" />
              </div>
              <div class="form-group">
                <label>GM Die Size</label>
                <select name="gmDie">
                  <option value="4">d4</option>
                  <option value="6" selected>d6</option>
                  <option value="8">d8</option>
                  <option value="10">d10</option>
                  <option value="12">d12</option>
                  <option value="20">d20</option>
                </select>
              </div>
              <div class="form-group">
                <label>Modifier</label>
                <input type="number" name="gmModifier" value="0" />
                <small style="color: #aaa;">Positive for bonus, negative for penalty</small>
              </div>
            </form>
          `,
          buttons: {
            roll: {
              label: 'Roll Opposition',
              icon: '<i class="fas fa-dice"></i>',
              callback: html => {
                submitted = true;
                resolve({
                  gmDice: parseInt(html.find('[name="gmDice"]').val()) || 3,
                  gmDie: parseInt(html.find('[name="gmDie"]').val()) || 6,
                  gmModifier: parseInt(html.find('[name="gmModifier"]').val()) || 0
                });
              }
            },
            cancel: {
              label: 'Cancel',
              callback: () => resolve(null)
            }
          },
          close: () => { if (!submitted) resolve(null); }
        }, {
          width: 400
        }).render(true);
      });

      if (!result) return;

      // Roll GM opposition
      let gmFormula = `${result.gmDice}d${result.gmDie}`;
      if (result.gmModifier > 0) gmFormula += ` + ${result.gmModifier}`;
      if (result.gmModifier < 0) gmFormula += ` - ${Math.abs(result.gmModifier)}`;

      const gmRoll = await new Roll(gmFormula).evaluate();
      const gmTotal = gmRoll.total;

      await gmRoll.toMessage({
        flavor: `<strong>GM Breakthrough Opposition</strong>`,
        speaker: ChatMessage.getSpeaker()
      });

      // Resolve breakthrough
      await this._resolveBreakthrough(actor, data, data.playerTotal, gmTotal);

    } catch (error) {
      console.error('CLASH Progress: Error in GM breakthrough dialog:', error);
    }
  }

  /**
   * Resolve breakthrough CLASH result
   * @private
   */
  static async _resolveBreakthrough(actor, data, playerTotal, gmTotal) {
    try {
      if (playerTotal === gmTotal) {
        // Tie - reroll
        await ChatMessage.create({
          content: `<div style="text-align: center; padding: 10px; background: rgba(255, 170, 0, 0.2); border-radius: 4px;">
            <strong>Breakthrough CLASH Tie!</strong> Both rolled ${playerTotal}. Rerolling...
          </div>`
        });

        // Restart the breakthrough attempt
        const item = data.itemId ? actor.items.get(data.itemId) : null;
        const selection = data.selectionType === 'skill' 
          ? { type: 'skill', item: item }
          : { type: 'attribute', attributeKey: data.attributeKey };
        
        await this._performBreakthroughClash(actor, selection);
        return;
      }

      const success = playerTotal > gmTotal;
      const margin = Math.abs(playerTotal - gmTotal);

      // Display result
      await ChatMessage.create({
        content: CLASHUtils.formatChatMessage({
          title: 'BREAKTHROUGH CLASH RESULT',
          icon: success ? '⭐' : '❌',
          color: success ? CLASH_CONSTANTS.CHAT.COLORS.SUCCESS : CLASH_CONSTANTS.CHAT.COLORS.ERROR,
          content: `
            <div style="font-size: 1.1em; margin-bottom: 10px;">
              <strong>${actor.name}</strong> ${success ? 'achieves' : 'fails'} breakthrough with <strong>${data.itemName}</strong>!
            </div>
            <div style="color: #aaa; font-size: 0.9em; line-height: 1.5;">
              Player: ${playerTotal}<br/>
              GM: ${gmTotal}<br/>
              Margin: ${margin}
            </div>
            ${success ? '<div style="color: #6bb66b; margin-top: 10px;">🎉 Breakthrough achieved! Choose how to save it.</div>' : ''}
          `
        }),
        speaker: ChatMessage.getSpeaker({ actor })
      });

      if (success) {
        // Show breakthrough success dialog with save/ignore options
        await this.showBreakthroughSuccessDialog(actor, data);

        // Clear success counter on the item/attribute
        if (data.itemId) {
          const item = actor.items.get(data.itemId);
          if (item) {
            await item.update({ 'system.successes': 0 });
          }
        } else if (data.attributeKey) {
          await actor.update({
            [`system.attributes.${data.attributeKey}.successes`]: 0
          });
        }
      }

    } catch (error) {
      console.error('CLASH Progress: Error resolving breakthrough:', error);
    }
  }

  /**
   * Show breakthrough success dialog - player chooses to save or ignore
   * @param {Actor} actor - The actor
   * @param {object} breakthroughData - Data about the breakthrough
   */
  static async showBreakthroughSuccessDialog(actor, breakthroughData) {
    try {
      const choice = await new Promise((resolve) => {
        let submitted = false;

        new Dialog({
          title: 'Breakthrough Achieved!',
          content: `
            <div style="text-align: center; margin-bottom: 20px;">
              <h2 style="color: #ffd700; margin: 0 0 15px 0;">⭐ BREAKTHROUGH!</h2>
              <p style="font-size: 1.1em;"><strong>${actor.name}</strong> achieved a breakthrough with:</p>
              <p style="padding: 10px; background: rgba(74, 158, 255, 0.1); border-radius: 4px; font-size: 1.2em; margin: 10px 0;">
                <strong>${breakthroughData.itemName}</strong>
              </p>
              <p style="color: #aaa; font-size: 0.9em;">Attribute: ${breakthroughData.attributeKey.charAt(0).toUpperCase() + breakthroughData.attributeKey.slice(1)}</p>
            </div>
            ${actor.system?.progress?.pendingBreakthrough ? `
              <div style="background: rgba(255, 170, 0, 0.1); padding: 10px; border-radius: 4px; margin: 15px 0;">
                <p style="color: #ffaa00; margin: 0;"><strong>⚠️ Warning:</strong> You already have a saved breakthrough:</p>
                <p style="margin: 5px 0 0 0; color: #aaa;">${actor.system.progress.pendingBreakthrough.name}</p>
              </div>
            ` : ''}
            <p style="margin-top: 15px;">What would you like to do?</p>
          `,
          buttons: {
            save: {
              label: 'Save Breakthrough',
              icon: '<i class="fas fa-save"></i>',
              callback: () => {
                submitted = true;
                resolve('save');
              }
            },
            ignore: {
              label: 'Ignore',
              icon: '<i class="fas fa-times"></i>',
              callback: () => {
                submitted = true;
                resolve('ignore');
              }
            }
          },
          default: 'save',
          close: () => { if (!submitted) resolve('ignore'); }
        }, {
          width: 500
        }).render(true);
      });

      if (choice === 'save') {
        // Save the breakthrough
        await actor.update({
          'system.progress.pendingBreakthrough': {
            name: breakthroughData.itemName,
            attribute: breakthroughData.attributeKey,
            type: breakthroughData.selectionType,
            itemId: breakthroughData.itemId,
            timestamp: Date.now()
          }
        });

        ui.notifications.info(`Breakthrough saved: ${breakthroughData.itemName}`);

        await ChatMessage.create({
          content: `<div style="text-align: center; padding: 10px; background: rgba(107, 182, 107, 0.2); border-radius: 4px;">
            <strong>${actor.name}</strong> saved their breakthrough: <strong>${breakthroughData.itemName}</strong><br/>
            <span style="color: #aaa; font-size: 0.9em;">Ready for training!</span>
          </div>`,
          whisper: [game.user.id]
        });
      } else {
        ui.notifications.info('Breakthrough ignored');
      }

    } catch (error) {
      console.error('CLASH Progress: Error in breakthrough success dialog:', error);
    }
  }

  /**
   * Show training/advancement dialog for character with pending breakthrough
   * Triggered by GM
   * @param {Actor} actor - The actor to train
   */
  static async showTrainingDialog(actor) {
    try {
      if (!actor) return;

      const breakthrough = actor.system?.progress?.pendingBreakthrough;
      if (!breakthrough) {
        ui.notifications.warn(`${actor.name} has no pending breakthrough to train`);
        return;
      }

      // Get current values
      const attributeDie = CLASHUtils.attributeDie(actor, breakthrough.attribute) || 6;
      const currentDieIndex = CLASH_CONSTANTS.DICE_SIZES.indexOf(attributeDie);
      const nextDie = CLASH_CONSTANTS.DICE_SIZES[currentDieIndex + 1] || attributeDie;
      const canAdvanceAttr = currentDieIndex < CLASH_CONSTANTS.DICE_SIZES.length - 1;

      // Check if breakthrough was for a skill/technique
      let breakthroughItem = null;
      let currentLevel = 0;
      let canAdvanceSkill = false;

      if (breakthrough.itemId) {
        breakthroughItem = actor.items.get(breakthrough.itemId);
        if (breakthroughItem) {
          currentLevel = Number(breakthroughItem.system?.level) || 2;
          const maxLevel = breakthroughItem.type === 'skill' 
            ? CLASH_CONSTANTS.SKILL.LEVEL_MAX 
            : CLASH_CONSTANTS.TECHNIQUE.LEVEL_MAX;
          canAdvanceSkill = currentLevel < maxLevel;
        }
      }

      // Build training options
      const options = await new Promise((resolve) => {
        let submitted = false;

        let content = `
          <div style="margin-bottom: 20px;">
            <h3 style="color: #ffd700; text-align: center;">⭐ Training Options</h3>
            <div style="text-align: center; margin: 15px 0; padding: 10px; background: rgba(74, 158, 255, 0.1); border-radius: 4px;">
              <strong>${actor.name}</strong> is ready to train their breakthrough:<br/>
              <strong style="color: #4a9eff; font-size: 1.1em;">${breakthrough.name}</strong><br/>
              <span style="color: #aaa; font-size: 0.9em;">Attribute: ${breakthrough.attribute.charAt(0).toUpperCase() + breakthrough.attribute.slice(1)}</span>
            </div>
          </div>
          <form>
            <div class="form-group">
              <label style="font-weight: bold; color: #6bb66b;">Choose Training Option:</label>
              <div style="margin-top: 10px;">
                <div style="margin: 10px 0; padding: 10px; background: rgba(255, 255, 255, 0.05); border-radius: 4px;">
                  <input type="radio" name="trainingOption" value="attribute" id="opt-attr" ${canAdvanceAttr ? '' : 'disabled'} />
                  <label for="opt-attr" style="margin-left: 5px;">
                    <strong>Advance Attribute:</strong> ${breakthrough.attribute.charAt(0).toUpperCase() + breakthrough.attribute.slice(1)} 
                    d${attributeDie} → d${nextDie}
                    ${!canAdvanceAttr ? '<span style="color: #cc6666;"> (Already at max)</span>' : ''}
                  </label>
                </div>
        `;

        if (breakthroughItem && canAdvanceSkill) {
          content += `
                <div style="margin: 10px 0; padding: 10px; background: rgba(255, 255, 255, 0.05); border-radius: 4px;">
                  <input type="radio" name="trainingOption" value="skill" id="opt-skill" checked />
                  <label for="opt-skill" style="margin-left: 5px;">
                    <strong>Advance Skill/Technique:</strong> ${breakthroughItem.name} 
                    Level ${currentLevel} → ${currentLevel + 1}
                  </label>
                </div>
          `;
        } else if (breakthroughItem && !canAdvanceSkill) {
          content += `
                <div style="margin: 10px 0; padding: 10px; background: rgba(255, 255, 255, 0.05); border-radius: 4px;">
                  <input type="radio" name="trainingOption" value="skill" id="opt-skill" disabled />
                  <label for="opt-skill" style="margin-left: 5px; color: #888;">
                    <strong>Advance Skill/Technique:</strong> ${breakthroughItem.name} 
                    <span style="color: #cc6666;">(Already at max level)</span>
                  </label>
                </div>
          `;
        }

        content += `
                <div style="margin: 10px 0; padding: 10px; background: rgba(255, 255, 255, 0.05); border-radius: 4px;">
                  <input type="radio" name="trainingOption" value="newskill" id="opt-new" ${!canAdvanceSkill && breakthroughItem ? 'checked' : ''} />
                  <label for="opt-new" style="margin-left: 5px;">
                    <strong>Learn New Skill:</strong> Create a new skill based on ${breakthrough.attribute.charAt(0).toUpperCase() + breakthrough.attribute.slice(1)}
                  </label>
                </div>
              </div>
            </div>
          </form>
        `;

        new Dialog({
          title: `Training: ${actor.name}`,
          content: content,
          buttons: {
            train: {
              label: 'Complete Training',
              icon: '<i class="fas fa-graduation-cap"></i>',
              callback: html => {
                submitted = true;
                resolve(html.find('[name="trainingOption"]:checked').val());
              }
            },
            cancel: {
              label: 'Cancel',
              callback: () => resolve(null)
            }
          },
          default: 'train',
          close: () => { if (!submitted) resolve(null); }
        }, {
          width: 600
        }).render(true);
      });

      if (!options) return;

      // Execute training choice
      await this._executeTraining(actor, breakthrough, options);

    } catch (error) {
      console.error('CLASH Progress: Error in training dialog:', error);
      ui.notifications.error('Failed to open training dialog');
    }
  }

  /**
   * Execute the chosen training option
   * @private
   */
  static async _executeTraining(actor, breakthrough, option) {
    try {
      let trainingDescription = '';

      switch (option) {
        case 'attribute':
          // Advance attribute die
          await this._advanceAttribute(actor, breakthrough.attribute);
          trainingDescription = `Advanced ${breakthrough.attribute.charAt(0).toUpperCase() + breakthrough.attribute.slice(1)} attribute`;
          break;

        case 'skill':
          // Advance skill/technique level
          const item = actor.items.get(breakthrough.itemId);
          if (item) {
            await this._advanceSkillLevel(actor, item);
            trainingDescription = `Advanced ${item.name} to Level ${Number(item.system.level) + 1}`;
          }
          break;

        case 'newskill':
          // Learn new skill
          await this._learnNewSkill(actor, breakthrough.attribute);
          trainingDescription = `Learned a new skill based on ${breakthrough.attribute.charAt(0).toUpperCase() + breakthrough.attribute.slice(1)}`;
          break;
      }

      // Clear the breakthrough
      await actor.update({
        'system.progress.pendingBreakthrough': null
      });

      // Post completion message
      await ChatMessage.create({
        content: CLASHUtils.formatChatMessage({
          title: 'TRAINING COMPLETE',
          icon: '🎓',
          color: CLASH_CONSTANTS.CHAT.COLORS.SUCCESS,
          content: `
            <div style="font-size: 1.1em; margin-bottom: 10px;">
              <strong>${actor.name}</strong> completed training!
            </div>
            <div style="color: #aaa; font-size: 0.9em;">
              ${trainingDescription}
            </div>
          `
        }),
        speaker: ChatMessage.getSpeaker({ actor })
      });

      ui.notifications.info('Training completed successfully!');

    } catch (error) {
      console.error('CLASH Progress: Error executing training:', error);
      ui.notifications.error('Failed to complete training');
    }
  }

  /**
   * Advance an attribute die size
   * @private
   */
  static async _advanceAttribute(actor, attributeKey) {
    try {
      const currentDie = CLASHUtils.attributeDie(actor, attributeKey) || 6;
      const currentIndex = CLASH_CONSTANTS.DICE_SIZES.indexOf(currentDie);
      
      if (currentIndex === -1 || currentIndex >= CLASH_CONSTANTS.DICE_SIZES.length - 1) {
        throw new Error('Attribute already at maximum');
      }

      const nextDie = CLASH_CONSTANTS.DICE_SIZES[currentIndex + 1];

      await actor.update({
        [`system.attributes.${attributeKey}.die`]: nextDie
      });

      ui.notifications.info(`${attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1)} advanced to d${nextDie}!`);

    } catch (error) {
      console.error('CLASH Progress: Error advancing attribute:', error);
      throw error;
    }
  }

  /**
   * Advance a skill/technique level
   * @private
   */
  static async _advanceSkillLevel(actor, item) {
    try {
      const currentLevel = Number(item.system?.level) || 2;
      const maxLevel = item.type === 'skill' 
        ? CLASH_CONSTANTS.SKILL.LEVEL_MAX 
        : CLASH_CONSTANTS.TECHNIQUE.LEVEL_MAX;

      if (currentLevel >= maxLevel) {
        throw new Error('Skill/technique already at maximum level');
      }

      await item.update({
        'system.level': currentLevel + 1,
        'system.successes': 0 // Reset successes
      });

      ui.notifications.info(`${item.name} advanced to Level ${currentLevel + 1}!`);

    } catch (error) {
      console.error('CLASH Progress: Error advancing skill level:', error);
      throw error;
    }
  }

  /**
   * Learn a new skill based on attribute
   * @private
   */
  static async _learnNewSkill(actor, attributeKey) {
    try {
      // Import dialogs module
      const { CLASHDialogs } = await import('./dialogs.js');
      
      // Call the skill creation dialog with the attribute pre-selected
      await CLASHDialogs.createSkillDialog(actor, attributeKey);

    } catch (error) {
      console.error('CLASH Progress: Error learning new skill:', error);
      throw error;
    }
  }

  /**
   * Clear a pending breakthrough (GM only)
   * @param {Actor} actor - The actor
   */
  static async clearBreakthrough(actor) {
    try {
      if (!game.user.isGM) {
        ui.notifications.warn('Only the GM can clear breakthroughs');
        return;
      }

      if (!actor.system?.progress?.pendingBreakthrough) {
        ui.notifications.warn(`${actor.name} has no pending breakthrough`);
        return;
      }

      const confirmed = await Dialog.confirm({
        title: 'Clear Breakthrough',
        content: `<p>Are you sure you want to clear the pending breakthrough for <strong>${actor.name}</strong>?</p>
          <p style="color: #aaa;">Breakthrough: ${actor.system.progress.pendingBreakthrough.name}</p>`,
        yes: () => true,
        no: () => false
      });

      if (!confirmed) return;

      await actor.update({
        'system.progress.pendingBreakthrough': null
      });

      ui.notifications.info('Breakthrough cleared');

    } catch (error) {
      console.error('CLASH Progress: Error clearing breakthrough:', error);
      ui.notifications.error('Failed to clear breakthrough');
    }
  }

  /**
   * Display progress summary for an actor
   * @param {Actor} actor - The actor
   */
  static async displayProgressSummary(actor) {
    try {
      const skills = actor.items.filter(i => i.type === 'skill' || i.type === 'technique');
      const breakthrough = actor.system?.progress?.pendingBreakthrough;

      let content = `
        <div style="margin-bottom: 15px;">
          <strong>${actor.name}</strong> - Progress Summary
        </div>
      `;

      // Pending breakthrough
      if (breakthrough) {
        content += `
          <div style="padding: 10px; background: rgba(255, 215, 0, 0.1); border-left: 3px solid #ffd700; border-radius: 4px; margin-bottom: 15px;">
            <strong style="color: #ffd700;">⭐ Pending Breakthrough:</strong><br/>
            <span style="margin-left: 15px;">${breakthrough.name}</span><br/>
            <span style="margin-left: 15px; color: #aaa; font-size: 0.9em;">Attribute: ${breakthrough.attribute}</span>
          </div>
        `;
      }

      // Skills/Techniques with successes
      const itemsWithSuccesses = skills.filter(i => Number(i.system?.successes) > 0);
      if (itemsWithSuccesses.length > 0) {
        content += `
          <div style="margin-bottom: 15px;">
            <strong>Items with Successes:</strong>
            <ul style="margin: 5px 0 0 20px; list-style: none; padding: 0;">
        `;
        for (const item of itemsWithSuccesses) {
          const successes = Number(item.system.successes);
          content += `<li style="margin: 5px 0;">• ${item.name}: ${successes} success${successes > 1 ? 'es' : ''}</li>`;
        }
        content += `</ul></div>`;
      }

      // Attributes with successes
      const attrsWithSuccesses = CLASH_CONSTANTS.ATTRIBUTES.filter(attr =>
        Number(actor.system?.attributes?.[attr]?.successes) > 0
      );
      if (attrsWithSuccesses.length > 0) {
        content += `
          <div style="margin-bottom: 15px;">
            <strong>Untrained Attributes with Successes:</strong>
            <ul style="margin: 5px 0 0 20px; list-style: none; padding: 0;">
        `;
        for (const attr of attrsWithSuccesses) {
          const successes = Number(actor.system.attributes[attr].successes);
          const attrName = attr.charAt(0).toUpperCase() + attr.slice(1);
          content += `<li style="margin: 5px 0;">• ${attrName}: ${successes} success${successes > 1 ? 'es' : ''}</li>`;
        }
        content += `</ul></div>`;
      }

      if (itemsWithSuccesses.length === 0 && attrsWithSuccesses.length === 0 && !breakthrough) {
        content += `<div style="color: #aaa;">No tracked progress yet.</div>`;
      }

      await ChatMessage.create({
        content: CLASHUtils.formatChatMessage({
          title: 'PROGRESS SUMMARY',
          icon: '📊',
          color: CLASH_CONSTANTS.CHAT.COLORS.INFO,
          content: content
        }),
        speaker: ChatMessage.getSpeaker({ actor })
      });

    } catch (error) {
      console.error('CLASH Progress: Error displaying progress summary:', error);
    }
  }
}

