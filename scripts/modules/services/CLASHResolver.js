/**
 * CLASH System - CLASH Resolver Service
 * Unified CLASH resolution system with automatic tie handling
 * Handles all types of CLASH: combat, environmental, group
 */

import { CLASH_CONSTANTS } from '../constants.js';
import { ModifierCalculator } from './ModifierCalculator.js';

export class CLASHResolver {
  /**
   * Create a new CLASH resolver
   * @param {object} options - Configuration options
   * @param {Actor} options.attacker - The attacking/acting party
   * @param {Actor} [options.defender] - The defending/opposing party (optional for environmental)
   * @param {Item} [options.attackItem] - The skill/technique being used by attacker
   * @param {Item} [options.defenseItem] - The skill/technique being used by defender
   * @param {object} [options.opposition] - Environmental opposition (dice, die, modifier)
   * @param {boolean} [options.autoRerollTies=true] - Automatically reroll ties
   * @param {boolean} [options.simultaneous=true] - Roll simultaneously (true) or sequential (false)
   */
  constructor(options = {}) {
    this.attacker = options.attacker;
    this.defender = options.defender;
    this.attackItem = options.attackItem;
    this.defenseItem = options.defenseItem;
    this.opposition = options.opposition;
    this.autoRerollTies = options.autoRerollTies !== false;
    this.simultaneous = options.simultaneous !== false;
    
    // Results storage
    this.attackerRoll = null;
    this.defenderRoll = null;
    this.result = null;
  }

  /**
   * Static method to resolve CLASH with pre-built formulas
   * @param {object} options - Resolution options
   * @param {string} options.attackerFormula - Pre-built attacker formula
   * @param {string} options.attackerName - Name of attacker
   * @param {string} options.attackName - Name of attack
   * @param {string} options.defenderFormula - Pre-built defender formula
   * @param {string} options.defenderName - Name of defender
   * @param {string} options.defenseName - Name of defense
   * @returns {Promise<object>} - Result object with winner, margin, rolls, etc.
   */
  static async resolve(options) {
    try {
      const { attackerFormula, attackerName, attackName, defenderFormula, defenderName, defenseName } = options;
      
      // Roll the dice
      let attackerTotal, defenderTotal;
      let attackerRoll, defenderRoll; // Declare outside loop so they're accessible for return
      let attempts = 1;
      const MAX_TIE_ATTEMPTS = 10; // Prevent infinite loop
      
      do {
        // Roll both sides simultaneously
        attackerRoll = await new Roll(attackerFormula).evaluate();
        defenderRoll = await new Roll(defenderFormula).evaluate();
        
        attackerTotal = attackerRoll.total;
        defenderTotal = defenderRoll.total;
        
        // Display both rolls
        await attackerRoll.toMessage({
          flavor: `${attackName} – ${attackerName}`,
          speaker: ChatMessage.getSpeaker()
        });
        
        await defenderRoll.toMessage({
          flavor: `${defenseName} – ${defenderName}`,
          speaker: ChatMessage.getSpeaker()
        });
        
        // Check for tie
        if (attackerTotal === defenderTotal && attempts < MAX_TIE_ATTEMPTS) {
          await ChatMessage.create({
            content: `
              <div style="background: rgba(255, 136, 68, 0.2); border: 1px solid #ff8844; padding: 10px; border-radius: 4px; margin: 5px 0; text-align: center;">
                <strong style="color: #ff8844;">⚔️ TIE! Both rolled ${attackerTotal}</strong>
                <div style="color: #aaa; font-size: 0.9em;">Rerolling... (Attempt ${attempts})</div>
              </div>
            `,
            speaker: ChatMessage.getSpeaker()
          });
          attempts++;
        }
        
      } while (attackerTotal === defenderTotal && attempts < MAX_TIE_ATTEMPTS);
      
      // Determine winner
      const attackerWins = attackerTotal > defenderTotal;
      const margin = Math.abs(attackerTotal - defenderTotal);
      const damage = attackerWins ? margin : 0;
      
      // Display the CLASH result
      await CLASHResolver.displayStaticResult({
        attackerName,
        attackName,
        attackerTotal,
        defenderName,
        defenseName,
        defenderTotal,
        attackerWins,
        damage,
        tieAttempts: attempts - 1
      });
      
      return {
        attackerTotal,
        defenderTotal,
        attackerWins,
        defenderWins: !attackerWins,
        margin,
        damage,
        tieAttempts: attempts - 1,
        attackerRoll,
        defenderRoll
      };
      
    } catch (error) {
      console.error("CLASH: Error in CLASHResolver.resolve:", error);
      throw error;
    }
  }

