import { CLASH } from "../config.mjs";

/**
 * The CLASH Actor document.
 */
export class ClashActor extends Actor {

  /** Total injury penalty as a positive number. */
  get injuryPenalty() {
    return this.system.injuryPenalty ?? 0;
  }

  /** Whether the actor has reached the death threshold. */
  get isDead() {
    return this.system.dead === true;
  }

  /** All skill items, sorted by name. */
  get skills() {
    return this.items.filter(i => i.type === "skill").sort((a, b) => a.name.localeCompare(b.name));
  }

  /** The attribute die string for an attribute key. */
  attributeDie(attribute) {
    return this.system.attributes?.[attribute] ?? "d4";
  }

  /**
   * The best initiative skill (type "initiative"), if any.
   * @returns {Item|null}
   */
  get initiativeSkill() {
    const candidates = this.items.filter(i => i.type === "skill" && i.system.type === "initiative");
    if (!candidates.length) return null;
    return candidates.sort((a, b) => b.system.level - a.system.level)[0];
  }

  /* -------------------------------------------- */
  /*  Burn Charges                                */
  /* -------------------------------------------- */

  /**
   * Spend burn charges. Returns false (with a warning) if not enough remain.
   * @param {number} amount
   * @returns {Promise<boolean>}
   */
  async spendBurn(amount) {
    if (amount <= 0) return true;
    const current = this.system.burn.value;
    if (current < amount) {
      ui.notifications.warn(game.i18n.format("CLASH.Warn.NotEnoughBurn", { name: this.name, needed: amount, current }));
      return false;
    }
    await this.update({ "system.burn.value": current - amount });
    return true;
  }

  /* -------------------------------------------- */
  /*  Injuries                                    */
  /* -------------------------------------------- */

