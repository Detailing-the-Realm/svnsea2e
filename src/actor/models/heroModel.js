import { template_schema_base, template_schema_details, template_schema_features } from "./shared";
import { woundEffects } from "../rules";

const heroSchema = {
  ...template_schema_base(),
  ...template_schema_details(),
  ...template_schema_features(),
}

export class HeroModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return heroSchema;
  }

  prepareDerivedData() {
    Object.assign(this, woundEffects(this.dwounds.value));
  }
}
