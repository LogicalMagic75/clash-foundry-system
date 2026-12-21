import { SYS } from "../constants.mjs";
import { CLASH } from "../config.mjs";
import { selectOptions } from "../utils.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;


/**
 * Shared item sheet behavior.
 */
class ClashItemSheetBase extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["clash", "item-sheet"],
    position: { width: 480, height: "auto" },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      editImage: ClashItemSheetBase.#onEditImage
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;
    return {
      ...context,
      item: this.item,
      system: this.item.system,
      config: CLASH,
      editable: this.isEditable,
      systemFields: this.item.system.schema.fields,
      enrichedDescription: await TextEditorImpl.enrichHTML(this.item.system.description, {
        relativeTo: this.item,
        secrets: this.item.isOwner
      })
    };
  }

  static #onEditImage(event, target) {
    const attr = target.dataset.edit ?? "img";
    const current = foundry.utils.getProperty(this.document, attr);
    const fp = new foundry.applications.apps.FilePicker.implementation({
      type: "image",
      current,
      callback: path => this.document.update({ [attr]: path })
    });
    return fp.browse();
  }

}

/**
 * Skill item sheet.
 */
export class ClashSkillSheet extends ClashItemSheetBase {
  static PARTS = {
    body: { template: `systems/${SYS}/templates/item/skill-sheet.hbs` }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.item.system;
    return {
      ...context,
      attributeOptions: selectOptions(CLASH.attributes, system.attribute),
      typeOptions: selectOptions(CLASH.skillTypes, system.type),
      rangeOptions: selectOptions(CLASH.skillRanges, system.range),
      sourceOptions: selectOptions(CLASH.skillSources, system.source),
      levelOptions: CLASH.skillLevels.map(l => ({ value: l, selected: l === system.level })),
      pool: this.item.actor ? `${system.level}${this.item.actor.attributeDie(system.attribute)}` : `${system.level}dX`
    };
  }
}

/**
 * Equipment item sheet.
 */
export class ClashEquipmentSheet extends ClashItemSheetBase {
  static PARTS = {
    body: { template: `systems/${SYS}/templates/item/equipment-sheet.hbs` }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.item.system;
    return {
      ...context,
      rarityOptions: selectOptions(CLASH.rarities, system.rarity),
      effectTypeOptions: selectOptions(CLASH.effectTypes, system.effectType),
      usageOptions: selectOptions(CLASH.usageTypes, system.usage.type),
      hasUses: system.usage.type !== "passive"
    };
  }
}
