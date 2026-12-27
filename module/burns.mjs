/**
 * Pure Burn, Gambit, and Restoration eligibility helpers (Core Rules Ch.1 & Ch.4).
 */

/**
 * A Gambit is legal only when the Burn has a positive cost AND the actor has
 * 0 Burn Charges remaining (Core Rules p. 5).
 * @param {number} burnValue  Actor's remaining Burn Charges.
 * @param {number} burnCost   Total Burn Charge cost of the configured effects.
 * @returns {boolean}
 */
export function canUseGambit(burnValue, burnCost) {
  return (Number(burnCost) || 0) > 0 && (Number(burnValue) || 0) === 0;
}

/**
 * Restoration requires an Empower or Power skill (Core Rules pp. 5, 15).
 * Mundane medicine provides Treatment, not Restoration.
 * @param {{items?: Iterable<{type?: string, system?: {source?: string}}>}|null} actor
 * @returns {boolean}
 */
export function hasRestorationPower(actor) {
  if (!actor?.items) return false;
  for (const item of actor.items) {
    if (item?.type !== "skill") continue;
    const source = item.system?.source;
    if (source === "empower" || source === "power") return true;
  }
  return false;
}

/**
 * Maximum injury levels that can be healed by Restoration at 2 Burn Charges per level.
 * @param {number} injuryLevel
 * @param {number} burnValue
 * @returns {number}
 */
export function maxRestorationLevels(injuryLevel, burnValue) {
  const injury = Math.max(0, Math.trunc(Number(injuryLevel) || 0));
  const burn = Math.max(0, Math.trunc(Number(burnValue) || 0));
  return Math.min(injury, Math.floor(burn / 2));
}

/**
 * Filter and order eligible Restoration casters (those carrying an Empower or
 * Power skill), preferring the target actor itself first, then player
 * characters, then NPCs, alphabetically within each group.
 *
 * The default selection prefers the target actor when it has at least 2 Burn
 * Charges, otherwise the first eligible caster with at least 2 Burn Charges.
 *
 * @template T
 * @param {T|null} targetActor
 * @param {Iterable<T>} candidates
 * @returns {{casters: T[], defaultCaster: T|null}}
 */
export function eligibleRestorationCasters(targetActor, candidates) {
  const seen = new Set();
  const casters = [];
  const list = targetActor ? [targetActor, ...candidates] : [...candidates];

  for (const actor of list) {
    if (!actor || !hasRestorationPower(actor)) continue;
    const key = actor.uuid ?? actor.id;
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    casters.push(actor);
  }

  const targetKey = targetActor?.uuid ?? targetActor?.id ?? null;
  casters.sort((a, b) => {
    const aTarget = targetKey && (a.uuid ?? a.id) === targetKey ? 0 : 1;
    const bTarget = targetKey && (b.uuid ?? b.id) === targetKey ? 0 : 1;
    if (aTarget !== bTarget) return aTarget - bTarget;
    const aChar = a.type === "character" ? 0 : 1;
    const bChar = b.type === "character" ? 0 : 1;
    if (aChar !== bChar) return aChar - bChar;
    return String(a.name ?? "").localeCompare(String(b.name ?? ""));
  });

  const defaultCaster = casters.find(actor => (actor.system?.burn?.value ?? 0) >= 2) ?? casters[0] ?? null;
  return { casters, defaultCaster };
}
