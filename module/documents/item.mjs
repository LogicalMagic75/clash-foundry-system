import { CLASH } from "../config.mjs";
import {
  gatedSkillPaths,
  inCreationMode,
  isAuthorizedChange,
  requestSkillCreate,
  requestSkillDelete,
  requestSkillUpdate
} from "../permissions.mjs";

/**
 * The CLASH Item document (skills and equipment).
 */
export class ClashItem extends Item {

  /** @override */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;

    if (this.type === "skill" && this.parent instanceof Actor
      && !isAuthorizedChange({ isGM: game.user.isGM, creationMode: inCreationMode(this.parent), options })) {
      await requestSkillCreate(this, data);
      ui.notifications.info(game.i18n.localize("CLASH.Permission.Sent"));
      return false;
    }

    // Default artwork per type.
    if (!data.img || data.img === Item.implementation.DEFAULT_ICON) {
      const img = this.type === "skill" ? "icons/svg/dice-target.svg" : "icons/svg/item-bag.svg";
      this.updateSource({ img });
    }

    // Warn when a new skill exceeds the actor's slots for its attribute (soft limit).
    if (this.type === "skill" && this.parent) {
      const attr = this.system.attribute;
      const slots = this.parent.system.slots?.[attr];
      if (slots && slots.used >= slots.max) {
        ui.notifications.warn(game.i18n.format("CLASH.Warn.SlotsExceeded", {
          attribute: game.i18n.localize(CLASH.attributes[attr]),
          max: slots.max
        }));
      }
    }
  }

  /** @override */
  async _preUpdate(changed, options, user) {
    const allowed = await super._preUpdate(changed, options, user);
    if (allowed === false) return false;
    if (this.type !== "skill" || !(this.parent instanceof Actor)) return;
    if (isAuthorizedChange({ isGM: game.user.isGM, creationMode: inCreationMode(this.parent), options })) return;
    if (!gatedSkillPaths(changed).length) return;
    await requestSkillUpdate(this, changed);
    ui.notifications.info(game.i18n.localize("CLASH.Permission.Sent"));
    return false;
  }

  /** @override */
  async _preDelete(options, user) {
    const allowed = await super._preDelete(options, user);
    if (allowed === false) return false;
    if (this.type !== "skill" || !(this.parent instanceof Actor)) return;
    if (isAuthorizedChange({ isGM: game.user.isGM, creationMode: inCreationMode(this.parent), options })) return;
    await requestSkillDelete(this);
    ui.notifications.info(game.i18n.localize("CLASH.Permission.Sent"));
    return false;
  }

  /**
   * Toggle the equipped state of an equipment item, enforcing the 3-item active limit.
   * @returns {Promise<void>}
   */
  async toggleEquipped() {
    if (this.type !== "equipment" || !this.parent) return;
    const equipping = !this.system.equipped;
    if (equipping) {
      const equippedCount = this.parent.items.filter(i => i.type === "equipment" && i.system.equipped).length;
      if (equippedCount >= CLASH.maxEquipped) {
        ui.notifications.warn(game.i18n.format("CLASH.Warn.MaxEquipped", { max: CLASH.maxEquipped }));
        return;
      }
    }
    await this.update({ "system.equipped": equipping });
  }

  /**
   * Consume one use of an equipment item and post it to chat.
   * @returns {Promise<void>}
   */
  async use() {
    if (this.type !== "equipment") return;
    const usage = this.system.usage;
    if (usage.type !== "passive") {
      if (usage.value <= 0) {
        ui.notifications.warn(game.i18n.format("CLASH.Warn.NoUses", { name: this.name }));
        return;
      }
      await this.update({ "system.usage.value": usage.value - 1 });
    }

    const rarity = game.i18n.localize(CLASH.rarities[this.system.rarity]);
    const effect = game.i18n.localize(CLASH.effectTypes[this.system.effectType]);
    const remaining = usage.type === "passive"
      ? ""
      : `<p class="clash-uses">${game.i18n.format("CLASH.Chat.UsesRemaining", { value: Math.max(0, usage.value - 1), max: usage.max })}</p>`;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.parent }),
      content: `<div class="clash-card clash-item-card">
        <header class="clash-card-header"><img src="${this.img}" alt=""/><h3>${this.name}</h3></header>
        <p class="clash-item-tags"><span class="tag rarity-${this.system.rarity}">${rarity}</span><span class="tag">${effect}</span></p>
        <div class="clash-item-description">${this.system.description ?? ""}</div>
        ${remaining}
      </div>`
    });
  }

  /**
   * Set the binary session-success mark on a skill.
   * @param {boolean} [marked=true]
   * @returns {Promise<void>}
   */
  async markSuccess(marked = true) {
    if (this.type !== "skill") return;
    await this.update({ "system.success": marked !== false });
  }
}
