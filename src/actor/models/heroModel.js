import { template_schema_base, template_schema_details, template_schema_features } from "./shared";
import { dramaticFromWounds, woundEffects } from "../rules";

const { NumberField } = foundry.data.fields;

// A function so each model binds its own field instances.
export const heroSchema = () => ({
  ...template_schema_base(),
  ...template_schema_details(),
  ...template_schema_features(),
  woundTrackVersion: new NumberField({ required: true, integer: true, min: 0, initial: 0 }),
});

export class HeroModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return heroSchema();
  }

  prepareBaseData() {
    this.hardToKill = false; // set by an Active Effect (Duro da Uccidere)
  }

  prepareDerivedData() {
    this.woundTrackSize = this.wounds.max;
    this.wounds.max -= dramaticFromWounds(this.woundTrackSize, this.woundTrackSize, this.dwounds.max);
    Object.assign(this, woundEffects(this.dwounds.value, { hardToKill: this.hardToKill }));
  }
}
