import { roll } from './roll';
import { SVNSEA2E } from '../config';
import { chooseBlindReroll, chooseGroups, chooseReroll } from './choices';

jest.mock('./choices', () => ({
  chooseGroups: jest.fn(),
  chooseReroll: jest.fn(),
  chooseBlindReroll: jest.fn(),
}));

const actor = { update: jest.fn(), system: { heropts: 2 } };

let standardRollConfiguration = {
  rolldata: {
    threshold: 10,
    skilldice: 2,
    explode: false,
    reroll: false,
  },
  actor,
  data: {},
  form: {
    flairDice: { checked: false },
    interprerationDice: { checked: false },
    useForMe: { value: 0 },
    useForHelpMe: { value: 0 },
    bonusDice: { value: 0 },
    increaseThreshold: { checked: false },
    addOneToDice: { checked: false },
    joieDeVivreAdvantage: { checked: false },
    trait: { value: 3 },
  },
  template: '',
  title: '',
};

const uiMock = {
  notifications: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
  },
};

describe('roll', () => {
  let mockTerms;

  beforeEach(() => {
    standardRollConfiguration.rolldata.threshold = 10;
    mockTerms = [
      {
        results: [],
      },
    ];
    global.Roll = function (formula) {
      this.evaluate = jest.fn();
      this.terms = formula.startsWith('1d10')
        ? [{ results: [{ result: Math.floor(Math.random() * 10) + 1 }] }]
        : mockTerms;
    };
    global.ChatMessage = {
      create: jest.fn(),
      applyMode: jest.fn(),
      getSpeaker: jest.fn(() => ({})),
    };
    global.CONFIG = {
      SVNSEA2E,
    };
    global.CONST = {
      CHAT_MESSAGE_STYLES: {},
    };
    global.game = {
      user: {},
      combats: [],
      i18n: {
        localize: jest.fn().mockImplementation((str) => str),
        format: jest.fn().mockImplementation((str) => str),
      },
      settings: {
        get: jest.fn(),
      },
    };
    global.renderTemplate = jest.fn();
    global.foundry = {
      applications: { handlebars: { renderTemplate: global.renderTemplate } },
    };
    global.ui = uiMock;
    chooseGroups.mockImplementation(async (dice, suggested) => suggested);
    chooseReroll.mockResolvedValue(-1);
    chooseBlindReroll.mockResolvedValue(false);
  });

  afterEach(() => {
    delete global.Roll;
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  describe('raise computing', () => {
    describe('with threshold of 10', () => {
      let rollConfig;

      const dicesTestsConfigurations = [
        {
          results: [5, 10, 1, 2, 10],
          raises: 2,
          combos: ['10', '10'],
          unusedDice: 3,
        },
        {
          results: [10, 10, 10, 10, 10],
          raises: 5,
          combos: ['10', '10', '10', '10', '10'],
          unusedDice: 0,
        },
        {
          results: [3, 2, 1, 5, 8],
          raises: 1,
          combos: ['2 + 8'],
          unusedDice: 3,
        },
        {
          results: [9, 2, 8, 1],
          raises: 2,
          combos: ['2 + 8', '1 + 9'],
          unusedDice: 0,
        },
        {
          results: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          raises: 5,
          combos: ['10', '1 + 9', '2 + 8', '3 + 7', '4 + 6'],
          unusedDice: 1,
        },
        {
          results: [1, 1, 1, 1, 1, 1, 1, 1, 1],
          raises: 0,
          combos: [],
          unusedDice: 9,
        },
      ];

      beforeEach(() => {
        rollConfig = {
          ...standardRollConfiguration,
        };
      });

      describe('player choices', () => {
        it('posts the suggested roll and spends hero points when reroll selection is closed', async () => {
          mockTerms[0].results = [{ result: 3 }];
          chooseReroll.mockResolvedValue(null);
          const config = {
            ...standardRollConfiguration,
            rolldata: { ...standardRollConfiguration.rolldata, reroll: true },
            form: { ...standardRollConfiguration.form, useForMe: { value: 1 } },
          };

          expect(await roll(config)).toBeTruthy();
          expect(actor.update).toHaveBeenCalledWith({ 'system.heropts': 1 });
          expect(chooseGroups).not.toHaveBeenCalled();
          expect(ChatMessage.create).toHaveBeenCalledTimes(1);
          expect(ui.notifications.info).toHaveBeenCalled();
        });

        it('uses the native roll and keeps additional dice when a reroll explodes', async () => {
          mockTerms[0].results = [2, 8].map((result) => ({ result }));
          const originalRoll = global.Roll;
          global.Roll = function (formula) {
            if (formula === '1d10x') {
              this.evaluate = jest.fn();
              this.terms = [{ results: [{ result: 10 }, { result: 4 }] }];
            } else {
              return new originalRoll(formula);
            }
          };
          chooseReroll.mockResolvedValue(0);
          const config = {
            ...standardRollConfiguration,
            rolldata: { ...standardRollConfiguration.rolldata, reroll: true, explode: true },
          };

          await roll(config);

          expect(chooseGroups).toHaveBeenCalledWith(
            [4, 8, 10], expect.anything(), 10, undefined, 2, false,
          );
          expect(renderTemplate).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ rolls: [4, 8, 10], rerolled: true }),
          );
        });

        it('uses the player-selected groups instead of the suggestion', async () => {
          mockTerms[0].results = [9, 8, 2, 1].map((result) => ({ result }));
          chooseGroups.mockResolvedValue({
            raises: 1,
            groups: [[9, 1]],
            leftovers: [8, 2],
          });

          await roll(standardRollConfiguration);

          expect(renderTemplate).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ raises: 1, combos: ['1 + 9'], unusedDice: 2 }),
          );
        });

        it('posts the suggested groups and spends hero points when group selection is closed', async () => {
          mockTerms[0].results = [{ result: 10 }];
          chooseGroups.mockResolvedValue(null);
          const config = {
            ...standardRollConfiguration,
            form: { ...standardRollConfiguration.form, useForMe: { value: 1 } },
          };

          expect(await roll(config)).toBeTruthy();
          expect(actor.update).toHaveBeenCalledWith({ 'system.heropts': 1 });
          expect(renderTemplate).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ raises: 1, combos: ['10'] }),
          );
          expect(ChatMessage.create).toHaveBeenCalledTimes(1);
          expect(ui.notifications.info).toHaveBeenCalled();
        });

        it('keeps blind results hidden and rerolls the preselected first die', async () => {
          game.settings.get.mockReturnValue('blind');
          game.dice3d = { showForRoll: jest.fn().mockResolvedValue(true) };
          mockTerms[0].results = [8, 2].map((result) => ({ result }));
          chooseBlindReroll.mockResolvedValue(true);
          jest.spyOn(Math, 'random').mockReturnValue(0.2);
          const RollConstructor = global.Roll;
          global.Roll = jest.fn(function (formula) { return new RollConstructor(formula); });
          const config = {
            ...standardRollConfiguration,
            rolldata: { ...standardRollConfiguration.rolldata, reroll: true },
          };

          await roll(config);

          expect(chooseBlindReroll).toHaveBeenCalledTimes(1);
          expect(chooseBlindReroll.mock.invocationCallOrder[0]).toBeLessThan(
            global.Roll.mock.invocationCallOrder[0],
          );
          expect(chooseReroll).not.toHaveBeenCalled();
          expect(chooseGroups).not.toHaveBeenCalled();
          expect(game.dice3d.showForRoll).toHaveBeenCalledTimes(2);
          for (const args of game.dice3d.showForRoll.mock.calls) {
            expect(args[4]).toBe(true);
          }
          expect(game.i18n.localize).toHaveBeenCalledWith(
            'SVNSEA2E.Reroll', { roll1: 8, roll2: '3' },
          );
          expect(ChatMessage.applyMode).toHaveBeenCalledWith(
            expect.any(Object),
            'blind',
          );
        });

        it('keeps blind rolls without reroll eligibility hidden', async () => {
          game.settings.get.mockReturnValue('blind');
          game.dice3d = { showForRoll: jest.fn().mockResolvedValue(true) };
          mockTerms[0].results = [{ result: 10 }];

          await roll(standardRollConfiguration);

          expect(chooseBlindReroll).not.toHaveBeenCalled();
          expect(chooseReroll).not.toHaveBeenCalled();
          expect(chooseGroups).not.toHaveBeenCalled();
          expect(game.dice3d.showForRoll.mock.calls[0][4]).toBe(true);
          expect(ChatMessage.applyMode).toHaveBeenCalledWith(
            expect.any(Object),
            'blind',
          );
        });

        it('permits a blind roll to be cancelled before dice or hero points are spent', async () => {
          game.settings.get.mockReturnValue('blind');
          chooseBlindReroll.mockResolvedValue(null);
          const RollConstructor = global.Roll;
          global.Roll = jest.fn(function (formula) { return new RollConstructor(formula); });
          const config = {
            ...standardRollConfiguration,
            rolldata: { ...standardRollConfiguration.rolldata, reroll: true },
            form: { ...standardRollConfiguration.form, useForMe: { value: 1 } },
          };

          expect(await roll(config)).toBe(false);
          expect(global.Roll).not.toHaveBeenCalled();
          expect(actor.update).not.toHaveBeenCalled();
          expect(ChatMessage.create).not.toHaveBeenCalled();
        });

        it('allows a GM to make choices when using blind mode', async () => {
          game.settings.get.mockReturnValue('blind');
          game.user.isGM = true;
          mockTerms[0].results = [{ result: 10 }];
          const config = {
            ...standardRollConfiguration,
            rolldata: { ...standardRollConfiguration.rolldata, reroll: true },
          };

          await roll(config);

          expect(chooseBlindReroll).not.toHaveBeenCalled();
          expect(chooseReroll).toHaveBeenCalledTimes(1);
          expect(chooseGroups).toHaveBeenCalledTimes(1);
        });
      });

      dicesTestsConfigurations.forEach((testConfig) => {
        it(`should have ${
          testConfig.raises
        } raises when roll is ${testConfig.results.join('/')}`, async () => {
          mockTerms[0].results = testConfig.results.map((d) => ({ result: d }));

          await roll(rollConfig);

          expect(global.renderTemplate).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
              raises: testConfig.raises,
              combos: expect.arrayContaining(testConfig.combos),
              unusedDice: testConfig.unusedDice,
            }),
          );
        });
      });
    });

    describe('with threshold of 15', () => {
      const dicesTestsConfigurations = [
        {
          results: [5, 10, 1, 2, 10],
          raises: 1,
          combos: ['5 + 10'],
          unusedDice: 3,
        },
        {
          results: [10, 10, 10, 10, 10],
          raises: 2,
          combos: ['10 + 10', '10 + 10'],
          unusedDice: 1,
        },
        {
          results: [3, 2, 1, 5, 8],
          raises: 1,
          combos: ['2 + 5 + 8'],
          unusedDice: 2,
        },
        {
          results: [9, 2, 8, 1],
          raises: 1,
          combos: ['8 + 9'],
          unusedDice: 2,
        },
        {
          results: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          raises: 3,
          combos: ['5 + 10', '6 + 9', '7 + 8'],
          unusedDice: 4,
        },
        {
          results: [1, 1, 1, 1, 1, 1, 1, 1, 1],
          raises: 0,
          combos: [],
          unusedDice: 9,
        },
      ];

      let rollConfig;

      beforeEach(() => {
        rollConfig = {
          ...standardRollConfiguration,
          form: {
            ...standardRollConfiguration.form,
            increaseThreshold: { checked: true },
          },
        };
      });

      dicesTestsConfigurations.forEach((testConfig) => {
        it(`should have ${
          testConfig.raises
        } raises when roll is ${testConfig.results.join('/')}`, async () => {
          mockTerms[0].results = testConfig.results.map((d) => ({ result: d }));

          await roll(rollConfig);

          expect(global.renderTemplate).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
              raises: testConfig.raises,
              combos: expect.arrayContaining(testConfig.combos),
              unusedDice: testConfig.unusedDice,
            }),
          );
        });
      });
    });

    describe('with two raise on threshold of 15, on one raise on threshold of 10', () => {
      const dicesTestsConfigurations = [
        { results: [5, 10], raises: 2, combos: ['5 + 10'], unusedDice: 0 },
        { results: [5, 6, 4], raises: 2, combos: ['4 + 5 + 6'], unusedDice: 0 },
        { results: [3, 7], raises: 1, combos: ['3 + 7'], unusedDice: 0 },
        { results: [3, 4, 3], raises: 1, combos: ['3 + 3 + 4'], unusedDice: 0 },
        {
          results: [5, 7, 3, 10],
          raises: 3,
          combos: ['10', '3 + 5 + 7'],
          unusedDice: 0,
        },
        { results: [1, 5, 2], raises: 0, combos: [], unusedDice: 3 },
        {
          results: [5, 7, 3, 10, 3],
          raises: 3,
          combos: ['10', '3 + 5 + 7'],
          unusedDice: 1,
        },
      ];

      let rollConfig;

      beforeEach(() => {
        rollConfig = {
          ...standardRollConfiguration,
          rolldata: {
            ...standardRollConfiguration.rolldata,
            threshold: 15,
          },
        };
      });

      dicesTestsConfigurations.forEach((testConfig) => {
        it(`should have ${
          testConfig.raises
        } raises when roll is ${testConfig.results.join('/')}`, async () => {
          mockTerms[0].results = testConfig.results.map((d) => ({ result: d }));

          await roll(rollConfig);

          expect(global.renderTemplate).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
              raises: testConfig.raises,
              combos: expect.arrayContaining(testConfig.combos),
              unusedDice: testConfig.unusedDice,
            }),
          );
        });
      });
    });

    describe('with two raise for threshold of 20, and one raise for threshold of 15', () => {
      const dicesTestsConfigurations = [
        { results: [10, 10], raises: 2, combos: ['10 + 10'], unusedDice: 0 },
        {
          results: [3, 10, 7],
          raises: 2,
          combos: ['3 + 7 + 10'],
          unusedDice: 0,
        },
        { results: [8, 7], raises: 1, combos: ['7 + 8'], unusedDice: 0 },
        {
          results: [3, 2, 10],
          raises: 1,
          combos: ['2 + 3 + 10'],
          unusedDice: 0,
        },
        { results: [1, 3, 9], raises: 0, combos: [], unusedDice: 3 },
        {
          results: [3, 2, 10, 2],
          raises: 1,
          combos: ['2 + 3 + 10'],
          unusedDice: 1,
        },
      ];

      let rollConfig;

      beforeEach(() => {
        rollConfig = {
          ...standardRollConfiguration,
          rolldata: {
            ...standardRollConfiguration.rolldata,
            threshold: 15,
          },
          form: {
            ...standardRollConfiguration.form,
            increaseThreshold: { checked: true },
          },
        };
      });

      dicesTestsConfigurations.forEach((testConfig) => {
        it(`should have ${
          testConfig.raises
        } raises when roll is ${testConfig.results.join('/')}`, async () => {
          mockTerms[0].results = testConfig.results.map((d) => ({ result: d }));

          await roll(rollConfig);

          expect(global.renderTemplate).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
              raises: testConfig.raises,
              combos: expect.arrayContaining(testConfig.combos),
              unusedDice: testConfig.unusedDice,
            }),
          );
        });
      });
    });

    describe('with joieDeVivreAdvantage', () => {
      const dicesTestsConfigurations = [
        {
          results: [5, 10, 4, 5],
          raises: 2,
          combos: ['10', '5 + 5'],
          unusedDice: 1,
        },
        {
          results: [1, 10, 2, 5],
          raises: 3,
          combos: ['1', '2', '10'],
          unusedDice: 1,
        },
      ];

      let rollConfig;

      beforeEach(() => {
        rollConfig = {
          ...standardRollConfiguration,
          form: {
            ...standardRollConfiguration.form,
            joieDeVivreAdvantage: { checked: true },
          },
        };
      });

      dicesTestsConfigurations.forEach((testConfig) => {
        it(`should have ${
          testConfig.raises
        } raises when roll is ${testConfig.results.join('/')}`, async () => {
          mockTerms[0].results = testConfig.results.map((d) => ({ result: d }));

          await roll(rollConfig);

          expect(global.renderTemplate).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
              raises: testConfig.raises,
              combos: expect.arrayContaining(testConfig.combos),
              unusedDice: testConfig.unusedDice,
            }),
          );
        });
      });
    });

    describe('with addOneToDice', () => {
      const dicesTestsConfigurations = [
        {
          results: [4, 4, 3, 6],
          raises: 2,
          combos: ['5 + 5', '4 + 7'],
          unusedDice: 0,
        },
        { results: [3, 2, 1], raises: 0, combos: [], unusedDice: 3 },
      ];

      let rollConfig;

      beforeEach(() => {
        rollConfig = {
          ...standardRollConfiguration,
          form: {
            ...standardRollConfiguration.form,
            addOneToDice: { checked: true },
          },
        };
      });

      dicesTestsConfigurations.forEach((testConfig) => {
        it(`should have ${
          testConfig.raises
        } raises when roll is ${testConfig.results.join('/')}`, async () => {
          mockTerms[0].results = testConfig.results.map((d) => ({
            result: d,
          }));

          await roll(rollConfig);

          expect(global.renderTemplate).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
              raises: testConfig.raises,
              combos: expect.arrayContaining(testConfig.combos),
              unusedDice: testConfig.unusedDice,
            }),
          );
        });
      });
    });

    describe('with reroll', () => {
      const dicesTestsConfigurations = [
        {
          results: [1, 8],
          raises: 1,
          rerollValue: 0.2,
          combos: ['3 + 8'],
          unusedDice: 0,
        },
        {
          results: [1, 6],
          raises: 0,
          rerollValue: 0.1,
          combos: [],
          unusedDice: 2,
        },
        {
          results: [8, 2, 3],
          raises: 2,
          rerollValue: 0.9,
          combos: ['2 + 8', '10'],
          unusedDice: 0,
        },
      ];

      let rollConfig;

      beforeEach(() => {
        rollConfig = {
          ...standardRollConfiguration,
          rolldata: {
            ...standardRollConfiguration.rolldata,
            reroll: true,
          },
        };
      });

      dicesTestsConfigurations.forEach((testConfig) => {
        it(`should have ${
          testConfig.raises
        } raises when roll is ${testConfig.results.join('/')} and reroll is ${
          testConfig.rerollValue * 10 + 1
        }`, async () => {
          jest
            .spyOn(global.Math, 'random')
            .mockReturnValue(testConfig.rerollValue);
          chooseReroll.mockResolvedValue(testConfig.results.length === 3 ? 1 : 0);
          mockTerms[0].results = testConfig.results.map((d) => ({
            result: d,
          }));

          await roll(rollConfig);

          expect(global.renderTemplate).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
              raises: testConfig.raises,
              combos: expect.arrayContaining(testConfig.combos),
              unusedDice: testConfig.unusedDice,
            }),
          );
        });
      });
    });
  });

  describe('dices number computing', () => {
    beforeEach(() => {
      mockTerms[0].results = ['10', '10'].map((d) => ({ result: d }));
    });

    it('should add skill(1) and trait (4) values', async () => {
      const rollConfig = {
        ...standardRollConfiguration,
        rolldata: {
          ...standardRollConfiguration.rolldata,
          skilldice: 1,
        },
        form: {
          ...standardRollConfiguration.form,
          trait: { value: 4 },
        },
      };

      await roll(rollConfig);

      expect(global.renderTemplate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          dicesNumber: 5,
        }),
      );
    });

    it('should add skill(3) and trait (5) values', async () => {
      const rollConfig = {
        ...standardRollConfiguration,
        rolldata: {
          ...standardRollConfiguration.rolldata,
          skilldice: 3,
        },
        form: {
          ...standardRollConfiguration.form,
          trait: { value: 5 },
        },
      };

      await roll(rollConfig);

      expect(global.renderTemplate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          dicesNumber: 8,
        }),
      );
    });

    describe('with skill (3) and trait (2)', () => {
      let rollConfig;

      beforeEach(() => {
        rollConfig = {
          ...standardRollConfiguration,
          rolldata: {
            ...standardRollConfiguration.rolldata,
            skilldice: 3,
          },
          form: {
            ...standardRollConfiguration.form,
            trait: { value: 2 },
          },
        };
      });

      it('should add bonus dices', async () => {
        rollConfig.form.bonusDice = { value: 3 };
        await roll(rollConfig);

        expect(global.renderTemplate).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            dicesNumber: 8,
          }),
        );
      });

      it('should add 3 bonus if anyone help me', async () => {
        rollConfig.form.useForHelpMe = { value: 1 };
        await roll(rollConfig);

        expect(global.renderTemplate).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            dicesNumber: 8,
          }),
        );
      });

      it('should add 1 die if i spend hero point', async () => {
        rollConfig.form.useForMe = { value: 1 };
        await roll(rollConfig);

        expect(global.renderTemplate).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            dicesNumber: 6,
          }),
        );
      });

      it('should add 1 die if i checked flairDice', async () => {
        rollConfig.form.flairDice = { checked: true };
        await roll(rollConfig);

        expect(global.renderTemplate).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            dicesNumber: 6,
          }),
        );
      });

      it('should add 1 die if i checked interpretationDice', async () => {
        rollConfig.form.interpretationDice = { checked: true };
        await roll(rollConfig);

        expect(global.renderTemplate).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            dicesNumber: 6,
          }),
        );
      });

      it('should add dice for all bonus', async () => {
        rollConfig.form.bonusDice = { value: 1 };
        rollConfig.form.useForHelpMe = { value: 1 };
        rollConfig.form.useForMe = { value: 1 };
        rollConfig.form.flairDice = { checked: true };
        rollConfig.form.interpretationDice = { checked: true };
        await roll(rollConfig);

        expect(global.renderTemplate).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            dicesNumber: 12,
          }),
        );
      });
    });
  });

  describe('spend hero point', () => {
    let rollConfig;

    beforeEach(() => {
      rollConfig = {
        ...standardRollConfiguration,
      };
    });

    it('should throw an error if the not actor enought point', async () => {
      rollConfig.form.useForMe = { value: 3 };
      const result = await roll(rollConfig);

      expect(result).toBeFalsy();

      expect(uiMock.notifications.error).toHaveBeenCalledWith(
        'SVNSEA2E.NotEnoughHero',
      );
      expect(actor.update).not.toHaveBeenCalled();
    });

    it('should update actor to spend hero point', async () => {
      rollConfig.form.useForMe = { value: 1 };
      const result = await roll(rollConfig);

      expect(result).toBeTruthy();

      expect(uiMock.notifications.error).not.toHaveBeenCalled();
      expect(actor.update).toHaveBeenCalled();
    });
  });
});
