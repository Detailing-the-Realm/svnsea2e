const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * A form to pick several entries from a checklist, saved as an array in `system.<FIELD>`.
 * Each checkbox's name is the value that gets stored.
 */
export default class ChecklistSelector extends HandlebarsApplicationMixin(
  ApplicationV2,
) {
  static DEFAULT_OPTIONS = {
    tag: 'form',
    classes: ['svnsea2e'],
    position: { width: 320, height: 'auto' },
    form: { handler: ChecklistSelector.#onSubmit, closeOnSubmit: true },
  };

  static PARTS = {
    form: { template: 'systems/svnsea2e/templates/apps/checklist-selector.hbs' },
  };

  /** The system field holding the selected values. */
  static FIELD;

  /** Store the choice label (true) or its key (false). */
  static STORE_LABEL = false;

  constructor(document, { title, choices }) {
    super({ window: { title } });
    this.document = document;
    this.choices = choices;
  }

  /** Each choice with the value it stores, in display order. */
  _choices() {
    return Object.entries(this.choices).map(([key, label]) => ({ label, value: this.constructor.STORE_LABEL ? label : key }));
  }

  /** @override */
  async _prepareContext() {
    const current = this.document.system[this.constructor.FIELD] ?? [];
    return { choices: this._choices().map((c) => ({ ...c, chosen: current.includes(c.value) })) };
  }

  static async #onSubmit(event, form) {
    const chosen = [
      ...form.querySelectorAll('input[type="checkbox"]:checked'),
    ].map((input) => input.name);
    // A stored value with no checkbox (a typo, a pack turned off) is kept: Save only changes what was shown
    const shown = new Set(this._choices().map((c) => c.value));
    const current = this.document.system[this.constructor.FIELD] ?? [];
    await this.document.update({
      [`system.${this.constructor.FIELD}`]: [...current.filter((v) => !shown.has(v)), ...chosen],
    });
  }
}
