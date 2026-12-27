import { SYS } from "../constants.mjs";
import { CLASH, injuryLabelKeyForLevel } from "../config.mjs";
import { hasRestorationPower } from "../burns.mjs";
import { escapeHTML } from "../utils.mjs";
import {
  gatedAttributePaths,
  inCreationMode,
  isAuthorizedChange,
  requestAttributeUpdate
} from "../permissions.mjs";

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
   * Increase injury level by a severity amount. New damage always unstabilizes.
   * @param {number} level - Severity to add (1-6).
   * @param {object} [_options] - Reserved (description no longer tracked per wound).
   * @returns {Promise<void>}
   */
  async addInjury(level, _options = {}) {
    level = Math.clamp(Number(level) || 0, 1, 6);
    const total = (this.system.injury.level ?? 0) + level;
    await this.update({
      "system.injury.level": total,
      "system.injury.stabilized": false
    });

    if (total >= CLASH.deathThreshold) {
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: this }),
        content: `<div class="clash-card clash-death"><h3>${game.i18n.format("CLASH.Chat.DeathTitle", { name: escapeHTML(this.name) })}</h3><p>${game.i18n.format("CLASH.Chat.DeathBody", { total })}</p></div>`,
        flags: { [SYS]: { card: "death", actorUuid: this.uuid } }
      });
    }
  }

  /**
   * Clear all injury (level 0).
   */
  async clearInjury() {
    await this.update({
      "system.injury.level": 0,
      "system.injury.stabilized": true
    });
  }

  /**
   * Stabilize the character's injury (successful Treatment).
   */
  async stabilize() {
    if ((this.system.injury.level ?? 0) <= 0) return;
    await this.update({ "system.injury.stabilized": true });
  }

  /**
   * Restoration Burn: instantly heal injury levels at 2 charges per level.
   * Requires an Empower or Power skill on the caster paying the Burn Charges
   * (Core Rules pp. 5, 15).
   * @param {number} levels - Levels of injury to remove.
   * @param {object} [options]
   * @param {Actor} [options.healer=this] - Empowered actor paying the Burn Charges.
   * @returns {Promise<boolean>}
   */
  async restoreInjury(levels, { healer = this } = {}) {
    const current = this.system.injury.level ?? 0;
    if (current <= 0) return false;
    if (!healer || !hasRestorationPower(healer)) {
      ui.notifications.warn(game.i18n.format("CLASH.Warn.RestorationNeedsPower", { name: healer?.name ?? this.name }));
      return false;
    }
    levels = Math.clamp(Math.trunc(Number(levels) || 0), 1, current);
    const cost = levels * 2;
    if (!await healer.spendBurn(cost)) return false;

    const remaining = current - levels;
    await this.update({
      "system.injury.level": remaining,
      "system.injury.stabilized": true
    });

    const body = healer === this
      ? game.i18n.format("CLASH.Chat.Restoration", { name: escapeHTML(this.name), levels, cost })
      : game.i18n.format("CLASH.Chat.RestorationOther", {
          healer: escapeHTML(healer.name),
          target: escapeHTML(this.name),
          levels,
          cost
        });

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: healer }),
      content: `<div class="clash-card clash-rest"><h3>${game.i18n.localize("CLASH.Burn.restoration")}</h3><p>${body}</p></div>`,
      flags: { [SYS]: { card: "restoration", actorUuid: this.uuid, healerUuid: healer.uuid } }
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
      content: `<div class="clash-card clash-rest"><h3>${game.i18n.localize("CLASH.Rest.Break")}</h3><p>${game.i18n.format("CLASH.Chat.BreakBody", { name: escapeHTML(this.name) })}</p></div>`,
      flags: { [SYS]: { card: "rest", kind: "break", actorUuid: this.uuid } }
    });
  }

  /**
   * Take a Core Rest: recover Burn Charges, refresh items, and progress injury level.
   * Stabilized injury improves one level; unstabilized injury worsens one level.
   */
  async coreRest() {
    const results = [];
    let level = this.system.injury.level ?? 0;
    let stabilized = this.system.injury.stabilized !== false;

    if (level > 0) {
      const label = game.i18n.localize(injuryLabelKeyForLevel(level) ?? "CLASH.Injury.Injury");
      if (stabilized) {
        level -= 1;
        if (level <= 0) {
          level = 0;
          stabilized = true;
          results.push(game.i18n.format("CLASH.Chat.InjuryHealed", { label }));
        } else {
          results.push(game.i18n.format("CLASH.Chat.InjuryImproved", { label, level }));
        }
      } else {
        level = Math.min(6, level + 1);
        results.push(game.i18n.format("CLASH.Chat.InjuryWorsened", { label, level }));
      }
    }

    await this.update({
      "system.burn.value": this.system.burn.max,
      "system.injury.level": level,
      "system.injury.stabilized": stabilized
    });
    await this.#refreshItems();

    let content = `<div class="clash-card clash-rest"><h3>${game.i18n.localize("CLASH.Rest.CoreRest")}</h3>`;
    content += `<p>${game.i18n.format("CLASH.Chat.CoreRestBody", { name: escapeHTML(this.name) })}</p>`;
    if (results.length) content += `<ul>${results.map(r => `<li>${r}</li>`).join("")}</ul>`;
    if (level >= CLASH.deathThreshold) {
      content += `<p class="clash-death-warning">${game.i18n.format("CLASH.Chat.DeathBody", { total: level })}</p>`;
    }
    content += `</div>`;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this }),
      content,
      flags: { [SYS]: { card: "rest", kind: "core", actorUuid: this.uuid } }
    });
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
      content: `<div class="clash-card clash-shine"><h3><i class="fa-solid fa-star"></i> ${game.i18n.localize("CLASH.Shine.Title")}</h3><p>${game.i18n.format("CLASH.Chat.ShineBody", { name: escapeHTML(this.name) })}</p></div>`,
      flags: { [SYS]: { card: "shine", actorUuid: this.uuid } }
    });
  }

  /* -------------------------------------------- */
  /*  Lifecycle                                   */
  /* -------------------------------------------- */

  /** @override */
  async _preUpdate(changed, options, user) {
    const allowed = await super._preUpdate(changed, options, user);
    if (allowed === false) return false;
    if (isAuthorizedChange({ isGM: game.user.isGM, creationMode: inCreationMode(this), options })) return;
    if (!gatedAttributePaths(changed).length) return;
    await requestAttributeUpdate(this, changed);
    ui.notifications.info(game.i18n.localize("CLASH.Permission.Sent"));
    return false;
  }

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