  /**
   * Display CLASH result for static resolve method
   * @param {object} result - Result data
   * @returns {Promise<ChatMessage>}
   */
  static async displayStaticResult({attackerName, attackName, attackerTotal, defenderName, defenseName, defenderTotal, attackerWins, damage, tieAttempts}) {
    const resultColor = attackerWins ? '#6bb66b' : '#cc6666';
    const resultIcon = attackerWins ? '✅' : '❌';
    const resultText = attackerWins ? 'SUCCESS' : 'FAILURE';

    const content = `
      <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid ${resultColor}; padding: 15px; border-radius: 8px; margin: 10px 0;">
        <h3 style="color: ${resultColor}; margin: 0 0 10px 0; text-align: center;">${resultIcon} ${resultText}</h3>
        <div style="text-align: center; margin-bottom: 10px;">
          <div style="font-size: 1.1em; margin-bottom: 5px;">
            <strong>${attackerName}</strong> vs <strong>${defenderName}</strong>
          </div>
          <div style="color: #aaa; font-size: 0.9em;">
            ${attackName} vs ${defenseName}
          </div>
          ${tieAttempts > 0 ? `<div style="color: #ff8844; font-size: 0.8em; margin-top: 5px;">Rerolled ${tieAttempts} time(s) due to ties</div>` : ''}
        </div>
        <div style="display: flex; justify-content: space-between; margin: 10px 0;">
          <div style="text-align: center; flex: 1;">
            <div style="color: #4a9eff; font-weight: bold; font-size: 1.2em;">${attackerTotal}</div>
            <div style="color: #4a9eff; font-size: 0.9em;">Attacker</div>
          </div>
          <div style="text-align: center; font-size: 1.2em; color: #ff8844;">VS</div>
          <div style="text-align: center; flex: 1;">
            <div style="color: #ff8844; font-weight: bold; font-size: 1.2em;">${defenderTotal}</div>
            <div style="color: #ff8844; font-size: 0.9em;">Defender</div>
          </div>
        </div>
        ${damage > 0 ? `<div style="text-align: center; color: #cc6666; font-weight: bold; margin-top: 10px;">💥 Margin: ${damage}</div>` : ''}
      </div>
    `;

    return await ChatMessage.create({
      content: content,
      speaker: ChatMessage.getSpeaker()
    });
  }

