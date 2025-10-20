/**
 * CLASH System - Environmental Module
 * Handles environmental challenges and CLASH mechanics
 */

import { CLASHUtils } from './utils.js';

export class CLASHEnvironmental {
  /**
   * Environmental CLASH dialog (GM tool)
   */
  static async environmentalClash() {
    try {
      // Step 1: Get player info
      const playerDlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Environmental CLASH - Player",
          content: `
            <form>
              <h3>Player's Roll</h3>
              <div class="form-group">
                <label>Character Name</label>
                <input type="text" name="playerName" placeholder="e.g., Nedra" autofocus/>
              </div>
              <div class="form-group">
                <label>Skill/Action</label>
                <input type="text" name="skillName" placeholder="e.g., Heavy Lifting, Force Door"/>
              </div>
              <div class="form-group">
                <label>Skill Level (# of dice)</label>
                <input type="number" name="skillLevel" value="3" min="1" max="6"/>
              </div>
              <div class="form-group">
                <label>Attribute Die</label>
                <select name="die">
                  <option value="4">d4</option>
                  <option value="6" selected>d6</option>
                  <option value="8">d8</option>
                  <option value="10">d10</option>
                  <option value="12">d12</option>
                  <option value="20">d20</option>
                </select>
              </div>
              <div class="form-group">
                <label>Upper Hand</label>
                <input type="checkbox" name="upper"/>
              </div>
              <div class="form-group">
                <label>Penalty</label>
                <input type="number" name="penalty" value="0"/>
              </div>
            </form>
          `,
          buttons: {
            next: {
              label: "Next →",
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
      
      if (!playerDlg) return;
      
      const playerName = playerDlg.find('[name="playerName"]').val().trim() || "Player";
      const skillName = playerDlg.find('[name="skillName"]').val().trim() || "Action";
      const playerSkill = Number(playerDlg.find('[name="skillLevel"]').val() || 3);
      const playerDie = Number(playerDlg.find('[name="die"]').val() || 6);
      const playerUpper = playerDlg.find('[name="upper"]').is(':checked');
      const playerPenalty = Number(playerDlg.find('[name="penalty"]').val() || 0);
      
      // Step 2: Get opposition info
      const oppDlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Environmental CLASH - Opposition",
          content: `
            <form>
              <h3>Environmental Opposition</h3>
              <div class="form-group">
                <label>Opposition Name</label>
                <input type="text" name="oppName" placeholder="e.g., Heavy Stone Door, Poison, Trap" autofocus/>
              </div>
              <div class="form-group">
                <label>Dice Count</label>
                <input type="number" name="oppDice" value="3" min="1" max="10"/>
              </div>
              <div class="form-group">
                <label>Die Size</label>
                <select name="oppDie">
                  <option value="4">d4</option>
                  <option value="6">d6</option>
                  <option value="8">d8</option>
                  <option value="10">d10</option>
                  <option value="12" selected>d12</option>
                  <option value="20">d20</option>
                </select>
              </div>
              <div class="form-group">
                <label>Modifier (optional)</label>
                <input type="number" name="oppMod" value="0" placeholder="+/- modifier"/>
              </div>
            </form>
          `,
          buttons: {
            roll: {
              label: "Roll CLASH",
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
      
      if (!oppDlg) return;
      
      const oppName = oppDlg.find('[name="oppName"]').val().trim() || "Opposition";
      const oppDice = Number(oppDlg.find('[name="oppDice"]').val() || 3);
      const oppDie = Number(oppDlg.find('[name="oppDie"]').val() || 12);
      const oppMod = Number(oppDlg.find('[name="oppMod"]').val() || 0);
      
      // Roll both sides
      const playerDiceCount = playerSkill + (playerUpper ? 1 : 0);
      const playerFormula = `${playerDiceCount}d${playerDie}${playerPenalty ? ` - ${Math.abs(playerPenalty)}` : ""}`;
      const oppFormula = `${oppDice}d${oppDie}${oppMod !== 0 ? (oppMod > 0 ? ` + ${oppMod}` : ` - ${Math.abs(oppMod)}`) : ""}`;
      
      const playerTotal = await CLASHUtils.rollToChat(playerFormula, `${playerName} – ${skillName}`);
      const oppTotal = await CLASHUtils.rollToChat(oppFormula, `${oppName} (Environmental Opposition)`);
      
      // Determine outcome
      const playerWins = playerTotal > oppTotal;
      const margin = Math.abs(playerTotal - oppTotal);
      
      await this.displayEnvironmentalClashResults({
        playerName: playerName,
        skillName: skillName,
        oppName: oppName,
        playerTotal: playerTotal,
        oppTotal: oppTotal,
        playerWins: playerWins,
        margin: margin
      });
      
    } catch (error) {
      console.error("CLASH: Error in environmental CLASH:", error);
      ui.notifications.error("Failed to perform environmental CLASH. Please try again.");
    }
  }

  /**
   * Display environmental CLASH results
   */
  static async displayEnvironmentalClashResults({playerName, skillName, oppName, playerTotal, oppTotal, playerWins, margin}) {
    try {
      const resultContent = `
        <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 3px solid ${playerWins ? '#6bb66b' : '#cc6666'}; padding: 15px; border-radius: 8px; margin: 10px 0;">
          <h2 style="color: ${playerWins ? '#6bb66b' : '#cc6666'}; margin: 0 0 10px 0; text-align: center;">
            ${playerWins ? '✅ SUCCESS' : '❌ FAILURE'}
          </h2>
          <div style="display: flex; justify-content: space-around; margin: 10px 0; padding: 10px; background: rgba(0,0,0,0.3); border-radius: 5px;">
            <div style="text-align: center;">
              <div style="font-size: 0.9em; color: #aaa;">Player</div>
              <div style="font-size: 2em; font-weight: bold; color: #4a9eff;">${playerTotal}</div>
              <div style="font-size: 0.8em; color: #aaa;">${playerName}</div>
            </div>
            <div style="text-align: center; font-size: 2em; color: #fff;">vs</div>
            <div style="text-align: center;">
              <div style="font-size: 0.9em; color: #aaa;">Opposition</div>
              <div style="font-size: 2em; font-weight: bold; color: #ff8844;">${oppTotal}</div>
              <div style="font-size: 0.8em; color: #aaa;">${oppName}</div>
            </div>
          </div>
          <div style="text-align: center; margin-top: 10px; padding: 8px; background: rgba(74, 158, 255, 0.1); border-radius: 4px;">
            <strong>Margin:</strong> ${margin}
          </div>
        </div>
      `;
      
      await ChatMessage.create({ content: resultContent });
      
    } catch (error) {
      console.error("CLASH: Error displaying environmental CLASH results:", error);
    }
  }

  /**
   * Create environmental challenge preset
   */
  static async createEnvironmentalPreset() {
    try {
      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Create Environmental Challenge Preset",
          content: `
            <form>
              <div class="form-group">
                <label>Challenge Name</label>
                <input type="text" name="challengeName" placeholder="e.g., Ancient Lock, Poisonous Gas, Collapsing Bridge" autofocus/>
              </div>
              <div class="form-group">
                <label>Description</label>
                <textarea name="description" rows="3" placeholder="Describe the environmental challenge..."></textarea>
              </div>
              <div class="form-group">
                <label>Difficulty Level</label>
                <select name="difficulty">
                  <option value="easy">Easy (2d6)</option>
                  <option value="moderate" selected>Moderate (3d8)</option>
                  <option value="hard">Hard (4d10)</option>
                  <option value="extreme">Extreme (5d12)</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
              <div class="form-group" id="customDifficulty" style="display: none;">
                <label>Custom Dice</label>
                <input type="text" name="customDice" placeholder="e.g., 3d10+2"/>
              </div>
              <div class="form-group">
                <label>Success Consequences</label>
                <textarea name="successConsequences" rows="2" placeholder="What happens on success?"></textarea>
              </div>
              <div class="form-group">
                <label>Failure Consequences</label>
                <textarea name="failureConsequences" rows="2" placeholder="What happens on failure?"></textarea>
              </div>
            </form>
          `,
          render: html => {
            const difficultySelect = html.find('[name="difficulty"]');
            const customField = html.find('#customDifficulty');
            
            difficultySelect.on('change', () => {
              if (difficultySelect.val() === 'custom') {
                customField.show();
              } else {
                customField.hide();
              }
            });
          },
          buttons: {
            create: {
              label: "Create Preset",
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
      
      const challengeName = dlg.find('[name="challengeName"]').val().trim();
      if (!challengeName) {
        ui.notifications.warn("Challenge name is required.");
        return;
      }
      
      const description = dlg.find('[name="description"]').val();
      const difficulty = dlg.find('[name="difficulty"]').val();
      const customDice = dlg.find('[name="customDice"]').val();
      const successConsequences = dlg.find('[name="successConsequences"]').val();
      const failureConsequences = dlg.find('[name="failureConsequences"]').val();
      
      // Create preset object
      const preset = {
        name: challengeName,
        description: description,
        difficulty: difficulty,
        customDice: customDice,
        successConsequences: successConsequences,
        failureConsequences: failureConsequences,
        created: new Date().toISOString()
      };
      
      // Store in game settings or journal entry
      const journalEntry = await JournalEntry.create({
        name: `Environmental Challenge: ${challengeName}`,
        content: `
          <h2>${challengeName}</h2>
          <p><strong>Description:</strong> ${description}</p>
          <p><strong>Difficulty:</strong> ${difficulty}${customDice ? ` (${customDice})` : ''}</p>
          <h3>Success Consequences</h3>
          <p>${successConsequences}</p>
          <h3>Failure Consequences</h3>
          <p>${failureConsequences}</p>
          <hr>
          <p><em>Created: ${new Date().toLocaleString()}</em></p>
        `,
        folder: "Environmental Challenges"
      });
      
      ui.notifications.info(`Environmental challenge "${challengeName}" created as journal entry!`);
      
    } catch (error) {
      console.error("CLASH: Error creating environmental preset:", error);
      ui.notifications.error("Failed to create environmental preset. Please try again.");
    }
  }

  /**
   * Quick environmental challenge (simplified version)
   */
  static async quickEnvironmentalChallenge() {
    try {
      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Quick Environmental Challenge",
          content: `
            <form>
              <div class="form-group">
                <label>Challenge</label>
                <input type="text" name="challenge" placeholder="e.g., Climbing, Lockpicking, Swimming" autofocus/>
              </div>
              <div class="form-group">
                <label>Player Total</label>
                <input type="number" name="playerTotal" placeholder="Enter player's roll total"/>
              </div>
              <div class="form-group">
                <label>Environmental Opposition</label>
                <select name="opposition">
                  <option value="easy">Easy (2d6, avg 7)</option>
                  <option value="moderate" selected>Moderate (3d8, avg 13.5)</option>
                  <option value="hard">Hard (4d10, avg 22)</option>
                  <option value="extreme">Extreme (5d12, avg 32.5)</option>
                </select>
              </div>
            </form>
          `,
          buttons: {
            resolve: {
              label: "Resolve Challenge",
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
      
      const challenge = dlg.find('[name="challenge"]').val().trim() || "Environmental Challenge";
      const playerTotal = parseInt(dlg.find('[name="playerTotal"]').val()) || 0;
      const opposition = dlg.find('[name="opposition"]').val();
      
      // Roll environmental opposition
      let oppFormula;
      switch (opposition) {
        case 'easy': oppFormula = '2d6'; break;
        case 'moderate': oppFormula = '3d8'; break;
        case 'hard': oppFormula = '4d10'; break;
        case 'extreme': oppFormula = '5d12'; break;
        default: oppFormula = '3d8';
      }
      
      const oppRoll = await new Roll(oppFormula).evaluate();
      const oppTotal = oppRoll.total;
      
      await oppRoll.toMessage({
        flavor: `Environmental Opposition: ${challenge}`,
        speaker: ChatMessage.getSpeaker()
      });
      
      // Determine result
      const playerWins = playerTotal > oppTotal;
      const margin = Math.abs(playerTotal - oppTotal);
      
      await this.displayEnvironmentalClashResults({
        playerName: "Player",
        skillName: challenge,
        oppName: `${opposition.charAt(0).toUpperCase() + opposition.slice(1)} Environment`,
        playerTotal: playerTotal,
        oppTotal: oppTotal,
        playerWins: playerWins,
        margin: margin
      });
      
    } catch (error) {
      console.error("CLASH: Error in quick environmental challenge:", error);
      ui.notifications.error("Failed to resolve environmental challenge. Please try again.");
    }
  }

  /**
   * Get environmental challenge difficulty presets
   */
  static getDifficultyPresets() {
    return {
      easy: { dice: 2, die: 6, average: 7, description: "Simple obstacles" },
      moderate: { dice: 3, die: 8, average: 13.5, description: "Standard challenges" },
      hard: { dice: 4, die: 10, average: 22, description: "Difficult obstacles" },
      extreme: { dice: 5, die: 12, average: 32.5, description: "Nearly impossible challenges" }
    };
  }

  /**
   * Calculate environmental challenge statistics
   */
  static calculateChallengeStats(dice, die, modifier = 0) {
    const average = (dice * (die + 1) / 2) + modifier;
    const min = dice + modifier;
    const max = (dice * die) + modifier;
    
    return {
      average: Math.round(average * 10) / 10,
      min: min,
      max: max,
      formula: `${dice}d${die}${modifier !== 0 ? (modifier > 0 ? ` + ${modifier}` : ` - ${Math.abs(modifier)}`) : ''}`
    };
  }
}
