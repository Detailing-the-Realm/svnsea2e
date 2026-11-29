import { template_schema_base, template_schema_details, template_schema_features } from "./shared";
import { woundEffects } from "../rules";

// A function so each model binds its own field instances.
export const heroSchema = () => ({
  ...template_schema_base(),
  ...template_schema_details(),
  ...template_schema_features(),
});

export class HeroModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return heroSchema();
  }

  prepareBaseData() {
    this.hardToKill = false; // set by an Active Effect (Duro da Uccidere)
  }

  prepareDerivedData() {
    Object.assign(this, woundEffects(this.dwounds.value, { hardToKill: this.hardToKill }));
  }
}