  /**
   * Execute the CLASH resolution
   * @returns {Promise<object>} - Result object with winner, margin, rolls, etc.
   */
  async resolve() {
    try {
      // Build formulas for both sides
      const attackerFormula = this.buildFormula(this.attacker, this.attackItem, 'attack');
      const defenderFormula = this.buildFormula(this.defender, this.defenseItem, 'defense', this.opposition);

      // Roll the dice
      let attackerTotal, defenderTotal;
      let attempts = 1;
      const MAX_TIE_ATTEMPTS = 10; // Prevent infinite loop

      do {
        // Roll attacker
        this.attackerRoll = await new Roll(attackerFormula).evaluate();
        attackerTotal = this.attackerRoll.total;

        // Roll defender/opposition
        this.defenderRoll = await new Roll(defenderFormula).evaluate();
        defenderTotal = this.defenderRoll.total;

        // Check for tie
        if (attackerTotal === defenderTotal && this.autoRerollTies && attempts < MAX_TIE_ATTEMPTS) {
          // Post tie notification
          await this.postTieNotification(attempts, attackerTotal);
          attempts++;
        } else {
          break; // No tie or max attempts reached
        }
      } while (attackerTotal === defenderTotal);

      // Calculate result
      const attackerWins = attackerTotal > defenderTotal;
      const margin = Math.abs(attackerTotal - defenderTotal);

      this.result = {
        success: attackerWins,
        attackerWins: attackerWins,
        defenderWins: !attackerWins,
        attackerTotal: attackerTotal,
        defenderTotal: defenderTotal,
        margin: margin,
        damage: attackerWins ? margin : 0,
        attackerRoll: this.attackerRoll,
        defenderRoll: this.defenderRoll,
        attackerFormula: attackerFormula,
        defenderFormula: defenderFormula,
        wasTied: attempts > 1,
        tieAttempts: attempts - 1,
        attacker: this.attacker,
        defender: this.defender,
        attackItem: this.attackItem,
        defenseItem: this.defenseItem
      };

      // Track success for advancement if available
      if (game.clash?.trackSuccess) {
        // Track attacker success
        if (attackerWins && this.attackItem) {
          await game.clash.trackSuccess(this.attacker, this.attackItem, true);
        }
        // Track defender success
        if (!attackerWins && this.defenseItem) {
          await game.clash.trackSuccess(this.defender, this.defenseItem, true);
        }
      }

      // Emit hook for extensions
      Hooks.callAll('clash.clashResolved', this.result);

      return this.result;

    } catch (error) {
      console.error('CLASH: Error in CLASHResolver.resolve:', error);
      throw error;
    }
  }

  /**
   * Build dice formula for a participant
   * @param {Actor} actor - The actor rolling
   * @param {Item} item - The skill/technique being used
   * @param {string} rollType - 'attack' or 'defense' for modifier calculation
   * @param {object} opposition - Environmental opposition if applicable
   * @returns {string} - Dice formula
   */
  buildFormula(actor, item, rollType, opposition = null) {
    // Environmental opposition (no actor)
    if (opposition) {
      let formula = `${opposition.dice}d${opposition.die}`;
      if (opposition.modifier) {
        if (opposition.modifier > 0) {
          formula += ` + ${opposition.modifier}`;
        } else if (opposition.modifier < 0) {
          formula += ` - ${Math.abs(opposition.modifier)}`;
        }
      }
      return formula;
    }

    // No actor = no formula (shouldn't happen)
    if (!actor) {
      return '1d6'; // Fallback
    }

    // Get base dice from item or untrained
    let baseDice = 1;
    let dieSize = 6;
    let attributeKey = 'force';

    if (item) {
      baseDice = Number(item.system?.level) || 1;
      attributeKey = item.system?.attribute || 'force';
      dieSize = Number(actor.system?.attributes?.[attributeKey]?.die) || 6;
    } else {
      // Untrained roll - use 1d[attribute]
      dieSize = Number(actor.system?.attributes?.[attributeKey]?.die) || 6;
    }

    // Calculate modifiers using ModifierCalculator
    const modCalc = new ModifierCalculator(actor, item || rollType);
    const modifiers = modCalc.calculate();

    // Build formula
    const totalDice = baseDice + modifiers.extraDice;
    let formula = `${totalDice}d${dieSize}`;

    // Add bonuses/penalties
    const netModifier = modifiers.bonuses - modifiers.penalties;
    
    // Get injury and exhaustion penalties
    const injuryPenalty = Number(actor.system?.resources?.injuryPenalty) || 0;
    const exhaustionPoints = Number(actor.system?.resources?.exhaustionPoints) || 0;
    const exhaustionPenalty = Math.floor(exhaustionPoints / CLASH_CONSTANTS.EXHAUSTION.PENALTY_DIVISOR);
    
    const totalPenalty = injuryPenalty + exhaustionPenalty;

    // Combine all modifiers
    const finalModifier = netModifier - totalPenalty;

    if (finalModifier > 0) {
      formula += ` + ${finalModifier}`;
    } else if (finalModifier < 0) {
      formula += ` - ${Math.abs(finalModifier)}`;
    }

    return formula;
  }

