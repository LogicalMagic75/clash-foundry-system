import { dieSize } from "./config.mjs";

/**
 * Initiative rules that need no Foundry runtime, so the test suite can cover
 * them directly. Entries are duck-typed: a prepared Combatant or
 * CombatantGroup already has `{ initiative, isDefeated, hasPlayerOwner, name,
 * group }`, and the tests pass plain objects with the same shape.
 */

/** Whether a combatant or group already has an initiative score. */
export function hasInitiative(entry) {
  return entry.initiative !== null && entry.initiative !== undefined;
}

/** A combatant owes a roll when it is not defeated and has no score. */
export function needsInitiative(combatant) {
  return !combatant.isDefeated && !hasInitiative(combatant);
}

/** Every combatant that still owes an initiative roll this round. */
export function pendingInitiative(combatants) {
  return combatants.filter(needsInitiative);
}

/** Whether a combatant (or its initiative group) is player-owned for tie-breaking. */
function isPlayerSide(combatant, group) {
  if (group?.members?.size) return [...group.members].some(member => member.hasPlayerOwner);
  return !!combatant.hasPlayerOwner;
}

/**
 * Tracker order (Core Rules §6.2): highest initiative first. Initiative ties
 * are ordered rather than rerolled — player characters (and player-owned
 * groups) act before NPCs, members of the same initiative group stay
 * consecutive, then by name.
 */
export function compareInitiative(a, b) {
  const ia = hasInitiative(a) ? a.initiative : -Infinity;
  const ib = hasInitiative(b) ? b.initiative : -Infinity;
  if (ia !== ib) return ib - ia;
  const ga = groupOf(a);
  const gb = groupOf(b);
  const sa = isPlayerSide(a, ga) ? 1 : 0;
  const sb = isPlayerSide(b, gb) ? 1 : 0;
  if (sa !== sb) return sb - sa;
  if (ga !== gb) {
    if (!ga) return 1;  // an ungrouped combatant follows a group on a tie within the same side
    if (!gb) return -1;
    const byName = (ga.name || "").localeCompare(gb.name || "");
    if (byName) return byName;
    return (ga.id || "").localeCompare(gb.id || "");
  }
  const pa = a.hasPlayerOwner ? 1 : 0;
  const pb = b.hasPlayerOwner ? 1 : 0;
  if (pa !== pb) return pb - pa;
  return (a.name || "").localeCompare(b.name || "");
}

/**
 * The initiative group a prepared combatant belongs to, or null.
 * Foundry replaces a member's `group` field with the group document when the
 * combatant is prepared; anything else (null, or the id of a deleted group)
 * means the combatant is ungrouped.
 */
export function groupOf(combatant) {
  const group = combatant?.group;
  return group && typeof group === "object" ? group : null;
}

/**
 * The initiative pool of an actor: its best Initiative skill, or one untrained
 * Deftness die when it has none (Core Rules §6.2), less the injury penalty.
 * @param {object|null} actor  An Actor exposing `initiativeSkill`, `attributeDie` and `injuryPenalty`.
 * @returns {{level: number, die: string, penalty: number, skill: object|null}}
 */
export function initiativePool(actor) {
  const skill = actor?.initiativeSkill ?? null;
  const level = skill ? skill.system.level : 1;
  const die = actor?.attributeDie?.(skill ? skill.system.attribute : "deftness") ?? "d4";
  return { level, die, penalty: actor?.injuryPenalty ?? 0, skill };
}

/** The dice formula for an initiative pool, e.g. `"3d8 - 1"`. */
export function initiativeFormula({ level, die, penalty = 0 }) {
  let formula = `${level}${die}`;
  if (penalty > 0) formula += ` - ${penalty}`;
  return formula;
}

/** Average total of a pool: dice count × average die, less the penalty. */
export function expectedInitiative({ level, die, penalty = 0 }) {
  return level * ((dieSize(die) + 1) / 2) - penalty;
}

/**
 * The member whose pool rolls for a group when the GM has not chosen one: the
 * highest average total. Undefeated members only; earlier members win ties.
 * @param {object[]} members
 * @param {(member: object) => object} poolOf  Returns the member's initiative pool.
 * @returns {object|null}
 */
export function pickGroupRoller(members, poolOf) {
  let best = null;
  let bestExpected = -Infinity;
  for (const member of members) {
    if (member.isDefeated) continue;
    const expected = expectedInitiative(poolOf(member));
    if (expected > bestExpected) {
      best = member;
      bestExpected = expected;
    }
  }
  return best;
}

/**
 * Rows for the round's initiative summary card, in tracker order. Hidden
 * combatants are left out because the card is public.
 * @param {object[]} turns                         Sorted combatants.
 * @param {object} [options]
 * @param {Map<string, string>} [options.formulas]  Formula by combatant id, for rolls made on this client.
 * @returns {object[]}
 */
export function buildInitiativeRows(turns, { formulas = new Map() } = {}) {
  const rows = [];
  for (const combatant of turns) {
    if (combatant.hidden || !hasInitiative(combatant)) continue;
    const group = groupOf(combatant);
    rows.push({
      id: combatant.id,
      name: combatant.name,
      img: combatant.img,
      initiative: combatant.initiative,
      first: rows.length === 0,
      playerOwned: !!combatant.hasPlayerOwner,
      formula: formulas.get(combatant.id) ?? null,
      group: group ? group.name : null
    });
  }
  return rows;
}

/**
 * Filter batch initiative rolls down to those with at least one visible
 * combatant, so hidden combatants — and groups whose members are all hidden —
 * never leak dice onto the public summary card.
 * @param {object[]} rolled     Batch entries `{ roll, combatantIds }`.
 * @param {object} combatants   Combatant collection (supports `.get(id)`) or iterable.
 * @returns {object[]}          The Roll instances safe to include on a public card.
 */
export function publicInitiativeRolls(rolled, combatants) {
  let lookup;
  if (typeof combatants?.get === "function") {
    lookup = id => combatants.get(id);
  } else {
    const byId = new Map([...(combatants ?? [])].map(combatant => [combatant.id, combatant]));
    lookup = id => byId.get(id);
  }
  return (rolled ?? [])
    .filter(entry => (entry.combatantIds ?? []).some(id => {
      const combatant = lookup(id);
      return combatant && !combatant.hidden;
    }))
    .map(entry => entry.roll);
}
