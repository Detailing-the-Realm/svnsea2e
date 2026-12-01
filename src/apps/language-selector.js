import ChecklistSelector from './checklist-selector.js';

/** Pick the languages saved in `system.languages`. */
export default class LanguageSelector extends ChecklistSelector {
  static DEFAULT_OPTIONS = { id: 'language-selector' };

  static FIELD = 'languages';
}
