jest.mock('../../apps/character-creator/catalog.js', () => ({ buildCatalog: jest.fn() }));
import { SVNSEA2E } from '../../config.js';

test('changing a reward recomputes Acts without discarding completed progress', async () => {
  global.foundry = {
    applications: {
      api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (base) => base },
      sheets: { ItemSheetV2: class {} },
    },
    utils: { expandObject: (flat) => {
      const system = {};
      for (const [key, value] of Object.entries(flat))
        if (key.startsWith('system.')) system[key.slice(7)] = value;
      return { system };
    } },
  };
  global.CONFIG = { SVNSEA2E };
  global.game = { i18n: { localize: (key) => key } };
  global.ui = { notifications: { warn: jest.fn() } };
  require('../../apps/character-creator/catalog.js').buildCatalog.mockResolvedValue({ advantage: [] });
  const { ItemSheetSS2eStory } = require('./story.js');
  const system = {
    status: 'inprogress', rewardType: 'trait', rewardTarget: 'brawn', acts: 3, actsDone: 2,
    toObject() { return { ...this }; },
  };
  const document = {
    system,
    parent: { type: 'playercharacter', system: { nation: '', traits: { brawn: { value: 2 } }, skills: {} }, items: [] },
    update: jest.fn(),
  };
  const handler = ItemSheetSS2eStory.DEFAULT_OPTIONS.form.handler;
  await handler.call({ document, isEditable: true }, { target: { name: 'system.rewardType' } }, null, {
    object: { 'system.rewardType': 'skill', 'system.rewardTarget': 'brawn' },
  });
  expect(document.update).toHaveBeenCalledWith(expect.objectContaining({
    'system.rewardTarget': '', 'system.acts': 0,
  }));
  expect(Object.keys(document.update.mock.calls[0][0])).not.toContain('system.actsDone');

  document.parent.system.traits.brawn.value = 3;
  document.update.mockClear();
  await handler.call({ document, isEditable: true }, { target: { name: 'system.steps' } }, null, {
    object: { 'system.steps': 'New note', 'system.rewardType': 'trait', 'system.rewardTarget': 'brawn' },
  });
  expect(document.update).toHaveBeenCalledWith(expect.objectContaining({ 'system.steps': 'New note' }));
  expect(Object.keys(document.update.mock.calls[0][0])).not.toContain('system.acts');
  expect(Object.keys(document.update.mock.calls[0][0])).not.toContain('system.rewardLabel');

  await handler.call({ document, isEditable: true }, { target: { name: 'system.rewardTarget' } }, null, {
    object: { 'system.rewardType': 'trait', 'system.rewardTarget': 'brawn' },
  });
  expect(document.update).toHaveBeenLastCalledWith(expect.objectContaining({
    'system.acts': 4, 'system.rewardLabel': 'SVNSEA2E.TraitBrawn (3 → 4)',
  }));
  expect(Object.keys(document.update.mock.calls[1][0])).not.toContain('system.actsDone');

  system.rewardLabel = 'SVNSEA2E.TraitBrawn (2 → 3)';
  const base = require('./base.js').ItemSheetSS2e.prototype;
  const prepare = jest.spyOn(base, '_prepareContext').mockResolvedValue({});
  try {
    const sheet = Object.create(ItemSheetSS2eStory.prototype);
    sheet.document = document;
    const context = await sheet._prepareContext({});
    expect(context).toMatchObject({ requiredActs: 3, staleReward: true });
    expect(context.rewardChoices.find((choice) => choice.value === 'brawn').label)
      .toBe('SVNSEA2E.TraitBrawn (2 → 3)');
    document.parent.system.traits.brawn.value = 5;
    const capped = await sheet._prepareContext({});
    expect(capped.rewardChoices).toContainEqual({
      value: 'brawn', label: 'SVNSEA2E.TraitBrawn (2 → 3)', selected: true,
    });
    system.rewardType = 'advantage';
    system.rewardTarget = 'Compendium.missing';
    system.rewardLabel = '';
    global.fromUuid = jest.fn().mockResolvedValue(null);
    const missing = await sheet._prepareContext({});
    expect(missing.rewardChoices).toContainEqual({
      value: 'Compendium.missing', label: 'Compendium.missing', selected: true,
    });
  } finally {
    prepare.mockRestore();
  }
});
