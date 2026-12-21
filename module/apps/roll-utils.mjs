/**
 * Roll primitives shared by the CLASH resolution modules.
 */
import { attributeRoll } from "../dice-appearance.mjs";

const SYS = "clash-system";

/**
 * Evaluate a pool formula, attributed to its actor when one is known.
 * A pool with no actor (a GM-defined task pool) is attributed to the GM.
 * @param {string} formula
 * @param {Actor|null} [actor]
 * @param {User|null} [user]
 * @returns {Promise<Roll>}
 */
export async function evaluatePool(formula, actor = null, user = null) {
  return attributeRoll(new Roll(formula), actor, user).evaluate();
}

/**
 * Find an existing result message for a pending card.
 * @param {string} messageId
 * @returns {ChatMessage|undefined}
 */
export function findResult(messageId) {
  return game.messages.find(message => message.flags[SYS]?.resolves === messageId);
}
