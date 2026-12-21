import { ClashActorBase } from "./actor-base.mjs";

const fields = foundry.data.fields;

/**
 * Data model for player characters.
 */
export class CharacterData extends ClashActorBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      shine: new fields.SchemaField({
        used: new fields.BooleanField({ initial: false })
      }),
      creationComplete: new fields.BooleanField({ initial: false })
    };
  }
}
