const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * GM Toolbox: shows initiative and hero/danger points of the actors dropped on it.
 */
export class Toolbox extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'svnsea-toolbox',
    classes: ['toolbox'],
    window: {
      title: 'SVNSEA2E.Toolbox',
      minimizable: true,
      resizable: true,
    },
    position: { top: 20, width: 300, height: 'auto' },
  };

  static PARTS = {
    content: { template: 'systems/svnsea2e/templates/toolbox/toolbox.hbs' },
  };

  /** UUIDs of the dropped actors, and the actors resolved from them. */
  object = { items: [], showActors: [] };

  constructor(options = {}) {
    super(options);
    this.position.left = window.innerWidth - 650;
  }

  /**
   * Refresh data (called on updateActor)
   */
  async refresh() {
    if (!game.user.isGM) return;
    this.object.showActors = this.object.items
      .map((uuid) => fromUuidSync(uuid))
      .filter((actor) => actor);
    this.render();
  }

  /** @override */
  render(options, _options) {
    if (!game.user.isGM) return this;
    return super.render(options, _options);
  }

  /** @override */
  async _prepareContext() {
    return { object: this.object };
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    new foundry.applications.ux.DragDrop.implementation({
      dropSelector: '.items',
      callbacks: { drop: this._onDrop.bind(this) },
    }).bind(this.element);
  }

  async _onDrop(event) {
    if (!game.user.isGM) return;
    const data =
      foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data?.type !== 'Actor' || !data.uuid) return;
    if (!this.object.items.includes(data.uuid)) this.object.items.push(data.uuid);
    this.refresh();
  }
}
