import { template_schema_base } from "./shared";

const {
  HTMLField, NumberField, StringField,
} = foundry.data.fields;

const secretSocietySchema = {
  ...template_schema_base(),
  concern: new HTMLField(),
  earnfavor: new HTMLField(),
  // HTMLField: the server strips scripts from what a player types in the rich text editor
  callupon: new HTMLField(),
  favor: new NumberField({ required: true, integer: true, min: 0, initial: 0 }),
};

export class SecretSocietyModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
  return secretSocietySchema;
  }

  /** favor used to be an HTML/text field: keep the first number found, else 0. */
  static migrateData(source) {
    if (typeof source.favor === "string") {
      const n = parseInt(source.favor.replace(/<[^>]*>/g, ""), 10);
      source.favor = Number.isNaN(n) || n < 0 ? 0 : n;
    }
    return super.migrateData(source);
  }
}
