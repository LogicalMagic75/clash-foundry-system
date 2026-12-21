/**
 * Dice So Nice integration: attribute 3D dice to the actor that rolled them
 * and keep player dice configuration free of special effects and audio.
 *
 * Dice So Nice colors dice by the user who created the chat message unless a
 * die names its own appearance. CLASH often evaluates several actors' pools
 * inside one message (an opposed CLASH, group support, Secret CLASH, or
 * initiative for the whole table), so every subsystem stamps each die with the
 * appearance of the actor that owns it.
 *
 * Everything here is cosmetic and best-effort: without Dice So Nice, or if its
 * API changes, rolls are left exactly as Foundry made them.
 */

/**
 * Flatten Dice So Nice's per-user appearance map (`{global, d8}` from the
 * user's flag) into the flat appearance fields a Die term accepts.
 * Dice So Nice's `getAppearanceForDice` reads flat fields such as `colorset`
 * and `system`, not the map itself.
 * @param {object|null} map          Appearance map from `Dice3D.APPEARANCE(user)`.
 * @param {string} denomination      Die type, e.g. "d8".
 * @returns {object}
 */
export function flattenAppearance(map, denomination) {
  const type = map?.[denomination] ?? {};
  const global = map?.global ?? {};
  const pick = (...values) => values.find(value => value !== undefined && value !== null && value !== "") ?? null;
  return {
    colorset: pick(type.colorset, global.colorset) ?? "custom",
    foreground: pick(type.labelColor, global.labelColor, "#FFFFFF"),
    background: pick(type.diceColor, global.diceColor, "#000000"),
    outline: pick(type.outlineColor, global.outlineColor, ""),
    edge: pick(type.edgeColor, global.edgeColor, ""),
    texture: pick(type.texture, global.texture, "none"),
    material: pick(type.material, global.material, "auto"),
    font: pick(type.font, global.font, "Arial"),
    system: pick(type.system, global.system, "standard"),
    systemSettings: pick(type.systemSettings, global.systemSettings, {})
  };
}

/**
 * The user whose Dice So Nice appearance represents an actor's dice.
 * Mirrors Dice So Nice's own owner resolution: the user who has the actor as
 * their character, then a sole non-GM owner, then the active GM for actors
 * with no player owner.
 * @param {Actor} actor
 * @param {object} [options]
 * @param {Collection} [options.users]            User collection (defaults to `game.users`).
 * @param {object} [options.ownershipLevels]      Defaults to `CONST.DOCUMENT_OWNERSHIP_LEVELS`.
 * @returns {User|null}
 */
export function diceOwner(actor, { users = game.users, ownershipLevels = CONST.DOCUMENT_OWNERSHIP_LEVELS } = {}) {
  if (!actor) return null;
  const character = users.find(user => !user.isGM && user.character?.id === actor.id);
  if (character) return character;

  const ownership = { ...(actor.ownership ?? {}) };
  delete ownership.default;
  const owners = Object.keys(ownership)
    .filter(id => users.get(id) && !users.get(id).isGM && ownership[id] >= ownershipLevels.OWNER)
    .map(id => users.get(id));
  if (owners.length === 1) return owners[0];
  if (!actor.hasPlayerOwner) return users.activeGM ?? null;
  return null;
}

/**
 * Stamp a roll's dice with the appearance of the actor that rolled them.
 * @param {Roll} roll
 * @param {Actor|null} [actor]   The actor whose pool this roll is.
 * @param {User|null} [user]     Explicit appearance owner (e.g. the GM pool).
 * @returns {Roll}
 */
export function attributeRoll(roll, actor = null, user = null) {
  if (!roll) return roll;
  // Actor identity travels in the serialized roll data and options, so it
  // survives the chat message round-trip.
  if (actor) {
    roll.data ??= {};
    roll.data.actorId = actor.id;
    roll.options ??= {};
    roll.options.dsnActorId = actor.id;
  }
  try {
    if (!game.dice3d) return roll;
    if (game.settings.get("dice-so-nice", "forceCharacterOwnerAppearance") === "0") return roll;
    const owner = user ?? (actor ? diceOwner(actor) : null);
    if (!owner) return roll;
    const map = game.dice3d.constructor.APPEARANCE(owner);
    for (const die of roll.dice) {
      die.options ??= {};
      die.options.appearance = flattenAppearance(map, die.denomination);
    }
  } catch (err) {
    console.debug("CLASH | Could not attribute Dice So Nice appearance", err);
  }
  return roll;
}

/**
 * Keep players' 3D dice to appearance only: mute rolling sounds, clear result
 * animations and sound triggers, and hide the Special Effects tab.
 *
 * Dice So Nice stores each client's configuration in user flags, not in the
 * `game.settings` object: `dice-so-nice.settings` holds sounds and display
 * preferences, `dice-so-nice.sfxList` holds special effects, and
 * `dice-so-nice.appearance` holds colors, textures and fonts. Only the first
 * two are touched here, so players keep their chosen look.
 *
 * Interactive throws and ghost dice are world settings the GM disables in
 * Dice So Nice's own settings menu (`allowInteractivity`, `showGhostDice`).
 */
export function registerDiceSoNiceHooks() {
  Hooks.once("diceSoNiceReady", () => mutePlayerDice(game.user));
  Hooks.on("renderDiceConfig", (_app, element) => {
    if (game.user.isGM) return;
    hideSpecialEffectsTab(element);
    mutePlayerDice(game.user);
  });
  Hooks.on("updateUser", user => {
    if (game.user.isGM || user.id !== game.user.id) return;
    mutePlayerDice(user);
  });
}

/**
 * Mute a player's 3D dice and clear their special effects, leaving their
 * appearance (colors, textures, fonts) untouched.
 * @param {User} user   The user whose flags are adjusted.
 * @returns {Promise<boolean>}  Whether any flag was changed.
 */
export async function mutePlayerDice(user) {
  if (!user || user.isGM) return false;
  try {
    let changed = false;
    const settings = user.getFlag("dice-so-nice", "settings") ?? {};
    if (settings.sounds !== false || settings.soundsVolume !== 0) {
      await user.setFlag("dice-so-nice", "settings", { ...settings, sounds: false, soundsVolume: 0 });
      changed = true;
    }
    const sfxList = user.getFlag("dice-so-nice", "sfxList");
    if (sfxList && (!Array.isArray(sfxList) || sfxList.length)) {
      await user.unsetFlag("dice-so-nice", "sfxList");
      changed = true;
    }
    return changed;
  } catch (err) {
    console.debug("CLASH | Could not mute Dice So Nice for this player", err);
    return false;
  }
}

/**
 * Remove the Special Effects tab (navigation entry and panel) from an
 * already-rendered Dice So Nice configuration window.
 * @param {HTMLElement} element   The application's root element.
 */
export function hideSpecialEffectsTab(element) {
  if (!element?.querySelectorAll) return;
  for (const node of element.querySelectorAll('[data-group="dsn-main"][data-tab="sfx"]')) node.remove();
}
