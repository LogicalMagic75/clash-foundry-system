import { CLASH } from "../config.mjs";

const fields = foundry.data.fields;

/**
 * Data model for Equipment items.
 */
export class EquipmentData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      rarity: new fields.StringField({
        required: true,
        initial: "common",
        choices: Object.keys(CLASH.rarities)
      }),
      effectType: new fields.StringField({
        required: true,
        initial: "bonus",
        choices: Object.keys(CLASH.effectTypes)
      }),
      equipped: new fields.BooleanField({ initial: false }),
      usage: new fields.SchemaField({
        type: new fields.StringField({
          required: true,
          initial: "passive",
          choices: Object.keys(CLASH.usageTypes)
        }),
        value: new fields.NumberField({ required: true, integer: true, min: 0, initial: 1 }),
        max: new fields.NumberField({ required: true, integer: true, min: 0, initial: 1 })
      }),
      description: new fields.HTMLField()
    };
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
    this.hasUses = this.usage.type !== "passive";
    this.depleted = this.hasUses && this.usage.value <= 0;
  }
}
