import { CLASH } from "../config.mjs";
import { migrateLegacySuccess } from "../advancement.mjs";

const fields = foundry.data.fields;

/**
 * Data model for Skill items.
 */
export class SkillData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      level: new fields.NumberField({ required: true, integer: true, min: 2, max: 6, initial: 2 }),
      attribute: new fields.StringField({
        required: true,
        initial: "force",
        choices: Object.keys(CLASH.attributes)
      }),
      type: new fields.StringField({
        required: true,
        initial: "other",
        choices: Object.keys(CLASH.skillTypes)
      }),
      range: new fields.StringField({
        required: true,
        initial: "adjacent",
        choices: Object.keys(CLASH.skillRanges)
      }),
      source: new fields.StringField({
        required: true,
        initial: "mundane",
        choices: Object.keys(CLASH.skillSources)
      }),
      success: new fields.BooleanField({ initial: false }),
      breakthrough: new fields.BooleanField({ initial: false }),
      trainable: new fields.BooleanField({ initial: false }),
      description: new fields.HTMLField()
    };
  }

  /**
   * Convert the legacy numeric `successes` counter into the binary
   * session-success flag. Any positive count means the skill succeeded.
   * @override
   */
  static migrateData(source) {
    source = super.migrateData(source);
    return migrateLegacySuccess(source);
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
    // Empower skills are passive gateways and are not rolled directly.
    this.isRollable = this.source !== "empower";
    const actor = this.parent?.actor;
    this.die = actor?.system?.attributes?.[this.attribute] ?? "d4";
    this.pool = `${this.level}${this.die}`;
  }
}
