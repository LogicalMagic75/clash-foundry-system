/**
 * CLASH System - Advancement Module
 * Handles character advancement including skill leveling and attribute advancement
 * Per CLASH rules Chapter 7: Advancement
 */

import { CLASH_CONSTANTS, isValidDieSize } from './constants.js';
import { CLASHUtils } from './utils.js';
import { ValidationService } from './services/ValidationService.js';
import { DialogBuilder } from './services/DialogBuilder.js';

export class CLASHAdvancement {
  /**
   * Track successful use of a skill or technique
   * @param {Actor} actor - The actor
   * @param {Item} item - The skill or technique used
   * @param {boolean} success - Whether the roll was successful
   */
  static async trackSuccess(actor, item, success) {
    try {
      if (!success || !item) {
        return; // Only track successful uses
      }

      const currentSuccesses = Number(item.system?.successes) || 0;
      const newSuccesses = currentSuccesses + 1;
      
      await item.update({
        "system.successes": newSuccesses
      });

      // Check if advancement threshold reached
      if (item.type === 'skill') {
        await this.checkSkillAdvancement(actor, item, newSuccesses);
      }

    } catch (error) {
      console.error('CLASH: Error tracking success:', error);
    }
  }

  /**
   * Check if skill is ready to advance
   * @param {Actor} actor - The actor
   * @param {Item} skill - The skill
   * @param {number} successes - Current success count
   */
  static async checkSkillAdvancement(actor, skill, successes) {
    try {
      const currentLevel = Number(skill.system?.level) || 2;
      
      // Cannot advance beyond max level
      if (currentLevel >= CLASH_CONSTANTS.SKILL.LEVEL_MAX) {
        return;
      }

      // Get threshold for next level
      const threshold = CLASH_CONSTANTS.ADVANCEMENT.SKILL_SUCCESSES_PER_LEVEL[currentLevel];
      
      if (!threshold) {
        return; // No threshold defined for this level
      }

      // Check if threshold reached
      if (successes >= threshold) {
        await this.offerSkillAdvancement(actor, skill, currentLevel + 1);
      }

    } catch (error) {
      console.error('CLASH: Error checking skill advancement:', error);
    }
  }

  /**
   * Offer skill advancement to player
   * @param {Actor} actor - The actor
   * @param {Item} skill - The skill
   * @param {number} newLevel - The new level
   */
  static async offerSkillAdvancement(actor, skill, newLevel) {
    try {
      const currentLevel = Number(skill.system?.level) || 2;
      
      const confirmed = await DialogBuilder.confirm({
        title: 'Skill Advancement',
        content: `
          <div style="text-align: center;">
            <h3 style="color: #6bb66b; margin-bottom: 10px;">🌟 Skill Ready to Advance!</h3>
            <p><strong>${skill.name}</strong> is ready to advance from Level ${currentLevel} to Level ${newLevel}!</p>
            <p style="color: #aaa; font-size: 0.9em;">This will increase your dice pool for this skill.</p>
          </div>
        `,
        confirmLabel: 'Advance Skill',
        cancelLabel: 'Not Now'
      });

      if (!confirmed) {
        return;
      }

      // Advance the skill
      await skill.update({
        "system.level": newLevel,
        "system.successes": 0 // Reset success counter
      });

      // Post advancement notification
      await ChatMessage.create({
        content: CLASHUtils.formatChatMessage({
          title: 'SKILL ADVANCEMENT',
          icon: '🌟',
          color: CLASH_CONSTANTS.CHAT.COLORS.SUCCESS,
          content: `
            <div style="font-size: 1.1em; margin-bottom: 5px;">
              <strong>${actor.name}</strong> advances <strong>${skill.name}</strong>!
            </div>
            <div style="color: #aaa; font-size: 0.9em;">
              Level ${currentLevel} → Level ${newLevel}
            </div>
          `
        }),
        speaker: ChatMessage.getSpeaker({actor: actor})
      });

      ui.notifications.info(`${skill.name} advanced to Level ${newLevel}!`);

    } catch (error) {
      console.error('CLASH: Error offering skill advancement:', error);
    }
  }

