/**
 * CLASH System - Group Module
 * Handles group CLASH mechanics and coordination
 * REFACTORED to use proper state management and integrate with main roll flow
 */

import { CLASHUtils } from './utils.js';
import { CLASH_CONSTANTS } from './constants.js';
import { CLASHResolver } from './services/CLASHResolver.js';

export class CLASHGroup {
  /**
   * Initiate a group CLASH
   */
  static async initiateGroupClash({actor, item}) {
    try {
      if (!actor || !item) {
        ui.notifications.warn("Missing actor or item for group CLASH initiation.");
        return;
      }

      // Get lead character info
      const leadName = actor.name;
      const skillName = item.name;
      const leadSkill = item.system.level;
      const leadDie = CLASHUtils.attributeDie(actor, item.system.attribute) || 6;
      const leadPenalty = CLASHUtils.globalPenalty(actor);
      const leadAttribute = item.system.attribute;
      
      // Get applicable modifiers
      const modifiers = game.clash.getApplicableModifiers(actor, "any");
      const upperHand = modifiers.upperHand || false;
      const globalUpperHand = actor.system.upperHand || false;
      const finalUpperHand = upperHand || globalUpperHand;
      
      // Calculate lead dice count
      const leadDiceCount = leadSkill + (finalUpperHand ? 1 : 0);
      
      // Turn off Group CLASH mode after use
      await actor.update({"system.groupClashMode": false});
      
      // Show group CLASH initiation in chat
      await ChatMessage.create({
        content: `
          <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 3px solid #ff8844; padding: 15px; border-radius: 8px; margin: 10px 0;">
            <h2 style="color: #ff8844; margin: 0 0 10px 0; text-align: center;">👥 GROUP CLASH INITIATED</h2>
            <div style="text-align: center; margin-bottom: 15px;">
              <div style="font-size: 1.2em; margin-bottom: 5px;"><strong>${leadName}</strong> leads with <strong>${skillName}</strong></div>
              <div style="color: #aaa; font-size: 0.9em;">Lead rolls: ${leadDiceCount}d${leadDie}${leadPenalty ? ` - ${Math.abs(leadPenalty)}` : ""}${finalUpperHand ? " + Upper Hand" : ""}</div>
              <div style="color: #ff8844; font-size: 0.9em; margin-top: 5px;">Supporters roll: 1d[${leadAttribute.charAt(0).toUpperCase() + leadAttribute.slice(1)}] (cutoff: ${Math.ceil(leadDie/2)})</div>
            </div>
            <div style="text-align: center; color: #aaa; font-style: italic;">
              Other players: Check your character sheets for support options
            </div>
          </div>
        `
      });
      
      // Get all other players (excluding the lead)
      const otherPlayers = game.users.filter(u => u.active && u.id !== game.user.id && !u.isGM);
      
      // Create support request messages for each player
      const supportRequests = [];
      for (const player of otherPlayers) {
        const supportRequest = await ChatMessage.create({
          content: `
            <div style="background: linear-gradient(135deg, #2a1a32 0%, #1a0f19 100%); border: 2px solid #6bb6ff; padding: 10px; border-radius: 6px; margin: 5px 0;">
              <h3 style="color: #6bb6ff; margin: 0 0 8px 0;">🤝 Support Group CLASH?</h3>
              <div style="margin-bottom: 10px;">
                <strong>${leadName}</strong> is leading a <strong>${skillName}</strong> challenge<br>
                <span style="color: #aaa; font-size: 0.9em;">Roll 1d[${leadAttribute.charAt(0).toUpperCase() + leadAttribute.slice(1)}] (cutoff: ${Math.ceil(leadDie/2)})</span>
              </div>
              <div style="display: flex; gap: 10px; justify-content: center;">
                <button class="support-yes-btn" data-group-clash-id="${foundry.utils.randomID()}" data-player-id="${player.id}" data-lead-name="${leadName}" data-skill-name="${skillName}" data-attribute="${leadAttribute}" data-cutoff="${Math.ceil(leadDie/2)}" style="background: #6bb66b; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer;">Support</button>
                <button class="support-no-btn" data-group-clash-id="${foundry.utils.randomID()}" data-player-id="${player.id}" style="background: #cc6666; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer;">Decline</button>
              </div>
            </div>
          `,
          whisper: [player.id]
        });
        supportRequests.push(supportRequest);
      }
      
      // Store group CLASH data for resolution
      const groupClashId = foundry.utils.randomID();
      const groupClashData = {
        id: groupClashId,
        lead: {
          actor: actor,
          name: leadName,
          skill: skillName,
          dice: leadDiceCount,
          die: leadDie,
          penalty: leadPenalty,
          attribute: leadAttribute
        },
        supporters: [],
        opposition: null,
        status: "waiting_for_supporters"
      };
      
      // Store in game.clash namespace for tracking (not window object)
      if (!game.clash.activeGroupClashes) game.clash.activeGroupClashes = new Map();
      game.clash.activeGroupClashes.set(groupClashId, groupClashData);
      
      // Set up GM opposition dialog via chat message trigger
      setTimeout(async () => {
        // Get all GM users to whisper to
        const gmUsers = game.users.filter(u => u.isGM);
        const gmUserIds = gmUsers.map(u => u.id);
        
        // Create a special chat message that will trigger the GM opposition dialog
        await ChatMessage.create({
          content: `<div style="display: none;">GM_GROUP_OPPOSITION_TRIGGER</div>`,
          whisper: gmUserIds,
          flags: {
            'clash-system': {
              gmGroupOppositionTrigger: {
                groupClashId: groupClashId,
                groupClashData: groupClashData
              }
            }
          }
        });
      }, 2000);
      
    } catch (error) {
      console.error("CLASH: Error initiating group CLASH:", error);
      ui.notifications.error("Failed to initiate group CLASH. Please try again.");
    }
  }

