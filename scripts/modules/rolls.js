/**
 * CLASH System - Dice Rolling Module
 * Handles all dice rolling mechanics and CLASH resolution
 */

import { CLASHUtils } from './utils.js';
import { CLASH_CONSTANTS } from './constants.js';
import { ModifierCalculator } from './services/ModifierCalculator.js';
import { CLASHResolver } from './services/CLASHResolver.js';
import { EffectManager } from './services/EffectManager.js';

export class CLASHRolls {
  /**
   * Roll an item (skill or technique) - ALL abilities initiate CLASH
   * REFACTORED to use new architecture with proper modifier calculation
   */
  static async rollItem({actor=null, item=null}={}) {
    try {
      if (!actor || !item) {
        ui.notifications.warn("Missing actor or item for roll.");
        return;
      }

      // PRE-ROLL CHECKS AND COSTS

      // Check if actor is incapacitated (import CLASHInjuries)
      const { CLASHInjuries } = await import('./injuries.js');
      if (CLASHInjuries.isIncapacitated(actor)) {
        ui.notifications.error(`${actor.name} is incapacitated and cannot take actions! Heal injuries first.`);
        return;
      }

      // Check if this is an exhaustive technique
      if (item.type === 'technique' && item.system?.techniqueType === CLASH_CONSTANTS.TECHNIQUE_TYPES.EXHAUSTIVE) {
        const exhaustionCost = Number(item.system?.exhaustionCost) || 0;
        const currentExhaustion = Number(actor.system?.resources?.exhaustionPoints) || 0;
        
        // Check if actor has enough capacity for exhaustion
        if (currentExhaustion + exhaustionCost > CLASH_CONSTANTS.EXHAUSTION.MAX) {
          ui.notifications.warn(`Cannot use ${item.name}: Would exceed maximum exhaustion (${CLASH_CONSTANTS.EXHAUSTION.MAX})`);
          return;
        }

        // Apply exhaustion cost BEFORE rolling
        if (exhaustionCost > 0) {
          const newExhaustion = currentExhaustion + exhaustionCost;
          await actor.update({
            "system.resources.exhaustionPoints": newExhaustion
          });
          ui.notifications.info(`${item.name} costs ${exhaustionCost} exhaustion (now at ${newExhaustion}/${CLASH_CONSTANTS.EXHAUSTION.MAX})`);
        }
      }

      // Create duration effect for techniques
      if (item.type === 'technique' && item.system?.duration !== CLASH_CONSTANTS.DURATIONS.INSTANT) {
        await EffectManager.createTechniqueEffect(actor, item);
      }

      // Emit pre-roll hook for extensions
      Hooks.callAll('clash.preRoll', actor, item);
      
      // Check if Group CLASH mode is active
      if (actor.system?.groupClashMode) {
        ui.notifications.info(`Initiating Group CLASH with ${item.name}...`);
        const { CLASHGroup } = await import('./group.js');
        await CLASHGroup.initiateGroupClash({actor, item});
        
        // Turn off Group CLASH mode after use
        await actor.update({"system.groupClashMode": false});
        return;
      }
      
      // ALL ability rolls initiate a CLASH
      await this.initiateClash({actor, item});

      // Emit post-roll hook for extensions
      Hooks.callAll('clash.postRoll', actor, item);
      
    } catch (error) {
      console.error("CLASH: Error in rollItem:", error);
      ui.notifications.error("Failed to roll item. Please try again.");
    }
  }

