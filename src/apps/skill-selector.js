import ChecklistSelector from './checklist-selector.js';

/** Pick the skills saved in `system.skills`. */
export default class SkillSelector extends ChecklistSelector {
  static DEFAULT_OPTIONS = { id: 'skill-selector' };

  static PARTS = {
    form: { template: 'systems/svnsea2e/templates/apps/skill-selector.hbs' },
  };

  static FIELD = 'skills';

}
