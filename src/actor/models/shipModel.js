import { template_schema_base, template_schema_details, template_schema_features } from "./shared";

import { shipDerived, shipTrack } from "../rules";

const {
  ArrayField,
  BooleanField,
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
  sunk: new BooleanField({ initial: false }),
}

// Ship Backgrounds are hand-made or from the compendium: only the name identifies them
const FAMOUS_BATTLE_NAMES = ["battaglia famosa", "famous battle"];

/** The origin field is free text: Castille by its key or its label in the current language. */
function isCastillian(origin) {
  const value = origin?.trim().toLowerCase();
  if (!value) return false;
  return value === "castille" || value === game.i18n?.localize("SVNSEA2E.NationCastille").toLowerCase();
}

export class ShipModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return shipSchema;
  }

  /** wounds/dwounds are the ship's Hits and Critical Hits; their size depends on Origin and Backgrounds. */
  prepareDerivedData() {
    const famousBattle = !!this.parent?.items?.some(
      (i) => i.type === "shipbackground" && FAMOUS_BATTLE_NAMES.includes(i.name?.trim().toLowerCase()),
    );
    const track = shipTrack({ castille: isCastillian(this.origin), famousBattle });
    this.wounds.max = track.hitsMax;
    this.wounds.value = Math.min(this.wounds.value, track.hitsMax);
    this.dwounds.max = track.criticalsMax;
    this.dwounds.value = Math.min(this.dwounds.value, track.criticalsMax);
    this.hitsPerCritical = track.hitsPerCritical;
    Object.assign(this, shipDerived(this.dwounds.value, this.dwounds.max, this.crews));
  }
}