  /**
   * Post tie notification to chat
   * @param {number} attempt - Tie attempt number
   * @param {number} total - The tied total
   */
  async postTieNotification(attempt, total) {
    const content = `
      <div style="background: rgba(255, 136, 68, 0.2); border: 1px solid #ff8844; padding: 10px; border-radius: 4px; margin: 5px 0; text-align: center;">
        <strong style="color: #ff8844;">⚔️ TIE! Both rolled ${total}</strong>
        <div style="color: #aaa; font-size: 0.9em;">Rerolling... (Attempt ${attempt})</div>
      </div>
    `;

    await ChatMessage.create({
      content: content,
      speaker: ChatMessage.getSpeaker()
    });
  }

  /**
   * Display the CLASH result in chat
   * @param {object} [customContent] - Optional custom content to add
   * @returns {Promise<ChatMessage>}
   */
  async displayResult(customContent = {}) {
    if (!this.result) {
      throw new Error('No result to display. Call resolve() first.');
    }

    const r = this.result;
    const attackerName = r.attacker?.name || 'Attacker';
    const defenderName = r.defender?.name || 'Opposition';
    const attackName = r.attackItem?.name || 'Action';
    const defenseName = r.defenseItem?.name || 'Defense';

    const resultColor = r.attackerWins ? '#6bb66b' : '#cc6666';
    const resultIcon = r.attackerWins ? '✅' : '❌';
    const resultText = r.attackerWins ? 'SUCCESS' : 'FAILURE';

    const content = `
      <div style="background: linear-gradient(135deg, #1a2332 0%, #0f1419 100%); border: 2px solid ${resultColor}; padding: 15px; border-radius: 8px; margin: 10px 0;">
        <h3 style="color: ${resultColor}; margin: 0 0 10px 0; text-align: center;">${resultIcon} ${resultText}</h3>
        <div style="text-align: center; margin-bottom: 10px;">
          <div style="font-size: 1.1em; margin-bottom: 5px;">
            <strong>${attackerName}</strong> vs <strong>${defenderName}</strong>
          </div>
          <div style="color: #aaa; font-size: 0.9em;">
            ${attackName} vs ${defenseName}
          </div>
          ${r.wasTied ? `<div style="color: #ff8844; font-size: 0.8em; margin-top: 5px;">Rerolled ${r.tieAttempts} time(s) due to ties</div>` : ''}
        </div>
        <div style="display: flex; justify-content: space-between; margin: 10px 0;">
          <div style="text-align: center; flex: 1;">
            <div style="color: #4a9eff; font-weight: bold; font-size: 1.2em;">${r.attackerTotal}</div>
            <div style="color: #aaa; font-size: 0.8em;">${r.attackerFormula}</div>
            <div style="color: #4a9eff; font-size: 0.9em;">Attacker</div>
          </div>
          <div style="text-align: center; font-size: 1.2em; color: #ff8844;">VS</div>
          <div style="text-align: center; flex: 1;">
            <div style="color: #ff8844; font-weight: bold; font-size: 1.2em;">${r.defenderTotal}</div>
            <div style="color: #aaa; font-size: 0.8em;">${r.defenderFormula}</div>
            <div style="color: #ff8844; font-size: 0.9em;">Defender</div>
          </div>
        </div>
        ${r.damage > 0 ? `<div style="text-align: center; color: #cc6666; font-weight: bold; margin-top: 10px;">💥 Margin: ${r.damage}</div>` : ''}
        ${customContent.html || ''}
      </div>
    `;

    return await ChatMessage.create({
      content: content,
      speaker: ChatMessage.getSpeaker({actor: r.attacker}),
      rolls: [r.attackerRoll, r.defenderRoll]
    });
  }

  /**
   * Quick static method to resolve and display a CLASH
   * @param {object} options - Same as constructor
   * @returns {Promise<object>} - Result object
   */
  static async quickResolve(options) {
    const resolver = new CLASHResolver(options);
    const result = await resolver.resolve();
    await resolver.displayResult();
    return result;
  }

  /**
   * Resolve a CLASH without displaying (for automated systems)
   * @param {object} options - Same as constructor
   * @returns {Promise<object>} - Result object
   */
  static async resolveQuiet(options) {
    const resolver = new CLASHResolver(options);
    return await resolver.resolve();
  }
}

