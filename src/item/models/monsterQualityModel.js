import { template_schema_base } from "./shared";
import { SVNSEA2E } from "../../config";

const { StringField } = foundry.data.fields;

const monsterQualitySchema = {
  ...template_schema_base(),
  // which rule this quality applies (e.g. "terrifying" derives the monster's Fear)
  key: new StringField({ required: true, initial: "none", choices: Object.keys(SVNSEA2E.monsterQualities) }),
};

export class MonsterQualityModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
  return monsterQualitySchema;
  }
}
