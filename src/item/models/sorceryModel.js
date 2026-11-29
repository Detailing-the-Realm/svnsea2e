import { template_schema_base } from "./shared";

const {
  NumberField,
  StringField,
} = foundry.data.fields;

const sorcerySchema = {
  ...template_schema_base(),
  sorctype: new StringField(),
  sorcdur: new StringField(),
  sorccat: new StringField(),
  sorcsubcat: new StringField(),
  // Hero Points spent by the "Use" button on the actor sheet
  heroPointCost: new NumberField({ required: true, integer: true, min: 0, initial: 1 }),
};

export class SorceryModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return sorcerySchema;
  }
}