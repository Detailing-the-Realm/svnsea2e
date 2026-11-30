jest.mock('./catalog.js', () => ({ ...jest.requireActual('./catalog.js'), buildCatalog: jest.fn() }));

import { buildCatalog } from './catalog.js';
import { suggestBuild } from './suggest-dialog.js';

test('shows blocking errors and does not offer to apply an invalid suggestion', async () => {
  const backgrounds = [
    { name: 'Eisen', type: 'background', system: { nation: 'eisen', skills: [], advantages: [] } },
    { name: 'Castille', type: 'background', system: { nation: 'castille', skills: [], advantages: [] } },
  ];
  const items = backgrounds.map((b) => ({ ...b, toObject: () => b }));
  const catalog = {
    background: backgrounds.map((b, i) => ({ ...b, uuid: `bg.${i}` })),
    advantage: [{ uuid: 'adv.1', name: 'Advantage', system: { cost: { normal: 1 } } }],
    virtue: [], hubris: [], secretsociety: [],
  };
  buildCatalog.mockResolvedValue(catalog);
  global.CONFIG = { SVNSEA2E: { nations: { eisen: 'eisen' }, traits: {}, skills: {} } };
  global.game = { i18n: { localize: (key) => key, format: (key) => key } };
  global.foundry = { applications: {
    handlebars: { renderTemplate: jest.fn(async () => '') },
    api: { DialogV2: { wait: jest.fn(async () => 'apply') } },
  } };
  const actor = {
    items, system: { nation: 'eisen', traits: {}, skills: {} },
    update: jest.fn(), createEmbeddedDocuments: jest.fn(),
  };

  await suggestBuild(actor);

  const context = foundry.applications.handlebars.renderTemplate.mock.calls[0][1];
  const dialog = foundry.applications.api.DialogV2.wait.mock.calls[0][0];
  expect(context.blockingErrors).toContain('SVNSEA2E.Creator.ErrBackgroundNation');
  expect(dialog.buttons.map((button) => button.action)).not.toContain('apply');
  expect(actor.update).not.toHaveBeenCalled();
});

test('does not offer to apply when the actor already has three Backgrounds', async () => {
  const backgrounds = ['One', 'Two', 'Three'].map((name, i) => ({
    id: `bg.${i}`, name, type: 'background', system: { nation: 'eisen', skills: [], advantages: [] },
    toObject() { return this; },
  }));
  buildCatalog.mockResolvedValue({
    background: backgrounds, advantage: [{ uuid: 'adv.1', name: 'Advantage', system: { cost: { normal: 1 } } }],
    virtue: [], hubris: [], secretsociety: [],
  });
  global.CONFIG = { SVNSEA2E: { nations: { eisen: 'eisen' }, traits: {}, skills: {} } };
  global.game = { i18n: { localize: (key) => key, format: (key) => key } };
  global.foundry = { applications: {
    handlebars: { renderTemplate: jest.fn(async () => '') },
    api: { DialogV2: { wait: jest.fn(async () => 'apply') } },
  } };
  const actor = {
    items: backgrounds, system: { nation: 'eisen', traits: {}, skills: {} },
    update: jest.fn(), createEmbeddedDocuments: jest.fn(),
  };
  await suggestBuild(actor);
  expect(foundry.applications.handlebars.renderTemplate.mock.calls[0][1].blockingErrors)
    .toContain('SVNSEA2E.Suggest.ErrTooManyBackgrounds');
  expect(foundry.applications.api.DialogV2.wait.mock.calls[0][0].buttons.map((button) => button.action))
    .not.toContain('apply');
  expect(actor.update).not.toHaveBeenCalled();
});

test.each([false, true])('links restored advantages and rolls them back on update failure: %s', async (fail) => {
  const backgrounds = ['One', 'Two'].map((name, i) => ({
    id: `bg.${i}`, name, type: 'background',
    system: { nation: 'eisen', skills: [], advantages: i ? [] : ['Missing'] },
    toObject() { return this; },
  }));
  const advantage = { uuid: 'adv.missing', name: 'Missing', type: 'advantage', system: { cost: { normal: 1 } } };
  buildCatalog.mockResolvedValue({
    background: backgrounds, advantage: [advantage], virtue: [], hubris: [], secretsociety: [],
  });
  global.CONFIG = { SVNSEA2E: { nations: { eisen: 'eisen' }, traits: {}, skills: {} } };
  global.game = { i18n: { localize: (key) => key, format: (key) => key } };
  global.foundry = {
    applications: {
      handlebars: { renderTemplate: jest.fn(async () => '') },
      api: { DialogV2: { wait: jest.fn(async () => 'apply') } },
    },
    utils: {
      randomID: () => 'created-id',
      mergeObject: (data, changes) => ({ ...data, ...changes }),
      expandObject: (data) => data,
    },
  };
  global.fromUuid = jest.fn(async () => ({ toObject: () => ({ ...advantage }) }));
  global.ui = { notifications: { info: jest.fn(), error: jest.fn() } };
  const actor = {
    items: backgrounds, system: { nation: 'eisen', traits: {}, skills: {} },
    createEmbeddedDocuments: jest.fn(async () => [{ id: 'created-id' }]),
    deleteEmbeddedDocuments: jest.fn(),
    update: fail ? jest.fn().mockRejectedValue(new Error('update failed')) : jest.fn(),
  };
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await suggestBuild(actor);
    expect(actor.createEmbeddedDocuments).toHaveBeenCalledWith('Item', [
      expect.objectContaining({
        _id: 'created-id', flags: { svnsea2e: { grantedByBackground: 'bg.0' } },
      }),
    ], { keepId: true });
    if (fail) {
      expect(actor.deleteEmbeddedDocuments).toHaveBeenCalledWith('Item', ['created-id']);
      expect(ui.notifications.error).toHaveBeenCalled();
    } else {
      expect(actor.deleteEmbeddedDocuments).not.toHaveBeenCalled();
      expect(ui.notifications.info).toHaveBeenCalled();
    }
  } finally {
    error.mockRestore();
  }
});
