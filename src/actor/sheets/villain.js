import ActorSheetSS2e from './base.js';
import { getItems } from '../../helpers.js';
/**
 * Extend the base ActorSheetSS2e with some very simple modifications
 * @ext'../../dice.js't}
 */
export class ActorSheetSS2eVillain extends ActorSheetSS2e {
  static DEFAULT_OPTIONS = { classes: ['villain'] };

  static PARTS = { sheet: { template: 'systems/svnsea2e/templates/actors/villain.hbs' } };

  static INITIAL_TAB = 'traits';

  /**
   * Organize and classify Items for Character sheets.
   *
   * @param {Object} actorData The actor to prepare.
   *
   * @return {undefined}
   */
  _prepareVillainItems(data, sheetData) {
    // Assign and return
    sheetData.villainy = data.document.system.villainy;
    sheetData.advantages = getItems(data, 'advantage');
    sheetData.artifacts = getItems(data, 'artifact');
    sheetData.sorcery = getItems(data, 'sorcery');
    sheetData.schemes = getItems(data, 'scheme');
    sheetData.virtues = getItems(data, 'virtue');
    sheetData.hubriss = getItems(data, 'hubris');
    sheetData.monsterqualities = getItems(data, 'monsterquality');
  }
}
