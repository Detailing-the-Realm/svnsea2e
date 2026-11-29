import ActorSheetSS2e, { editable } from './base.js';
import { getItems, skillsToSheetData } from '../../helpers.js';
import CharacterCreatorApp, { isBlankHero } from '../../apps/character-creator/creator-app.js';
import { suggestBuild } from '../../apps/character-creator/suggest-dialog.js';
import { personalStories, isActiveStory } from '../story.js';
import { buildCatalog } from '../../apps/character-creator/catalog.js';
import { storyReward } from '../../apps/character-creator/rules.js';
import { storyCatalog } from '../../apps/character-creator/story-rules.js';

/**
 * Extend the base ActorSheetSS2e with some very simple modifications
 * @ext'../../dice.js't}
 */
export class ActorSheetSS2ePlayerCharacter extends ActorSheetSS2e {
  static DEFAULT_OPTIONS = {
    classes: ['pc'],
    actions: {
      openCreator() {
        new CharacterCreatorApp({ actor: this.document }).render({ force: true });
      },
      resourceStep: editable('_onResourceStep'),
      'suggest-build': editable('_onSuggestBuild'),
      storyCreate: editable('_onStoryCreate'),
      storyTick: editable('_onStoryTick'),
      storyComplete: editable('_onStoryComplete'),
      storyAbandon: editable('_onStoryAbandon'),
      storyActivate: editable('_onStoryActivate'),
      storyDelete: editable('_onStoryDelete'),
    },
  };

  /** Offer the guided creation while the hero is still empty. */
  _getHeaderControls() {
    const controls = super._getHeaderControls();
    controls.push({
      icon: 'fa-solid fa-feather',
      label: 'SVNSEA2E.Creator.Title',
      action: 'openCreator',
      visible: () => isBlankHero(this.document),
    });
    return controls;
  }

  static PARTS = { sheet: { template: 'systems/svnsea2e/templates/actors/playercharacter.hbs' } };

  static INITIAL_TAB = 'traits';

  async _onSuggestBuild() {
    await suggestBuild(this.actor);
  }

  async _onStoryCreate(event, button) {
    button.disabled = true;
    try {
      const { active, limit } = personalStories(this.actor.items.contents);
      if (active.length >= limit) {
        ui.notifications.warn('SVNSEA2E.PersonalStory.Limit', { localize: true });
        return;
      }
      const [story] = await this.actor.createEmbeddedDocuments('Item', [{
        name: game.i18n.localize('SVNSEA2E.Newstory'),
        type: 'story',
        img: 'systems/svnsea2e/icons/story.jpg',
        system: { status: 'inprogress', rewardType: 'other', acts: 1 },
      }]);
      story?.sheet.render({ force: true });
    } finally {
      button.disabled = false;
    }
  }

  async _onStoryTick(event, button) {
    const item = this.actor.items.get(button.closest('[data-item-id]').dataset.itemId);
    if (!item || !isActiveStory(item)) return;
    const tick = Number(button.dataset.tick);
    if (!Number.isInteger(tick) || tick < 1 || tick > item.system.acts) return;
    button.disabled = true;
    try {
      await item.update({ 'system.actsDone': tick === item.system.actsDone ? tick - 1 : tick });
    } finally {
      button.disabled = false;
    }
  }

  async _onStoryAbandon(event, button) {
    const item = this.actor.items.get(button.closest('[data-item-id]').dataset.itemId);
    if (!item || !isActiveStory(item)) return;
    await item.update({ 'system.status': 'abandoned' });
  }

  async _onStoryActivate(event, button) {
    const item = this.actor.items.get(button.closest('[data-item-id]').dataset.itemId);
    if (!item || item.type !== 'story' || !['future', 'abandoned', 'none', 'complete'].includes(item.system.status)) return;
    button.disabled = true;
    try {
      if (item.system.status === 'complete') {
        const ok = await foundry.applications.api.DialogV2.confirm({
          window: { title: 'SVNSEA2E.PersonalStory.Reopen' },
          content: `<p>${game.i18n.localize('SVNSEA2E.PersonalStory.ReopenConfirm')}</p>`,
        });
        if (!ok || item.system.status !== 'complete') return;
      }
      const { active, limit } = personalStories(this.actor.items.contents);
      if (active.length >= limit) {
        ui.notifications.warn('SVNSEA2E.PersonalStory.Limit', { localize: true });
        return;
      }
      const changes = { 'system.status': 'inprogress' };
      if (item.system.status === 'complete') {
        changes['system.completedAt'] = '';
        changes['system.rewardRedeemed'] = false;
      }
      await item.update(changes);
    } finally {
      button.disabled = false;
    }
  }

