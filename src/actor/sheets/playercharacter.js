import ActorSheetSS2e from './base.js';
import { getItems, skillsToSheetData } from '../../helpers.js';

/**
 * Extend the basic ActorSheet with some very simple modifications
 * @ext'../../dice.js't}
 */
export class ActorSheetSS2ePlayerCharacter extends ActorSheetSS2e {
  /** @override */
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ['svnsea2e', 'sheet', 'actor', 'pc'],
      template: 'systems/svnsea2e/templates/actors/playercharacter.hbs',
      tabs: [
        {
          navSelector: '.sheet-tabs',
          contentSelector: '.sheet-body',
          initial: 'traits',
        },
      ],
    });
  }

  /** @override */
  activateListeners(html) {
    super.activateListeners(html);
    if (!this.options.editable) return;

    html
      .find('.resource-step')
      .on('click', this._onResourceStep.bind(this));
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
