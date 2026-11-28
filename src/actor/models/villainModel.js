import { template_schema_base, template_schema_details, template_schema_vtraits } from "./shared";
import { villainDerived } from "../rules";

const {
  StringField
} = foundry.data.fields;

const villainSchema = {
  ...template_schema_base(),
  ...template_schema_details(),
  ...template_schema_vtraits(),
  servants: new StringField(),
}

export class VillainModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return villainSchema;
  }

  prepareDerivedData() {
    const d = villainDerived(this.traits.strength.value, this.traits.influence.value, this.dwounds.max);
    this.villainy = d.villainy;
    this.skillEquivalent = d.skillEquivalent;
    this.wounds.max = d.woundsMax;
    this.wounds.value = Math.min(this.wounds.value, d.woundsMax);
  }
}
