import { SVNSEA2E } from '../../config.js';
import { ItemSheetSS2e } from './base.js';

/**
 * Extend the base ItemSheetSS2e with some very simple modifications
 * @extends {ItemSheetSS2e}
 */
export class ItemSheetSS2eMonsterQuality extends ItemSheetSS2e {
  static PARTS = { sheet: { template: 'systems/svnsea2e/templates/items/monsterquality.hbs' } };

  static INITIAL_TAB = 'description';
}
