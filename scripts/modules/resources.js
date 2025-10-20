/**
 * CLASH System - Resources Module
 * Handles SHINE, rest mechanics, and shake it off functionality
 * REFACTORED with proper CLASH rules implementation for rest and healing
 */

import { CLASHUtils } from './utils.js';
import { CLASHInjuries } from './injuries.js';
import { CLASH_CONSTANTS } from './constants.js';
import { EffectManager } from './services/EffectManager.js';

export class CLASHResources {
  /**
   * Spend SHINE for auto-success or narrative spotlight
   */
  static async spendShine(actor) {
    try {
      if (!actor) {
        ui.notifications.warn("No actor specified for SHINE spending.");
        return;
      }

      const res = actor?.system?.resources;
      if (!res) {
        ui.notifications.warn("Actor has no resource system.");
        return;
      }

      if (!res.shineAvailable) {
        ui.notifications.warn("SHINE already spent this session.");
        return;
      }

      await actor.update({"system.resources.shineAvailable": false});
      
      const content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #ffd700; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h3 style="color: #ffd700; margin: 0 0 10px 0; text-align: center;">✨ SHINE SPENT</h3>
          <div style="text-align: center;">
            <div style="font-size: 1.2em; margin-bottom: 5px;">
              <strong>${actor.name}</strong> spends <strong>SHINE</strong>!
            </div>
            <div style="color: #aaa; font-size: 0.9em;">
              Auto-success or narrative spotlight activated
            </div>
          </div>
        </div>
      `;
      
      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker({actor: actor})
      });

      ui.notifications.info(`✨ ${actor.name} spends SHINE!`);
      
    } catch (error) {
      console.error("CLASH: Error spending SHINE:", error);
      ui.notifications.error("Failed to spend SHINE. Please try again.");
    }
  }

  /**
   * Take a BREAK (1 hour rest)
   * REFACTORED with proper cooldown tracking per CLASH rules
   */
  static async takeBreak(actor) {
    try {
      if (!actor) {
        // If no actor provided, use selected tokens
        const tokens = canvas.tokens.controlled;
        if (tokens.length === 0) {
          ui.notifications.warn("No actor or tokens selected.");
          return;
        }
        
        for (const token of tokens) {
          if (token.actor) await this.takeBreak(token.actor);
        }
        return;
      }

      // CLASH Rules: Cannot take another BREAK until after CORE REST or significant circumstance
      if (actor.system?.resources?.breakTaken) {
        // Offer GM override for "significant circumstance"
        if (game.user.isGM) {
          const override = await Dialog.confirm({
            title: "BREAK Already Taken",
            content: `<p>${actor.name} has already taken a BREAK.</p><p>Per CLASH rules, they cannot benefit from another until after a CORE REST or significant change in circumstances.</p><p>Override as GM?</p>`,
            yes: () => true,
            no: () => false,
            defaultYes: false
          });
          
          if (!override) {
            ui.notifications.warn(`${actor.name} has already taken a BREAK. CORE REST required.`);
            return;
          }
        } else {
          ui.notifications.warn(`${actor.name} has already taken a BREAK. CORE REST or significant circumstance required.`);
          return;
        }
      }
      
      const current = Number(actor.system?.resources?.exhaustionPoints || 0);
      if (current === 0) {
        ui.notifications.info(`${actor.name} has no exhaustion to recover.`);
        return;
      }
      
      // CLASH Rules: Reduce by half, minimum 3
      const newTotal = Math.max(
        CLASH_CONSTANTS.EXHAUSTION.BREAK_MINIMUM, 
        Math.floor(current * CLASH_CONSTANTS.EXHAUSTION.BREAK_REDUCTION)
      );
      
      await actor.update({
        "system.resources.exhaustionPoints": newTotal,
        "system.resources.breakTaken": true
      });
      
      const content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #4a9eff; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h3 style="color: #4a9eff; margin: 0 0 10px 0; text-align: center;">😴 BREAK TAKEN</h3>
          <div style="text-align: center;">
            <div style="font-size: 1.1em; margin-bottom: 5px;">
              <strong>${actor.name}</strong> takes a BREAK (~1 hour)
            </div>
            <div style="color: #aaa; font-size: 0.9em;">
              Exhaustion reduced from ${current} to ${newTotal} points
            </div>
            <div style="color: #ffaa00; font-size: 0.8em; margin-top: 5px;">
              ⚠️ Cannot take another BREAK until CORE REST
            </div>
          </div>
        </div>
      `;
      
      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker({actor: actor})
      });
      
