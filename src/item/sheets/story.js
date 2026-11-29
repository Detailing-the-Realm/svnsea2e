import { ItemSheetSS2e } from './base.js';
import { buildCatalog } from '../../apps/character-creator/catalog.js';
import { storyCatalog, storyRewardContext } from '../../apps/character-creator/story-rules.js';
/**
 * Extend the base ItemSheetSS2e with some very simple modifications
 * @extends {ItemSheetSS2e}
 */
export class ItemSheetSS2eStory extends ItemSheetSS2e {
  static DEFAULT_OPTIONS = {
    form: { handler: ItemSheetSS2eStory.#onChange, submitOnChange: true, closeOnSubmit: false },
  };

  static PARTS = { sheet: { template: 'systems/svnsea2e/templates/items/story.hbs' } };

  static INITIAL_TAB = 'description';

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document.parent;
    if (actor?.type !== 'playercharacter') return context;
    const story = this.document.system;
    const catalog = await storyCatalog(story, await buildCatalog());
    const ranks = (group) => Object.fromEntries(
      Object.entries(actor.system[group]).map(([key, value]) => [key, value.value]),
    );
    const reward = storyRewardContext(
      story, ranks('traits'), ranks('skills'), catalog, actor.system.nation,
      actor.items.filter((item) => item.type === 'advantage').map((item) => item.name),
    );
    const stale = story.status !== 'complete' && story.rewardType
      && (!reward.requiredActs || reward.requiredActs !== story.acts);
    if (story.rewardTarget) {
      const labels = story.rewardType === 'trait' ? CONFIG.SVNSEA2E.traits : CONFIG.SVNSEA2E.skills;
      const rankLabel = ['trait', 'skill'].includes(story.rewardType) && story.acts > 0 && labels[story.rewardTarget]
        ? `${game.i18n.localize(labels[story.rewardTarget])} (${story.acts - 1} → ${story.acts})`
        : '';
      const savedLabel = story.rewardLabel || rankLabel || story.rewardTarget;
      const selected = reward.rewardChoices.find((choice) => choice.value === story.rewardTarget);
      if (selected) selected.label = savedLabel;
      else reward.rewardChoices.push({ value: story.rewardTarget, label: savedLabel, selected: true });
    }
    return Object.assign(context, reward, {
      personalStory: true, story, requiredActs: story.acts, staleReward: stale, completedStory: story.status === 'complete',
    });
  }

  static async #onChange(event, form, formData) {
    if (!this.isEditable) return;
    const changes = formData.object;
    const actor = this.document.parent;
    if (actor?.type === 'playercharacter') {
      const incoming = foundry.utils.expandObject(changes).system ?? {};
      const story = { ...this.document.system.toObject(), ...incoming };
      const field = event.target?.name;
      if (field === 'system.rewardType') {
        story.rewardTarget = '';
        changes['system.rewardTarget'] = '';
      }
      if (story.status !== 'complete' && ['system.rewardType', 'system.rewardTarget', 'system.acts'].includes(field)) {
        const catalog = await storyCatalog(story, await buildCatalog());
        const ranks = (group) => Object.fromEntries(
          Object.entries(actor.system[group]).map(([key, value]) => [key, value.value]),
        );
        const context = storyRewardContext(story, ranks('traits'), ranks('skills'), catalog, actor.system.nation,
          actor.items.filter((item) => item.type === 'advantage').map((item) => item.name));
        if (story.rewardType && !context.requiredActs && !context.showRewardTarget) {
          ui.notifications.warn('SVNSEA2E.PersonalStory.InvalidReward', { localize: true });
          return;
        }
        if (story.rewardType) {
          changes['system.acts'] = context.requiredActs ?? 0;
          changes['system.rewardLabel'] = context.rewardLabel ?? '';
        }
      }
    }
    return this.document.update(changes);
  }
}
