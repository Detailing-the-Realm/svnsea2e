import { template_schema_base } from "./shared";

const {
  HTMLField, NumberField, StringField, BooleanField,
} = foundry.data.fields;

const storySchema = {
  ...template_schema_base(),
  reward: new HTMLField(),
  endings: new HTMLField(),
  steps: new HTMLField(),
  status: new StringField({ initial: 'current' }),
  // number of Steps the reward asks for, and how many are done
  acts: new NumberField({ required: true, integer: true, min: 0, initial: 1 }),
  actsDone: new NumberField({ required: true, integer: true, min: 0, initial: 0 }),
  rewardType: new StringField({ initial: '' }),
  rewardTarget: new StringField({ initial: '' }),
  rewardLabel: new StringField({ initial: '' }),
  completedAt: new StringField({ initial: '' }),
  rewardRedeemed: new BooleanField({ initial: false }),
};

export class StoryModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return storySchema;
  }
}