import { SYS } from "../constants.mjs";
import { chooseBreakthrough, sessionResetUpdates, sessionShineResetUpdates } from "../advancement.mjs";
import { GmShine } from "../gm-shine.mjs";
import { Training } from "./training.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** The single open harness, if any. */
let instance = null;

/**
 * The GM's End of Session harness. It gives the GM an overview of every player
 * character's session marks, keeps at most one rolled Breakthrough per
 * character, records it as trainable, and clears the session's marks.
 * Players attempt their own Breakthroughs from their character sheets.
 */
export class EndOfSession extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "clash-end-of-session",
    classes: ["clash", "end-of-session"],
    window: {
      title: "CLASH.EndOfSession.Title",
      icon: "fa-solid fa-flag-checkered",
      resizable: true
    },
    position: { width: 820, height: "auto" },
    actions: {
      keep: EndOfSession.#onKeep,
      toggleSuccess: EndOfSession.#onToggleSuccess,
      clearTrainable: EndOfSession.#onClearTrainable,
      offerTraining: EndOfSession.#onOfferTraining,
      toggleGmShine: EndOfSession.#onToggleGmShine,
      finalize: EndOfSession.#onFinalize
    }
  };

  static PARTS = {
    body: { template: `systems/${SYS}/templates/apps/end-of-session.hbs` }
  };

  /** @type {Map<string, string>} Actor id -> skill id the GM chose to keep. */
  kept = new Map();

  /** @type {number|null} Hook ids for live advancement and Shine updates. */
  #itemHook = null;
  #actorHook = null;
  #settingHook = null;

  /**
   * Open (or focus) the harness.
   * @returns {Promise<EndOfSession|null>}
   */
  static open() {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.EndOfSession.NotGM"));
      return null;
    }
    instance ??= new EndOfSession();
    return instance.render({ force: true });
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** Re-render when a player's sheet changes an advancement or Shine flag. @override */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.#itemHook ??= Hooks.on("updateItem", (item, changed) => {
      if (item.parent?.type !== "character" || item.type !== "skill") return;
      const system = changed.system ?? {};
      const relevant = "success" in system || "breakthrough" in system || "trainable" in system;
      if (relevant) this.render();
    });
    this.#actorHook ??= Hooks.on("updateActor", (actor, changed) => {
      if (actor.type !== "character") return;
      if ("shine" in (changed.system ?? {})) this.render();
    });
    this.#settingHook ??= Hooks.on("updateSetting", setting => {
      if (setting.key === `${SYS}.gmShineUsed`) this.render();
    });
  }

  /** @override */
  _onClose(options) {
    if (this.#itemHook !== null) Hooks.off("updateItem", this.#itemHook);
    if (this.#actorHook !== null) Hooks.off("updateActor", this.#actorHook);
    if (this.#settingHook !== null) Hooks.off("updateSetting", this.#settingHook);
    this.#itemHook = null;
    this.#actorHook = null;
    this.#settingHook = null;
    super._onClose(options);
  }

  /* -------------------------------------------- */
  /*  Context                                     */
  /* -------------------------------------------- */

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const characters = this.#characters().map(actor => {
      const skills = actor.items
        .filter(item => item.type === "skill")
        .sort((a, b) => a.name.localeCompare(b.name));
      const achieved = skills.filter(skill => skill.system.breakthrough);
      const keepId = chooseBreakthrough(
        skills.map(skill => ({ id: skill.id, breakthrough: skill.system.breakthrough })),
        this.kept.get(actor.id)
      );
      return {
        id: actor.id,
        name: actor.name,
        img: actor.img,
        shineUsed: Boolean(actor.system.shine?.used),
        skills: skills.map(skill => ({
          id: skill.id,
          name: skill.name,
          pool: `${skill.system.level}${actor.attributeDie(skill.system.attribute)}`,
          success: skill.system.success,
          breakthrough: skill.system.breakthrough,
          trainable: skill.system.trainable,
          kept: skill.id === keepId
        })),
        trainable: skills
          .filter(skill => skill.system.trainable)
          .map(skill => ({ id: skill.id, name: skill.name })),
        needsChoice: achieved.length > 1 && !keepId,
        multiple: achieved.length > 1
      };
    });
    return { ...context, characters, gmShineUsed: GmShine.used };
  }

  /** Every player character, in name order. */
  #characters() {
    return game.actors
      .filter(actor => actor.type === "character")
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Resolve the actor and skill a row action belongs to. */
  #row(target) {
    const actor = game.actors.get(target.closest("[data-actor-id]")?.dataset.actorId ?? "");
    const skill = actor?.items.get(target.dataset.itemId);
    return { actor, skill };
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  static async #onToggleSuccess(event, target) {
    const { actor, skill } = this.#row(target);
    if (!actor || !skill) return;
    await skill.markSuccess(!skill.system.success);
    await this.render();
  }

  static async #onKeep(event, target) {
    const { actor, skill } = this.#row(target);
    if (!actor || !skill?.system.breakthrough) return;
    if (this.kept.get(actor.id) === skill.id) this.kept.delete(actor.id);
    else this.kept.set(actor.id, skill.id);
    await this.render();
  }

  static async #onClearTrainable(event, target) {
    const { actor, skill } = this.#row(target);
    if (!actor || !skill?.system.trainable) return;
    await skill.update({ "system.trainable": false });
    await this.render();
  }

  static async #onOfferTraining(event, target) {
    const { actor, skill } = this.#row(target);
    if (!actor || !skill) return;
    await Training.offer(actor, skill);
  }

  static async #onToggleGmShine() {
    await GmShine.prompt();
    await this.render();
  }

  static async #onFinalize() {
    const characters = this.#characters();
    const plans = [];
    for (const actor of characters) {
      const skills = actor.items.filter(item => item.type === "skill");
      const keepId = chooseBreakthrough(
        skills.map(skill => ({ id: skill.id, breakthrough: skill.system.breakthrough })),
        this.kept.get(actor.id)
      );
      const achieved = skills.filter(skill => skill.system.breakthrough);
      if (achieved.length > 1 && !keepId) {
        ui.notifications.warn(game.i18n.format("CLASH.EndOfSession.ChooseOne", { name: actor.name }));
        return;
      }
      const updates = sessionResetUpdates(
        skills.map(skill => ({
          id: skill.id,
          success: skill.system.success,
          breakthrough: skill.system.breakthrough
        })),
        keepId
      );
      if (updates.length) plans.push({ actor, updates });
    }

    for (const { actor, updates } of plans) {
      await actor.updateEmbeddedDocuments("Item", updates);
    }

    const shineUpdates = sessionShineResetUpdates(
      characters.map(actor => ({ id: actor.id, shineUsed: Boolean(actor.system.shine?.used) }))
    );
    if (shineUpdates.length) await Actor.updateDocuments(shineUpdates);
    if (GmShine.used) await GmShine.reset();

    this.kept.clear();
    ui.notifications.info(game.i18n.localize("CLASH.EndOfSession.ResetDone"));
    await this.render();
  }
}