  /**
   * Add a new injury. Taking a new injury removes stabilization from all existing injuries.
   * @param {number} level - Severity level 1-6.
   * @param {object} [options]
   * @param {string} [options.description]
   * @returns {Promise<void>}
   */
  async addInjury(level, { description = "" } = {}) {
    level = Math.clamp(level, 1, 6);
    const injuries = this.system.injuries.map(i => ({ ...i, stabilized: false }));
    injuries.push({
      id: foundry.utils.randomID(),
      level,
      description,
      stabilized: false
    });
    await this.update({ "system.injuries": injuries });

    const total = injuries.reduce((sum, i) => sum + i.level, 0);
    if (total >= CLASH.deathThreshold) {
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: this }),
        content: `<div class="clash-card clash-death"><h3>${game.i18n.format("CLASH.Chat.DeathTitle", { name: this.name })}</h3><p>${game.i18n.format("CLASH.Chat.DeathBody", { total })}</p></div>`
      });
    }
  }

  /**
   * Update a single injury by its row id.
   * @param {string} id
   * @param {object} changes
   */
  async updateInjury(id, changes) {
    const injuries = this.system.injuries.map(i => i.id === id ? { ...i, ...changes } : { ...i });
    await this.update({ "system.injuries": injuries });
  }

  /**
   * Remove an injury by its row id.
   * @param {string} id
   */
  async removeInjury(id) {
    const injuries = this.system.injuries.filter(i => i.id !== id).map(i => ({ ...i }));
    await this.update({ "system.injuries": injuries });
  }

  /**
   * Stabilize all injuries (successful Treatment).
   */
  async stabilizeAll() {
    const injuries = this.system.injuries.map(i => ({ ...i, stabilized: true }));
    await this.update({ "system.injuries": injuries });
  }

  /**
   * Restoration Burn: instantly heal injury levels at 2 charges per level.
   * @param {string} injuryId
   * @param {number} levels - Levels of injury to remove.
   * @returns {Promise<boolean>}
   */
  async restoreInjury(injuryId, levels) {
    const injury = this.system.injuries.find(i => i.id === injuryId);
    if (!injury) return false;
    levels = Math.clamp(levels, 1, injury.level);
    const cost = levels * 2;
    if (!await this.spendBurn(cost)) return false;

    const remaining = injury.level - levels;
    let injuries;
    if (remaining <= 0) injuries = this.system.injuries.filter(i => i.id !== injuryId).map(i => ({ ...i }));
    else injuries = this.system.injuries.map(i => i.id === injuryId ? { ...i, level: remaining, stabilized: true } : { ...i });
    await this.update({ "system.injuries": injuries });

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this }),
      content: `<div class="clash-card clash-rest"><h3>${game.i18n.localize("CLASH.Burn.restoration")}</h3><p>${game.i18n.format("CLASH.Chat.Restoration", { name: this.name, levels, cost })}</p></div>`
    });
    return true;
  }

  /* -------------------------------------------- */
  /*  Resting                                     */
  /* -------------------------------------------- */

  /**
   * Take a Break (~1 hour): recover all Burn Charges and refresh per-rest items.
   */
  async takeBreak() {
    await this.update({ "system.burn.value": this.system.burn.max });
    await this.#refreshItems();
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this }),
      content: `<div class="clash-card clash-rest"><h3>${game.i18n.localize("CLASH.Rest.Break")}</h3><p>${game.i18n.format("CLASH.Chat.BreakBody", { name: this.name })}</p></div>`
    });
  }

  /**
   * Take a Core Rest: recover Burn Charges, refresh items, and progress injuries.
   * Stabilized injuries improve one level; unstabilized injuries worsen one level.
   */
  async coreRest() {
    const results = [];
    const injuries = [];
    for (const injury of this.system.injuries) {
      const label = injury.description || game.i18n.localize(CLASH.injuries[injury.level].label);
      if (injury.stabilized) {
        const newLevel = injury.level - 1;
        if (newLevel <= 0) {
          results.push(game.i18n.format("CLASH.Chat.InjuryHealed", { label }));
          continue;
        }
        injuries.push({ ...injury, level: newLevel });
        results.push(game.i18n.format("CLASH.Chat.InjuryImproved", { label, level: newLevel }));
      } else {
        const newLevel = Math.min(6, injury.level + 1);
        injuries.push({ ...injury, level: newLevel });
        results.push(game.i18n.format("CLASH.Chat.InjuryWorsened", { label, level: newLevel }));
      }
    }

    await this.update({
      "system.burn.value": this.system.burn.max,
      "system.injuries": injuries
    });
    await this.#refreshItems();

    const total = injuries.reduce((sum, i) => sum + i.level, 0);
    let content = `<div class="clash-card clash-rest"><h3>${game.i18n.localize("CLASH.Rest.CoreRest")}</h3>`;
    content += `<p>${game.i18n.format("CLASH.Chat.CoreRestBody", { name: this.name })}</p>`;
    if (results.length) content += `<ul>${results.map(r => `<li>${r}</li>`).join("")}</ul>`;
    if (total >= CLASH.deathThreshold) {
      content += `<p class="clash-death-warning">${game.i18n.format("CLASH.Chat.DeathBody", { total })}</p>`;
    }
    content += `</div>`;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content });
  }

  /** Restore uses of all refresh-type equipment. */
  async #refreshItems() {
    const updates = this.items
      .filter(i => i.type === "equipment" && i.system.usage.type === "refresh" && i.system.usage.value < i.system.usage.max)
      .map(i => ({ _id: i.id, "system.usage.value": i.system.usage.max }));
    if (updates.length) await this.updateEmbeddedDocuments("Item", updates);
  }

  /* -------------------------------------------- */
  /*  Shine                                       */
  /* -------------------------------------------- */

  /**
   * Declare Shine: automatic success, once per session.
   */
  async useShine() {
    if (this.type !== "character") return;
    if (this.system.shine.used) {
      ui.notifications.warn(game.i18n.format("CLASH.Warn.ShineUsed", { name: this.name }));
      return;
    }
    await this.update({ "system.shine.used": true });
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this }),
      content: `<div class="clash-card clash-shine"><h3><i class="fa-solid fa-star"></i> ${game.i18n.localize("CLASH.Shine.Title")}</h3><p>${game.i18n.format("CLASH.Chat.ShineBody", { name: this.name })}</p></div>`
    });
  }

  /* -------------------------------------------- */
  /*  Lifecycle                                   */
  /* -------------------------------------------- */

  /** @override */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;

    const prototypeToken = { actorLink: this.type === "character" };
    if (this.type === "character") {
      prototypeToken.sight = { enabled: true };
      prototypeToken.disposition = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
    }
    this.updateSource({ prototypeToken });
  }
}
