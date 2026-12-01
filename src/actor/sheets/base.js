import LanguageSelector from '../../apps/language-selector.js';
import { updateInitiative } from '../../combat.js';
import { ActorType } from '../../enums.js';
import { cleanRichText, getAllPackAdvantages, saveFailed } from '../../helpers.js';
import { heroWoundTrack, normalHeroWounds, spendHeroPoints, stepCounter } from '../rules.js';
import { backgroundAllowedFor } from '../../apps/character-creator/rules.js';
import { roll } from '../../roll/roll.js';
import { drawArcana } from '../../card/arcana-draw.js';

const { HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Action that calls the named sheet method only on an editable sheet,
 * as the old render-time listeners did. Lookup by name keeps subclass overrides.
 */
export const editable = (method) =>
  function (event, target) {
    if (this.isEditable) return this[method](event, target);
  };

/**
 * Extend ActorSheetV2 to do all the 7th Sea things!
 * This sheet is an Abstract layer which is not used.
 * Subclasses set `static PARTS` (one `sheet` part) and `static INITIAL_TAB`.
 */
export default class ActorSheetSS2e extends HandlebarsApplicationMixin(
  foundry.applications.sheets.ActorSheetV2,
) {
  static DEFAULT_OPTIONS = {
    classes: ['svnsea2e', 'sheet', 'actor'],
    position: { width: 1050, height: 750 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      effectCreate: ActorSheetSS2e.#onEffectCreate,
      effectEdit: ActorSheetSS2e.#onEffectEdit,
      effectToggle: ActorSheetSS2e.#onEffectToggle,
      effectDelete: ActorSheetSS2e.#onEffectDelete,
      itemStep: ActorSheetSS2e.#onItemStep,
      sorceryUse: ActorSheetSS2e.#onSorceryUse,
      languageSelector: editable('_onLanguageSelector'),
      initiativeStep: editable('_onInitiativeStep'),
      itemCreate: editable('_onItemCreate'),
      itemEdit: editable('_onItemEdit'),
      itemDelete: editable('_onItemDelete'),
      // Reading a description changes nothing, so observers can open it too
      itemSummary: function (event, target) {
        return this._onItemSummary(event, target);
      },
      drawArcana: editable('_onDrawArcana'),
      heroRoll: editable('_onHeroRoll'),
      villainRoll: editable('_onVillainRoll'),
      fillCircle: editable('_processCircle'),
      wound: editable('_processWounds'),
      clearNormalWounds: editable('_clearNormalWounds'),
      bruteWound: editable('_processBruteWounds'),
    },
  };

  /** Owned effects and those transferred by items, as the sheet's Effects tab lists them. */
  _prepareEffects() {
    return [...this.actor.allApplicableEffects()].map((effect) => ({
      id: effect.id,
      parentId: effect.parent.id,
      name: effect.name,
      img: effect.img,
      disabled: effect.disabled,
      source: effect.parent === this.actor ? null : effect.parent.name,
    }));
  }

  /** The ActiveEffect a clicked row stands for (on the actor or on one of its items). */
  _effectFromRow(target) {
    const { effectId, parentId } = target.closest('[data-effect-id]').dataset;
    const parent = parentId === this.actor.id ? this.actor : this.actor.items.get(parentId);
    return parent?.effects.get(effectId);
  }

  static async #onEffectCreate() {
    const [effect] = await this.actor.createEmbeddedDocuments('ActiveEffect', [
      { name: game.i18n.localize('SVNSEA2E.NewEffect'), img: 'icons/svg/aura.svg' },
    ]);
    effect?.sheet.render({ force: true });
  }

  static #onEffectEdit(event, target) {
    this._effectFromRow(target)?.sheet.render({ force: true });
  }

  static #onEffectToggle(event, target) {
    const effect = this._effectFromRow(target);
    return effect?.update({ disabled: !effect.disabled });
  }

  static #onEffectDelete(event, target) {
    return this._effectFromRow(target)?.deleteDialog();
  }

  /** ± on an item row counter: Secret Society Favor or story Steps done. */
  static #onItemStep(event, target) {
    const item = this.actor.items.get(target.closest('[data-item-id]').dataset.itemId);
    if (!item) return;
    const step = Number(target.dataset.step);
    if (item.type === 'story') {
      const actsDone = stepCounter(item.system.actsDone, step, item.system.acts);
      const update = { 'system.actsDone': actsDone };
      if (this.actor.type !== 'playercharacter' && actsDone === item.system.acts && actsDone > 0)
        update['system.status'] = 'complete';
      return item.update(update);
    }
    return item.update({ 'system.favor': stepCounter(item.system.favor, step) });
  }

  /** "Use" on a sorcery row: pay its Hero Point cost and announce it in chat. */
  static async #onSorceryUse(event, target) {
    const item = this.actor.items.get(target.closest('[data-item-id]').dataset.itemId);
    if (!item) return;
    const left = spendHeroPoints(this.actor.system.heropts ?? 0, item.system.heroPointCost);
    if (left === null) {
      ui.notifications.warn('SVNSEA2E.NotEnoughHeroPoints', { localize: true });
      return;
    }
    await this.actor.update({ 'system.heropts': left });
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      flavor: item.name,
      content: `<p>${game.i18n.format('SVNSEA2E.SorceryUsed', {
        name: Handlebars.escapeExpression(this.actor.name),
        item: Handlebars.escapeExpression(item.name),
        cost: item.system.heroPointCost,
      })}</p>`,
    });
  }

  /** First tab shown; null for sheets without tabs. */
  static INITIAL_TAB = null;

  /** Window title is the document name, as before (the core adds an unlocalized type label). */
  get title() {
    return this.document.name;
  }

  /* -------------------------------------------- */

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const actorData = actor.system;
    const isHeroWoundTrack = [ActorType.PLAYER, ActorType.HERO].includes(actor.type);
    const woundSlots = isHeroWoundTrack ? heroWoundTrack(actorData) : [];
    const normalSlots = woundSlots.filter((slot) => !slot.dramatic);
    const items = actor.items.contents.sort((a, b) => a.sort - b.sort);
    const data = { document: actor, items };

    const { isOwner: owner, limited } = this.document;
    const sheetData = {
      owner,
      limited,
      options: this.options,
      editable: this.isEditable,
      cssClass: owner ? 'editable' : 'locked',
      isCorrupt: actorData.corruptionpts > 0,
      isPlayerCharacter: actor.type === ActorType.PLAYER,
      isHero: actor.type === ActorType.HERO,
      isHeroWoundTrack,
      isVillain: actor.type === ActorType.VILLAIN,
      isMonster: actor.type === ActorType.MONSTER,
      isNotBrute: actor.type !== ActorType.BRUTE,
      canDrawArcana: this.isEditable && [ActorType.PLAYER, ActorType.HERO].includes(actor.type),
      hasSkills: typeof actorData.skills !== 'undefined',
      hasLanguages: typeof actorData.languages !== 'undefined',
      config: CONFIG.SVNSEA2E,

      // Core Actor data:
      name: actor.name,
      img: actor.img,
      initiative: actorData.initiative,
      age: actorData.age,
      nation: actorData.nation,
      wealth: actorData.wealth,
      heropts: actorData.heropts,
      corruptionpts: actorData.corruptionpts,
      wounds: actorData.wounds,
      dwounds: actorData.dwounds,
      woundSlots,
      normalWoundsMax: normalSlots.length,
      normalWoundsRemaining: normalSlots.filter((slot) => !slot.filled).length,
      traits: this._prepareTraits(actor),
      selectedlangs: this._prepareLanguages(actor),

      // Concept tab.
      religion: actorData.religion,
      reputation: actorData.reputation,
      concept: actorData.concept,
      arcana: actorData.arcana,

      // Inventory Tab
      equipment: actorData.equipment,

      // Fate Tab
      redemption: actorData.redemption,

      effects: this._prepareEffects(),
    };

    // Prepare items.
    if (actor.type === ActorType.PLAYER) {
      this._prepareCharacterItems(data, sheetData);
    } else if (actor.type === ActorType.HERO) {
      this._prepareHeroItems(data, sheetData);
    } else if (actor.type === ActorType.VILLAIN) {
      this._prepareVillainItems(data, sheetData);
    } else if (actor.type === ActorType.MONSTER) {
      this._prepareMonsterItems(data, sheetData);
    } else if (actor.type === ActorType.SHIP) {
      this._prepareShipItems(data, sheetData);
      this._processFlags(actorData, actor.flags, sheetData);
    } else if (actor.type === ActorType.DANGERPOINTS) {
      sheetData.points = actorData.points;
    } else if (actor.type === ActorType.BRUTE) {
      sheetData.ability = actorData.ability;
    }
    return Object.assign(context, sheetData);
  }

  /* -------------------------------------------- */

  /**
   * Returns a sheet-friendly list of traits with the localized label.
   *
   * @param actor
   * @returns {(*&{name: *, label: *})[]|*[]}
   * @private
   */
  _prepareTraits(actor) {
    return ![ActorType.SHIP, ActorType.DANGERPOINTS].includes(actor.type)
      ? Object.entries(actor.system.traits).map(([t, trait]) => ({
          ...trait,
          name: t,
          label: CONFIG.SVNSEA2E.traits[t],
        }))
      : [];
  }

  /* -------------------------------------------- */

  /**
   * Add a listener to every element matching the selector in the rendered sheet.
   * @protected
   */
  _on(selector, handler, type = 'click') {
    for (const el of this.element.querySelectorAll(selector)) {
      el.addEventListener(type, handler);
    }
  }

  /** @override */
  async _onRender(context, options) {
    // Core DragDrop binds `.draggable` elements; owned items carry data-item-id.
    if (this.isEditable) {
      for (const li of this.element.querySelectorAll('li.item[data-item-id]')) {
        li.classList.add('draggable');
      }
    }
    await super._onRender(context, options);

    // The templates keep the classic tab markup, so drive it with the core Tabs controller.
    if (this.constructor.INITIAL_TAB) {
      new foundry.applications.ux.Tabs({
        navSelector: '.sheet-tabs',
        contentSelector: '.sheet-body',
        initial: this._activeTab ?? this.constructor.INITIAL_TAB,
        callback: (event, tabs, active) => (this._activeTab = active),
      }).bind(this.element);
    }

    // Advantage filter: view state, kept across the re-renders that every change to the actor causes.
    const filter = this.element.querySelector('.advantage-filter');
    if (filter) {
      filter.value = this._advantageFilter ?? '';
      filter.addEventListener('input', () => this._applyAdvantageFilter(filter.value));
      // The form submits on change: a field without a name has nothing to submit
      filter.addEventListener('change', (event) => event.stopPropagation());
      this._applyAdvantageFilter(filter.value);
    }

    // Reopen the descriptions that were open before the re-render, without animating them again.
    for (const id of this._expanded) {
      const li = this.element.querySelector(`li.item[data-item-id="${id}"]`);
      if (li) await this._showSummary(li, false);
      else this._expanded.delete(id);
    }
  }

  /** Item ids whose description is open on this sheet. */
  _expanded = new Set();

  _applyAdvantageFilter(value) {
    this._advantageFilter = value;
    const query = value.trim().toLocaleLowerCase();
    for (const li of this.element.querySelectorAll('li.item.advantage')) {
      const name = this.actor.items.get(li.dataset.itemId)?.name.toLocaleLowerCase() ?? '';
      li.hidden = !name.includes(query);
    }
  }

  async _onDrawArcana() {
    // A double click would run two draws that both see no Arcana yet and both create them
    if (this._drawingArcana) return;
    this._drawingArcana = true;
    try {
      await drawArcana(this.actor);
    } finally {
      this._drawingArcana = false;
    }
  }

  _onInitiativeStep(event, target) {
    const initiative = Math.max((this.actor.system.initiative || 0) + Number(target.dataset.step), 0);
    updateInitiative(this.actor, initiative).catch(saveFailed);
  }

  /* -------------------------------------------- */

  /**
   * Prepare the Languages that the Actor has selected for use with the LanguageSelector application
   * @param {Object} actor       The actor
   * @private
   */
  _prepareLanguages(actor) {
    // Languages only apply to PCs, heroes, or villains.
    if (![ActorType.PLAYER, ActorType.HERO, ActorType.VILLAIN].includes(actor.type))
      return undefined;

    return actor.system.languages.reduce(
      (languages, language) => ({
        ...languages,
        [language]: CONFIG.SVNSEA2E.languages[language],
      }),
      {},
    );
  }

  /* -------------------------------------------- */

  /**
   * Process the effects of clicking on a circle
   * @param {Object} event      event sent
   * @private
   */
  async _processCircle(event, target) {
    const actor = this.document;
    const actorData = actor.system;
    const dataSet = target.dataset;

    let updateObj = {};
    let dataSetValue = parseInt(dataSet.value);

    let tval = 0;
    if (dataSetValue === 1) {
      switch (dataSet.type) {
        case 'skill':
          tval = actorData.skills[dataSet.key].value;
          break;
        case 'trait':
          if (dataSet.key === 'influence' || dataSet.key === 'strength') {
            tval = actorData.traits[dataSet.key].value;
          } else {
            dataSetValue = 2;
          }
          break;
        case 'corrupt':
          tval = actorData[dataSet.key];
          break;
        case 'fear':
          tval = actorData[dataSet.key].value;
          break;
      }

      if (tval === 1) {
        dataSetValue = 0;
      }
    }

    updateObj[dataSet.name] = dataSetValue;
    return actor.update(updateObj);
  }

  /* -------------------------------------------- */

  /**
   * When a wound heart is click properly set the values
   * @param {Object} event      event sent
   * @private
   */
  _processBruteWounds(event, target) {
    const actor = this.document;
    const actorData = actor.system;
    let updateObj = {};
    updateObj['system.wounds.value'] = target.dataset.value;
    if (actorData.wounds.value == 1 && target.dataset.value == 1)
      updateObj['system.wounds.value'] = 0;

    return actor.update(updateObj);
  }

  /* -------------------------------------------- */

  /**
   * When a wound heart is click properly set the values
   * @param {Object} event      event sent
   * @private
   */
  _processWounds(event, target) {
    const actor = this.document;
    const actorData = actor.system;
    const edata = target.dataset;
    let updateObj = {};
    let wounds = [ActorType.PLAYER, ActorType.HERO].includes(actor.type)
      ? normalHeroWounds(actorData) : actorData.wounds.value;
    let dwounds = actorData.dwounds.value;

    const eValue = +edata.value;
    const nWoundByStep = Math.ceil((actorData.woundTrackSize ?? actorData.wounds.max) / actorData.dwounds.max);

    if ([ActorType.PLAYER, ActorType.HERO].includes(actor.type)) {
      if (edata.type === 'dwounds') {
        return actor.update({ 'system.dwounds.value': eValue === dwounds ? eValue - 1 : eValue });
      }
      const normal = eValue === wounds ? eValue - 1 : eValue;
      const reached = Math.floor((normal - 1) / (nWoundByStep - 1));
      const update = { 'system.wounds.value': normal };
      if (reached > dwounds) update['system.dwounds.value'] = reached;
      return actor.update(update);
    }

    if (edata.type === 'wounds') {
      // dramatic wounds follow in SvnSea2EActor._preUpdate
      wounds = eValue;
      if (edata.value == 1 && actorData.wounds.value == 1) wounds = 0;
    } else {
      // If the event dramatic wound is larger than the current dramatic wound
      // increase the dramatic wound and the regular wounds
      if (eValue > actorData.dwounds.value) dwounds = eValue;
      else if (eValue == actorData.dwounds.value)
        dwounds = actorData.dwounds.value - 1;
      else dwounds = eValue;

      if (actorData.wounds.value > (eValue + 1) * nWoundByStep) wounds = (eValue + 1) * nWoundByStep;
    }

    updateObj['system.wounds.value'] = wounds;
    if (edata.type !== 'wounds') updateObj['system.dwounds.value'] = dwounds;

    return actor.update(updateObj);
  }

  _clearNormalWounds() {
    return this.document.update({ 'system.wounds.value': 0 });
  }

  /* -------------------------------------------- */

  /**
   * Handle spawning the languageSelector application which allows a checkbox of multiple language options
   * @param {Event} event   The click event which originated the selection
   * @private
   */
  _onLanguageSelector(event, target) {
    event.preventDefault();
    const a = target;
    const options = {
      title: game.i18n.localize('SVNSEA2E.Languages'),
      choices: CONFIG.SVNSEA2E[a.dataset.options],
    };
    new LanguageSelector(this.actor, options).render(true);
  }

  /* -------------------------------------------- */

  /**
   * Handle creating a new Owned Item for the actor using initial data defined in the HTML dataset.
   * @param {Event} event          The originating click event.
   * @returns {Promise<Item5e[]>}  The newly created item.
   * @private
   */
  _onItemCreate(event, target) {
    event.preventDefault();
    const header = target;
    // Get the type of item to create.
    const type = header.dataset.type;
    // Prepare the item object.
    const itemData = {
      name: game.i18n.localize(`SVNSEA2E.New${type}`),
      img: `systems/svnsea2e/icons/${type}.jpg`,
      type: type,
      system: { ...header.dataset },
    };
    // type is itemData.type and action is the sheet action, neither is item data.
    delete itemData.system.type;
    delete itemData.system.action;

    // Finally, create the item!
    return this.actor.createEmbeddedDocuments('Item', [itemData]);
  }

  /* -------------------------------------------- */

  /**
   * Handle editing an existing Owned Item for the Actor.
   * @param {Event} event    The originating click event.
   * @returns {ItemSheet5e}  The rendered item sheet.
   * @private
   */
  _onItemEdit(event, target) {
    event.preventDefault();
    const li = target.closest('.item');
    const item = this.actor.items.get(li.dataset.itemId);
    return item.sheet.render(true);
  }

  /* -------------------------------------------- */

  /**
   * Handle deleting a new Owned Item for the actor using initial data defined in the HTML dataset
   * @param {Event} event   The originating click event
   * @private
   */
  async _onItemDelete(event, target) {
    event.preventDefault();
    const li = target.closest('.item');
    const item = this.actor.items.get(li.dataset.itemId);

    if (item) {
      if (item.type === 'background')
        await this._processBackgroundDelete(item);

      return item.delete();
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle rolling of an item from the Actor sheet, obtaining the Item instance and dispatching to it's roll method
   * @private
   */
  async _onItemSummary(event, target) {
    event.preventDefault();
    const li = target.closest('.item');
    // A click inside the open description (a link, selecting text) must not close it
    if (event.target.closest('.item-summary')) return;
    if (li.classList.contains('expanded')) return this._hideSummary(li);
    return this._showSummary(li, true);
  }

  async _showSummary(li, animate) {
    const item = this.actor.items.get(li.dataset.itemId);
    if (!item || li.classList.contains('expanded')) return;
    li.classList.add('expanded');
    this._expanded.add(item.id);
    const chatData = await item.getChatData({ secrets: this.actor.isOwner });
    // Stored rich text goes through the cleaner, as in the templates: a shared item cannot run a script
    li.insertAdjacentHTML(
      'beforeend',
      cleanRichText(
        `<div class="item-summary">${chatData.description}<div class="item-metdata">${chatData.metadatahtml}</div></div>`,
      ),
    );
    const summary = li.querySelector('.item-summary');
    if (animate && !reducedMotion())
      summary.animate(
        [{ height: '0px', opacity: 0 }, { height: `${summary.scrollHeight}px`, opacity: 1 }],
        { duration: 200, easing: 'ease-out' },
      );
  }

  async _hideSummary(li) {
    li.classList.remove('expanded');
    this._expanded.delete(li.dataset.itemId);
    const summary = li.querySelector('.item-summary');
    if (!summary) return;
    if (!reducedMotion())
      await summary
        .animate([{ height: `${summary.scrollHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }], {
          duration: 200,
          easing: 'ease-in',
        })
        .finished.catch(() => {});
    summary.remove();
  }

  /* -------------------------------------------- */

  /**
   * Handle dropping of an item onto an Actor Sheet (called by the core drop handler).
   * @param {DragEvent} event     The concluding DragEvent
   * @param {Item} item           The dropped Item document
   * @override
   */
  async _onDropItem(event, item) {
    if (!this.actor.isOwner) return null;

    // Handle item sorting within the same Actor
    if (this.actor.uuid === item.parent?.uuid) return this._onSortItem(event, item);

    // Non-sorcery items cannot have duplicate entries on the actor.
    if (item.type !== 'sorcery' && this._hasItem(item.type, item.name)) {
      return ui.notifications.error(
        game.i18n.format('SVNSEA2E.ItemExists', {
          type: item.type,
          name: item.name,
        }),
      );
    }

    const data = item.toObject();
    let drop = null;
    if (item.type === 'background') {
      if (!backgroundAllowedFor(item.system.nation, this.actor.system.nation)) {
        return ui.notifications.error(
          game.i18n.format('SVNSEA2E.WrongNation', {
            bgnation: game.i18n.localize(
              CONFIG.SVNSEA2E.nations[item.system.nation],
            ),
            anation: game.i18n.localize(
              CONFIG.SVNSEA2E.nations[this.actor.system.nation],
            ),
            name: item.name,
          }),
        );
      }

      // Remember which skills really went up and which advantages it really added, for a later removal.
      drop = await this._processBackgroundDrop(item);
      foundry.utils.setProperty(data, 'flags.svnsea2e.raisedSkills', drop.raised);
      foundry.utils.setProperty(data, 'flags.svnsea2e.addedAdvantages', drop.added);
    }
    try {
      return await this.actor.createEmbeddedDocuments('Item', [data]);
    } catch (err) {
      if (drop) await this._undoBackgroundDrop(drop);
      throw err;
    }
  }

  /** Adds `adj` to each skill, kept in 0..5. Returns the skills that really changed. */
  async _updateBackgroundSkills(skills, adj) {
    const updateData = {};
    const changed = [];
    for (const skill of skills) {
      const value = this.actor.system.skills[skill].value;
      const next = stepCounter(value, adj, 5);
      if (next === value) continue;
      updateData[`system.skills.${skill}.value`] = next;
      changed.push(skill);
    }
    if (changed.length) await this.actor.update(updateData);
    return changed;
  }

  /* -------------------------------------------- */

  /**
   * Process for modifying the character sheet when a background is dropped on it.
   * Backgrounds increase skills and add advantages
   * @param item for the item that has been dropped on the character sheet
   * @returns {{raised: string[], added: string[]}} skills raised and ids of the advantages created
   */
  async _processBackgroundDrop(item) {
    const added = [];
    try {
      const backgroundData = item.system;
      // Index only (names): the matching document is loaded below, one per advantage.
      const packAdvantages = await getAllPackAdvantages();
      const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

      // Go through all the advantages on the background and find the matching
      // Advantage Item (world first, then compendiums) and add it to the actor.
      for (const bAdvantage of backgroundData.advantages) {
        const gameAdvantage = game.items.find((i) => i.type === 'advantage' && sameName(i.name, bAdvantage));
        const packEntry = gameAdvantage ? null : packAdvantages.find((pa) => sameName(pa.name, bAdvantage));
        const assignedAdvantage = gameAdvantage ?? (packEntry ? await fromUuid(packEntry.uuid) : null);

        // If no source advantage was found, send the user an alert.
        if (!assignedAdvantage) {
          ui.notifications.error(
            game.i18n.format('SVNSEA2E.ItemDoesntExist', {
              name: bAdvantage,
            }),
          );
          continue;
        }
        // Only Sorcery items can be duplicated, if it is invalid, send the user an alert.
        if (assignedAdvantage.type !== 'sorcery' && this._hasItem('advantage', assignedAdvantage.name)) {
          ui.notifications.error(
            game.i18n.format('SVNSEA2E.ItemExists', {
              type: assignedAdvantage.type,
              name: assignedAdvantage.name,
            }),
          );
          continue;
        }

        // Add the background's advantage to the actor.
        const [created] = await this.actor.createEmbeddedDocuments('Item', [
          foundry.utils.duplicate(assignedAdvantage),
        ]);
        if (created) added.push(created.id);
      }
      // Apply the skills.
      const raised = await this._updateBackgroundSkills(backgroundData.skills, 1);
      return { raised, added };
    } catch (err) {
      // A failed write must not leave half a Background on the hero: take back what this drop added.
      await this._undoBackgroundDrop({ added });
      throw err;
    }
  }

  /** Takes back what a Background drop changed: the advantages it created and the skills it raised. */
  async _undoBackgroundDrop({ raised = [], added = [] }) {
    if (added.length) await this.actor.deleteEmbeddedDocuments('Item', added);
    await this._updateBackgroundSkills(raised, -1);
  }

  /* -------------------------------------------- */

  /**
   * Process for modifying the character sheet when a background is dropped on it.
   * Backgrounds increase skills and add advantages
   * @param itemData data for the item that is being deleted
   */
  async _processBackgroundDelete(item) {
    // Take back only what the drop added; backgrounds dropped before this flag existed fall back to all skills.
    await this._updateBackgroundSkills(item.getFlag('svnsea2e', 'raisedSkills') ?? item.system.skills, -1);

    // Only the advantages this drop created: one the hero owned already stays, and so does one that
    // another background on the hero still gives. Backgrounds dropped before this flag fall back to names.
    const added = item.getFlag('svnsea2e', 'addedAdvantages');
    const remainingBackgrounds = this.actor.items.filter((bg) => bg.type === 'background' && bg.id !== item.id);
    const stillGiven = new Set(remainingBackgrounds.flatMap((bg) => bg.system.advantages));
    const recorded = (
      added
        ? added.map((id) => this.actor.items.get(id)).filter(Boolean)
        : this.actor.items.filter((adv) => adv.type === 'advantage' && item.system.advantages.includes(adv.name))
    );
    const restored = this.actor.items.filter(
      (adv) => item.id && adv.type === 'advantage' && adv.getFlag?.('svnsea2e', 'grantedByBackground') === item.id,
    );
    // A kept advantage passes to the background that still gives it, so removing that one takes it back too
    for (const adv of new Set([...recorded, ...restored])) {
      const next = remainingBackgrounds.find((bg) => bg.system.advantages.includes(adv.name));
      if (next) await adv.update({ 'flags.svnsea2e.grantedByBackground': next.id });
    }
    const advantageIds = [...new Set([...recorded, ...restored]
      .filter((adv) => !stillGiven.has(adv.name))
      .map((adv) => adv.id))];
    if (advantageIds.length)
      await this.actor.deleteEmbeddedDocuments('Item', advantageIds);
  }

  /** True when the actor already has an item of this type and name. */
  _hasItem(type, name) {
    return this.actor.items.some((item) => item.name === name && item.type === type);
  }

  /* -------------------------------------------- */

  /**
   * Handle clickable rolls.
   * @param {Event} event   The originating click event
   * @private
   */
  async _onHeroRoll(event, target) {
    event.preventDefault();
    const element = target;
    const dataset = element.dataset;
    const actor = this.actor;
    const data = this.actor.system;

    let skillValue = data.skills[dataset.label]['value'];
    let rolldata = {
      threshold: 10,
      explode: false,
      reroll: false,
      skilldice: skillValue,
    };

    if (skillValue > 2) rolldata['reroll'] = true;

    // if the character's skill is 4 or more then they can get 2 raises when matching to a 15
    if (skillValue >= 4) rolldata['threshold'] = 15;

    if (skillValue >= 5 || data.explodes) rolldata['explode'] = true;

    const traits = {};
    for (const trait of Object.keys(data.traits)) {
      traits[CONFIG.SVNSEA2E.traits[trait]] = data.traits[trait].value;
    }

    const initialBonusDice = data.bonusDice ?? 0;
    const fear = maxOverTargets((a) => a.system.fear?.value);

    // Render modal dialog
    const template = 'systems/svnsea2e/templates/chats/skill-roll-dialog.hbs';
    const dialogData = {
      data,
      traits,
      initialBonusDice,
      fear,
      actorUuid: actor.uuid,
    };

    const html = await foundry.applications.handlebars.renderTemplate(
      template,
      dialogData,
    );

    const title = game.i18n.format('SVNSEA2E.ApproachPromptTitle', {
      skill: CONFIG.SVNSEA2E.skills[dataset.label],
    });
    return rollDialog(title, html, (form) =>
      roll({
        rolldata,
        actor,
        data,
        form,
        template: 'systems/svnsea2e/templates/chats/roll-card.hbs',
        title: game.i18n.format('SVNSEA2E.ApproachRollChatTitle', {
          trait: form.trait[form.trait.selectedIndex].text,
          skill: CONFIG.SVNSEA2E.skills[dataset.label],
        }),
      }),
      'heropts' in data ? () => declareFailure(actor, title) : null,
    );
  }

  /* -------------------------------------------- */

  /**
   * Handle clickable rolls.
   * @param {Event} event   The originating click event
   * @private
   */
  async _onVillainRoll(event, target) {
    event.preventDefault();
    const element = target;
    const dataset = element.dataset;
    const actor = this.actor;
    const data = this.actor.system;

    let rolldata = {
      threshold: 10,
      explode: false,
      reroll: false,
      skilldice: 0,
    };

    // Render modal dialog
    const template = 'systems/svnsea2e/templates/chats/trait-roll-dialog.hbs';

    // Villains roll 2 extra dice (3 vs Hard to Kill) against a Hero with 2+ Dramatic Wounds
    const initialBonusDice = maxOverTargets((a) => a.system.villainBonus);

    const dialogData = {
      data: data,
      traitmax: data.villainy,
      initialBonusDice,
    };

    const html = await foundry.applications.handlebars.renderTemplate(
      template,
      dialogData,
    );

    const title = game.i18n.format('SVNSEA2E.TraitRollTitle', {
      trait: CONFIG.SVNSEA2E.traits[dataset.label],
    });
    return rollDialog(title, html, (form) =>
      roll({
        rolldata,
        actor,
        data,
        form,
        template: 'systems/svnsea2e/templates/chats/roll-card.hbs',
        title,
      }),
    );
  }

  /* -------------------------------------------- */
}

/**
 * Show a roll dialog; the Roll button hands the dialog form to `onRoll`.
 * onRoll is not awaited so the dialog closes before any reroll prompt opens.
 */
function rollDialog(title, content, onRoll, onFail = null) {
  const buttons = [
    {
      action: 'roll',
      icon: 'fa-solid fa-dice-d10',
      label: game.i18n.localize('SVNSEA2E.Roll'),
      callback: (event, button) => {
        onRoll(button.form).catch(saveFailed);
      },
    },
  ];
  if (onFail)
    buttons.push({
      action: 'fail',
      icon: 'fa-solid fa-heart-crack',
      label: game.i18n.localize('SVNSEA2E.IFail'),
      callback: () => {
        onFail().catch(saveFailed);
      },
    });
  return foundry.applications.api.DialogV2.wait({
    window: { title },
    classes: ['svnsea2e', 'dialog'],
    content,
    buttons,
  });
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Highest value `get` returns among the user's targeted tokens, 0 with no target. */
function maxOverTargets(get) {
  return Math.max(0, ...[...game.user.targets].map((t) => (t.actor && get(t.actor)) || 0));
}

/** "I fail": no roll, the Hero takes every Consequence and gains 1 Hero Point (cap. 4, no limit). */
async function declareFailure(actor, title) {
  await actor.update({ 'system.heropts': actor.system.heropts + 1 });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: title,
    content: `<p>${game.i18n.format('SVNSEA2E.IFailMessage', { name: Handlebars.escapeExpression(actor.name) })}</p>`,
  });
}
