import ActorSheetSS2e, { editable } from './base.js';
import { getItems } from '../../helpers.js';
import { crewAttack } from '../../wounds-chat.js';
import { shipOriginKey, shipOriginLabels } from '../rules.js';

/** Ships whose crew list is being saved: a click in that time would copy the old list and drop the new change. */
const savingCrews = new Set();

/** Saves the crew list changed by `change(crews)` in one update. A second change during the save is ignored. */
async function changeCrews(actor, change) {
  if (savingCrews.has(actor.id)) return;
  savingCrews.add(actor.id);
  try {
    return await actor.update({ 'system.crews': change(actor.system.toObject().crews) });
  } finally {
    savingCrews.delete(actor.id);
  }
}

/** Crew roles in roster order, with their label keys. */
const CREW_ROLES = [
  ['captain', 'SVNSEA2E.Captain'],
  ['firstmate', 'SVNSEA2E.FirstMate'],
  ['quartermaster', 'SVNSEA2E.QuaterMaster'],
  ['accountant', 'SVNSEA2E.Accountant'],
  ['boatswain', 'SVNSEA2E.Boatswain'],
  ['shipsmaster', 'SVNSEA2E.ShipsMaster'],
  ['captaintops', 'SVNSEA2E.CaptainTops'],
  ['surgeon', 'SVNSEA2E.Surgeon'],
  ['cook', 'SVNSEA2E.Cook'],
  ['mastergunner', 'SVNSEA2E.MasterGunner'],
  ['mastermariner', 'SVNSEA2E.MasterMariner'],
  ['midshipmen', 'SVNSEA2E.Midshipmen'],
  ['powdermonkey', 'SVNSEA2E.PowderMonkey'],
  ['ableseaman', 'SVNSEA2E.AbleSeaman'],
  ['seaman', 'SVNSEA2E.Seaman'],
];

/**
 * Extend the base ActorSheetSS2e with some very simple modifications
 * @extends {ActorSheetSS2e}
 */
export class ActorSheetSS2eShip extends ActorSheetSS2e {
  static DEFAULT_OPTIONS = {
    classes: ['ship'],
    actions: {
      crewAdd: ActorSheetSS2eShip.#onCrewAdd,
      crewDelete: ActorSheetSS2eShip.#onCrewDelete,
      crewRemove: editable('_onRemoveFromCrew'),
      crewAct: ActorSheetSS2eShip.#onCrewAct,
    },
  };

