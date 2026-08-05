import { ClashActorBase } from "./actor-base.mjs";
import { CLASH } from "../config.mjs";

const fields = foundry.data.fields;

/**
 * Data model for NPCs. Adds the GM-facing power level used for Build Point budgeting.
 */
export class NpcData extends ClashActorBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      powerLevel: new fields.StringField({
        required: true,
        initial: "average",
        choices: Object.keys(CLASH.powerLevels)
      })
    };
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
    const level = CLASH.powerLevels[this.powerLevel] ?? CLASH.powerLevels.average;
    this.buildPoints = level.points;
    this.willDie = level.die;
  }
}
