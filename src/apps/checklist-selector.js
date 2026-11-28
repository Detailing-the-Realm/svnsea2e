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

  /** The system field holding the selected values. */
  static FIELD;

  /** Store the choice label (true) or its key (false). */
  static STORE_LABEL = false;

  constructor(document, { title, choices }) {
    super({ window: { title } });
    this.document = document;
    this.choices = choices;
  }

  /** @override */
  async _prepareContext() {
    const current = this.document.system[this.constructor.FIELD] ?? [];
    const choices = {};
    for (const [key, label] of Object.entries(this.choices)) {
      const value = this.constructor.STORE_LABEL ? label : key;
      choices[key] = { label, chosen: current.includes(value) };
    }
    return { choices };
  }

  static async #onSubmit(event, form) {
    const chosen = [
      ...form.querySelectorAll('input[type="checkbox"]:checked'),
    ].map((input) => input.name);
    await this.document.update({ [`system.${this.constructor.FIELD}`]: chosen });
  }
}
