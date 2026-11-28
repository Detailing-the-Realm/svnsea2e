jest.mock('../../apps/language-selector.js', () => jest.fn());
jest.mock('../../roll/roll.js', () => ({ roll: jest.fn() }));

describe('hero rolls', () => {
  let ActorSheetSS2e;
  let dialogReady;
  let roll;

  beforeAll(() => {
    global.ActorSheet = class {};
    ActorSheetSS2e = require('./base.js').default;
    roll = require('../../roll/roll.js').roll;
  });

  beforeEach(() => {
    global.CONFIG = {
      SVNSEA2E: { skills: { aim: 'Aim' }, traits: { wits: 'Wits' } },
    };
    global.game = { i18n: { format: (key) => key, localize: (key) => key } };
    global.renderTemplate = jest.fn().mockResolvedValue('');
    let notifyDialog;
    dialogReady = new Promise((resolve) => {
      notifyDialog = resolve;
    });
    global.Dialog = class {
      constructor(config) {
        notifyDialog(config);
      }
      render() {}
    };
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
        },
      };
      sheet._onHeroRoll({
        preventDefault() {},
        currentTarget: { dataset: { label: 'aim' } },
      });
      const dialog = await dialogReady;
      const form = { trait: { selectedIndex: 0, 0: { text: 'Wits' } } };
      dialog.buttons.roll.callback([{ querySelector: () => form }]);
      expect(roll).toHaveBeenCalledWith(
        expect.objectContaining({
          rolldata: expect.objectContaining({ explode: expected }),
        }),
      );
    },
  );
});