  /**
   * Manually advance a skill (GM or player)
   * @param {Actor} actor - The actor
   * @param {Item} skill - The skill to advance
   */
  static async advanceSkill(actor, skill) {
    try {
      const currentLevel = Number(skill.system?.level) || 2;

      if (currentLevel >= CLASH_CONSTANTS.SKILL.LEVEL_MAX) {
        ui.notifications.warn(`${skill.name} is already at maximum level (${CLASH_CONSTANTS.SKILL.LEVEL_MAX}).`);
        return;
      }

      const dlg = await new Promise(resolve => {
        new Dialog({
          title: `Advance ${skill.name}`,
          content: `
            <form>
              <div class="form-group">
                <label>Current Level</label>
                <input type="number" value="${currentLevel}" readonly style="background: #333; color: #aaa;"/>
              </div>
              <div class="form-group">
                <label>New Level</label>
                <input type="number" name="newLevel" value="${currentLevel + 1}" min="${currentLevel + 1}" max="${CLASH_CONSTANTS.SKILL.LEVEL_MAX}"/>
              </div>
              <div class="form-group">
                <label>Current Successes</label>
                <input type="number" value="${skill.system?.successes || 0}" readonly style="background: #333; color: #aaa;"/>
              </div>
            </form>
          `,
          buttons: {
            advance: {
              label: 'Advance',
              callback: html => resolve(html)
            },
            cancel: {
              label: 'Cancel',
              callback: () => resolve(null)
            }
          }
        }).render(true);
      });

      if (!dlg) return;

      const newLevel = parseInt(dlg.find('[name="newLevel"]').val());
      
      if (newLevel <= currentLevel || newLevel > CLASH_CONSTANTS.SKILL.LEVEL_MAX) {
        ui.notifications.warn('Invalid level specified.');
        return;
      }

      await skill.update({
        "system.level": newLevel
      });

      ui.notifications.info(`${skill.name} advanced to Level ${newLevel}!`);

    } catch (error) {
      console.error('CLASH: Error advancing skill:', error);
      ui.notifications.error('Failed to advance skill.');
    }
  }

  /**
   * Advance an attribute
   * @param {Actor} actor - The actor
   * @param {string} attributeKey - The attribute to advance
   */
  static async advanceAttribute(actor, attributeKey) {
    try {
      const currentDie = Number(actor.system?.attributes?.[attributeKey]?.die) || 6;
      const currentIndex = CLASH_CONSTANTS.DICE_SIZES.indexOf(currentDie);
      
      if (currentIndex === -1 || currentIndex >= CLASH_CONSTANTS.DICE_SIZES.length - 1) {
        ui.notifications.warn(`${attributeKey} is already at maximum (d${currentDie}).`);
        return;
      }

      const nextDie = CLASH_CONSTANTS.DICE_SIZES[currentIndex + 1];
      const currentSlots = CLASH_CONSTANTS.ATTRIBUTE_SLOTS[currentDie];
      const newSlots = CLASH_CONSTANTS.ATTRIBUTE_SLOTS[nextDie];
      
      // Calculate slot usage
      const slotUsage = CLASHUtils.calculateSlotUsage(actor);
      const usage = slotUsage[attributeKey];

      const willOverflow = usage.used > newSlots;

      let content = `
        <div>
          <h3>Advance ${attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1)}</h3>
          <div class="form-group">
            <p>Current: d${currentDie} (${currentSlots} slots, ${usage.used} used)</p>
            <p>New: d${nextDie} (${newSlots} slots)</p>
          </div>
      `;

      if (willOverflow) {
        const overflow = usage.used - newSlots;
        content += `
          <div style="background: rgba(204, 102, 102, 0.2); padding: 10px; border-radius: 4px; margin: 10px 0;">
            <p style="color: #cc6666; margin: 0;">
              ⚠️ Warning: You have ${overflow} too many skills/techniques!
            </p>
            <p style="color: #aaa; font-size: 0.9em; margin: 5px 0 0 0;">
              You will need to forget ${overflow} skill(s)/technique(s) to proceed.
            </p>
          </div>
        `;
      }

      content += `</div>`;

      const confirmed = await DialogBuilder.confirm({
        title: 'Advance Attribute',
        content: content,
        confirmLabel: 'Advance',
        cancelLabel: 'Cancel'
      });

      if (!confirmed) return;

      // If overflow, show forget dialog
      if (willOverflow) {
        await this.forgetSkillsDialog(actor, attributeKey, usage.used - newSlots);
      }

      // Advance the attribute
      await actor.update({
        [`system.attributes.${attributeKey}.die`]: nextDie
      });

      await ChatMessage.create({
        content: CLASHUtils.formatChatMessage({
          title: 'ATTRIBUTE ADVANCEMENT',
          icon: '⬆️',
          color: CLASH_CONSTANTS.CHAT.COLORS.SUCCESS,
          content: `
            <div style="font-size: 1.1em; margin-bottom: 5px;">
              <strong>${actor.name}</strong> advances <strong>${attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1)}</strong>!
            </div>
            <div style="color: #aaa; font-size: 0.9em;">
              d${currentDie} → d${nextDie} (${currentSlots} → ${newSlots} slots)
            </div>
          `
        }),
        speaker: ChatMessage.getSpeaker({actor: actor})
      });

      ui.notifications.info(`${attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1)} advanced to d${nextDie}!`);

    } catch (error) {
      console.error('CLASH: Error advancing attribute:', error);
      ui.notifications.error('Failed to advance attribute.');
    }
  }