  /**
   * Initiate a CLASH - determines who responds and handles the flow
   */
  static async initiateClash({actor=null, item=null}={}) {
    try {
      console.log(`CLASH: initiateClash called for ${actor?.name} with ${item?.name}`);
      
      if (!actor || !item) {
        ui.notifications.warn("Missing actor or item for CLASH.");
        return;
      }

      // Determine if this is a targeted ability
      const isAttack = item.system.category === "attack" || 
                       (item.type === "technique" && item.system.effect?.toLowerCase().includes("attack"));
      
      console.log(`CLASH: isAttack = ${isAttack}`);
      
      let target = null;
      let targetToken = null;
      
      if (isAttack) {
        // For attacks, check for targets
        const targets = Array.from(game.user.targets);
        console.log(`CLASH: Found ${targets.length} targets`);
        
        if (targets.length === 0) {
          // FLOWCHART: "Prompt Initiator to select one or more targets"
          const confirmed = await Dialog.confirm({
            title: "Select Target",
            content: `<p><strong>${item.name}</strong> is an attack ability.</p><p>Please select one or more targets and try again.</p>`,
            confirmLabel: "OK",
            cancelLabel: "Cancel Attack"
          });
          return; // Loop back by requiring user to select targets and try again
        }
        
        const isMultiTarget = item.system.targets === "multiple";
        if (!isMultiTarget && targets.length > 1) {
          ui.notifications.warn("This is a single-target attack. Please select only one target.");
          return;
        }
        
        if (isMultiTarget) {
          // Handle multi-target attacks
          console.log(`CLASH: Handling multi-target attack`);
          await this.handleMultiTargetClash({actor, item, targets});
          return;
        } else {
          // Single target
          targetToken = targets[0].document;
          // For unlinked tokens, we need to use the token's synthetic actor, not the base actor
          target = targetToken.actor;
          console.log(`CLASH: Single target: ${target.name} (type: ${target.type})`);
          console.log(`CLASH: Target is token actor: ${target.isToken}, actorLink: ${targetToken.actorLink}`);
        }
      }

      // Determine who should respond to the CLASH
      let responder = null;
      let responderType = null;
      
      if (!isAttack || !target) {
        // Non-target ability - GM always responds
        responder = null; // GM
        responderType = "gm";
        console.log(`CLASH: Non-target ability, GM responds`);
      } else if (target.type === "npc") {
        // Target is NPC - GM responds
        responder = null; // GM
        responderType = "gm";
        console.log(`CLASH: NPC target, GM responds`);
      } else {
        // Target is player - that player responds
        responder = target;
        responderType = "player";
        console.log(`CLASH: Player target, player responds`);
      }

      console.log(`CLASH: About to call performClash with responderType: ${responderType}`);

      // Initiate the CLASH with proper responder
      await this.performClash({
        actor: actor,
        item: item,
        target: target,
        targetToken: targetToken,
        responder: responder,
        responderType: responderType
      });
      
    } catch (error) {
      console.error("CLASH: Error in initiateClash:", error);
      ui.notifications.error("Failed to initiate CLASH. Please try again.");
    }
  }

  /**
   * Perform the actual CLASH with simultaneous rolling
   */
  static async performClash({actor=null, item=null, target=null, targetToken=null, responder=null, responderType=null}={}) {
    try {
      console.log(`CLASH: performClash called with responderType: ${responderType}`);
      
      if (!actor || !item) {
        ui.notifications.warn("Missing actor or item for CLASH.");
        return;
      }

      // Build attacker's formula (but don't roll yet)
      const attackerAttrKey = item.system.attribute;
      const attackerDie = CLASHUtils.attributeDie(actor, attackerAttrKey) || 6;
      const attackerLevel = item.system.level || 0;
      const attackerDice = Math.max(1, attackerLevel);
      
      // Get attacker modifiers
      const attackerModifiers = game.clash.getApplicableModifiers(actor, "attack");
      const attackerPenalty = attackerModifiers.injuryPenalty + attackerModifiers.exhaustionPenalty;
      const attackerBonus = attackerModifiers.bonuses;
      const attackerExtraDice = attackerModifiers.extraDice || 0;
      
      // Build attack formula (include extra dice from upper hand)
      const totalDice = attackerDice + attackerExtraDice;
      let attackerFormula = `${totalDice}d${attackerDie}`;
      if (attackerPenalty > 0) attackerFormula += ` - ${attackerPenalty}`;
      if (attackerBonus > 0) attackerFormula += ` + ${attackerBonus}`;

      // Request response from appropriate party
      if (responderType === "gm") {
        // GM responds - use the flag-based system for NPCs or untrained actions
        if (target && target.type === "npc") {
          // NPC target - use flag-based system
          console.log(`CLASH: Calling requestDefenseFromOwner for NPC ${target.name}`);
          console.log(`CLASH: targetToken:`, targetToken);
          console.log(`CLASH: targetToken?.id: ${targetToken?.id}`);
          console.log(`CLASH: targetToken?.parent?.id: ${targetToken?.parent?.id}`);
          console.log(`CLASH: targetToken?.actorLink: ${targetToken?.actorLink}`);
          console.log(`CLASH: target actor (base): ${target.id}`);
          console.log(`CLASH: target.isToken: ${target.isToken}`);
          
          const defenseItems = target.items.filter(i => 
            i.type === "skill" && i.system.category === "defense"
          );
          
          // Always use requestDefenseFromOwner - it handles untrained defense on the GM's client
          await game.clash.requestDefenseFromOwner({
            defender: target,
            defenseItems: defenseItems, // Empty array if no defense skills
            attackerName: actor.name,
            attackName: item.name,
            defenderTokenId: targetToken?.id,
            defenderSceneId: targetToken?.parent?.id,
            attackerFormula: attackerFormula
          });
        } else {
          // Non-target ability - use GM defense system
          console.log(`CLASH: Calling requestDefenseFromGM for non-target ability`);
          await game.clash.requestDefenseFromGM({
            attacker: actor,
            attackItem: item,
            attackerFormula: attackerFormula,
            isUntrained: item.name && item.name.startsWith("Untrained ")
          });
        }
      } else if (responderType === "player" && responder) {
        // Player responds - request defense from player
        console.log(`CLASH: Calling requestDefenseFromOwner for player ${responder.name}`);
        const defenseItems = responder.items.filter(i => 
          i.type === "skill" && i.system.category === "defense"
        );
        
        // Always use requestDefenseFromOwner - it handles untrained defense on the owner's client
        await game.clash.requestDefenseFromOwner({
          defender: responder,
          defenseItems: defenseItems, // Empty array if no defense skills
          attackerName: actor.name,
          attackName: item.name,
          defenderTokenId: targetToken?.id,
          defenderSceneId: targetToken?.parent?.id,
          attackerFormula: attackerFormula
        });
      } else {
        // No responder - this shouldn't happen
        console.log(`CLASH: No valid responder for CLASH. responderType: ${responderType}, responder: ${responder?.name}`);
        ui.notifications.warn("No valid responder for CLASH.");
        return;
      }
      
    } catch (error) {
      console.error("CLASH: Error in performClash:", error);
      ui.notifications.error("Failed to perform CLASH. Please try again.");
    }
  }

