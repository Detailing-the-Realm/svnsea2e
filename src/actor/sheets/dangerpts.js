import ActorSheetSS2e, { editable } from './base.js';

/**
 * Extend the base ActorSheetSS2e with some very simple modifications
 * @extends {ActorSheetSS2e}
 */
export class ActorSheetSS2eDangerPts extends ActorSheetSS2e {
  static DEFAULT_OPTIONS = {
    position: { width: 450, height: 250 },
    actions: { pointsStep: editable('_onPointsStep') },
  };

  static PARTS = { sheet: { template: 'systems/svnsea2e/templates/actors/dangerpts.hbs' } };

  _onPointsStep(event, target) {
    const points = parseInt(this.actor.system.points) + Number(target.dataset.step);
    return this.actor.update({ 'system.points': Math.max(points, 0) });
  }
}
