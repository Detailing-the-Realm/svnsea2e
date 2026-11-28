import ChecklistSelector from './checklist-selector.js';

/** Pick the advantages saved in `system.advantages`. */
export default class AdvantageSelector extends ChecklistSelector {
  static DEFAULT_OPTIONS = { id: 'advantage-selector' };

  static PARTS = {
    form: { template: 'systems/svnsea2e/templates/apps/advantage-selector.hbs' },
  };

  static FIELD = 'advantages';

  static STORE_LABEL = true;
}
