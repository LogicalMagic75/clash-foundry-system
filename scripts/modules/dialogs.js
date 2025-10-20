/**
 * CLASH System - Dialog Module
 * Handles all UI dialogs for skill/technique creation and healing/stabilization
 * ENHANCED with technique modifier builder UI
 */

import { CLASHUtils } from './utils.js';
import { CLASHHealing } from './healing.js';
import { CLASH_CONSTANTS } from './constants.js';
import { ValidationService } from './services/ValidationService.js';
import { DialogBuilder } from './services/DialogBuilder.js';

export class CLASHDialogs {
  /**
   * Create skill dialog
   */
  /**
   * Unified skill dialog - handles both creating and editing skills
   */
  static async skillDialog(skill = null, actor = null) {
    try {
      const isEditing = !!skill;
      const title = isEditing ? `Edit ${skill.name}` : "Create New Skill";
      
      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: title,
          content: `
            <form>
              <div class="form-group">
                <label>Skill Name</label>
                <input type="text" name="name" value="${skill?.name || ''}" placeholder="e.g., Swordplay, Archery, Dodging" autofocus/>
              </div>
              <div class="form-group">
                <label>Base Attribute</label>
                <select name="attribute">
                  <option value="force" ${(skill?.system?.attribute || '') === 'force' ? 'selected' : ''}>Force</option>
                  <option value="resilience" ${(skill?.system?.attribute || '') === 'resilience' ? 'selected' : ''}>Resilience</option>
                  <option value="deftness" ${(skill?.system?.attribute || '') === 'deftness' ? 'selected' : ''}>Deftness</option>
                  <option value="reason" ${(skill?.system?.attribute || '') === 'reason' ? 'selected' : ''}>Reason</option>
                  <option value="will" ${(skill?.system?.attribute || '') === 'will' ? 'selected' : ''}>Will</option>
                  <option value="acuity" ${(skill?.system?.attribute || '') === 'acuity' ? 'selected' : ''}>Acuity</option>
                </select>
              </div>
              <div class="form-group">
                <label>Category</label>
                <select name="category">
                  <option value="other" ${((skill?.system?.category || skill?.system?.type) || 'other') === 'other' ? 'selected' : ''}>Other</option>
                  <option value="attack" ${((skill?.system?.category || skill?.system?.type) || '') === 'attack' ? 'selected' : ''}>Attack</option>
                  <option value="defense" ${((skill?.system?.category || skill?.system?.type) || '') === 'defense' ? 'selected' : ''}>Defense</option>
                  <option value="stabilization" ${((skill?.system?.category || skill?.system?.type) || '') === 'stabilization' ? 'selected' : ''}>Stabilization</option>
                  <option value="healing" ${((skill?.system?.category || skill?.system?.type) || '') === 'healing' ? 'selected' : ''}>Healing</option>
                  <option value="initiative" ${((skill?.system?.category || skill?.system?.type) || '') === 'initiative' ? 'selected' : ''}>Initiative</option>
                </select>
              </div>
              <div class="form-group">
                <label>Range</label>
                <select name="range">
                  <option value="adjacent" ${(skill?.system?.range || 'adjacent') === 'adjacent' ? 'selected' : ''}>Adjacent</option>
                  <option value="distant" ${(skill?.system?.range || '') === 'distant' ? 'selected' : ''}>Distant</option>
                </select>
              </div>
              <div class="form-group">
                <label>Targets</label>
                <select name="targets">
                  <option value="single" ${(skill?.system?.targets || 'single') === 'single' ? 'selected' : ''}>Single</option>
                  <option value="multiple" ${(skill?.system?.targets || '') === 'multiple' ? 'selected' : ''}>Multiple</option>
                </select>
              </div>
              <div class="form-group">
                <label>Source</label>
                <select name="source">
                  <option value="mundane" ${(skill?.system?.source || 'mundane') === 'mundane' ? 'selected' : ''}>Mundane</option>
                  <option value="power" ${(skill?.system?.source || '') === 'power' ? 'selected' : ''}>Power</option>
                </select>
              </div>
              <div class="form-group">
                <label>Level</label>
                <input type="number" name="level" value="${skill?.system?.level || 2}" min="2" max="6"/>
              </div>
              <div class="form-group">
                <label>Description</label>
                <textarea name="description" rows="2">${skill?.system?.description || ''}</textarea>
              </div>
            </form>
          `,
          buttons: {
            save: {
              label: "Save Skill",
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
      
      const name = dlg.find('[name="name"]').val().trim();
      if (!name) {
        ui.notifications.warn("Skill name is required.");
        return;
      }
      
      const skillData = {
        name: name,
        type: "skill",
        system: {
          description: dlg.find('[name="description"]').val(),
          attribute: dlg.find('[name="attribute"]').val(),
          category: dlg.find('[name="category"]').val(),
          range: dlg.find('[name="range"]').val(),
          targets: dlg.find('[name="targets"]').val(),
          source: dlg.find('[name="source"]').val(),
          level: parseInt(dlg.find('[name="level"]').val()) || 2,
          successes: skill?.system?.successes || 0
        }
      };
      
      if (isEditing) {
        // Update existing skill
        await skill.update(skillData);
        ui.notifications.info(`Skill "${name}" updated successfully!`);
      } else {
        // Create new skill
        if (actor) {
          // Create as owned item on character
          await actor.createEmbeddedDocuments("Item", [skillData]);
          ui.notifications.info(`Skill "${name}" created and added to ${actor.name}!`);
        } else {
          // Create as world item
          const newSkill = await Item.create(skillData);
          ui.notifications.info(`Skill "${name}" created successfully!`);
        }
      }
      
    } catch (error) {
      console.error("CLASH: Error in skillDialog:", error);
      ui.notifications.error("Failed to save skill. Please try again.");
    }
  }

  static async createTechniqueDialog(actor) {
    try {
      if (!actor) {
        ui.notifications.warn("No actor specified for technique creation.");
        return;
      }
      
      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Create New Technique",
          content: `
            <form style="max-height: 600px; overflow-y: auto;">
              <div class="form-group">
                <label>Technique Name</label>
                <input type="text" name="name" placeholder="e.g., Flame Burst, Quick Reflexes" autofocus/>
              </div>
              <div class="form-group">
                <label>Base Attribute</label>
                <select name="attribute">
                  <option value="force">Force</option>
                  <option value="resilience">Resilience</option>
                  <option value="deftness" selected>Deftness</option>
                  <option value="reason">Reason</option>
                  <option value="will">Will</option>
                  <option value="acuity">Acuity</option>
                </select>
              </div>
              
              <hr style="margin: 15px 0; border-color: #4a9eff;"/>
              
              <div class="form-group">
                <label>Category</label>
                <select name="category">
                  <option value="other" selected>Other</option>
                  <option value="attack">Attack</option>
                  <option value="defense">Defense</option>
                  <option value="stabilization">Stabilization</option>
                  <option value="healing">Healing</option>
                  <option value="initiative">Initiative</option>
                </select>
              </div>
              
              <div class="form-group">
                <label>Technique Type</label>
                <select name="techniqueType" id="techniqueTypeSelect">
                  <option value="passive" selected>Passive</option>
                  <option value="tradeoff">Trade-Off</option>
                  <option value="exhaustive">Exhaustive</option>
                </select>
              </div>
              
              <div class="form-group" id="exhaustionCostField" style="display: none;">
                <label>Exhaustion Cost (points)</label>
                <input type="number" name="exhaustionCost" value="0" min="0" max="12"/>
              </div>

              <div class="form-group" id="tradeoffField" style="display: none;">
                <label>Trade-off Description</label>
                <input type="text" name="tradeoffDescription" placeholder="e.g., -2 to defense for 2 rounds"/>
              </div>
              
              <hr style="margin: 15px 0; border-color: #4a9eff;"/>
              
              <div class="form-row">
                <div class="form-group">
                  <label>Targets</label>
                  <select name="targets">
                    <option value="single" selected>Single</option>
                    <option value="multiple">Multiple (2-4 targets)</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Duration</label>
                  <select name="duration">
                    <option value="instant" selected>Instant</option>
                    <option value="1round">1 Round</option>
                    <option value="2rounds">2 Rounds</option>
                    <option value="3rounds">3 Rounds</option>
                    <option value="scene">Scene</option>
                  </select>
                </div>
              </div>
              
              <div class="form-group">
                <label>Range</label>
                <select name="range">
                  <option value="adjacent" selected>Adjacent</option>
                  <option value="distant">Distant</option>
                  <option value="scene">Scene-wide</option>
                </select>
              </div>

              <div class="form-group">
                <label>Effect</label>
                <textarea name="effect" rows="4" placeholder="Describe what this technique does..."></textarea>
              </div>
              
              <div class="form-group">
                <label>Description</label>
                <textarea name="description" rows="2" placeholder="Additional details about this technique..."></textarea>
              </div>
            </form>
          `,
          render: html => {
            // Dynamic field visibility
            const typeSelect = html.find('#techniqueTypeSelect');
            const exhaustionField = html.find('#exhaustionCostField');
            const tradeoffField = html.find('#tradeoffField');
            
            const updateFields = () => {
              const type = typeSelect.val();
              const category = html.find('[name="category"]').val();
              
              exhaustionField.hide();
              tradeoffField.hide();
              
              if (type === 'exhaustive') {
                exhaustionField.show();
              } else if (type === 'tradeoff') {
                tradeoffField.show();
              } else if (category === 'healing') {
                exhaustionField.show();
              }
            };
            
            typeSelect.on('change', updateFields);
            html.find('[name="category"]').on('change', updateFields);
            updateFields();
          },
          buttons: {
            create: {
              label: "Create Technique",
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
      
      const name = dlg.find('[name="name"]').val().trim();
      if (!name) {
        ui.notifications.warn("Technique name is required.");
        return;
      }
      
      const itemData = {
        name: name,
        type: "technique",
        system: {
          description: dlg.find('[name="description"]').val(),
          attribute: dlg.find('[name="attribute"]').val(),
          category: dlg.find('[name="category"]').val(),
          techniqueType: dlg.find('[name="techniqueType"]').val(),
          targets: dlg.find('[name="targets"]').val(),
          duration: dlg.find('[name="duration"]').val(),
          range: dlg.find('[name="range"]').val(),
          exhaustionCost: parseInt(dlg.find('[name="exhaustionCost"]').val()) || 0,
          tradeoffDescription: dlg.find('[name="tradeoffDescription"]').val(),
          effect: dlg.find('[name="effect"]').val(),
          level: 2, // Default technique level for characters
          successes: 0,
          modifiers: {
            appliesTo: "",
            bonusType: "",
            bonusValue: 0,
            grantsUpperHand: false,
            extraDice: 0
          }
        }
      };
      
      // Create the item and add it to the character
      await actor.createEmbeddedDocuments("Item", [itemData]);
      ui.notifications.info(`Technique "${name}" created and added to ${actor.name}!`);
      
    } catch (error) {
      console.error("CLASH: Error in createTechniqueDialog:", error);
      ui.notifications.error("Failed to create technique. Please try again.");
    }
  }

  /**
   * Stabilization dialog
   */
  static async stabilizationDialog(healer) {
    try {
      if (!healer) {
        ui.notifications.warn("No healer specified for stabilization.");
        return;
      }

      // Get available stabilization skills
      const stabilizationSkills = healer.items.filter(i => 
        i.type === "skill" && i.system.category === "stabilization"
      );

      if (stabilizationSkills.length === 0) {
        ui.notifications.warn(`${healer.name} has no stabilization skills!`);
        return;
      }

      // Get available targets with injuries
      const targets = game.actors.filter(actor => 
        actor.system?.injuries?.length > 0
      );

      if (targets.length === 0) {
        ui.notifications.warn("No characters with injuries found!");
        return;
      }

      const dlg = await new Promise(resolve => {
        new Dialog({
          title: "Perform Stabilization",
          content: `
            <form>
              <div class="form-group">
                <label>Healer</label>
                <input type="text" value="${healer.name}" readonly style="background: #333; color: #aaa;"/>
              </div>
              <div class="form-group">
                <label>Stabilization Skill</label>
                <select name="stabilizationSkill" required>
                  ${stabilizationSkills.map(skill => 
                    `<option value="${skill.id}">${skill.name} (${skill.system.level}d${CLASHUtils.attributeDie(healer, skill.system.attribute)})</option>`
                  ).join('')}
                </select>
              </div>
              <div class="form-group">
                <label>Target</label>
                <select name="target" required>
                  ${targets.map(target => 
                    `<option value="${target.id}">${target.name} (${target.system.injuries.length} injuries)</option>`
                  ).join('')}
                </select>
              </div>
              <div class="form-group">
                <label>Injury to Stabilize</label>
                <select name="injury" required>
                  <option value="">Select target first...</option>
                </select>
              </div>
            </form>
          `,
          render: html => {
            const targetSelect = html.find('[name="target"]');
            const injurySelect = html.find('[name="injury"]');
            
            const updateInjuries = () => {
              const targetId = targetSelect.val();
              const target = game.actors.get(targetId);
              injurySelect.empty();
              
              if (target && target.system.injuries) {
                target.system.injuries.forEach((injury, index) => {
                  const severity = injury.severity || "Unknown";
                  const penalty = injury.penalty || 1;
                  const stabilized = injury.stabilized ? " (Stabilized)" : "";
                  const failed = injury.stabilizationFailed ? " (Failed Stabilization)" : "";
                  injurySelect.append(`<option value="${index}">${severity} injury, Penalty -${penalty}${stabilized}${failed}</option>`);
                });
              }
            };
            
            targetSelect.on('change', updateInjuries);
            updateInjuries();
          },
          buttons: {
            stabilize: {
              label: "Perform Stabilization",
              callback: async html => {
                const stabilizationSkillId = html.find('[name="stabilizationSkill"]').val();
                const targetId = html.find('[name="target"]').val();
                const injuryIndex = html.find('[name="injury"]').val();
                
                if (!stabilizationSkillId || !targetId || injuryIndex === "") {
                  ui.notifications.warn("Please select all required options.");
                  return false;
                }
                
                const stabilizationSkill = healer.items.get(stabilizationSkillId);
                const target = game.actors.get(targetId);
                const injury = target.system.injuries[injuryIndex];
                
                if (!stabilizationSkill || !target || !injury) {
                  ui.notifications.error("Invalid selection.");
                  return false;
                }
                
                await CLASHHealing.performStabilization(healer, target, stabilizationSkill, injury);
                resolve(true);
              }
            },
            cancel: {
              label: "Cancel",
              callback: () => resolve(false)
            }
          },
          close: () => resolve(false)
        }).render(true);
      });
      
    } catch (error) {
      console.error("CLASH: Error in stabilizationDialog:", error);
      ui.notifications.error("Failed to open stabilization dialog. Please try again.");
    }
  }

  /**
   * Healing dialog
   */
  static async healingDialog(healer) {
    try {
      if (!healer) {
        ui.notifications.warn("No healer specified for healing.");
        return;
      }

      // Get available healing techniques
      const healingTechniques = healer.items.filter(i => 
        i.type === "technique" && i.system.category === "healing"
      );

      if (healingTechniques.length === 0) {
        ui.notifications.warn(`${healer.name} has no healing techniques!`);
        return;
      }

      // Get available targets with injuries
      const targets = game.actors.filter(actor => 
        actor.system?.injuries?.length > 0
      );

      if (targets.length === 0) {
        ui.notifications.warn("No characters with injuries found!");
        return;
      }

      const dlg = await new Promise(resolve => {
        new Dialog({
          title: "Perform Healing",
          content: `
            <form>
              <div class="form-group">
                <label>Healer</label>
                <input type="text" value="${healer.name}" readonly style="background: #333; color: #aaa;"/>
              </div>
              <div class="form-group">
                <label>Healing Technique</label>
                <select name="healingTechnique" required>
                  ${healingTechniques.map(technique => 
                    `<option value="${technique.id}">${technique.name} (${technique.system.level}d${CLASHUtils.attributeDie(healer, technique.system.attribute)}, ${technique.system.exhaustionCost} exhaustion)</option>`
                  ).join('')}
                </select>
              </div>
              <div class="form-group">
                <label>Target</label>
                <select name="target" required>
                  ${targets.map(target => 
                    `<option value="${target.id}">${target.name} (${target.system.injuries.length} injuries)</option>`
                  ).join('')}
                </select>
              </div>
              <div class="form-group">
                <label>Injury to Heal</label>
                <select name="injury" required>
                  <option value="">Select target first...</option>
                </select>
              </div>
            </form>
          `,
          render: html => {
            const targetSelect = html.find('[name="target"]');
            const injurySelect = html.find('[name="injury"]');
            
            const updateInjuries = () => {
              const targetId = targetSelect.val();
              const target = game.actors.get(targetId);
              injurySelect.empty();
              
              if (target && target.system.injuries) {
                target.system.injuries.forEach((injury, index) => {
                  const severity = injury.severity || "Unknown";
                  const penalty = injury.penalty || 1;
                  const healed = injury.healed ? " (Healed)" : "";
                  injurySelect.append(`<option value="${index}">${severity} injury, Penalty -${penalty}${healed}</option>`);
                });
              }
            };
            
            targetSelect.on('change', updateInjuries);
            updateInjuries();
          },
          buttons: {
            heal: {
              label: "Perform Healing",
              callback: async html => {
                const healingTechniqueId = html.find('[name="healingTechnique"]').val();
                const targetId = html.find('[name="target"]').val();
                const injuryIndex = html.find('[name="injury"]').val();
                
                if (!healingTechniqueId || !targetId || injuryIndex === "") {
                  ui.notifications.warn("Please select all required options.");
                  return false;
                }
                
                const healingTechnique = healer.items.get(healingTechniqueId);
                const target = game.actors.get(targetId);
                const injury = target.system.injuries[injuryIndex];
                
                if (!healingTechnique || !target || !injury) {
                  ui.notifications.error("Invalid selection.");
                  return false;
                }
                
                await CLASHHealing.performPoweredHealing(healer, target, healingTechnique, injury);
                resolve(true);
              }
            },
            cancel: {
              label: "Cancel",
              callback: () => resolve(false)
            }
          },
          close: () => resolve(false)
        }).render(true);
      });
      
    } catch (error) {
      console.error("CLASH: Error in healingDialog:", error);
      ui.notifications.error("Failed to open healing dialog. Please try again.");
    }
  }

  /**
   * Offer to create a defense skill after successful untrained defense
   */
  static async offerDefenseSkillCreation(actor, attributeKey) {
    try {
      const attrName = attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1);
      
      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Untrained Defense Success!",
          content: `
            <div style="margin-bottom: 15px;">
              <p><strong>${actor.name}</strong> successfully defended using untrained <strong>${attrName}</strong>!</p>
              <p>According to CLASH rules, you may now learn a new defense skill at Level 2.</p>
            </div>
            <form>
              <div class="form-group">
                <label>Would you like to create a new defense skill?</label>
                <select name="createSkill">
                  <option value="yes">Yes, create a new defense skill</option>
                  <option value="no">No, not this time</option>
                </select>
              </div>
            </form>
          `,
          buttons: {
            ok: {
              label: "Continue",
              callback: html => { 
                submitted = true; 
                resolve(html.find('[name="createSkill"]').val()); 
              }
            },
            cancel: {
              label: "Cancel",
              callback: () => resolve(null)
            }
          },
          close: () => { if (!submitted) resolve(null); }
        }).render(true);
      });
      
      if (dlg === "yes") {
        // Open skill creation dialog with defense pre-selected
        await this.createSkillDialog(actor, attributeKey, "defense");
      }
      
    } catch (error) {
      console.error("CLASH: Error in offerDefenseSkillCreation:", error);
    }
  }

  /**
   * Technique Modifier Builder Dialog
   * Visual UI for creating technique modifiers with validation and preview
   */
  static async techniqueModifierBuilder(technique) {
    try {
      if (!technique || technique.type !== 'technique') {
        ui.notifications.warn("Modifier builder only works with techniques.");
        return null;
      }

      const currentMods = technique.system?.modifiers || {};

      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: `Modifier Builder - ${technique.name}`,
          content: `
            <form style="max-height: 600px; overflow-y: auto;">
              <div style="background: rgba(74, 158, 255, 0.1); padding: 10px; border-radius: 4px; margin-bottom: 15px;">
                <h4 style="margin: 0 0 10px 0; color: #4a9eff;">📝 Build Modifiers for ${technique.name}</h4>
                <p style="margin: 0; font-size: 0.9em; color: #aaa;">
                  Define when and how this technique modifies rolls.
                </p>
              </div>

              <div class="form-group">
                <label>Applies To</label>
                <input type="text" name="appliesTo" value="${currentMods.appliesTo || ''}" placeholder="e.g., all, defense, Swordplay, dodge*" list="appliesTo-suggestions"/>
                <datalist id="appliesTo-suggestions">
                  <option value="all">All rolls</option>
                  <option value="attack">All attacks</option>
                  <option value="defense">All defenses</option>
                  <option value="healing">All healing</option>
                  <option value="initiative">Initiative</option>
                </datalist>
                <div style="font-size: 0.8em; color: #aaa; margin-top: 5px;">
                  Specify: "all", category ("defense"), specific skill name ("Dodging"), or pattern ("dodge*")
                </div>
              </div>

              <div class="form-group">
                <label>Bonus Type</label>
                <select name="bonusType">
                  <option value="" ${!currentMods.bonusType ? 'selected' : ''}>None</option>
                  <option value="flat" ${currentMods.bonusType === 'flat' ? 'selected' : ''}>Flat Modifier</option>
                  <option value="dice" ${currentMods.bonusType === 'dice' ? 'selected' : ''}>Extra Dice</option>
                  <option value="upperhand" ${currentMods.bonusType === 'upperhand' ? 'selected' : ''}>Upper Hand</option>
                </select>
              </div>

              <div class="form-group" id="bonusValueGroup">
                <label>Bonus Value</label>
                <input type="number" name="bonusValue" value="${currentMods.bonusValue || 0}" min="-10" max="10"/>
                <div style="font-size: 0.8em; color: #aaa; margin-top: 5px;">
                  Positive for bonus, negative for penalty
                </div>
              </div>

              <div class="form-group" id="extraDiceGroup" style="display: none;">
                <label>Extra Dice</label>
                <input type="number" name="extraDice" value="${currentMods.extraDice || 0}" min="0" max="6"/>
                <div style="font-size: 0.8em; color: #aaa; margin-top: 5px;">
                  Number of additional dice to add to the pool
                </div>
              </div>

              <div class="form-group" id="upperHandGroup" style="display: none;">
                <label>
                  <input type="checkbox" name="grantsUpperHand" ${currentMods.grantsUpperHand ? 'checked' : ''}/>
                  Grants THE UPPER HAND (+1 die)
                </label>
              </div>

              <div id="previewBox" style="background: rgba(107, 182, 107, 0.1); padding: 10px; border-radius: 4px; margin-top: 15px; border: 1px solid #6bb66b;">
                <h4 style="margin: 0 0 10px 0; color: #6bb66b;">Preview</h4>
                <div id="previewContent" style="color: #aaa; font-size: 0.9em;">
                  No modifiers configured
                </div>
              </div>
            </form>
          `,
          render: html => {
            const bonusTypeSelect = html.find('[name="bonusType"]');
            const bonusValueGroup = html.find('#bonusValueGroup');
            const extraDiceGroup = html.find('#extraDiceGroup');
            const upperHandGroup = html.find('#upperHandGroup');
            const previewContent = html.find('#previewContent');

            const updatePreview = () => {
              const appliesTo = html.find('[name="appliesTo"]').val() || 'nothing';
              const bonusType = bonusTypeSelect.val();
              const bonusValue = parseInt(html.find('[name="bonusValue"]').val()) || 0;
              const extraDice = parseInt(html.find('[name="extraDice"]').val()) || 0;
              const grantsUpperHand = html.find('[name="grantsUpperHand"]').is(':checked');

              // Show/hide appropriate fields
              bonusValueGroup.hide();
              extraDiceGroup.hide();
              upperHandGroup.hide();

              if (bonusType === 'flat') {
                bonusValueGroup.show();
              } else if (bonusType === 'dice') {
                extraDiceGroup.show();
              } else if (bonusType === 'upperhand') {
                upperHandGroup.show();
              }

              // Build preview
              let preview = `When using <strong>${appliesTo}</strong>: `;
              const effects = [];

              if (bonusType === 'flat' && bonusValue !== 0) {
                effects.push(bonusValue > 0 ? `+${bonusValue} to roll` : `${bonusValue} to roll`);
              }
              if (bonusType === 'dice' && extraDice > 0) {
                effects.push(`+${extraDice} ${extraDice === 1 ? 'die' : 'dice'} to pool`);
              }
              if ((bonusType === 'upperhand' && grantsUpperHand) || grantsUpperHand) {
                effects.push('Grants THE UPPER HAND (+1 die)');
              }

              if (effects.length > 0) {
                preview += effects.join(', ');
              } else {
                preview = 'No modifiers configured';
              }

              previewContent.html(preview);
            };

            // Bind events
            bonusTypeSelect.on('change', updatePreview);
            html.find('[name="appliesTo"]').on('input', updatePreview);
            html.find('[name="bonusValue"]').on('input', updatePreview);
            html.find('[name="extraDice"]').on('input', updatePreview);
            html.find('[name="grantsUpperHand"]').on('change', updatePreview);

            // Initial preview
            updatePreview();
          },
          buttons: {
            apply: {
              label: 'Apply Modifiers',
              callback: html => {
                submitted = true;
                resolve(html);
              }
            },
            clear: {
              label: 'Clear Modifiers',
              callback: html => {
                submitted = true;
                resolve({ clear: true });
              }
            },
            cancel: {
              label: 'Cancel',
              callback: () => resolve(null)
            }
          },
          close: () => { if (!submitted) resolve(null); }
        }, {
          width: 500,
          height: 650
        }).render(true);
      });

      if (!dlg) return null;

      // Check if clearing
      if (dlg.clear) {
        await technique.update({
          "system.modifiers": {
            appliesTo: '',
            bonusType: '',
            bonusValue: 0,
            grantsUpperHand: false,
            extraDice: 0
          }
        });
        ui.notifications.info(`Modifiers cleared for ${technique.name}`);
        return null;
      }

      // Extract and validate
      const appliesTo = dlg.find('[name="appliesTo"]').val();
      const bonusType = dlg.find('[name="bonusType"]').val();
      const bonusValue = parseInt(dlg.find('[name="bonusValue"]').val()) || 0;
      const extraDice = parseInt(dlg.find('[name="extraDice"]').val()) || 0;
      const grantsUpperHand = dlg.find('[name="grantsUpperHand"]').is(':checked');

      const modifiers = {
        appliesTo: appliesTo,
        bonusType: bonusType,
        bonusValue: bonusValue,
        grantsUpperHand: grantsUpperHand,
        extraDice: extraDice
      };

      // Validate
      const validation = ValidationService.validateModifiers(modifiers);
      if (validation.length > 0) {
        ValidationService.displayErrors(validation, 'Modifier Validation');
        return null;
      }

      // Apply to technique
      await technique.update({
        "system.modifiers": modifiers
      });

      ui.notifications.info(`Modifiers updated for ${technique.name}`);
      return modifiers;

    } catch (error) {
      console.error("CLASH: Error in technique modifier builder:", error);
      ui.notifications.error("Failed to build modifiers.");
      return null;
    }
  }
}