      ui.notifications.info(`${actor.name} takes a BREAK. Exhaustion: ${current} → ${newTotal}`);
      
    } catch (error) {
      console.error("CLASH: Error taking break:", error);
      ui.notifications.error("Failed to take break. Please try again.");
    }
  }

  /**
   * Take a CORE REST (8 hours rest)
   * REFACTORED with proper injury healing/worsening per CLASH rules
   */
  static async takeCoreRest(actor) {
    try {
      if (!actor) {
        // If no actor provided, use selected tokens
        const tokens = canvas.tokens.controlled;
        if (tokens.length === 0) {
          ui.notifications.warn("No actor or tokens selected.");
          return;
        }
        
        for (const token of tokens) {
          if (token.actor) await this.takeCoreRest(token.actor);
        }
        return;
      }
      
      const injuries = foundry.utils.duplicate(actor.system?.injuries || []);
      let healedInjuries = [];
      let worsenedInjuries = [];
      let improvedInjuries = [];
      
      // CLASH Rules: Heal stabilized injuries by 1 penalty level, worsen failed stabilization by 1 level
      for (const injury of injuries) {
        if (injury.stabilized && !injury.stabilizationFailed) {
          // Stabilized injuries improve by 1 level
          const newPenalty = injury.penalty - 1;
          if (newPenalty <= 0) {
            healedInjuries.push(injury);
          } else {
            injury.penalty = newPenalty;
            // Recalculate injury die
            injury.injuryDie = CLASH_CONSTANTS.INJURY_DIE_SIZES[newPenalty];
            improvedInjuries.push(injury);
          }
        } else if (injury.stabilizationFailed) {
          // Failed stabilization injuries worsen by 1 level
          const newPenalty = injury.penalty + 1;
          if (newPenalty >= 6) {
            // Becomes lethal
            injury.penalty = 6;
            injury.severity = "Lethal";
            injury.injuryDie = null;
          } else {
            injury.penalty = newPenalty;
            injury.severity = CLASH_CONSTANTS.INJURY_SEVERITY[newPenalty];
            injury.injuryDie = CLASH_CONSTANTS.INJURY_DIE_SIZES[newPenalty];
          }
          worsenedInjuries.push(injury);
        }
      }
      
      // Remove fully healed injuries
      const remainingInjuries = injuries.filter(inj => !healedInjuries.includes(inj));
      
      // Recalculate total penalty
      const totalPenalty = remainingInjuries.reduce((sum, inj) => sum + (inj.penalty || 0), 0);
      
      // Reset exhaustion to 0 per CLASH rules
      // Reset breakTaken flag per CLASH rules
      await actor.update({
        "system.injuries": remainingInjuries,
        "system.resources.injuryPenalty": totalPenalty,
        "system.resources.exhaustionPoints": 0,
        "system.resources.breakTaken": false
      });

      // Check if incapacitation should be cleared
      if (totalPenalty < CLASH_CONSTANTS.INCAPACITATION_THRESHOLD && actor.system?.incapacitated) {
        await CLASHInjuries.clearIncapacitation(actor);
      }
      
      let message = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #4a9eff; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h3 style="color: #4a9eff; margin: 0 0 10px 0; text-align: center;">🌙 CORE REST COMPLETED</h3>
          <div style="text-align: center;">
            <div style="font-size: 1.1em; margin-bottom: 10px;">
              <strong>${actor.name}</strong> completes a CORE REST (8 hours)
            </div>
            <div style="color: #aaa; font-size: 0.9em; line-height: 1.4;">
              ✅ Exhaustion reset to 0<br/>
              ✅ BREAK cooldown reset<br/>
              ${healedInjuries.length > 0 ? `✅ ${healedInjuries.length} injury(ies) fully healed<br/>` : ''}
              ${improvedInjuries.length > 0 ? `📈 ${improvedInjuries.length} stabilized injury(ies) improved by 1 level<br/>` : ''}
              ${worsenedInjuries.length > 0 ? `⚠️ ${worsenedInjuries.length} failed stabilization injury(ies) worsened by 1 level<br/>` : ''}
              Current injury penalty: -${totalPenalty}
            </div>
          </div>
        </div>
      `;
      
      await ChatMessage.create({
        content: message,
        speaker: ChatMessage.getSpeaker({actor: actor})
      });
      
      ui.notifications.info(`${actor.name} completes a CORE REST.`);
      
    } catch (error) {
      console.error("CLASH: Error taking core rest:", error);
      ui.notifications.error("Failed to take core rest. Please try again.");
    }
  }

  /**
   * GM: Apply BREAK to all party members
   */
  static async partyBreak() {
    try {
      const party = game.actors.filter(a => a.type === "character" && a.hasPlayerOwner);
      if (party.length === 0) {
        ui.notifications.warn("No player characters found.");
        return;
      }
      
      for (const actor of party) {
        await this.takeBreak(actor);
      }
      
      ui.notifications.info(`BREAK applied to ${party.length} party members.`);
      
    } catch (error) {
      console.error("CLASH: Error applying party break:", error);
      ui.notifications.error("Failed to apply party break. Please try again.");
    }
  }

  /**
   * GM: Apply CORE REST to all party members
   */
  static async partyCoreRest() {
    try {
      const party = game.actors.filter(a => a.type === "character" && a.hasPlayerOwner);
      if (party.length === 0) {
        ui.notifications.warn("No player characters found.");
        return;
      }
      
      for (const actor of party) {
        await this.takeCoreRest(actor);
      }
      
      ui.notifications.info(`CORE REST applied to ${party.length} party members.`);
      
    } catch (error) {
      console.error("CLASH: Error applying party core rest:", error);
      ui.notifications.error("Failed to apply party core rest. Please try again.");
    }
  }

  /**
   * Shake It Off - Ignore exhaustion penalties temporarily per CLASH rules
   * REFACTORED to match CLASH rules: temporarily ignore penalties, not reduce points
   */
  static async shakeItOff(actor) {
    try {
      if (!actor) {
        ui.notifications.warn("No actor specified for shake it off.");
        return;
      }

      const res = actor.system?.resources || {};
      const points = Number(res.exhaustionPoints || 0);
      const penalty = Math.floor(points / CLASH_CONSTANTS.EXHAUSTION.PENALTY_DIVISOR);
      
      if (points === 0) {
        ui.notifications.info(`${actor.name} has no exhaustion to shake off.`);
        return;
      }

      // Check if already active
      if (EffectManager.hasShakeItOffActive(actor)) {
        ui.notifications.warn(`${actor.name} already has Shake It Off active!`);
        return;
      }

      // CLASH Rules: Choose to ignore penalties for 1 round, or attempt Resilience CLASH for 2 rounds
      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Shake It Off",
          content: `
            <form>
              <div class="form-group">
                <label>Actor</label>
                <input type="text" value="${actor.name}" readonly style="background: #333; color: #aaa;"/>
              </div>
              <div class="form-group">
                <label>Current Exhaustion</label>
                <input type="text" value="${points} points (-${penalty} penalty)" readonly style="background: #333; color: #aaa;"/>
              </div>
              <div class="form-group">
                <label>Duration</label>
                <select name="duration" id="durationSelect" required>
                  <option value="1">1 Round (automatic)</option>
                  <option value="2">2 Rounds (requires Resilience CLASH)</option>
                </select>
              </div>
              <div id="resilienceInfo" style="display: none; padding: 10px; background: rgba(74, 158, 255, 0.1); border-radius: 4px; margin-top: 10px;">
                <p style="margin: 0; font-size: 0.9em; color: #aaa;">
                  Will roll Resilience vs Exhaustion Die d${CLASHUtils.getInjuryDieSize(penalty) || 6}
                </p>
              </div>
            </form>
          `,
          render: html => {
            const durSelect = html.find('#durationSelect');
            const resInfo = html.find('#resilienceInfo');
            
            durSelect.on('change', function() {
              if ($(this).val() === '2') {
                resInfo.show();
              } else {
                resInfo.hide();
              }
            });
          },
          buttons: {
            use: {
              label: "Shake It Off!",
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
      
      const duration = parseInt(dlg.find('[name="duration"]').val());
      let actualDuration = CLASH_CONSTANTS.EXHAUSTION.SHAKE_IT_OFF_BASE;

      // If attempting 2 rounds, perform Resilience CLASH
      if (duration === 2) {
        const resilienceDie = CLASHUtils.attributeDie(actor, 'resilience') || 6;
        const exhaustionDie = CLASHUtils.getInjuryDieSize(penalty) || 6;
        
        // Use CLASHResolver for the CLASH
        const { CLASHResolver } = await import('./services/CLASHResolver.js');
        const resolver = new CLASHResolver({
          attacker: actor,
          attackItem: { name: 'Resilience', system: { attribute: 'resilience', level: 1 } },
          opposition: { dice: 1, die: exhaustionDie, modifier: 0 }
        });

        const result = await resolver.resolve();
        
        if (result.attackerWins) {
          actualDuration = CLASH_CONSTANTS.EXHAUSTION.SHAKE_IT_OFF_EXTENDED;
          ui.notifications.info(`${actor.name} extends Shake It Off to 2 rounds!`);
        } else {
          actualDuration = CLASH_CONSTANTS.EXHAUSTION.SHAKE_IT_OFF_BASE;
          ui.notifications.info(`${actor.name} only gets 1 round of Shake It Off.`);
        }
      }

      // Create Active Effect for duration tracking
      await EffectManager.createShakeItOffEffect(actor, actualDuration);
      
      const content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #6bb66b; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h3 style="color: #6bb66b; margin: 0 0 10px 0; text-align: center;">💪 SHAKE IT OFF ACTIVATED</h3>
          <div style="text-align: center;">
            <div style="font-size: 1.1em; margin-bottom: 5px;">
              <strong>${actor.name}</strong> shakes it off!
            </div>
            <div style="color: #aaa; font-size: 0.9em;">
              Ignoring exhaustion penalties for ${actualDuration} round(s)
            </div>
          </div>
        </div>
      `;
      
      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker({actor: actor})
      });
      
    } catch (error) {
      console.error("CLASH: Error in shake it off:", error);
      ui.notifications.error("Failed to shake it off. Please try again.");
    }
  }

  /**
   * Estimate exhaustion die size based on points
   */
  static estimateExhaustionDie(points) {
    const p = Number(points || 0);
    if (p <= 0) return 4;
    if (p <= 3) return 6;
    if (p <= 6) return 8;
    if (p <= 9) return 10;
    return 12;
  }

  /**
   * Get current exhaustion penalty
   */
  static getExhaustionPenalty(actor) {
    const points = Number(actor.system?.resources?.exhaustionPoints || 0);
    return Math.floor(points / 3);
  }

  /**
   * Check if actor has SHINE available
   */
  static hasShineAvailable(actor) {
    return actor.system?.resources?.shineAvailable === true;
  }

  /**
   * Reset SHINE for new session
   */
  static async resetShine(actor) {
    try {
      if (!actor) return;
      
      await actor.update({"system.resources.shineAvailable": true});
      ui.notifications.info(`${actor.name}'s SHINE has been reset for the new session.`);
      
    } catch (error) {
      console.error("CLASH: Error resetting SHINE:", error);
    }
  }

  /**
   * Reset SHINE for all party members
   */
  static async resetPartyShine() {
    try {
      const party = game.actors.filter(a => a.type === "character" && a.hasPlayerOwner);
      
      for (const actor of party) {
        await this.resetShine(actor);
      }
      
      ui.notifications.info(`SHINE reset for ${party.length} party members.`);
      
    } catch (error) {
      console.error("CLASH: Error resetting party SHINE:", error);
      ui.notifications.error("Failed to reset party SHINE. Please try again.");
    }
  }
}