  static #onCrewAct(event, target) {
    return crewAttack(this.actor, Number(target.dataset.index));
  }

  // An Observer's change would only be refused by the server
  static #onCrewAdd() {
    if (!this.isEditable) return;
    return changeCrews(this.actor, (crews) => [...crews, { name: '', strength: 0 }]);
  }

  static #onCrewDelete(event, target) {
    if (!this.isEditable) return;
    return changeCrews(this.actor, (crews) => crews.filter((_, i) => i !== Number(target.dataset.index)));
  }

  static PARTS = { sheet: { template: 'systems/svnsea2e/templates/actors/ship.hbs' } };

  static INITIAL_TAB = 'roster';

  /**
   * Organize and classify Items for Character sheets.
   *
   * @param {Object} actorData The actor to prepare.
   *
   * @return {undefined}
   */
  _prepareShipItems(data, sheetData) {
    const actorData = data.document.system;
    sheetData.adventures = getItems(data, 'shipadventure');
    sheetData.backgrounds = getItems(data, 'shipbackground');
    sheetData.origin = actorData.origin;
    sheetData.class = actorData.class;
    sheetData.crewstatus = actorData.crewstatus;
    sheetData.cargo = actorData.cargo;
    sheetData.crews = actorData.crews;
    sheetData.crewMax = actorData.crewMax;
    sheetData.crewTotal = actorData.crewTotal;
    sheetData.damaged = actorData.damaged;
    sheetData.sunk = actorData.sunk;
    sheetData.canFire = !actorData.damaged && !actorData.sunk;
    sheetData.actorId = this.actor.id;
    const origins = CONFIG.SVNSEA2E.shipOrigins;
    sheetData.shipOrigins = Object.values(origins);
    const key = shipOriginKey(actorData.origin, shipOriginLabels(origins, (text) => game.i18n.localize(text)));
    sheetData.originHint = key ? game.i18n.localize(`SVNSEA2E.ShipOriginHint.${key}`) : '';
  }

  /**
   * Process any flags that the actor might have that would affect the sheet .
   *
   * @param {Obejct} data The data object to update with any flag data.
   * @param {Object} flags The set of flags for the Actor
   */
  _processFlags(data, flags, sheetData) {
    const crew = Object.fromEntries(
      CREW_ROLES.map(([role, label]) => [
        role,
        { label: game.i18n.localize(label), cssClass: role, actors: [], dataset: { type: 'shipsCrew', role } },
      ]),
    );
    for (const id of flags.svnsea2e?.shipsCrew?.members ?? []) {
      const crewMember = game.actors.get(id)?.getFlag('svnsea2e', 'crewMember');
      // The flag holds one ship: an actor moved to another ship is no longer listed here
      if (crewMember?.shipId === this.actor.id) crew[crewMember.role]?.actors.push(game.actors.get(id));
    }
    sheetData.crew = Object.values(crew);
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if (!this.isEditable) return;

    this._on('.roster li.item', this._onDragCrewStart.bind(this), 'dragstart');
    this._on('.roster .items-list', this._onCrewDragOver.bind(this), 'dragover');
    this._on('.roster li.item-header', this._onCrewDragEnter, 'dragenter');
    this._on('.roster li.item-header', this._onCrewDragLeave, 'dragleave');
  }

  /**
   * Handles drop events for the Crew list (called by the core drop handler).
   *
   * @param {Event} event The originating drop event
   * @param {Actor} actor The dropped Actor document
   * @override
   */
  async _onDropActor(event, actor) {
    event.target.style.background = '';
    // A drop on a crew row (not only on a role header) still finds its role; a world actor is needed
    const role = event.target.closest('[data-role]')?.dataset.role;
    if (!role || actor.pack || !game.actors.has(actor.id)) return null;

    const crew = foundry.utils.duplicate(
      this.actor.getFlag('svnsea2e', 'shipsCrew') ?? {},
    );
    crew.members ??= [];
    if (!crew.members.includes(actor.id)) crew.members.push(actor.id);

    await actor.setCrewMemberRole(this.actor.id, role);
    await this.actor.update({ 'flags.svnsea2e.shipsCrew': crew });
    return actor;
  }

  /**
   * Handles dragenter for the crews tab
   * @param {Event} event The originating dragenter event
   */
  _onCrewDragEnter(event) {
    event.target.style.background = 'rgba(0,0,0,0.3)';
  }

  /**
   * Handles dragleave for the crews tab
   * @param {Event} event The originating dragleave event
   */
  _onCrewDragLeave(event) {
    event.target.style.background = '';
  }

  /**
   * Handle dragging crew members on the sheet.
   *
   * @param {Event} event Originating dragstart event
   */
  _onDragCrewStart(event) {
    const actorId = event.currentTarget.dataset.actorId;
    const actor = game.actors.get(actorId);

    event.dataTransfer.setData('text/plain', JSON.stringify(actor.toDragData()));
  }

  /**
   * Handles ondragover for crew drag-n-drop
   *
   * @param {Event} event Orgininating ondragover event
   */
  _onCrewDragOver(event) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }

  /**
   * Remove an actor from the crew.
   *
   * @param {Event} event The originating click event
   */
  async _onRemoveFromCrew(event, target) {
    const actorId = target.closest('.item').dataset.actorId;
    const actor = game.actors.get(actorId);

    await actor.removeFromCrew();

    const shipsCrew = this.actor.getFlag('svnsea2e', 'shipsCrew');

    if (!shipsCrew) return;

    const updateData = shipsCrew.members.filter((val) => val !== actor.id);

    await this.actor.update({
      'flags.svnsea2e.shipsCrew.members': updateData,
    });
  }
}