  async _onStoryDelete(event, button) {
    const item = this.actor.items.get(button.closest('[data-item-id]').dataset.itemId);
    if (!item || item.type !== 'story' || item.system.status !== 'complete') return;
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: 'SVNSEA2E.PersonalStory.DeleteHistory' },
      content: `<p>${game.i18n.localize('SVNSEA2E.PersonalStory.DeleteHistoryConfirm')}</p>`,
    });
    if (ok && item.system.status === 'complete') await item.delete();
  }

  async _onDropItem(event, item) {
    if (this.actor.isOwner && this.actor.uuid !== item.parent?.uuid && isActiveStory(item)) {
      const { active, limit } = personalStories(this.actor.items.contents);
      if (active.length >= limit) {
        ui.notifications.warn('SVNSEA2E.PersonalStory.Limit', { localize: true });
        return null;
      }
    }
    return super._onDropItem(event, item);
  }

  async _onStoryComplete(event, button) {
    const item = this.actor.items.get(button.closest('[data-item-id]').dataset.itemId);
    if (!item || !isActiveStory(item) || item.system.acts < 1 || item.system.actsDone !== item.system.acts) return;
    button.disabled = true;
    try {
      if (item.system.rewardType) {
        const catalog = await storyCatalog(item.system, await buildCatalog());
        const ranks = (group) => Object.fromEntries(
          Object.entries(this.actor.system[group]).map(([key, value]) => [key, value.value]),
        );
        const reward = storyReward(item.system, ranks('traits'), ranks('skills'), catalog, this.actor.system.nation,
          this.actor.items.filter((owned) => owned.type === 'advantage').map((owned) => owned.name));
        if (!reward || reward.acts !== item.system.acts) {
          ui.notifications.warn('SVNSEA2E.PersonalStory.InvalidReward', { localize: true });
          return;
        }
      }
      await item.update({
        'system.status': 'complete', 'system.completedAt': new Date().toISOString(), 'system.rewardRedeemed': true,
      });
      ui.notifications.info('SVNSEA2E.PersonalStory.RedeemedNotice', { localize: true });
    } finally {
      button.disabled = false;
    }
  }

  async _onResourceStep(event, button) {
    // Disabled while the update is in flight, so fast double clicks can't read a stale value.
    button.disabled = true;
    const { resource, step } = button.dataset;
    const currentValue = Number(foundry.utils.getProperty(this.actor, resource)) || 0;
    const nextValue = Math.max(0, currentValue + Number(step));
    try {
      await this.actor.update({ [resource]: nextValue });
    } finally {
      button.disabled = false; // a no-op update (e.g. 0 - 1) does not re-render
    }
  }

  /**
   * Organize and classify Items for Character sheets.
   *
   * @param {Object} actorData The actor to prepare.
   *
   * @return {undefined}
   */
  _prepareCharacterItems(data, sheetData) {
    // const actorData = actor.system;
    // console.log('actorData', actorData);
    // console.log('actor', actor);
    // Assign and return
    sheetData.skills = skillsToSheetData(data.document.system, CONFIG);
    sheetData.advantages = getItems(data, 'advantage');
    sheetData.backgrounds = getItems(data, 'background');
    sheetData.sorcery = getItems(data, 'sorcery');
    sheetData.secretsocieties = getItems(data, 'secretsociety');
    sheetData.stories = getItems(data, 'story');
    const { active, history, limit } = personalStories(data.items);
    sheetData.personalStoryLimit = limit;
    sheetData.canCreateStory = this.isEditable && active.length < limit;
    sheetData.activeStories = active.map((item, index) => ({
      item,
      index: index + 1,
      ticks: Array.from({ length: item.system.acts }, (_, i) => ({
        number: i + 1, checked: i < item.system.actsDone,
      })),
      canComplete: item.system.acts > 0 && item.system.actsDone === item.system.acts,
    }));
    sheetData.emptyStorySlots = Array.from({ length: Math.max(0, limit - active.length) }, (_, i) => ({
      index: active.length + i + 1,
    }));
    sheetData.storyHistory = history;
    sheetData.otherStories = sheetData.stories.filter(
      (item) => !isActiveStory(item) && item.system.status !== 'complete',
    );
    sheetData.duelstyles = getItems(data, 'duelstyle');
    sheetData.artifacts = getItems(data, 'artifact');
    sheetData.virtues = getItems(data, 'virtue');
    sheetData.hubriss = getItems(data, 'hubris');
  }
}