  /**
   * Dialog to forget skills when slots overflow
   * @param {Actor} actor - The actor
   * @param {string} attributeKey - The attribute
   * @param {number} numberToForget - How many to forget
   */
  static async forgetSkillsDialog(actor, attributeKey, numberToForget) {
    try {
      const slotUsage = CLASHUtils.calculateSlotUsage(actor);
      const usage = slotUsage[attributeKey];
      const items = [...usage.skills, ...usage.techniques];

      if (items.length === 0) {
        return;
      }

      const dlg = await new Promise(resolve => {
        new Dialog({
          title: `Forget Skills/Techniques`,
          content: `
            <div style="margin-bottom: 15px;">
              <p>You must forget <strong>${numberToForget}</strong> skill(s)/technique(s) from ${attributeKey} to proceed.</p>
            </div>
            <form>
              <div style="max-height: 300px; overflow-y: auto; border: 1px solid #666; padding: 10px; background: #222;">
                ${items.map(item => `
                  <div style="margin: 5px 0;">
                    <input type="checkbox" name="forget_${item.id}" value="${item.id}"/>
                    <label style="margin-left: 5px;">${item.name} (Level ${item.system.level}, ${item.type})</label>
                  </div>
                `).join('')}
              </div>
            </form>
          `,
          buttons: {
            forget: {
              label: 'Forget Selected',
              callback: html => resolve(html)
            },
            cancel: {
              label: 'Cancel',
              callback: () => resolve(null)
            }
          }
        }).render(true);
      });

      if (!dlg) {
        throw new Error('Must forget skills to advance attribute');
      }

      // Collect selected items
      const toForget = [];
      items.forEach(item => {
        if (dlg.find(`[name="forget_${item.id}"]`).is(':checked')) {
          toForget.push(item.id);
        }
      });

      if (toForget.length < numberToForget) {
        ui.notifications.warn(`You must select at least ${numberToForget} item(s) to forget.`);
        throw new Error('Not enough items selected');
      }

      // Delete the items
      await actor.deleteEmbeddedDocuments('Item', toForget);
      ui.notifications.info(`Forgot ${toForget.length} item(s).`);

    } catch (error) {
      console.error('CLASH: Error in forget skills dialog:', error);
      throw error;
    }
  }

  /**
   * Display advancement progress for an item
   * @param {Item} item - The skill or technique
   * @returns {string} - Progress display
   */
  static getAdvancementProgress(item) {
    const currentLevel = Number(item.system?.level) || 2;
    const successes = Number(item.system?.successes) || 0;

    if (currentLevel >= CLASH_CONSTANTS.SKILL.LEVEL_MAX) {
      return 'MAX LEVEL';
    }

    const threshold = CLASH_CONSTANTS.ADVANCEMENT.SKILL_SUCCESSES_PER_LEVEL[currentLevel];
    if (!threshold) {
      return `${successes} successes`;
    }

    const percentage = Math.floor((successes / threshold) * 100);
    return `${successes}/${threshold} (${percentage}%)`;
  }

  /**
   * Get advancement status for actor
   * @param {Actor} actor - The actor
   * @returns {object} - Advancement summary
   */
  static getAdvancementStatus(actor) {
    const skills = actor.items.filter(i => i.type === 'skill');
    const techniques = actor.items.filter(i => i.type === 'technique');

    const readyToAdvance = skills.filter(skill => {
      const level = Number(skill.system?.level) || 2;
      const successes = Number(skill.system?.successes) || 0;
      const threshold = CLASH_CONSTANTS.ADVANCEMENT.SKILL_SUCCESSES_PER_LEVEL[level];
      return threshold && successes >= threshold && level < CLASH_CONSTANTS.SKILL.LEVEL_MAX;
    });

    return {
      totalSkills: skills.length,
      totalTechniques: techniques.length,
      skillsReadyToAdvance: readyToAdvance.length,
      readySkills: readyToAdvance
    };
  }

