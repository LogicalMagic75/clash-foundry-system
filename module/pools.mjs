/**
 * Pure dice-pool and Scale helpers shared by the CLASH apps.
 *
 * They live outside any one app so that the apps do not import each other:
 * `clash-roller`, `called-clash`, `multi-target-defense` and `secret-clash`
 * all depend on this module, and it has no dependencies of its own.
 */

/** Build a dice-pool formula from a count, die size and flat modifier. */
export function poolFormula(count, die, modifier = 0) {
  const dice = Math.max(1, Math.trunc(Number(count) || 1));
  let formula = `${dice}${die}`;
  const flat = Math.trunc(Number(modifier) || 0);
  if (flat > 0) formula += ` + ${flat}`;
  else if (flat < 0) formula += ` - ${Math.abs(flat)}`;
  return formula;
}

/** The untrained pool a character rolls for an attribute, minus injury. */
export function actorPoolFormula(die, penalty = 0) {
  const injury = Math.max(0, Math.trunc(Number(penalty) || 0));
  return poolFormula(1, die, -injury);
}

const POOL_FORMULA = /^\d{1,2}d(?:4|6|8|10|12|20)(?:\s*[+-]\s*\d{1,3})?$/;

/** Whether a pool formula relayed between clients is a plain CLASH dice pool. */
export function isPoolFormula(formula) {
  return POOL_FORMULA.test(String(formula ?? "").trim());
}

/** How many enemies one Scale Burn charge can affect (Core Rules §3.2). */
export function scaleTargetCap(charges) {
  return Math.max(1, Math.trunc(Number(charges) || 0)) * 4;
}

export const DEFENDER_TYPES = new Set(["character", "npc"]);

/**
 * Pick the defenders of a Scale attack: unique defender actors other than the
 * attacker, capped at four per charge spent.
 * @param {Actor[]} actors  Every targeted actor.
 * @param {Actor|null} attacker
 * @param {number} charges  Scale charges bought.
 * @returns {{targets: Actor[], dropped: number}}  Kept targets and how many were over the cap.
 */
export function selectScaleTargets(actors, attacker, charges) {
  const seen = new Set();
  const unique = [];
  for (const actor of actors ?? []) {
    if (!actor || actor === attacker || !DEFENDER_TYPES.has(actor.type) || seen.has(actor.uuid)) continue;
    seen.add(actor.uuid);
    unique.push(actor);
  }
  const cap = scaleTargetCap(charges);
  return { targets: unique.slice(0, cap), dropped: Math.max(0, unique.length - cap) };
}
