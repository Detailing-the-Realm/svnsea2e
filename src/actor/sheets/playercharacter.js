import ActorSheetSS2e from './base.js';
import { getItems, skillsToSheetData } from '../../helpers.js';
import CharacterCreatorApp, { isBlankHero } from '../../apps/character-creator/creator-app.js';

/**
 * Extend the basic ActorSheet with some very simple modifications
 * @ext'../../dice.js't}
 */
export class ActorSheetSS2ePlayerCharacter extends ActorSheetSS2e {
  static DEFAULT_OPTIONS = {
    classes: ['pc'],
    actions: {
      openCreator() {
        new CharacterCreatorApp({ actor: this.document }).render({ force: true });
      },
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

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if (!this.isEditable) return;
    this._on('.resource-step', this._onResourceStep.bind(this));
  }

  async _onResourceStep(event) {
    event.preventDefault();
    // Disabled while the update is in flight, so fast double clicks can't read a stale value.
    const button = event.currentTarget;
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
    sheetData.duelstyles = getItems(data, 'duelstyle');
    sheetData.artifacts = getItems(data, 'artifact');
    sheetData.virtues = getItems(data, 'virtue');
    sheetData.hubriss = getItems(data, 'hubris');
  }
}
