// Stub foundry.data.fields: the models only need the classes to exist at import time.
global.foundry = {
  abstract: { TypeDataModel: class {} },
  data: { fields: new Proxy({}, { get: () => class {} }) },
};
const { HeroModel } = require('./heroModel');
const { PlayerModel } = require('./playerModel');

/** Run the base -> effects -> derived order Foundry uses. */
function prepare(Model, dw, effects = {}) {
  const m = Object.assign(new Model(), { dwounds: { value: dw } });
  m.prepareBaseData();
  Object.assign(m, effects);
  m.prepareDerivedData();
  return m;
}

describe.each([HeroModel, PlayerModel])('%p wound effects', (Model) => {
  test('without Duro da Uccidere 4 FD is Helpless', () => {
    expect(prepare(Model, 4)).toMatchObject({ hardToKill: false, helpless: true, villainBonus: 2 });
  });

  test('the Duro da Uccidere effect shifts Helpless to the 5th FD', () => {
    expect(prepare(Model, 4, { hardToKill: true })).toMatchObject({ helpless: false, villainBonus: 3 });
    expect(prepare(Model, 5, { hardToKill: true }).helpless).toBe(true);
  });

  test('prepareBaseData clears a flag left by a removed effect', () => {
    const m = prepare(Model, 4, { hardToKill: true });
    m.prepareBaseData();
    m.prepareDerivedData();
    expect(m.helpless).toBe(true);
  });
});

test('PlayerModel keeps the Hero schema and adds player resources', () => {
  const keys = Object.keys(PlayerModel.defineSchema());
  expect(keys).toEqual(expect.arrayContaining([...Object.keys(HeroModel.defineSchema()), 'heropts', 'wealth']));
});
