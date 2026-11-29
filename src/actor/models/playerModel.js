import { HeroModel, heroSchema } from "./heroModel";

const {
  NumberField,
  StringField
} = foundry.data.fields;

/** A player's Hero: the Hero rules plus the resources only players track. */
export class PlayerModel extends HeroModel {
  static defineSchema() {
    return {
      ...heroSchema(),
      wealth: new NumberField({ required: true, integer: true, min: 0, initial: 0 }),
      heropts: new NumberField({ required: true, integer: true, min: 0, initial: 0 }),
      vile: new NumberField({ required: true, integer: true, min: 0, initial: 0 }),
      corruptionpts: new NumberField({ required: true, integer: true, min: 0, initial: 0 }),
      redemption: new StringField(),
    };
  }
}
