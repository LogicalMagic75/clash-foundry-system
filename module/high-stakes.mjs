/**
 * The High-Stakes Spotlight: a GM broadcast state for a pivotal opposed CLASH.
 *
 * It changes presentation only. While it is on:
 * - every CLASH card and roll is forced public (never whispered or blind),
 * - cards created during the spotlight keep a Critical Stakes theme,
 * - a vignette overlay with a broadcast wordmark is shown on every client,
 * - an optional GM-configured audio cue plays on activation.
 *
 * The world setting is the persistent state (late joiners and reloads read it);
 * a socket event updates every connected client immediately.
 */


/** Live local state, kept in step with the world setting and the socket. */
import { SYS } from "./constants.mjs";

/**
 * CLASH combat and roll card types forced public and themed during a
 * High-Stakes Spotlight. Private/administrative cards (`secret`, `training`,
 * `skill-request`) and `initiative` summaries are intentionally excluded.
 */
export const SPOTLIGHT_CARDS = new Set([
  "roll",
  "attack",
  "result",
  "group",
  "group-result",
  "treatment",
  "multi-defense",
  "multi-defense-result",
  "called-clash",
  "called-clash-result"
]);

/** Whether a CLASH card type should be forced public under High-Stakes Spotlight. */
export function shouldSpotlightCard(card) {
  return SPOTLIGHT_CARDS.has(card);
}

let active = false;

export class HighStakes {

  /** Is the spotlight currently on? */
  static get active() {
    return active;
  }

  /** Toggle the spotlight (GM only). */
  static toggle() {
    return this.set(!active);
  }

  /**
   * Turn the spotlight on or off for the whole table.
   * @param {boolean} on
   * @returns {Promise<void>}
   */
  static async set(on) {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.HighStakes.NotGM"));
      return;
    }
    on = !!on;
    await game.settings.set(SYS, "highStakesActive", on);
    game.socket.emit(`system.${SYS}`, { type: "highStakes", active: on, senderId: game.user.id });
    this.apply(on, { sound: true });
  }

  /**
   * Apply the spotlight state on this client.
   * @param {boolean} on
   * @param {object} [options]
   * @param {boolean} [options.sound]  Play the configured cue when turning on.
   */
  static apply(on, { sound = false } = {}) {
    active = !!on;
    document.body.classList.toggle("clash-high-stakes", active);

    const existing = document.getElementById("clash-high-stakes-overlay");
    if (active && !existing) this.#createOverlay();
    else if (!active) existing?.remove();

    if (active && sound) this.#playCue();
  }

  /** Build the vignette and broadcast wordmark overlay. */
  static #createOverlay() {
    const overlay = document.createElement("div");
    overlay.id = "clash-high-stakes-overlay";
    overlay.className = "clash-high-stakes-overlay";
    overlay.setAttribute("aria-hidden", "true");

    const mark = document.createElement("div");
    mark.className = "clash-high-stakes-mark";
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-skull";
    const label = document.createElement("span");
    label.textContent = game.i18n.localize("CLASH.HighStakes.Banner");
    mark.append(icon, label);

    overlay.append(mark);
    document.body.append(overlay);
  }

  /** Play the optional sound cue locally (every client runs this on the broadcast). */
  static #playCue() {
    const src = game.settings.get(SYS, "highStakesSound");
    if (!src) return;
    try {
      const played = foundry.audio.AudioHelper.play({ src, volume: 0.8, loop: false, channel: "interface" }, false);
      played?.catch?.(() => {});
    } catch (err) {
      console.warn("CLASH | High-Stakes sound cue failed to play", err);
    }
  }
}

/**
 * Register the High-Stakes Spotlight settings and hooks.
 */
export function registerHighStakesHooks() {
  game.settings.register(SYS, "highStakesActive", {
    scope: "world",
    config: false,
    type: Boolean,
    default: false
  });
  game.settings.register(SYS, "highStakesSound", {
    name: "CLASH.HighStakes.SoundName",
    hint: "CLASH.HighStakes.SoundHint",
    scope: "world",
    config: true,
    type: String,
    filePicker: "audio",
    default: ""
  });

  // Seed the live state before the scene controls render their toggle.
  active = !!game.settings.get(SYS, "highStakesActive");

  Hooks.once("ready", () => {
    HighStakes.apply(game.settings.get(SYS, "highStakesActive"));
  });

  // The live signal. The world setting covers reloads and late joiners.
  game.socket.on(`system.${SYS}`, data => {
    if (data?.type !== "highStakes" || data.senderId === game.user.id) return;
    if (typeof data.active !== "boolean") return;
    // Sockets carry no authenticated sender, so at least require a GM id.
    if (!game.users.get(data.senderId)?.isGM) return;
    HighStakes.apply(data.active, { sound: true });
  });

  // While the spotlight is on, combat/roll CLASH cards are forced public.
  // Plain whispers, other systems' messages, and private/admin CLASH cards
  // (`secret`, `training`, `skill-request`) are left alone.
  Hooks.on("preCreateChatMessage", message => {
    if (!HighStakes.active) return;
    const flags = message.flags?.[SYS];
    if (!shouldSpotlightCard(flags?.card)) return;

    const changes = { whisper: [], blind: false, flags: foundry.utils.deepClone(message.flags) };
    changes.flags[SYS].highStakes = true;
    message.updateSource(changes);
  });
}
