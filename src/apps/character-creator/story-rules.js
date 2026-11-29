import { advantageCost, isStackable, storyReward } from './rules.js';

export const STORY_REWARD_TYPES = ['trait', 'skill', 'advantage', 'sorcery', 'other'];

/** A saved choice can be shadowed in the deduplicated catalog by a later world item. */
export async function storyCatalog(story, catalog) {
  if (story.rewardType !== 'advantage' || !story.rewardTarget
    || catalog.advantage.some((a) => a.uuid === story.rewardTarget)) return catalog;
  const item = await fromUuid(story.rewardTarget);
  if (!item || item.type !== 'advantage') return catalog;
  return { ...catalog, advantage: [...catalog.advantage, item] };
}

export function storyRewardContext(story, traits, skills, catalog, nation, owned = []) {
  const cfg = CONFIG.SVNSEA2E;
  const localize = (key) => game.i18n.localize(key);
  const type = story.rewardType;
  const ranks = type === 'trait' ? traits : skills;
  let choices = [];
  if (type === 'trait' || type === 'skill') {
    const labels = type === 'trait' ? cfg.traits : cfg.skills;
    choices = Object.keys(labels)
      .filter((key) => Number.isInteger(ranks[key]) && ranks[key] < 5)
      .map((key) => ({ value: key, label: `${localize(labels[key])} (${ranks[key]} → ${ranks[key] + 1})` }));
  } else if (type === 'advantage') {
    choices = catalog.advantage.filter((a) => !a.system.innate && !isStackable(a.name)
      && !owned.some((name) => name.trim().toLowerCase() === a.name.trim().toLowerCase()))
      .map((a) => ({ value: a.uuid, label: `${a.name} (${advantageCost(a, nation)})` }));
  }
  const result = storyReward(story, traits, skills, catalog, nation, owned);
  return {
    rewardTypes: STORY_REWARD_TYPES.map((value) => ({
      value, label: localize(`SVNSEA2E.PersonalStory.Type.${value}`), selected: value === type,
    })),
    rewardChoices: choices.map((choice) => ({ ...choice, selected: choice.value === story.rewardTarget })),
    showRewardTarget: ['trait', 'skill', 'advantage'].includes(type),
    manualActs: type === 'other',
    requiredActs: result?.acts,
    rewardLabel: choices.find((choice) => choice.value === story.rewardTarget)?.label
      ?? (['sorcery', 'other'].includes(type) ? localize(`SVNSEA2E.PersonalStory.Type.${type}`) : ''),
  };
}
