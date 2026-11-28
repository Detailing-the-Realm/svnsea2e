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
      sheet._onHeroRoll({
        preventDefault() {},
        currentTarget: { dataset: { label: 'aim' } },
      });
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
