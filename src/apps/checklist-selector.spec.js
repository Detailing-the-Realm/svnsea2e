global.foundry = { applications: { api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (C) => C } } };
const AdvantageSelector = require('./advantage-selector.js').default;
const ChecklistSelector = require('./checklist-selector.js').default;

describe('ChecklistSelector', () => {
  const save = (item, checked) => {
    const app = new AdvantageSelector(item, { title: 't', choices: ['Fama', 'Linguista'] });
    const form = { querySelectorAll: () => checked.map((name) => ({ name })) };
    // Foundry merges DEFAULT_OPTIONS down the class chain at runtime: the handler is the base class's
    return ChecklistSelector.DEFAULT_OPTIONS.form.handler.call(app, {}, form);
  };

  it('keeps stored values that have no checkbox, and saves only the checked ones it showed', async () => {
    const item = { system: { advantages: ['Fama', "sala d'armi"] }, update: jest.fn() };
    await save(item, ['Linguista']);
    expect(item.update).toHaveBeenCalledWith({ 'system.advantages': ["sala d'armi", 'Linguista'] });
  });

  it('marks the stored values as chosen', async () => {
    const app = new AdvantageSelector({ system: { advantages: ['Fama'] } }, { title: 't', choices: ['Fama', 'Linguista'] });
    expect((await app._prepareContext()).choices).toEqual([
      { label: 'Fama', value: 'Fama', chosen: true },
      { label: 'Linguista', value: 'Linguista', chosen: false },
    ]);
  });
});
