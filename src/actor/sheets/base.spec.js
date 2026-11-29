jest.mock('../../apps/language-selector.js', () => jest.fn());
jest.mock('../../roll/roll.js', () => ({ roll: jest.fn() }));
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
        system: {
          skills: { aim: { value: 2 } },
          traits: { wits: { value: 2 } },
          dwounds: { value: wounds },
          ...woundEffects(wounds), // derived by the data model
        },
      };
      sheet._onHeroRoll({ preventDefault() {} }, { dataset: { label: 'aim' } });
      const dialog = await dialogReady;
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
    global.game = { i18n: { localize: (key) => key } };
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
