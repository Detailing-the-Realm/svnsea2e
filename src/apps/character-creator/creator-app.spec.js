jest.mock('./catalog.js', () => ({ ...jest.requireActual('./catalog.js'), buildCatalog: jest.fn() }));

import fs from 'fs';
import path from 'path';
import { buildCatalog } from './catalog.js';
import { SVNSEA2E } from '../../config.js';
import { buildPayload } from './rules.js';
import manifest from '../../card/sorte-manifest.json';

test('navigation refreshes choices and Arcana draws update the draft', async () => {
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
  global.game = { i18n: { localize: (key) => key, format: (key) => key } };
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

  const testDraw = async () => {
    const dir = path.join(__dirname, '../../packs/arcana');
    const items = fs.readdirSync(dir).filter((file) => file.endsWith('.json'))
      .map((file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')))
      .map((item) => ({ ...item, uuid: `pack.${item._id}` }));
    const catalog = {
      background: [], advantage: [], secretsociety: [],
      virtue: items.filter((item) => item.type === 'virtue'),
      hubris: items.filter((item) => item.type === 'hubris'),
    };
    buildCatalog.mockResolvedValue(catalog);
    global.CONFIG = { SVNSEA2E };
    global.game = { i18n: {
      localize: (key) => key,
      format: (key, data) => !data ? key : `${key}: ${data.card} (${data.orientation}) ${data.type}: ${data.name}`,
    } };
    global.ui = { notifications: { warn: jest.fn() } };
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
    const context = () => app._prepareContext({});
    const ctx = await context();
    ctx.draft.step = 6;
    const cards = manifest.cards.filter((card) => card.arcana === 'major' && card.sort < 20);
    expect(cards).toHaveLength(20);
    const random = jest.spyOn(Math, 'random');
    try {
      for (const field of ['virtue', 'hubris']) {
        for (const [index, card] of cards.entries()) {
          random.mockReturnValue((index + 0.5) / cards.length);
          actions.drawArcana.call(app, {}, { dataset: { field } });
          const current = await context();
          const expected = catalog[field].find((item) => item.flags.svnsea2e.arcana === card.id);
          expect(expected).toBeDefined();
          expect(current.draft[field]).toBe(expected.uuid);
          const step = await app._preparePartContext('step', current, {});
          expect(step.arcanaDraws[field]).toContain(`SORTE.Card.${card.id}`);
          expect(step.arcanaDraws[field]).toContain(field === 'virtue' ? 'SORTE.Card.Upright' : 'SORTE.Card.Reversed');
          expect(step.arcanaDraws[field]).toContain(expected.name);
        }
      }
      let current = await context();
      expect(current.draft.virtue).toBe(catalog.virtue.find((item) => item.flags.svnsea2e.arcana === cards[19].id).uuid);
      expect(buildPayload(current.draft, catalog).items.map((item) => item.uuid))
        .toEqual(expect.arrayContaining([current.draft.virtue, current.draft.hubris]));
      const previousHubris = current.draft.hubris;
      form.handler.call(app, { target: { name: 'virtue' } }, null, { object: { virtue: catalog.virtue[0].uuid } });
      current = await context();
      const step = await app._preparePartContext('step', current, {});
      expect(current.draft.virtue).toBe(catalog.virtue[0].uuid);
      expect(current.draft.hubris).toBe(previousHubris);
      expect(step.arcanaDraws.virtue).toBeUndefined();
      expect(step.arcanaDraws.hubris).toBeDefined();

      catalog.virtue.splice(0, 1);
      actions.drawArcana.call(app, {}, { dataset: { field: 'virtue' } });
      expect(ui.notifications.warn).toHaveBeenCalledWith('SVNSEA2E.Creator.ErrArcanaDraw', { localize: true });
      expect((await context()).draft.virtue).toBe(current.draft.virtue);
    } finally {
      random.mockRestore();
    }
  };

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
  await testDraw();
});
