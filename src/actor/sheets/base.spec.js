jest.mock('../../apps/language-selector.js', () => jest.fn());
jest.mock('../../roll/roll.js', () => ({ roll: jest.fn(async () => {}) }));
import { woundEffects } from '../rules';

describe('hero rolls', () => {
  let ActorSheetSS2e;
  let dialogReady;
  let roll;

  beforeAll(() => {
    global.foundry = {
      applications: {
        api: { HandlebarsApplicationMixin: (cls) => cls, DialogV2: {} },
        sheets: { ActorSheetV2: class {} },
        handlebars: {},
      },
    };
    ActorSheetSS2e = require('./base.js').default;
    roll = require('../../roll/roll.js').roll;
  });

  beforeEach(() => {
    global.CONFIG = {
      SVNSEA2E: { skills: { aim: 'Aim' }, traits: { wits: 'Wits' } },
    };
    global.game = { i18n: { localize: (key) => key, format: (key) => key }, user: { targets: new Set() } };
    foundry.applications.handlebars.renderTemplate = jest
      .fn()
      .mockResolvedValue('');
    let notifyDialog;
    dialogReady = new Promise((resolve) => {
      notifyDialog = resolve;
    });
    foundry.applications.api.DialogV2.wait = (config) => notifyDialog(config);
    roll.mockClear();
  });

  it.each([
    [2, false],
    [3, true],
    [4, true],
  ])(
    'enables exploding dice with %i dramatic wounds',
    async (wounds, expected) => {
      const sheet = new ActorSheetSS2e();
      sheet.actor = {
        uuid: 'Actor.hero',
        system: {
          skills: { aim: { value: 2 } },
          traits: { wits: { value: 2 } },
          dwounds: { value: wounds },
          ...woundEffects(wounds), // derived by the data model
        },
      };
      sheet._onHeroRoll({ preventDefault() {} }, { dataset: { label: 'aim' } });
      const dialog = await dialogReady;
      expect(foundry.applications.handlebars.renderTemplate).toHaveBeenCalledWith(
        'systems/svnsea2e/templates/chats/skill-roll-dialog.hbs',
        expect.objectContaining({ actorUuid: 'Actor.hero' }),
      );
      const form = { trait: { selectedIndex: 0, 0: { text: 'Wits' } } };
      dialog.buttons[0].callback({}, { form });
      expect(dialog.buttons).toHaveLength(1); // no heropts, no "I fail"
      expect(roll).toHaveBeenCalledWith(
        expect.objectContaining({
          rolldata: expect.objectContaining({ explode: expected }),
        }),
      );
    },
  );
});

describe('effects tab', () => {
  it('lists owned and item-transferred effects, naming the source item', () => {
    global.foundry = {
      applications: {
        api: { HandlebarsApplicationMixin: (cls) => cls, DialogV2: {} },
        sheets: { ActorSheetV2: class {} },
        handlebars: {},
      },
    };
    const ActorSheetSS2e = require('./base.js').default;
    const actor = { id: 'a1', name: 'Hero' };
    const item = { id: 'i1', name: 'Duro da Uccidere' };
    const own = { id: 'e1', parent: actor, name: 'Bless', img: 'x.svg', disabled: false };
    const fromItem = { id: 'e2', parent: item, name: 'Tough', img: 'y.svg', disabled: true };
    actor.allApplicableEffects = function* () { yield own; yield fromItem; };
    const sheet = Object.create(ActorSheetSS2e.prototype);
    Object.defineProperty(sheet, 'actor', { value: actor });

    expect(sheet._prepareEffects()).toEqual([
      { id: 'e1', parentId: 'a1', name: 'Bless', img: 'x.svg', disabled: false, source: null },
      { id: 'e2', parentId: 'i1', name: 'Tough', img: 'y.svg', disabled: true, source: 'Duro da Uccidere' },
    ]);
  });
});

