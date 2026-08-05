import { CLASH } from "../config.mjs";

/**
 * The CLASH Item document (skills and equipment).
 */
export class ClashItem extends Item {

  /** @override */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;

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
   * Mark an advancement success on a skill.
   * @param {number} [delta=1]
   */
  async markSuccess(delta = 1) {
    if (this.type !== "skill") return;
    const value = Math.max(0, (this.system.successes ?? 0) + delta);
    await this.update({ "system.successes": value });
  }
}
