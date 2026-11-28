import ActorSheetSS2e from './base.js';
/**
 * Extend the basic ActorSheet with some very simple modifications
 * @ext'../../dice.js't}
 */
export class ActorSheetSS2eBrute extends ActorSheetSS2e {
  static DEFAULT_OPTIONS = { classes: ['brute'] };

  static PARTS = { sheet: { template: 'systems/svnsea2e/templates/actors/brute.hbs' } };
}
