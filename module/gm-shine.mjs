/**
 * GM Shine tracker (Core Rules p. 4): the GM gets one Shine per session,
 * just like each player. Stored in a world setting so reloads and late
 * joiners stay in sync; reset automatically by End of Session or manually
 * from the Token controls / End of Session window.
 */
import { SYS } from "./constants.mjs";

const SETTING_KEY = "gmShineUsed";

export class GmShine {

  /** Whether the GM has already used their Shine this session. */
  static get used() {
    try {
      return !!game.settings?.get(SYS, SETTING_KEY);
    } catch {
      return false;
    }
  }

  /**
   * Declare GM Shine: marks it used for the session and posts the card.
   * @returns {Promise<boolean>}
   */
  static async use() {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.Shine.GMNotGM"));
      return false;
    }
    if (this.used) {
      ui.notifications.warn(game.i18n.localize("CLASH.Shine.GMAlreadyUsed"));
      return false;
    }
    await game.settings.set(SYS, SETTING_KEY, true);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ alias: game.i18n.localize("CLASH.GM") }),
      content: `<div class="clash-card clash-shine"><h3><i class="fa-solid fa-star"></i> ${game.i18n.localize("CLASH.Shine.GMTitle")}</h3><p>${game.i18n.localize("CLASH.Chat.GMShineBody")}</p></div>`,
      flags: { [SYS]: { card: "shine", gm: true } }
    });
    return true;
  }

  /**
   * Reset GM Shine for a new session.
   * @returns {Promise<boolean>}
   */
  static async reset() {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.Shine.GMNotGM"));
      return false;
    }
    if (this.used) await game.settings.set(SYS, SETTING_KEY, false);
    return true;
  }

  /**
   * Interactive toggle for the GM: confirm declaring GM Shine when available,
   * or confirm resetting it when already spent.
   * @returns {Promise<boolean>}
   */
  static async prompt() {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.Shine.GMNotGM"));
      return false;
    }
    if (!this.used) {
      const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: { title: game.i18n.localize("CLASH.Shine.GMTitle") },
        content: `<p>${game.i18n.localize("CLASH.Shine.GMConfirm")}</p>`,
        rejectClose: false
      });
      return confirmed ? this.use() : false;
    }
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CLASH.Shine.GMReset") },
      content: `<p>${game.i18n.localize("CLASH.Shine.GMResetConfirm")}</p>`,
      rejectClose: false
    });
    return confirmed ? this.reset() : false;
  }
}

/** Register the world setting that persists GM Shine across reloads. */
export function registerGmShineHooks() {
  game.settings.register(SYS, SETTING_KEY, {
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
    onChange: () => ui.controls?.render({ reset: true })
  });
}