describe('sheet actions', () => {
  let ActorSheetSS2e;
  beforeAll(() => {
    global.foundry = {
      applications: {
        api: { HandlebarsApplicationMixin: (cls) => cls, DialogV2: {} },
        sheets: { ActorSheetV2: class {} },
        handlebars: {},
      },
    };
    ActorSheetSS2e = require('./base.js').default;
    global.game = { i18n: { localize: (key) => key, format: (key) => key } };
  });

  describe('player wound actions', () => {
    let Sheet;
    let sheet;
    let actor;

    beforeAll(() => {
      global.foundry = {
        applications: {
          api: { HandlebarsApplicationMixin: (cls) => cls },
          sheets: { ActorSheetV2: class {} },
        },
      };
      Sheet = require('./base.js').default;
    });

    beforeEach(() => {
      actor = {
        type: 'playercharacter',
        system: { wounds: { value: 0, max: 20 }, dwounds: { value: 0, max: 4 } },
        update: jest.fn(async (changes) => {
          if ('system.wounds.value' in changes) actor.system.wounds.value = changes['system.wounds.value'];
          if ('system.dwounds.value' in changes) actor.system.dwounds.value = changes['system.dwounds.value'];
        }),
      };
      sheet = Object.create(Sheet.prototype);
      Object.defineProperty(sheet, 'document', { value: actor });
      Object.defineProperty(sheet, 'isEditable', { value: true, configurable: true });
    });

    test('selects and deselects the fifth heart without changing normal wounds', async () => {
      for (let i = 1; i <= 4; i++) {
        await Sheet.DEFAULT_OPTIONS.actions.wound.call(sheet, {}, { dataset: { type: 'wounds', value: String(i) } });
        expect(actor.system.wounds.value).toBe(i);
        expect(actor.system.dwounds.value).toBe(0);
      }
      const fifth = { dataset: { type: 'dwounds', value: '1' } };
      actor.update.mockClear();
      await Sheet.DEFAULT_OPTIONS.actions.wound.call(sheet, {}, fifth);
      expect(actor.update).toHaveBeenLastCalledWith({ 'system.dwounds.value': 1 });
      expect(actor.system).toMatchObject({ wounds: { value: 4 }, dwounds: { value: 1 } });
      await Sheet.DEFAULT_OPTIONS.actions.wound.call(sheet, {}, fifth);
      expect(actor.system).toMatchObject({ wounds: { value: 4 }, dwounds: { value: 0 } });
    });

    test('selecting a later normal slot fills preceding dramatic slots without counting them as normal', async () => {
      await Sheet.DEFAULT_OPTIONS.actions.wound.call(sheet, {}, { dataset: { type: 'wounds', value: '5' } });
      expect(actor.system).toMatchObject({ wounds: { value: 5 }, dwounds: { value: 1 } });
      await Sheet.DEFAULT_OPTIONS.actions.wound.call(sheet, {}, { dataset: { type: 'wounds', value: '5' } });
      expect(actor.system).toMatchObject({ wounds: { value: 4 }, dwounds: { value: 1 } });
    });

    test('clears only normal wounds and respects sheet editability', async () => {
      actor.system.wounds.value = 7;
      actor.system.dwounds.value = 2;
      await Sheet.DEFAULT_OPTIONS.actions.clearNormalWounds.call(sheet, {}, {});
      expect(actor.update).toHaveBeenCalledWith({ 'system.wounds.value': 0 });
      expect(actor.system.dwounds.value).toBe(2);
      Object.defineProperty(sheet, 'isEditable', { value: false });
      actor.update.mockClear();
      await Sheet.DEFAULT_OPTIONS.actions.clearNormalWounds.call(sheet, {}, {});
      expect(actor.update).not.toHaveBeenCalled();
    });
  });

  const sheetWith = (isEditable) => {
    const sheet = Object.create(ActorSheetSS2e.prototype);
    const actor = { createEmbeddedDocuments: jest.fn() };
    Object.defineProperty(sheet, 'actor', { value: actor });
    Object.defineProperty(sheet, 'isEditable', { value: isEditable });
    return sheet;
  };
  const createButton = { dataset: { type: 'story', action: 'itemCreate', foo: 'bar' } };

  it('creates the item without the type and action attributes', () => {
    const sheet = sheetWith(true);
    ActorSheetSS2e.DEFAULT_OPTIONS.actions.itemCreate.call(sheet, { preventDefault() {} }, createButton);
    expect(sheet.actor.createEmbeddedDocuments).toHaveBeenCalledWith('Item', [
      expect.objectContaining({ type: 'story', system: { foo: 'bar' } }),
    ]);
  });

  it('ignores clicks on a read-only sheet', () => {
    const sheet = sheetWith(false);
    ActorSheetSS2e.DEFAULT_OPTIONS.actions.itemCreate.call(sheet, { preventDefault() {} }, createButton);
    expect(sheet.actor.createEmbeddedDocuments).not.toHaveBeenCalled();
  });
});