  /**
   * Setup opposition dialog for GM
   */
  static async setupOppositionDialog(groupClashId, groupClashData) {
    try {
      // Ensure activeGroupClashes Map exists on GM's side
      if (!game.clash.activeGroupClashes) {
        game.clash.activeGroupClashes = new Map();
      }
      const oppDlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Group CLASH - Opposition",
          content: `
            <form>
              <h3>Environmental Opposition</h3>
              <div class="form-group">
                <label>Opposition Name</label>
                <input type="text" name="oppName" placeholder="e.g., Failing Reactor, Heavy Boulder, Locked Vault"/>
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
          close: () => { if (!submitted) resolve(null); },
          focus: false
        }).render(true);
      });
      
      if (oppDlg) {
        const oppName = oppDlg.find('[name="oppName"]').val() || "Environmental Opposition";
        const oppDice = parseInt(oppDlg.find('[name="oppDice"]').val()) || 3;
        const oppDie = parseInt(oppDlg.find('[name="oppDie"]').val()) || 6;
        const oppBonus = parseInt(oppDlg.find('[name="oppBonus"]').val()) || 0;
        
        groupClashData.opposition = {
          name: oppName,
          dice: oppDice,
          die: oppDie,
          bonus: oppBonus
        };
        
        // Roll opposition
        let formula = `${oppDice}d${oppDie}`;
        if (oppBonus > 0) formula += ` + ${oppBonus}`;
        if (oppBonus < 0) formula += ` - ${Math.abs(oppBonus)}`;
        
        const oppRoll = await new Roll(formula).evaluate();
        groupClashData.opposition.total = oppRoll.total;
        
        await oppRoll.toMessage({
          flavor: `Group CLASH Opposition: ${oppName}`,
          speaker: ChatMessage.getSpeaker()
        });
      }
      
      // Update status and resolve
      groupClashData.status = "ready_to_resolve";
      game.clash.activeGroupClashes.set(groupClashId, groupClashData);
      
      // Automatically resolve the group CLASH
      console.log("CLASH: Auto-resolving group CLASH after opposition setup");
      await this.resolveGroupClash(groupClashId);
      
    } catch (error) {
      console.error("CLASH: Error setting up opposition dialog:", error);
    }
  }

  /**
   * Resolve group CLASH
   * REFACTORED to use proper state management
   */
  static async resolveGroupClash(groupClashId) {
    try {
      if (!game.clash.activeGroupClashes) {
        ui.notifications.warn("No active group CLASH found.");
        return;
      }
      
      const groupClashData = game.clash.activeGroupClashes.get(groupClashId);
      if (!groupClashData) {
        ui.notifications.warn("Group CLASH data not found.");
        return;
      }
      
      const { lead, supporters, opposition } = groupClashData;
      
      // Roll lead
      let leadFormula = `${lead.dice}d${lead.die}`;
      if (lead.penalty > 0) leadFormula += ` - ${Math.abs(lead.penalty)}`;
      
      const leadRoll = await new Roll(leadFormula).evaluate();
      const leadTotal = leadRoll.total;
      
      await leadRoll.toMessage({
        flavor: `Group CLASH Lead: ${lead.name} with ${lead.skill}`,
        speaker: ChatMessage.getSpeaker({actor: lead.actor})
      });
      
      // Calculate supporter successes
      const cutoff = Math.ceil(lead.die / 2);
      let successes = 0;
      let fails = 0;
      
      for (const supporter of supporters) {
        if (supporter.roll >= cutoff) {
          successes++;
        } else {
          fails++;
        }
      }
      
      // Calculate final total
      const finalTotal = leadTotal + successes;
      
      // Determine result
      let result = "Success";
      let margin = 0;
      
      if (opposition) {
        margin = finalTotal - opposition.total;
        result = margin >= 0 ? "Success" : "Failure";
      }
      
      // Check for complications
      const complication = fails > Math.floor(supporters.length / 2);
      
      // Display results
      await this.displayGroupClashResults({
        lead: lead,
        supporters: supporters,
        opposition: opposition,
        leadTotal: leadTotal,
        successes: successes,
        fails: fails,
        finalTotal: finalTotal,
        result: result,
        margin: margin,
        complication: complication
      });
      
      // Clean up
      game.clash.activeGroupClashes.delete(groupClashId);
      
    } catch (error) {
      console.error("CLASH: Error resolving group CLASH:", error);
      ui.notifications.error("Failed to resolve group CLASH. Please try again.");
    }
  }

  /**
   * Display group CLASH results
   */
  static async displayGroupClashResults({lead, supporters, opposition, leadTotal, successes, fails, finalTotal, result, margin, complication}) {
    try {
      let content = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 3px solid #ff8844; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h2 style="color: #ff8844; margin: 0 0 15px 0; text-align: center;">👥 GROUP CLASH RESULTS</h2>
          
          <div style="margin-bottom: 15px;">
            <div style="font-size: 1.1em; margin-bottom: 10px;">
              <strong>${lead.name}</strong> leading <strong>${lead.skill}</strong>
            </div>
            <div style="color: #aaa; font-size: 0.9em; line-height: 1.4;">
              Lead Total: <strong>${leadTotal}</strong><br/>
              Support Successes: <strong>+${successes}</strong> (${supporters.length} supporters)<br/>
              Final Total: <strong>${finalTotal}</strong>
            </div>
          </div>
      `;
      
      if (opposition) {
        content += `
          <div style="margin-bottom: 15px; padding: 10px; background: rgba(255, 255, 255, 0.05); border-radius: 4px;">
            <div style="font-size: 1.1em; margin-bottom: 5px;">
              <strong>${opposition.name}</strong>: ${opposition.total}
            </div>
            <div style="color: ${result === "Success" ? "#6bb66b" : "#cc6666"}; font-weight: bold;">
              Result: ${result} (margin: ${margin})
            </div>
          </div>
        `;
      } else {
        content += `
          <div style="margin-bottom: 15px; padding: 10px; background: rgba(255, 255, 255, 0.05); border-radius: 4px;">
            <div style="color: #aaa; font-style: italic;">
              No opposition set. Compare final total (${finalTotal}) against GM's roll.
            </div>
          </div>
        `;
      }
      
      if (complication) {
        content += `
          <div style="margin-bottom: 15px; padding: 10px; background: rgba(204, 102, 102, 0.2); border: 1px solid #cc6666; border-radius: 4px;">
            <div style="color: #cc6666; font-weight: bold;">
              ⚠️ COMPLICATION! More than half of supporters failed.
            </div>
          </div>
        `;
      }
      
      content += `</div>`;
      
      await ChatMessage.create({
        content: content,
        speaker: ChatMessage.getSpeaker()
      });
      
    } catch (error) {
      console.error("CLASH: Error displaying group CLASH results:", error);
    }
  }

