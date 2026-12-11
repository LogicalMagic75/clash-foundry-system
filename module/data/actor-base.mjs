import { CLASH, injuryDieForLevel, injuryLabelKeyForLevel } from "../config.mjs";

const fields = foundry.data.fields;

/**
 * Shared data model for CLASH actors (characters and NPCs).
 */
export class ClashActorBase extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const attributeField = () => new fields.StringField({
      required: true,
      initial: "d4",
      choices: CLASH.dieSteps
    });

    return {
      attributes: new fields.SchemaField(
        Object.fromEntries(Object.keys(CLASH.attributes).map(a => [a, attributeField()]))
      ),
      burn: new fields.SchemaField({
        value: new fields.NumberField({ required: true, integer: true, min: 0, initial: CLASH.maxBurnCharges }),
        max: new fields.NumberField({ required: true, integer: true, min: 0, initial: CLASH.maxBurnCharges })
      }),
      injury: new fields.SchemaField({
        level: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
        stabilized: new fields.BooleanField({ initial: true })
      }),
      concept: new fields.StringField({ required: false, initial: "" }),
      biography: new fields.HTMLField(),
      notes: new fields.HTMLField()
    };
  }

  /**
   * Convert legacy per-wound `injuries[]` into a single injury level.
   * @override
   */
  static migrateData(source) {
    source = super.migrateData(source);
    if (Array.isArray(source.injuries)) {
      const level = source.injuries.reduce((sum, i) => sum + (Number(i?.level) || 0), 0);
      const stabilized = level === 0
        || (source.injuries.length > 0 && source.injuries.every(i => i.stabilized));
      source.injury = { level, stabilized };
      delete source.injuries;
    }
    return source;
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();

    const level = Math.max(0, this.injury?.level ?? 0);
    this.injuryPenalty = level;
    this.dead = level >= CLASH.deathThreshold;
    this.needsStabilization = level > 0 && !this.injury.stabilized;
    this.injuryDie = injuryDieForLevel(level);
    this.injuryLabelKey = injuryLabelKeyForLevel(level);

    // Skill slot usage per attribute.
    this.slots = {};
    for (const attr of Object.keys(CLASH.attributes)) {
      this.slots[attr] = { max: CLASH.slotsForDie[this.attributes[attr]] ?? 4, used: 0 };
    }
    for (const item of this.parent?.items ?? []) {
      if (item.type !== "skill") continue;
      const attr = item.system.attribute;
      if (this.slots[attr]) this.slots[attr].used += 1;
    }
  }
}
