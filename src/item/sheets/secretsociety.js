import { ItemSheetSS2e } from './base.js';

/**
 * Extend the base ItemSheetSS2e with some very simple modifications
 * @extends {ItemSheetSS2e}
 */
export class ItemSheetSS2eSecretSociety extends ItemSheetSS2e {
  static DEFAULT_OPTIONS = { position: { width: 800, height: 700 } };

  static PARTS = { sheet: { template: 'systems/svnsea2e/templates/items/secretsociety.hbs' } };

  static INITIAL_TAB = 'description';
}