  /**
   * Group CLASH dialog (GM tool)
   */
  static async groupClash() {
    try {
      const leadDlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Group CLASH – Lead & Opposition",
          content: `
            <form>
              <fieldset>
                <legend>Lead</legend>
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
                  <label>Upper Hand</label>
                  <input type="checkbox" name="upper"/>
                </div>
                <div class="form-group">
                  <label>Global Penalty</label>
                  <input type="number" name="penalty" value="0"/>
                </div>
              </fieldset>
              <fieldset>
                <legend>Opposition</legend>
                <div class="form-group">
                  <label>Opposition Total</label>
                  <input type="number" name="oppTotal" value=""/>
                </div>
                <div class="form-group">
                  <label>Opposition Attribute Die (for cutoff)</label>
                  <select name="oppDie">
                    <option value="4">d4</option>
                    <option value="6" selected>d6</option>
                    <option value="8">d8</option>
                    <option value="10">d10</option>
                    <option value="12">d12</option>
                  </select>
                </div>
              </fieldset>
              <div class="form-group">
                <label>Number of Supporters</label>
                <input type="number" name="numSup" value="2"/>
              </div>
            </form>
          `,
          buttons: {
            ok: {
              label: "Next",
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
      
      if (!leadDlg) return;
      
      const skill = Number(leadDlg.find('[name="skill"]').val() || 0);
      const die = Number(leadDlg.find('[name="die"]').val() || 0);
      const upper = leadDlg.find('[name="upper"]').is(':checked');
      const penalty = Number(leadDlg.find('[name="penalty"]').val() || 0);
      const oppTotalStr = leadDlg.find('[name="oppTotal"]').val();
      const opp = oppTotalStr !== "" ? Number(oppTotalStr) : null;
      const oppDie = Number(leadDlg.find('[name="oppDie"]').val() || 6);
      const numSup = Math.max(0, Number(leadDlg.find('[name="numSup"]').val() || 0));

      const dice = Math.max(0, skill + (upper ? 1 : 0));
      const leadFormula = `${dice}d${die}${penalty ? ` - ${Math.abs(penalty)}` : ""}`;
      const leadTotal = await CLASHUtils.rollToChat(leadFormula, "Group CLASH – Lead");

      const cutoff = Math.ceil(oppDie / 2);
      let successes = 0, fails = 0;
      
      for (let i = 1; i <= numSup; i++) {
        const h = await new Promise(resolve => {
          let submitted = false;
          new Dialog({
            title: `Supporter ${i}`,
            content: `
              <form>
                <div>Cutoff vs d${oppDie} is <b>${cutoff}</b></div>
                <div class="form-group">
                  <label>Supporter Attribute Die</label>
                  <select name="sDie">
                    <option value="4">d4</option>
                    <option value="6" selected>d6</option>
                    <option value="8">d8</option>
                    <option value="10">d10</option>
                    <option value="12">d12</option>
                  </select>
                </div>
              </form>
            `,
            buttons: {
              ok: {
                label: "Roll",
                callback: html => { submitted = true; resolve(html); }
              },
              cancel: {
                label: "Skip",
                callback: () => resolve(null)
              }
            },
            close: () => { if (!submitted) resolve(null); }
          }).render(true);
        });
        
        if (!h) continue;
        
        const sDie = Number(h.find('[name="sDie"]').val() || 6);
        const rt = await CLASHUtils.rollToChat(`1d${sDie}`, `Supporter ${i}`);
        if (rt >= cutoff) successes++; else fails++;
      }
      
      const complication = fails > Math.floor(numSup / 2);
      let summary = `
        <h3>Group CLASH Summary</h3>
        <div><b>Lead Total:</b> ${leadTotal}</div>
        <div><b>Support Successes:</b> +${successes}</div>
      `;
      
      if (opp !== null) {
        const diff = (leadTotal + successes) - opp;
        summary += `<div><b>Opposition:</b> ${opp} → <b>${diff >= 0 ? "Success" : "Fail"}</b> (margin ${diff})</div>`;
      } else {
        summary += `<div>Roll the opposition and compare against <b>${leadTotal + successes}</b>.</div>`;
      }
      
      if (complication) {
        summary += `<div style="color:var(--color-text-danger)"><b>Complication!</b> More than half of supporters failed.</div>`;
      }
      
      await ChatMessage.create({
        content: `<div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid #ff8844; padding: 15px; border-radius: 8px; margin: 10px 0;">${summary}</div>`
      });
      
    } catch (error) {
      console.error("CLASH: Error in group CLASH dialog:", error);
      ui.notifications.error("Failed to perform group CLASH. Please try again.");
    }
  }
}
