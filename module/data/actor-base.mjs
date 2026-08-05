import { CLASH } from "../config.mjs";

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
      injuries: new fields.ArrayField(new fields.SchemaField({
        id: new fields.StringField({ required: true }),
        level: new fields.NumberField({ required: true, integer: true, min: 1, max: 6, initial: 1 }),
        description: new fields.StringField({ required: false, initial: "" }),
        stabilized: new fields.BooleanField({ initial: false })
      })),
      concept: new fields.StringField({ required: false, initial: "" }),
      biography: new fields.HTMLField(),
      notes: new fields.HTMLField()
    };
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();

    // Cumulative injury penalty (positive number, subtracted from rolls).
    this.injuryPenalty = this.injuries.reduce((sum, i) => sum + (i.level ?? 0), 0);
    this.dead = this.injuryPenalty >= CLASH.deathThreshold;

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

  /** The highest unstabilized injury, or null. */
  get worstUnstabilizedInjury() {
    return this.injuries
      .filter(i => !i.stabilized)
      .sort((a, b) => b.level - a.level)[0] ?? null;
  }
}
