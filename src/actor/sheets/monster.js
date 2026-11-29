import ActorSheetSS2e from './base.js';
import { getItems } from '../../helpers.js';
/**
 * Extend the base ActorSheetSS2e with some very simple modifications
 * @ext'../../dice.js't}
 */
export class ActorSheetSS2eMonster extends ActorSheetSS2e {
  static DEFAULT_OPTIONS = { classes: ['monster'] };

  static PARTS = { sheet: { template: 'systems/svnsea2e/templates/actors/monster.hbs' } };

  static INITIAL_TAB = 'features';

  /**
   * Organize and classify Items for Character sheets.
   *
   * @param {Object} actor The actor data to prepare.
   * @param {Object} sheetData The sheet to prepare.
   *
   * @return {undefined}
   */
  _prepareMonsterItems(data, sheetData) {
    sheetData.fear = data.document.system.fear;
    sheetData.monsterqualities = getItems(data, 'monsterquality');
    sheetData.virtues = getItems(data, 'virtue');
    sheetData.hubriss = getItems(data, 'hubris');
  }
}
