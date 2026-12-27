/**
 * Pure advancement helpers shared by the End of Session harness.
 *
 * The Core Rules say only that a Breakthrough is attempted at the end of a
 * session and that a player may keep the result. How many may be kept and
 * when marks are cleared is unspecified (see A18 in
 * docs/clash-rules-reference.md); this system's procedure is: a character
 * keeps at most one Breakthrough per session, and the GM's End of Session
 * pass clears every success mark and Breakthrough result afterwards.
 */

/**
 * Convert the legacy numeric success counter into the binary session flag.
 * An explicit `success` value wins; any positive legacy count means success.
 * @param {object} source  Raw item system data.
 * @returns {object}  The same object, with `successes` removed.
 */
export function migrateLegacySuccess(source) {
  if (source.success === undefined && source.successes !== undefined) {
    source.success = (Number(source.successes) || 0) > 0;
  }
  delete source.successes;
  return source;
}

/**
 * The skill update after a Breakthrough attempt: the success mark is spent
 * whether the roll wins or loses; a win also records the Breakthrough.
 * @param {boolean} won
 * @returns {object}  Update data for the skill item.
 */
export function breakthroughUpdates(won) {
  const update = { "system.success": false };
  if (won) update["system.breakthrough"] = true;
  return update;
}

/**
 * Pick the Breakthrough a character keeps.
 * One achieved Breakthrough needs no choice; several require one.
 * @param {object[]} skills  `{ id, breakthrough }`
 * @param {string|null} [keptId]  The GM's explicit choice.
 * @returns {string|null}  The kept skill id, or null when a choice is still needed.
 */
export function chooseBreakthrough(skills, keptId = null) {
  const achieved = skills.filter(skill => skill.breakthrough);
  if (achieved.length === 1) return achieved[0].id;
  if (keptId && achieved.some(skill => skill.id === keptId)) return keptId;
  return null;
}

/**
 * Build the embedded-item updates that end a session for one character:
 * clear every success mark and Breakthrough result, and record the kept
 * Breakthrough as trainable. Other skills' existing trainable state is left
 * untouched; only the kept skill is turned on.
 * @param {object[]} skills  `{ id, success, breakthrough }`
 * @param {string|null} [keepId]
 * @returns {object[]}  Updates suitable for `Actor#updateEmbeddedDocuments`.
 */
export function sessionResetUpdates(skills, keepId = null) {
  return skills.flatMap(skill => {
    const keep = skill.id === keepId;
    if (!skill.success && !skill.breakthrough && !keep) return [];
    const update = {
      _id: skill.id,
      "system.success": false,
      "system.breakthrough": false
    };
    if (keep) update["system.trainable"] = true;
    return [update];
  });
}

/**
 * Build the actor updates that reset spent Shine flags at End of Session
 * (Core Rules p. 4: Shine is once per session).
 * @param {object[]} characters  `{ id, shineUsed }`
 * @returns {object[]}  Updates suitable for `Actor.updateDocuments`.
 */
export function sessionShineResetUpdates(characters) {
  return characters
    .filter(character => character.shineUsed)
    .map(character => ({ _id: character.id, "system.shine.used": false }));
}
