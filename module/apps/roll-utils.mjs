/**
 * Roll primitives shared by the CLASH resolution modules.
 */
import { SYS } from "../constants.mjs";
import { attributeRoll } from "../dice-appearance.mjs";
import { isPoolFormula } from "../pools.mjs";

/**
 * Whether a card formula is a plain CLASH pool, warning the user when not.
 * @param {string} formula
 * @returns {boolean}
 */
export function validPoolFormula(formula) {
  if (isPoolFormula(formula)) return true;
  ui.notifications?.warn(game.i18n.localize("CLASH.Warn.InvalidPool"));
  return false;
}

/**
 * Evaluate a pool formula, attributed to its actor when one is known.
 * A pool with no actor (a GM-defined task pool) is attributed to the GM.
 * Only plain CLASH pools are evaluated: anything else is refused rather than
 * handed to the Roll parser.
 * @param {string} formula
 * @param {Actor|null} [actor]
 * @param {User|null} [user]
 * @returns {Promise<Roll|null>}
 */
export async function evaluatePool(formula, actor = null, user = null) {
  if (!validPoolFormula(formula)) return null;
  try {
    return await attributeRoll(new foundry.dice.Roll(formula), actor, user).evaluate();
  } catch (err) {
    console.error("CLASH | Failed to evaluate pool", formula, err);
    ui.notifications?.error(game.i18n.localize("CLASH.Warn.InvalidPool"));
    return null;
  }
}

/**
 * Find an existing result message for a pending card.
 * @param {string} messageId
 * @returns {ChatMessage|undefined}
 */
export function findResult(messageId) {
  return game.messages.find(message => message.flags[SYS]?.resolves === messageId);
}