  /**
   * Display advancement summary in chat
   * @param {Actor} actor - The actor
   */
  static async displayAdvancementSummary(actor) {
    try {
      const status = this.getAdvancementStatus(actor);

      let content = `
        <div style="font-size: 1em; margin-bottom: 10px;">
          <strong>${actor.name}</strong> - Advancement Status
        </div>
        <div style="color: #aaa; font-size: 0.9em; line-height: 1.5;">
          Skills: ${status.totalSkills}<br/>
          Techniques: ${status.totalTechniques}<br/>
      `;

      if (status.skillsReadyToAdvance > 0) {
        content += `
          <div style="color: #6bb66b; margin-top: 10px;">
            ✨ ${status.skillsReadyToAdvance} skill(s) ready to advance:
            <ul style="margin: 5px 0 0 20px;">
        `;
        for (const skill of status.readySkills) {
          content += `<li>${skill.name} (Level ${skill.system.level} → ${skill.system.level + 1})</li>`;
        }
        content += `</ul></div>`;
      } else {
        content += `<div style="color: #aaa; margin-top: 10px;">No skills ready to advance yet.</div>`;
      }

      content += `</div>`;

      await ChatMessage.create({
        content: CLASHUtils.formatChatMessage({
          title: 'ADVANCEMENT STATUS',
          icon: '📊',
          color: CLASH_CONSTANTS.CHAT.COLORS.INFO,
          content: content
        }),
        speaker: ChatMessage.getSpeaker({actor: actor})
      });

    } catch (error) {
      console.error('CLASH: Error displaying advancement summary:', error);
    }
  }

  /**
   * Open advancement management dialog
   * @param {Actor} actor - The actor
   */
  static async openAdvancementDialog(actor) {
    try {
      const status = this.getAdvancementStatus(actor);
      const skills = actor.items.filter(i => i.type === 'skill');

      const dlg = await new Promise(resolve => {
        new Dialog({
          title: `Advancement - ${actor.name}`,
          content: `
            <div style="max-height: 500px; overflow-y: auto;">
              <h3>Skills</h3>
              ${skills.length === 0 ? '<p style="color: #aaa;">No skills</p>' : ''}
              ${skills.map(skill => {
                const level = Number(skill.system?.level) || 2;
                const successes = Number(skill.system?.successes) || 0;
                const progress = this.getAdvancementProgress(skill);
                const canAdvance = level < CLASH_CONSTANTS.SKILL.LEVEL_MAX;
                
                return `
                  <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px; background: rgba(255, 255, 255, 0.05); border-radius: 4px; margin: 5px 0;">
                    <div>
                      <strong>${skill.name}</strong> (Level ${level})
                      <br/><small style="color: #aaa;">Progress: ${progress}</small>
                    </div>
                    ${canAdvance ? `<button type="button" class="advance-skill-btn" data-skill-id="${skill.id}">Advance</button>` : '<span style="color: #aaa;">MAX</span>'}
                  </div>
                `;
              }).join('')}
              
              <h3 style="margin-top: 20px;">Attributes</h3>
              ${CLASH_CONSTANTS.ATTRIBUTES.map(attr => {
                const die = Number(actor.system?.attributes?.[attr]?.die) || 6;
                const slots = CLASH_CONSTANTS.ATTRIBUTE_SLOTS[die];
                const usage = CLASHUtils.calculateSlotUsage(actor)[attr];
                const nextDieIndex = CLASH_CONSTANTS.DICE_SIZES.indexOf(die) + 1;
                const canAdvance = nextDieIndex < CLASH_CONSTANTS.DICE_SIZES.length;
                
                return `
                  <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px; background: rgba(255, 255, 255, 0.05); border-radius: 4px; margin: 5px 0;">
                    <div>
                      <strong>${attr.charAt(0).toUpperCase() + attr.slice(1)}</strong>: d${die}
                      <br/><small style="color: #aaa;">Slots: ${usage.used}/${slots}</small>
                    </div>
                    ${canAdvance ? `<button type="button" class="advance-attr-btn" data-attr="${attr}">Advance</button>` : '<span style="color: #aaa;">MAX</span>'}
                  </div>
                `;
              }).join('')}
            </div>
          `,
          render: html => {
            html.find('.advance-skill-btn').on('click', async (ev) => {
              const skillId = ev.currentTarget.dataset.skillId;
              const skill = actor.items.get(skillId);
              if (skill) {
                await this.advanceSkill(actor, skill);
              }
            });

            html.find('.advance-attr-btn').on('click', async (ev) => {
              const attr = ev.currentTarget.dataset.attr;
              await this.advanceAttribute(actor, attr);
            });
          },
          buttons: {
            close: {
              label: 'Close'
            }
          }
        }, {
          width: 600,
          height: 700
        }).render(true);
      });

    } catch (error) {
      console.error('CLASH: Error opening advancement dialog:', error);
      ui.notifications.error('Failed to open advancement dialog.');
    }
  }
}