  /**
   * Handle attack rolls with target validation
   */
  static async handleAttackRoll(actor, item) {
    const targets = Array.from(game.user.targets);
    if (targets.length === 0) {
      ui.notifications.warn("Please select target(s) for your attack.");
      return;
    }
    
    const isMultiTarget = item.system.targets === "multiple";
    
    if (!isMultiTarget && targets.length > 1) {
      ui.notifications.warn("This is a single-target attack. Please select only one target.");
      return;
    }
    
    if (isMultiTarget) {
      await this.performMultiTargetClash({
        attacker: actor,
        attackItem: item,
        defenders: targets.map(t => ({actor: t.actor, token: t.document}))
      });
    } else {
      await this.performOpposedClash({
        attacker: actor,
        attackItem: item,
        defender: targets[0].actor,
        defenderToken: targets[0].document
      });
    }
  }

  /**
   * Handle stabilization rolls
   */
  static async handleStabilizationRoll(actor, item) {
    const targets = Array.from(game.user.targets);
    if (targets.length === 0) {
      ui.notifications.warn("Please select a target to stabilize.");
      return;
    }
    if (targets.length > 1) {
      ui.notifications.warn("Stabilization can only target one character at a time.");
      return;
    }
    
    const target = targets[0].actor;
    if (!target.system?.injuries || target.system.injuries.length === 0) {
      ui.notifications.warn(`${target.name} has no injuries to stabilize.`);
      return;
    }
    
    // For now, stabilize the first injury (could be enhanced to let player choose)
    const injury = target.system.injuries[0];
    await game.clash.performStabilization(actor, target, item, injury);
  }

  /**
   * Handle healing rolls
   */
  static async handleHealingRoll(actor, item) {
    const targets = Array.from(game.user.targets);
    if (targets.length === 0) {
      ui.notifications.warn("Please select a target to heal.");
      return;
    }
    if (targets.length > 1) {
      ui.notifications.warn("Healing can only target one character at a time.");
      return;
    }
    
    const target = targets[0].actor;
    if (!target.system?.injuries || target.system.injuries.length === 0) {
      ui.notifications.warn(`${target.name} has no injuries to heal.`);
      return;
    }
    
    // For now, heal the first injury (could be enhanced to let player choose)
    const injury = target.system.injuries[0];
    await game.clash.performPoweredHealing(actor, target, item, injury);
  }

