jest.mock('../../wounds-chat.js', () => ({ crewAttack: jest.fn() }));

describe('ship crew add and delete', () => {
  let sheet;
  let ship;
  let actions;

  // Like Foundry: the crew list the sheet reads changes only after the save has finished.
  const saved = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

  beforeAll(() => {
    global.foundry = {
      applications: {
        api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (base) => base, DialogV2: {} },
        sheets: { ActorSheetV2: class {} },
      },
    };
    global.game = { i18n: { localize: (key) => key } };
  });

  beforeEach(() => {
    const { ActorSheetSS2eShip } = require('./ship.js');
    actions = ActorSheetSS2eShip.DEFAULT_OPTIONS.actions;
    ship = {
      id: 's1',
      crewList: [{ name: 'Prua', strength: 5 }],
      update: jest.fn(async (changes) => {
        await saved();
        ship.crewList = changes['system.crews'];
      }),
    };
    ship.system = { toObject: () => ({ crews: ship.crewList.map((c) => ({ ...c })) }) };
    sheet = { actor: ship, isEditable: true };
  });

  it('an Observer, who cannot edit the sheet, changes nothing', async () => {
    sheet.isEditable = false;
    await actions.crewAdd.call(sheet, {}, {});
    await actions.crewDelete.call(sheet, {}, { dataset: { index: '0' } });
    expect(ship.update).not.toHaveBeenCalled();
  });

  it('a second Add click during the save does not drop the first crew', async () => {
    actions.crewAdd.call(sheet, {}, {});
    actions.crewAdd.call(sheet, {}, {});
    await saved(20);
    expect(ship.update).toHaveBeenCalledTimes(1);
    expect(ship.crewList).toHaveLength(2);
  });

  it('a second Delete during the save is ignored, so the crews are not overwritten', async () => {
    ship.crewList = [{ name: 'Prua', strength: 5 }, { name: 'Poppa', strength: 3 }];
    actions.crewDelete.call(sheet, {}, { dataset: { index: '0' } });
    actions.crewDelete.call(sheet, {}, { dataset: { index: '1' } });
    await saved(20);
    expect(ship.crewList.map((c) => c.name)).toEqual(['Poppa']);
  });
});
