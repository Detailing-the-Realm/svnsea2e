jest.mock('./catalog.js', () => ({ buildCatalog: jest.fn() }));

import fs from 'fs';
import path from 'path';
import { buildCatalog } from './catalog.js';
import { SVNSEA2E } from '../../config.js';

test('navigating back to change nation refreshes traits and background choices', async () => {
  const catalog = {
    background: [
      { uuid: 'bg.ussura', name: 'Ussura', system: { nation: 'ussura', skills: ['aim'], advantages: [] } },
      { uuid: 'bg.eisen', name: 'Eisen', system: { nation: 'eisen', skills: ['ride'], advantages: [] } },
      { uuid: 'bg.base', name: 'Base', system: { skills: ['notice'], advantages: [] } },
    ],
    advantage: [], virtue: [], hubris: [], secretsociety: [],
  };
  buildCatalog.mockResolvedValue(catalog);
  global.CONFIG = { SVNSEA2E };
  global.game = { i18n: { localize: (key) => key } };
  global.foundry = {
    applications: { api: {
      ApplicationV2: class {
        render() {}
        async _prepareContext() { return {}; }
        async _preparePartContext() { return {}; }
      },
      HandlebarsApplicationMixin: (base) => base,
    } },
    utils: { expandObject: (data) => data },
  };
  const CharacterCreatorApp = require('./creator-app.js').default;
  const app = new CharacterCreatorApp();
  const { actions, form } = CharacterCreatorApp.DEFAULT_OPTIONS;
  const change = (data) => form.handler.call(app, {}, null, { object: data });
  const context = () => app._prepareContext({});
  const step = async () => {
    const ctx = await context();
    return app._preparePartContext('step', ctx, {});
  };
  const toggle = (uuid) => actions.toggle.call(app, {}, { dataset: { field: 'backgrounds', key: uuid } });
  const increment = (key) => actions.inc.call(app, {}, {
    dataset: { field: 'traitPoints', key, action: 'inc' },
  });

  await context();
  actions.next.call(app);
  expect((await context()).stepId).toBe('nation');
  change({ nation: 'ussura' });
  change({ nationTrait: 'wits' });
  actions.next.call(app);
  expect((await context()).stepId).toBe('traits');
  expect((await step()).rows.find((row) => row.key === 'wits').total).toBe(3);
  increment('finesse');
  increment('finesse');
  actions.next.call(app);
  expect((await step()).backgrounds.map((b) => b.uuid)).toEqual(['bg.ussura', 'bg.base']);
  toggle('bg.ussura');
  toggle('bg.base');

  actions.goto.call(app, {}, { dataset: { step: '1' } });
  change({ nation: 'eisen' });
  let ctx = await context();
  expect(ctx.draft.nationTrait).toBe('');
  expect(ctx.draft.backgrounds).toEqual(['bg.base']);
  expect(ctx.traits.wits).toBe(2);
  expect(ctx.skills.aim).toBe(0);
  change({ nationTrait: 'brawn' });
  actions.next.call(app);
  expect((await step()).rows.find((row) => row.key === 'brawn').total).toBe(3);
  actions.next.call(app);
  expect((await step()).backgrounds.map((b) => b.uuid)).toEqual(['bg.eisen', 'bg.base']);

  const dir = path.join(__dirname, '../../packs/backgrounds');
  catalog.background = fs.readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')))
    .map((doc) => ({ ...doc, uuid: `pack.${doc._id}` }));
  actions.goto.call(app, {}, { dataset: { step: '1' } });
  change({ nation: 'sarmatia' });
  actions.next.call(app);
  actions.next.call(app);
  const choices = (await step()).backgrounds;
  expect(choices).toHaveLength(40);
  expect(choices.map((b) => b.name)).toEqual(expect.arrayContaining([
    'Macher', 'Mówca', 'Rycerz Ludzi', 'Rycerz Senatu',
    'Poseł (Inviato)', 'Tremtis (Esule)', 'Ussaro Alato', 'Žynys (Veggente)', 'Archeologo',
  ]));
  expect(choices.map((b) => b.name)).not.toContain('Mousquetaire');
});