  /**
   * Perform a generic roll (environmental challenges, etc.)
   */
  static async performGenericRoll({actor=null, item=null}={}) {
    try {
      if (!actor || !item) {
        ui.notifications.warn("Missing actor or item for roll.");
        return;
      }

      const attrKey = item.system.attribute;
      const die = CLASHUtils.attributeDie(actor, attrKey) || 6;
      const level = item.system.level || 0;
      const diceCount = Math.max(1, level);
      
      // Get modifiers
      const modifiers = game.clash.getApplicableModifiers(actor, "generic");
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
        flavor: `${actor.name} uses ${item.name}`,
        speaker: ChatMessage.getSpeaker({actor: actor})
      });
      
    } catch (error) {
      console.error("CLASH: Error in performGenericRoll:", error);
      ui.notifications.error("Failed to perform roll. Please try again.");
    }
  }

  /**
   * Roll untrained attribute - initiates CLASH with GM
   */
  static async rollUntrained({actor=null, attributeKey=null}={}) {
    try {
      if (!actor) {
        ui.notifications.warn("No actor specified for untrained roll.");
        return;
      }
      
      // If no attribute specified, prompt for it
      if (!attributeKey) {
        attributeKey = await this.promptForAttribute();
        if (!attributeKey) return;
      }
      
      // Create a temporary "untrained" item for CLASH mechanics
      const untrainedItem = {
        name: `Untrained ${attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1)}`,
        type: "skill",
        system: {
          attribute: attributeKey,
          level: 1, // Untrained = 1 die
          category: "other",
          range: "adjacent",
          targets: "single",
          source: "mundane"
        }
      };
      
      // Check if this should be an attack or generic CLASH
      const isAttack = await this.promptForUntrainedType(attributeKey);
      
      if (isAttack) {
        // Handle as attack - requires target selection
        const targets = Array.from(game.user.targets);
        if (targets.length === 0) {
          ui.notifications.warn("Please select a target for your untrained attack.");
          return;
        }
        
        await this.performOpposedClash({
          attacker: actor,
          attackItem: untrainedItem,
          defender: targets[0].actor,
          defenderToken: targets[0].document
        });
      } else {
        // Handle as generic CLASH - GM provides defense
        await this.performUntrainedClash({
          attacker: actor,
          attackItem: untrainedItem
        });
      }
      
    } catch (error) {
      console.error("CLASH: Error in rollUntrained:", error);
      ui.notifications.error("Failed to perform untrained roll. Please try again.");
    }
  }

  /**
   * Prompt for untrained roll type (attack vs generic CLASH)
   */
  static async promptForUntrainedType(attributeKey) {
    const attrName = attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1);
    
    return new Promise((resolve) => {
      let submitted = false;
      new Dialog({
        title: "Untrained Action Type",
        content: `
          <div style="margin-bottom: 15px;">
            <p><strong>${attrName}</strong> untrained action - what type of action is this?</p>
          </div>
          <form>
            <div class="form-group">
              <label>Action Type</label>
              <select name="actionType">
                <option value="generic">Generic Action (GM provides defense)</option>
                <option value="attack">Attack (requires target selection)</option>
              </select>
            </div>
          </form>
        `,
        buttons: {
          ok: {
            label: "Continue",
            callback: html => { 
              submitted = true; 
              resolve(html.find('[name="actionType"]').val() === 'attack'); 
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
  }

  /**
   * Perform untrained CLASH with GM defense
   */
  static async performUntrainedClash({attacker=null, attackItem=null}={}) {
    try {
      if (!attacker || !attackItem) {
        ui.notifications.warn("Missing required parameters for untrained CLASH.");
        return;
      }

      const attackerAttrKey = attackItem.system.attribute;
      const attackerDie = CLASHUtils.attributeDie(attacker, attackerAttrKey) || 6;
      const attackerLevel = attackItem.system.level || 1; // Untrained = 1 die
      const attackerDice = Math.max(1, attackerLevel);
      
      // Get modifiers
      const modifiers = game.clash.getApplicableModifiers(attacker, "untrained");
      const finalPenalty = modifiers.injuryPenalty + modifiers.exhaustionPenalty;
      const finalBonus = modifiers.bonuses;
      
      // Build attacker roll formula
      let attackerFormula = `${attackerDice}d${attackerDie}`;
      if (finalPenalty > 0) attackerFormula += ` - ${finalPenalty}`;
      if (finalBonus > 0) attackerFormula += ` + ${finalBonus}`;
      
      // Request GM response with simultaneous dice rolling
      await game.clash.requestDefenseFromGM({
        attacker: attacker,
        attackItem: attackItem,
        attackerFormula: attackerFormula,
        isUntrained: true
      });
      
    } catch (error) {
      console.error("CLASH: Error in performUntrainedClash:", error);
      ui.notifications.error("Failed to perform untrained CLASH. Please try again.");
    }
  }

  /**
   * Offer skill creation after successful untrained roll
   */
  static async offerSkillCreation(actor, attributeKey, attrName) {
    try {
      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Untrained Roll Success!",
          content: `
            <div style="margin-bottom: 15px;">
              <p><strong>${actor.name}</strong> succeeded on an untrained <strong>${attrName}</strong> action!</p>
              <p>According to CLASH rules, you may now learn a new skill at Level 2.</p>
            </div>
            <form>
              <div class="form-group">
                <label>Would you like to create a new skill?</label>
                <select name="createSkill">
                  <option value="yes">Yes, create a new skill</option>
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
        // Import and use the skill creation dialog
        const { CLASHDialogs } = await import('./dialogs.js');
        await CLASHDialogs.createSkillDialog(actor, attributeKey);
      }
      
    } catch (error) {
      console.error("CLASH: Error in offerSkillCreation:", error);
    }
  }

  /**
   * Prompt user to select an attribute for untrained roll
   */
  static async promptForAttribute() {
    return new Promise((resolve) => {
      let submitted = false;
      new Dialog({
        title: "Untrained Roll",
        content: `
          <form>
            <div class="form-group">
              <label>Select Attribute</label>
              <select name="attribute">
                <option value="force">Force</option>
                <option value="resilience">Resilience</option>
                <option value="deftness">Deftness</option>
                <option value="reason">Reason</option>
                <option value="will">Will</option>
                <option value="acuity">Acuity</option>
              </select>
            </div>
          </form>
        `,
        buttons: {
          roll: {
            label: "Roll",
            callback: html => { 
              submitted = true; 
              resolve(html.find('[name="attribute"]').val()); 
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
  }

  /**
   * Perform multi-target CLASH
   */
  static async performMultiTargetClash({attacker=null, attackItem=null, defenders=[]}={}) {
    try {
      if (!attacker || !attackItem || !defenders.length) {
        ui.notifications.warn("Missing required parameters for multi-target attack.");
        return;
      }

      const attackerAttrKey = attackItem.system.attribute;
      const attackerDie = CLASHUtils.attributeDie(attacker, attackerAttrKey) || 6;
      const attackerLevel = attackItem.system.level || 0;
      const attackerDice = Math.max(1, attackerLevel);
      
      // Get attacker modifiers
      const attackerModifiers = game.clash.getApplicableModifiers(attacker, "attack");
      const attackerPenalty = attackerModifiers.injuryPenalty + attackerModifiers.exhaustionPenalty;
      const attackerBonus = attackerModifiers.bonuses;
      const attackerExtraDice = attackerModifiers.extraDice || 0;
      
      // Build attack formula (include extra dice from upper hand)
      const totalDice = attackerDice + attackerExtraDice;
      let attackFormula = `${totalDice}d${attackerDie}`;
      if (attackerPenalty > 0) attackFormula += ` - ${attackerPenalty}`;
      if (attackerBonus > 0) attackFormula += ` + ${attackerBonus}`;
      
      // Perform attack roll
      const attackRoll = await new Roll(attackFormula).evaluate();
      const attackerTotal = attackRoll.total;
      
      // Process each defender
      const results = [];
      for (const defenderData of defenders) {
        const defender = defenderData.actor;
        const defenderToken = defenderData.token;
        
        // Get defense items
        const defenseItems = defender.items.filter(i => 
          i.type === "skill" && i.system.category === "defense"
        );
        
        if (defenseItems.length === 0) {
          // No defense - automatic hit
          results.push({
            defender: defender,
            defenderToken: defenderToken,
            defenseTotal: 0,
            hit: true,
            damage: attackerTotal
          });
        } else {
          // Request defense from player
          const defenseData = await game.clash.requestDefenseFromOwner({
            defender: defender,
            defenseItems: defenseItems,
            attackerName: attacker.name,
            attackName: attackItem.name,
            defenderTokenId: defenderToken?.id,
            defenderSceneId: defenderToken?.parent?.id
          });
          
          if (defenseData) {
            const defenseTotal = defenseData.total;
            
            // Handle ties with rerolls
            const clashResult = await game.clash.resolveClashWithTies({
              attacker: attacker,
              attackItem: attackItem,
              initialAttackTotal: attackerTotal,
              defender: defender,
              defenseItem: defenseData.item,
              initialDefenseTotal: defenseTotal,
              defenderToken: defenderToken
            });
            
            results.push({
              defender: defender,
              defenderToken: defenderToken,
              defenseTotal: clashResult.defenseTotal,
              hit: clashResult.hit,
              damage: clashResult.damage,
              rollHistory: clashResult.rollHistory
            });
          }
        }
      }
      
      // Display results
      await this.displayMultiTargetResults({
        attacker: attacker,
        attackItem: attackItem,
        attackerTotal: attackerTotal,
        results: results
      });
      
    } catch (error) {
      console.error("CLASH: Error in performMultiTargetClash:", error);
      ui.notifications.error("Failed to perform multi-target attack. Please try again.");
    }
  }

  /**
   * Perform opposed CLASH
   */
  static async performOpposedClash({attacker=null, attackItem=null, defender=null, defenderToken=null}={}) {
    try {
      if (!attacker || !attackItem || !defender) {
        ui.notifications.warn("Missing required parameters for opposed CLASH.");
        return;
      }

      const attackerAttrKey = attackItem.system.attribute;
      const attackerDie = CLASHUtils.attributeDie(attacker, attackerAttrKey) || 6;
      const attackerLevel = attackItem.system.level || 0;
      const attackerDice = Math.max(1, attackerLevel);
      
      // Get attacker modifiers
      const attackerModifiers = game.clash.getApplicableModifiers(attacker, "attack");
      const attackerPenalty = attackerModifiers.injuryPenalty + attackerModifiers.exhaustionPenalty;
      const attackerBonus = attackerModifiers.bonuses;
      const attackerExtraDice = attackerModifiers.extraDice || 0;
      
      // Build attack formula (include extra dice from upper hand)
      const totalDice = attackerDice + attackerExtraDice;
      let attackFormula = `${totalDice}d${attackerDie}`;
      if (attackerPenalty > 0) attackFormula += ` - ${attackerPenalty}`;
      if (attackerBonus > 0) attackFormula += ` + ${attackerBonus}`;
      
      // Perform attack roll
      const attackRoll = await new Roll(attackFormula).evaluate();
      const attackerTotal = attackRoll.total;
      
      // Get defense items
      const defenseItems = defender.items.filter(i => 
        i.type === "skill" && i.system.category === "defense"
      );
      
      let defenseTotal = 0;
      let defenseItem = null;
      
      if (defenseItems.length > 0) {
        // Request defense from player
        const defenseData = await game.clash.requestDefenseFromOwner({
          defender: defender,
          defenseItems: defenseItems,
          attackerName: attacker.name,
          attackName: attackItem.name,
          defenderTokenId: defenderToken?.id,
          defenderSceneId: defenderToken?.parent?.id
        });
        
        if (defenseData) {
          defenseTotal = defenseData.total;
          defenseItem = defenseData.item;
        }
      }
      
      // Resolve CLASH
      await game.clash.resolveClash({
        attacker: attacker,
        attackItem: attackItem,
        attackTotal: attackerTotal,
        defender: defender,
        defenseItem: defenseItem,
        defenseTotal: defenseTotal,
        defenderToken: defenderToken
      });
      
    } catch (error) {
      console.error("CLASH: Error in performOpposedClash:", error);
      ui.notifications.error("Failed to perform opposed CLASH. Please try again.");
    }
  }

  /**
   * Display multi-target attack results
   */
  static async displayMultiTargetResults({attacker, attackItem, attackerTotal, results}) {
    try {
      const hitCount = results.filter(r => r.hit).length;
      const totalDamage = results.reduce((sum, r) => sum + r.damage, 0);
      
      let content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #4a9eff; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h2 style="color: #4a9eff; margin: 0 0 10px 0; text-align: center;">⚔️ MULTI-TARGET ATTACK</h2>
          <div style="text-align: center; margin-bottom: 15px;">
            <div style="font-size: 1.1em; margin-bottom: 5px;"><strong>${attacker.name}</strong> attacks with <strong>${attackItem.name}</strong></div>
            <div style="color: #aaa; font-size: 0.9em;">${results.length} target(s), ${hitCount} hit(s)</div>
          </div>
          <div style="text-align: center; margin-bottom: 15px;">
            <div style="color: #4a9eff; font-weight: bold; font-size: 1.2em;">Attack Total: ${attackerTotal}</div>
          </div>
          <div style="display: flex; flex-direction: column; gap: 8px;">
      `;
      
      results.forEach(result => {
        const hitText = result.hit ? "✅ HIT" : "❌ MISS";
        const hitColor = result.hit ? "#6bb66b" : "#cc6666";
        const damageText = result.hit ? ` (${result.damage} damage)` : "";
        const tieText = result.rollHistory && result.rollHistory.length > 0 ? ` (${result.rollHistory.length} reroll${result.rollHistory.length > 1 ? 's' : ''})` : "";
        
        content += `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 5px; background: rgba(74, 158, 255, 0.1); border-radius: 4px;">
            <div>
              <span style="color: #e8f4fd;">${result.defender.name}</span>
              ${tieText ? `<span style="color: #ffaa00; font-size: 0.8em;">${tieText}</span>` : ''}
            </div>
            <span style="color: ${hitColor}; font-weight: bold;">${hitText}${damageText}</span>
          </div>
        `;
      });
      
      content += `
          </div>
        </div>
      `;
      
      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker({actor: attacker})
      });
      
    } catch (error) {
      console.error("CLASH: Error displaying multi-target results:", error);
    }
  }

  /**
   * Generic CLASH roll dialog
   */
  static async rollClash({actor = null} = {}) {
    try {
      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Generic CLASH Roll",
          content: `
            <form>
              <div class="form-group">
                <label>Roll Type</label>
                <select name="rollType" id="rollTypeSelect">
                  <option value="skill">Skill Roll</option>
                  <option value="untrained">Untrained Roll</option>
                </select>
              </div>
              
              <div id="skillRollOptions">
                <div class="form-group">
                  <label>Skill Level</label>
                  <input type="number" name="skill" value="3"/>
                </div>
                <div class="form-group">
                  <label>Attribute Die</label>
                  <select name="die">
                    <option value="4">d4</option>
                    <option value="6" selected>d6</option>
                    <option value="8">d8</option>
                    <option value="10">d10</option>
                    <option value="12">d12</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Upper Hand (+1 die)</label>
                  <input type="checkbox" name="upper"/>
                </div>
              </div>
              
              <div id="untrainedRollOptions" style="display: none;">
                <div class="form-group">
                  <label>Attribute</label>
                  <select name="untrainedAttribute">
                    <option value="force">Force</option>
                    <option value="resilience">Resilience</option>
                    <option value="deftness">Deftness</option>
                    <option value="reason">Reason</option>
                    <option value="will">Will</option>
                    <option value="acuity">Acuity</option>
                  </select>
                </div>
              </div>
              
              <div class="form-group">
                <label>Global Penalty</label>
                <input type="number" name="penalty" value="${actor ? CLASHUtils.globalPenalty(actor) : 0}"/>
              </div>
            </form>
          `,
          buttons: {
            ok: {
              label: "Roll",
              callback: html => { submitted = true; resolve(html); }
            },
            cancel: {
              label: "Cancel",
              callback: () => resolve(null)
            }
          },
          close: () => { if (!submitted) resolve(null); },
          render: (html) => {
            // Add event listener for roll type switching
            html.find('#rollTypeSelect').on('change', function() {
              const rollType = $(this).val();
              const skillOptions = html.find('#skillRollOptions');
              const untrainedOptions = html.find('#untrainedRollOptions');
              
              if (rollType === 'untrained') {
                skillOptions.hide();
                untrainedOptions.show();
              } else {
                skillOptions.show();
                untrainedOptions.hide();
              }
            });
          }
        }).render(true);
      });
      
      if (!dlg) return;
      
      const rollType = dlg.find('[name="rollType"]').val();
      const penalty = Number(dlg.find('[name="penalty"]').val() || 0);
      
      if (rollType === 'untrained') {
        // Handle untrained roll - initiates CLASH with GM
        const attributeKey = dlg.find('[name="untrainedAttribute"]').val();
        if (actor) {
          await this.rollUntrained({actor: actor, attributeKey: attributeKey});
        } else {
          ui.notifications.warn("Actor required for untrained rolls.");
        }
      } else {
        // Handle skill roll
        const skill = Number(dlg.find('[name="skill"]').val() || 0);
        const die = Number(dlg.find('[name="die"]').val() || 0);
        const upper = dlg.find('[name="upper"]').is(':checked');

        const dice = Math.max(0, skill + (upper ? 1 : 0));
        const formula = `${dice}d${die}${penalty ? ` - ${Math.abs(penalty)}` : ""}`;
        await CLASHUtils.rollToChat(formula, `Generic Roll${actor ? ` – ${actor.name}` : ""}`);
      }
      
    } catch (error) {
      console.error("CLASH: Error in rollClash:", error);
      ui.notifications.error("Failed to perform CLASH roll. Please try again.");
    }
  }

  /**
   * Environmental CLASH from skill
   */
  static async environmentalClashFromSkill({actor, item}) {
    try {
      if (!actor || !item) {
        ui.notifications.warn("Missing actor or item for environmental CLASH.");
        return;
      }

      // Get all player info directly from the skill and actor
      const playerName = actor.name;
      const skillName = item.name;
      const playerSkill = item.system.level;
      const playerDie = CLASHUtils.attributeDie(actor, item.system.attribute) || 6;
      const playerPenalty = CLASHUtils.globalPenalty(actor);
      
      // Get applicable modifiers
      const modifiers = game.clash.getApplicableModifiers(actor, "any");
      const upperHand = modifiers.upperHand || false;
      
      // Check for global Upper Hand flag
      const globalUpperHand = actor.system.upperHand || false;
      const finalPlayerUpper = upperHand || globalUpperHand;
      
      // Calculate player dice count
      const playerDiceCount = playerSkill + (finalPlayerUpper ? 1 : 0);
      
      // Show environmental CLASH initiation in chat
      await ChatMessage.create({
        content: `
          <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 3px solid #4a9eff; padding: 15px; border-radius: 8px; margin: 10px 0;">
            <h2 style="color: #4a9eff; margin: 0 0 10px 0; text-align: center;">🌍 ENVIRONMENTAL CLASH</h2>
            <div style="text-align: center; margin-bottom: 15px;">
              <div style="font-size: 1.2em; margin-bottom: 5px;">
                <strong>${playerName}</strong> challenges the environment with <strong>${skillName}</strong>
              </div>
              <div style="color: #aaa; font-size: 0.9em;">
                Player rolls: ${playerDiceCount}d${playerDie}${playerPenalty ? ` - ${Math.abs(playerPenalty)}` : ""}${finalPlayerUpper ? " + Upper Hand" : ""}
              </div>
            </div>
            <div style="text-align: center; color: #aaa; font-style: italic;">
              GM: Set the environmental opposition
            </div>
          </div>
        `
      });
      
      // GM sets environmental opposition
      const oppDlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Environmental Opposition",
          content: `
            <form>
              <h3>Environmental Challenge</h3>
              <div class="form-group">
                <label>Challenge Name</label>
                <input type="text" name="challengeName" placeholder="e.g., Climbing the Cliff, Picking the Lock, Reading the Ancient Text" autofocus/>
              </div>
              <div class="form-group">
                <label>Dice Count</label>
                <input type="number" name="oppDice" value="3" min="1" max="10"/>
              </div>
              <div class="form-group">
                <label>Die Size</label>
                <select name="oppDie">
                  <option value="4">d4</option>
                  <option value="6" selected>d6</option>
                  <option value="8">d8</option>
                  <option value="10">d10</option>
                  <option value="12">d12</option>
                </select>
              </div>
              <div class="form-group">
                <label>Bonus/Penalty</label>
                <input type="number" name="oppBonus" value="0"/>
              </div>
            </form>
          `,
          buttons: {
            set: {
              label: "Set Opposition",
              callback: html => { submitted = true; resolve(html); }
            },
            skip: {
              label: "Skip Opposition",
              callback: () => resolve(null)
            }
          },
          close: () => { if (!submitted) resolve(null); }
        }).render(true);
      });
      
      if (!oppDlg) return;
      
      const challengeName = oppDlg.find('[name="challengeName"]').val() || "Environmental Challenge";
      const oppDice = parseInt(oppDlg.find('[name="oppDice"]').val()) || 3;
      const oppDie = parseInt(oppDlg.find('[name="oppDie"]').val()) || 6;
      const oppBonus = parseInt(oppDlg.find('[name="oppBonus"]').val()) || 0;
      
      // Roll player
      let playerFormula = `${playerDiceCount}d${playerDie}`;
      if (playerPenalty > 0) playerFormula += ` - ${Math.abs(playerPenalty)}`;
      
      const playerRoll = await new Roll(playerFormula).evaluate();
      const playerTotal = playerRoll.total;
      
      await playerRoll.toMessage({
        flavor: `Environmental CLASH: ${playerName} with ${skillName}`,
        speaker: ChatMessage.getSpeaker({actor: actor})
      });
      
      // Roll opposition
      let oppFormula = `${oppDice}d${oppDie}`;
      if (oppBonus > 0) oppFormula += ` + ${oppBonus}`;
      if (oppBonus < 0) oppFormula += ` - ${Math.abs(oppBonus)}`;
      
      const oppRoll = await new Roll(oppFormula).evaluate();
      const oppTotal = oppRoll.total;
      
      await oppRoll.toMessage({
        flavor: `Environmental Opposition: ${challengeName}`,
        speaker: ChatMessage.getSpeaker()
      });
      
      // Determine result
      const margin = playerTotal - oppTotal;
      const result = margin >= 0 ? "Success" : "Failure";
      
      // Display results
      await this.displayEnvironmentalClashResults({
        playerName: playerName,
        skillName: skillName,
        challengeName: challengeName,
        playerTotal: playerTotal,
        oppTotal: oppTotal,
        result: result,
        margin: margin
      });
      
    } catch (error) {
      console.error("CLASH: Error in environmentalClashFromSkill:", error);
      ui.notifications.error("Failed to perform environmental CLASH. Please try again.");
    }
  }

  /**
   * Display environmental CLASH results
   */
  static async displayEnvironmentalClashResults({playerName, skillName, challengeName, playerTotal, oppTotal, result, margin}) {
    try {
      const content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 3px solid #4a9eff; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h2 style="color: #4a9eff; margin: 0 0 15px 0; text-align: center;">🌍 ENVIRONMENTAL CLASH RESULTS</h2>
          
          <div style="margin-bottom: 15px;">
            <div style="font-size: 1.1em; margin-bottom: 10px;">
              <strong>${playerName}</strong> vs <strong>${challengeName}</strong>
            </div>
            <div style="color: #aaa; font-size: 0.9em; line-height: 1.4;">
              Player (${skillName}): <strong>${playerTotal}</strong><br/>
              Environment: <strong>${oppTotal}</strong><br/>
              Margin: <strong>${margin}</strong>
            </div>
          </div>
          
          <div style="margin-bottom: 15px; padding: 10px; background: rgba(255, 255, 255, 0.05); border-radius: 4px;">
            <div style="color: ${result === "Success" ? "#6bb66b" : "#cc6666"}; font-weight: bold; text-align: center; font-size: 1.1em;">
              Result: ${result}
            </div>
          </div>
        </div>
      `;
      
      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker()
      });
      
    } catch (error) {
      console.error("CLASH: Error displaying environmental CLASH results:", error);
    }
  }
}
