import { template_schema_base, template_schema_details, template_schema_features } from "./shared";

import { shipDerived } from "../rules";

const {
  ArrayField,
  SchemaField,
  NumberField,
  StringField,
  HTMLField
} = foundry.data.fields;

const shipSchema = {
  ...template_schema_base(),

  background: new StringField(),
  class: new StringField(),
  cargo: new HTMLField(),
  origin: new StringField(),
  crewstatus: new StringField(),
  wealth: new NumberField({ required: true, integer: true, min: 0, initial: 0 }),
  // Crew strength (10, +5 for Eisen ships), split into Crews that act like Brute Squads
  crewMax: new NumberField({ required: true, integer: true, min: 0, initial: 10 }),
  crews: new ArrayField(new SchemaField({
    name: new StringField(),
    strength: new NumberField({ required: true, integer: true, min: 0, initial: 5 }),
  }), { initial: [{ name: "", strength: 10 }] }),
}

export class ShipModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return shipSchema;
  }

  /** wounds/dwounds are the ship's Hits and Critical Hits. */
  prepareDerivedData() {
    Object.assign(this, shipDerived(this.dwounds.value, this.dwounds.max, this.crews));
  }
}