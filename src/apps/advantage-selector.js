import ChecklistSelector from './checklist-selector.js';

/** Pick the advantages saved in `system.advantages`. */
export default class AdvantageSelector extends ChecklistSelector {
  static DEFAULT_OPTIONS = { id: 'advantage-selector' };

  static FIELD = 'advantages';

  static STORE_LABEL = true;
}
