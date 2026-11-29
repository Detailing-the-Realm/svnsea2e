import ActorSheetSS2e from './base.js';
import { getItems } from '../../helpers.js';

/**
 * Extend the basic ItemSheet with some very simple modifications
 * @extends {ItemSheet}
 */
export class ActorSheetSS2eShip extends ActorSheetSS2e {
  static DEFAULT_OPTIONS = {
    classes: ['ship'],
    actions: {
      crewAdd: ActorSheetSS2eShip.#onCrewAdd,
      crewDelete: ActorSheetSS2eShip.#onCrewDelete,
    },
  };

  static #onCrewAdd() {
    const crews = this.actor.system.toObject().crews;
    return this.actor.update({ 'system.crews': [...crews, { name: '', strength: 0 }] });
  }

  static #onCrewDelete(event, target) {
    const crews = this.actor.system.toObject().crews;
    crews.splice(Number(target.dataset.index), 1);
    return this.actor.update({ 'system.crews': crews });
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
  }

  /**
   * Process any flags that the actor might have that would affect the sheet .
   *
   * @param {Obejct} data The data object to update with any flag data.
   * @param {Object} flags The set of flags for the Actor
   */
  _processFlags(data, flags, sheetData) {
    let svnsea2e = flags.svnsea2e;

    if (!svnsea2e) svnsea2e = {};
    if (!svnsea2e.shipsCrew) svnsea2e.shipsCrew = {};
    if (!svnsea2e.shipsCrew.members) svnsea2e.shipsCrew.members = [];

    const crew = {
      captain: {
        label: game.i18n.localize('SVNSEA2E.Captain'),
        cssClass: 'captain',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'captain',
        },
      },
      firstmate: {
        label: game.i18n.localize('SVNSEA2E.FirstMate'),
        cssClass: 'firstmate',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'firstmate',
        },
      },
      quartermaster: {
        label: game.i18n.localize('SVNSEA2E.QuaterMaster'),
        cssClass: 'quartermaster',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'quartermaster',
        },
      },
      accountant: {
        label: game.i18n.localize('SVNSEA2E.Accountant'),
        cssClass: 'accountant',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'accountant',
        },
      },
      boatswain: {
        label: game.i18n.localize('SVNSEA2E.Boatswain'),
        cssClass: 'boatswain',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'boatswain',
        },
      },
      shipsmaster: {
        label: game.i18n.localize('SVNSEA2E.ShipsMaster'),
        cssClass: 'shipsmaster',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'shipsmaster',
        },
      },
      captaintops: {
        label: game.i18n.localize('SVNSEA2E.CaptainTops'),
        cssClass: 'captaintops',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'captaintops',
        },
      },
      surgeon: {
        label: game.i18n.localize('SVNSEA2E.Surgeon'),
        cssClass: 'surgeon',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'surgeon',
        },
      },
      cook: {
        label: game.i18n.localize('SVNSEA2E.Cook'),
        cssClass: 'cook',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'cook',
        },
      },
      mastergunner: {
        label: game.i18n.localize('SVNSEA2E.MasterGunner'),
        cssClass: 'mastergunner',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'mastergunner',
        },
      },
      mastermariner: {
        label: game.i18n.localize('SVNSEA2E.MasterMariner'),
        cssClass: 'mastermariner',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'mastermariner',
        },
      },
      midshipmen: {
        label: game.i18n.localize('SVNSEA2E.Midshipmen'),
        cssClass: 'midshipmen',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'midshipmen',
        },
      },
      powdermonkey: {
        label: game.i18n.localize('SVNSEA2E.PowderMonkey'),
        cssClass: 'powdermonkey',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'powdermonkey',
        },
      },
      ableseaman: {
        label: game.i18n.localize('SVNSEA2E.AbleSeaman'),
        cssClass: 'ableseaman',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'ableseaman',
        },
      },
      seaman: {
        label: game.i18n.localize('SVNSEA2E.Seaman'),
        cssClass: 'seaman',
        actors: [],
        dataset: {
          type: 'shipsCrew',
          role: 'seaman',
        },
      },
    };

    const [
      ableseaman,
      accountant,
      boatswain,
      captain,
      captaintops,
      cook,
      firstmate,
      mastergunner,
      mastermariner,
      midshipmen,
      powdermonkey,
      quartermaster,
      seaman,
      shipsmaster,
      surgeon,
    ] = svnsea2e.shipsCrew.members.reduce(
      (arr, id) => {
        const actor = game.actors.get(id);

        if (!actor) return arr;

        const crewMember = actor.getFlag('svnsea2e', 'crewMember') || null;
        if (!crewMember) return arr;

        if (crewMember.role === 'ableseaman') arr[0].push(actor);
        else if (crewMember.role === 'accountant') arr[1].push(actor);
        else if (crewMember.role === 'boatswain') arr[2].push(actor);
        else if (crewMember.role === 'captain') arr[3].push(actor);
        else if (crewMember.role === 'captaintops') arr[4].push(actor);
        else if (crewMember.role === 'cook') arr[5].push(actor);
        else if (crewMember.role === 'firstmate') arr[6].push(actor);
        else if (crewMember.role === 'mastergunner') arr[7].push(actor);
        else if (crewMember.role === 'mastermariner') arr[8].push(actor);
        else if (crewMember.role === 'midshipmen') arr[9].push(actor);
        else if (crewMember.role === 'powdermonkey') arr[10].push(actor);
        else if (crewMember.role === 'quartermaster') arr[11].push(actor);
        else if (crewMember.role === 'seaman') arr[12].push(actor);
        else if (crewMember.role === 'shipsmaster') arr[13].push(actor);
        else if (crewMember.role === 'surgeon') arr[14].push(actor);

        return arr;
      },
      [[], [], [], [], [], [], [], [], [], [], [], [], [], [], []],
    );

    crew.ableseaman.actors = ableseaman;
    crew.accountant.actors = accountant;
    crew.boatswain.actors = boatswain;
    crew.captain.actors = captain;
    crew.captaintops.actors = captaintops;
    crew.cook.actors = cook;
    crew.firstmate.actors = firstmate;
    crew.mastergunner.actors = mastergunner;
    crew.mastermariner.actors = mastermariner;
    crew.midshipmen.actors = midshipmen;
    crew.powdermonkey.actors = powdermonkey;
    crew.quartermaster.actors = quartermaster;
    crew.seaman.actors = seaman;
    crew.shipsmaster.actors = shipsmaster;
    crew.surgeon.actors = surgeon;

    sheetData.crew = Object.values(crew);
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if (!this.isEditable) return;

    this._on('.roster .item-delete', this._onRemoveFromCrew.bind(this));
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

    const crew = foundry.utils.duplicate(
      this.actor.getFlag('svnsea2e', 'shipsCrew') ?? {},
    );
    crew.members ??= [];
    if (!crew.members.includes(actor.id)) crew.members.push(actor.id);

    const role = event.target.dataset.role;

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
   * Handles updating this crew's role on the ship.
   *
   * @param {Event} event The originating click event
   */
  async _onChangeCrewRole(event) {
    event.preventDefault();

    const actorId = event.currentTarget.parentElement.dataset.actorId;
    const actor = game.actors.get(actorId);

    await actor.setCrewMemberRole(this.actor.id);
  }

  /**
   * Remove an actor from the crew.
   *
   * @param {Event} event The originating click event
   */
  async _onRemoveFromCrew(event) {
    event.preventDefault();

    const actorId = event.currentTarget.closest('.item').dataset.actorId;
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
