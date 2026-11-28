import { SVNSEA2E } from '../../config.js';
import { ItemSheetSS2e } from './base.js';

/**
 * Extend the basic ItemSheet with some very simple modifications
 * @extends {ItemSheet}
 */
export class ItemSheetSS2eShipAdventure extends ItemSheetSS2e {
  static PARTS = { sheet: { template: 'systems/svnsea2e/templates/items/shipadventure.hbs' } };

  static INITIAL_TAB = 'description';
}
