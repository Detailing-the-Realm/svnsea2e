import ActorSheetSS2e from './base.js';

/**
 * Extend the basic ItemSheet with some very simple modifications
 * @extends {ItemSheet}
 */
export class ActorSheetSS2eDangerPts extends ActorSheetSS2e {
  static DEFAULT_OPTIONS = { position: { width: 450, height: 250 } };

  static PARTS = { sheet: { template: 'systems/svnsea2e/templates/actors/dangerpts.hbs' } };

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if (!this.isEditable) return;
    this._on('.dpminus', this._decreaseDP.bind(this, 1));
    this._on('.dpmminus', this._decreaseDP.bind(this, 2));
    this._on('.dpplus', this._increaseDP.bind(this, 1));
    this._on('.dppplus', this._increaseDP.bind(this, 2));
  }

  _decreaseDP(value, event) {
    let dp = 0;
    if (this.actor.system.points > value) {
      dp = parseInt(this.actor.system.points) - parseInt(value);
    }

    this.actor
      .update({
        system: {
          points: dp,
        },
      });
  }

  _increaseDP(value, event) {
    const dp = parseInt(this.actor.system.points) + parseInt(value);

    this.actor
      .update({
        system: {
          points: dp,
        },
      });
  }
}