describe('background skills', () => {
  it('a skill already at 5 is not raised, so removing the background later does not lower it', async () => {
    const ActorSheetSS2e = require('./base.js').default;
    const actor = { system: { skills: { aim: { value: 5 }, notice: { value: 2 } } }, update: jest.fn() };
    const raised = await ActorSheetSS2e.prototype._updateBackgroundSkills.call({ actor }, ['aim', 'notice'], 1);
    expect(raised).toEqual(['notice']);
    expect(actor.update).toHaveBeenCalledWith({ 'system.skills.notice.value': 3 });
  });
});

describe('background advantages', () => {
  const itemsOf = (list) => {
    const items = new Map(list.map((i) => [i.id, i]));
    items.some = (fn) => list.some(fn);
    items.filter = (fn) => list.filter(fn);
    return items;
  };

  it('the drop records only the advantages it created, not one the hero already had', async () => {
    const ActorSheetSS2e = require('./base.js').default;
    global.game = {
      packs: [],
      items: [
        { type: 'advantage', name: 'Sesto Senso' },
        { type: 'advantage', name: 'Linguista' },
      ],
      i18n: { localize: (k) => k, format: (k) => k },
    };
    global.foundry.utils = { ...global.foundry.utils, duplicate: (x) => ({ ...x }) };
    global.ui = { notifications: { error: jest.fn() } };
    const actor = {
      items: itemsOf([{ id: 'own', type: 'advantage', name: 'Sesto Senso' }]),
      createEmbeddedDocuments: jest.fn(async () => [{ id: 'new' }]),
    };
    const sheet = { actor, _hasItem: ActorSheetSS2e.prototype._hasItem, _updateBackgroundSkills: async () => [] };
    const background = { system: { skills: [], advantages: ['Sesto Senso', 'Linguista'] } };
    const { added } = await ActorSheetSS2e.prototype._processBackgroundDrop.call(sheet, background);
    expect(added).toEqual(['new']);
    expect(actor.createEmbeddedDocuments).toHaveBeenCalledTimes(1);
  });

  it('a drop that fails part way takes back the advantages it already added', async () => {
    const ActorSheetSS2e = require('./base.js').default;
    global.game = {
      packs: [],
      items: [
        { type: 'advantage', name: 'Sesto Senso' },
        { type: 'advantage', name: 'Linguista' },
      ],
      i18n: { localize: (k) => k, format: (k) => k },
    };
    global.foundry.utils = { ...global.foundry.utils, duplicate: (x) => ({ ...x }) };
    global.ui = { notifications: { error: jest.fn() } };
    const actor = {
      items: itemsOf([]),
      createEmbeddedDocuments: jest
        .fn()
        .mockResolvedValueOnce([{ id: 'new1' }])
        .mockRejectedValueOnce(new Error('offline')),
      deleteEmbeddedDocuments: jest.fn(async () => []),
    };
    const sheet = {
      actor,
      _hasItem: ActorSheetSS2e.prototype._hasItem,
      _updateBackgroundSkills: jest.fn(async () => []),
      _undoBackgroundDrop: ActorSheetSS2e.prototype._undoBackgroundDrop,
    };
    const background = { system: { skills: [], advantages: ['Sesto Senso', 'Linguista'] } };
    await expect(ActorSheetSS2e.prototype._processBackgroundDrop.call(sheet, background)).rejects.toThrow('offline');
    expect(actor.deleteEmbeddedDocuments).toHaveBeenCalledWith('Item', ['new1']);
  });

  it('removing the background deletes only the advantages its drop created', async () => {
    const ActorSheetSS2e = require('./base.js').default;
    const actor = {
      items: itemsOf([
        { id: 'own', type: 'advantage', name: 'Sesto Senso' },
        { id: 'new', type: 'advantage', name: 'Linguista' },
      ]),
      deleteEmbeddedDocuments: jest.fn(),
    };
    const flags = { raisedSkills: [], addedAdvantages: ['new'] };
    const background = { system: { skills: [], advantages: ['Sesto Senso', 'Linguista'] }, getFlag: (scope, key) => flags[key] };
    await ActorSheetSS2e.prototype._processBackgroundDelete.call({ actor, _updateBackgroundSkills: async () => [] }, background);
    expect(actor.deleteEmbeddedDocuments).toHaveBeenCalledWith('Item', ['new']);
  });

  it('an advantage another background still gives stays, and goes when that one is removed too', async () => {
    const ActorSheetSS2e = require('./base.js').default;
    const first = { id: 'a', type: 'background', system: { skills: [], advantages: ['Linguista'] } };
    const second = { id: 'b', type: 'background', system: { skills: [], advantages: ['Linguista'] } };
    const flags = {};
    const linguista = {
      id: 'new', type: 'advantage', name: 'Linguista',
      getFlag: (scope, key) => flags[key],
      update: jest.fn(async (data) => (flags.grantedByBackground = data['flags.svnsea2e.grantedByBackground'])),
    };
    const actor = { items: itemsOf([first, second, linguista]), deleteEmbeddedDocuments: jest.fn() };
    // The second drop found Linguista already there, so it recorded nothing
    first.getFlag = (scope, key) => ({ raisedSkills: [], addedAdvantages: ['new'] })[key];
    second.getFlag = (scope, key) => ({ raisedSkills: [], addedAdvantages: [] })[key];
    const sheet = { actor, _updateBackgroundSkills: async () => [] };

    await ActorSheetSS2e.prototype._processBackgroundDelete.call(sheet, first);
    expect(actor.deleteEmbeddedDocuments).not.toHaveBeenCalled();
    expect(linguista.update).toHaveBeenCalledWith({ 'flags.svnsea2e.grantedByBackground': 'b' });

    actor.items = itemsOf([second, linguista]);
    await ActorSheetSS2e.prototype._processBackgroundDelete.call(sheet, second);
    expect(actor.deleteEmbeddedDocuments).toHaveBeenCalledWith('Item', ['new']);
  });

  it('removes a restored advantage linked to an already owned Background', async () => {
    const ActorSheetSS2e = require('./base.js').default;
    const background = {
      id: 'bg', type: 'background', system: { skills: [], advantages: ['Stregoneria'] },
      getFlag: (scope, key) => ({ raisedSkills: [], addedAdvantages: ['old'] })[key],
    };
    const actor = {
      items: itemsOf([
        background,
        { id: 'old', type: 'advantage', name: 'Stregoneria' },
        { id: 'new', type: 'advantage', name: 'Stregoneria', getFlag: () => 'bg' },
        { id: 'own', type: 'advantage', name: 'Altro', getFlag: () => 'other' },
      ]),
      deleteEmbeddedDocuments: jest.fn(),
    };
    await ActorSheetSS2e.prototype._processBackgroundDelete.call({ actor, _updateBackgroundSkills: async () => [] }, background);
    expect(actor.deleteEmbeddedDocuments).toHaveBeenCalledWith('Item', ['old', 'new']);
  });

  it('transfers a restored advantage to another Background that still grants it', async () => {
    const ActorSheetSS2e = require('./base.js').default;
    const first = {
      id: 'bg1', type: 'background', system: { skills: [], advantages: ['Stregoneria'] },
      getFlag: (scope, key) => ({ raisedSkills: [], addedAdvantages: [] })[key],
    };
    const second = { id: 'bg2', type: 'background', system: { skills: [], advantages: ['Stregoneria'] } };
    const restored = { id: 'new', type: 'advantage', name: 'Stregoneria', getFlag: () => 'bg1', update: jest.fn() };
    const actor = { items: itemsOf([first, second, restored]), deleteEmbeddedDocuments: jest.fn() };
    await ActorSheetSS2e.prototype._processBackgroundDelete.call({ actor, _updateBackgroundSkills: async () => [] }, first);
    expect(restored.update).toHaveBeenCalledWith({ 'flags.svnsea2e.grantedByBackground': 'bg2' });
    expect(actor.deleteEmbeddedDocuments).not.toHaveBeenCalled();
  });
});
