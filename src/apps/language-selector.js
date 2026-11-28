import ChecklistSelector from './checklist-selector.js';

/** Pick the languages saved in `system.languages`. */
export default class LanguageSelector extends ChecklistSelector {
  static DEFAULT_OPTIONS = { id: 'language-selector' };

  static PARTS = {
    form: { template: 'systems/svnsea2e/templates/apps/language-selector.hbs' },
  };

  static FIELD = 'languages';

}
