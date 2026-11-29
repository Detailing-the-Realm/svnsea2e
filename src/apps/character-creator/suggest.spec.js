import fs from 'fs';
import path from 'path';
import { validate, SKILL_CAP, SKILL_POINTS, ADVANTAGE_POINTS, TRAITS, SKILLS } from './rules';
import { suggest, buildApplyPlan, ARCHETYPE_IDS, SUGGEST_NATIONS, SUGGEST_TRAIT_MAX } from './suggest';

const loadPack = (dir, type) => {
  const root = path.join(__dirname, '../../packs', dir);
  return fs
    .readdirSync(root)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')))
    .map((doc) => ({ uuid: `pack.${doc._id}`, name: doc.name, type, system: doc.system }));
};
const catalog = {
  background: loadPack('backgrounds', 'background'),
  advantage: loadPack('advantages', 'advantage'),
  virtue: [],
  hubris: [],
  secretsociety: [],
};

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const stepErrors = (s) => validate(s.draft, s.catalog).filter((e, i) => i >= 1 && i <= 5).flat();

describe('suggest', () => {
  test.each(ARCHETYPE_IDS.flatMap((a) => SUGGEST_NATIONS.map((n) => [a, n])))(
    '%s / %s follows the creation rules',
    (archetype, nation) => {
      const s = suggest({ nation, archetype, catalog });
      expect(stepErrors(s)).toEqual([]);
      expect(Math.max(...Object.values(s.traits))).toBeLessThanOrEqual(SUGGEST_TRAIT_MAX);
      expect(sum(s.traits)).toBe(10 + 1 + 2);
      expect(s.backgrounds).toHaveLength(2);
      const ranks = sum(s.skills) - SKILL_POINTS;
      expect(ranks).toBe(s.backgrounds.reduce((n, b) => n + b.system.skills.length, 0));
      expect(Math.max(...Object.values(s.skills))).toBeLessThanOrEqual(SKILL_CAP);
      expect(Object.values(s.skills).filter((v) => v === SKILL_CAP).length).toBeGreaterThanOrEqual(2);
      expect(s.spent.advantages).toBeLessThanOrEqual(ADVANTAGE_POINTS);
    },
  );

  test('the nation bonus goes on one of the nation traits', () => {
    const s = suggest({ nation: 'eisen', archetype: 'duelist', catalog });
    expect(['brawn', 'resolve']).toContain(s.bonusTrait);
  });

  test('a seed is reproducible and a variant differs', () => {
    const pick = (seed) => JSON.stringify(suggest({ nation: 'montaigne', archetype: 'courtier', seed, catalog }).draft);
    expect(pick(0)).toBe(pick(0));
    expect(pick(3)).toBe(pick(3));
    expect(new Set([0, 1, 2, 3, 4].map(pick)).size).toBeGreaterThan(1);
  });

  test('variants stay valid', () => {
    for (const seed of [1, 2, 3, 4, 5, 6])
      expect(stepErrors(suggest({ nation: 'vodacce', archetype: 'investigator', seed, catalog }))).toEqual([]);
  });

  test('keeps the Backgrounds the actor owns and completes up to two', () => {
    const duellante = catalog.background.find((b) => b.name === 'Duellante');
    const s = suggest({ nation: 'montaigne', catalog, owned: { backgrounds: [duellante] } });
    expect(s.backgrounds[0]).toMatchObject({ name: 'Duellante', owned: true });
    expect(s.backgrounds).toHaveLength(2);
    expect(s.archetype).toBe('duelist');
    expect(stepErrors(s)).toEqual([]);
  });

  test('the points of advantages the actor already holds come off the budget', () => {
    const held = catalog.advantage.find((a) => a.system.cost.normal === 3);
    const s = suggest({ nation: 'castille', archetype: 'explorer', catalog, owned: { advantages: [held] } });
    expect(s.spent.held).toBe(3);
    expect(s.spent.advantages).toBeLessThanOrEqual(ADVANTAGE_POINTS - 3);
    expect(s.bought.map((a) => a.name)).not.toContain(held.name);
  });

  test('without compendium content it still suggests Traits and Skills', () => {
    const s = suggest({ nation: 'avalon', archetype: 'duelist', catalog: { ...catalog, background: [], advantage: [] } });
    expect(s.backgrounds).toEqual([]);
    expect(sum(s.skills)).toBe(SKILL_POINTS);
    expect(sum(s.traits)).toBe(13);
    expect(s.blockingErrors).toContain('SVNSEA2E.Creator.ErrTwoBackgrounds');
  });

  test('reports incompatible owned backgrounds as blocking errors', () => {
    const hexe = catalog.background.find((b) => b.name === 'Hexe');
    const porte = catalog.background.find((b) => b.name === 'Sorcier Porté');
    const s = suggest({ nation: 'eisen', catalog, owned: { backgrounds: [hexe, porte] } });
    expect(s.blockingErrors).toContain('SVNSEA2E.Creator.ErrBackgroundNation');
  });

  test('reports an existing advantage budget overrun', () => {
    const costly = { name: 'Costly', system: { cost: { normal: 6 } } };
    const s = suggest({ nation: 'eisen', catalog, owned: { advantages: [costly] } });
    expect(s.blockingErrors).toContain('SVNSEA2E.Creator.ErrAdvantagePoints');
  });

  test('counts only the copies of a stackable advantage granted by Backgrounds as free', () => {
    const hexe = catalog.background.find((b) => b.name === 'Hexe');
    const other = catalog.background.find((b) => b.name === 'Cacciatore');
    const sorcery = catalog.advantage.find((a) => a.name === 'Stregoneria');
    const s = suggest({
      nation: 'eisen', catalog,
      owned: { backgrounds: [hexe, other], advantages: [sorcery, sorcery, sorcery] },
    });
    expect(s.spent.held).toBe(2);
    expect(s.spent.held + s.spent.advantages).toBeLessThanOrEqual(ADVANTAGE_POINTS);
    const overBudget = suggest({
      nation: 'eisen', catalog,
      owned: { backgrounds: [hexe, other], advantages: Array(5).fill(sorcery) },
    });
    expect(overBudget.spent.held).toBe(6);
    expect(overBudget.blockingErrors).toContain('SVNSEA2E.Creator.ErrAdvantagePoints');
  });

  test('blocks suggestions when the actor already has more than two Backgrounds', () => {
    const s = suggest({ nation: 'eisen', catalog, owned: { backgrounds: catalog.background.slice(0, 3) } });
    expect(s.blockingErrors).toContain('SVNSEA2E.Suggest.ErrTooManyBackgrounds');
  });
});

describe('buildApplyPlan', () => {
  let n = 0;
  const newId = () => `id${n++}`;

  test('writes every trait and skill and only the missing items', () => {
    const s = suggest({ nation: 'montaigne', archetype: 'duelist', catalog });
    const plan = buildApplyPlan(s, {}, { setNation: true, newId });
    for (const t of TRAITS) expect(plan.system[`traits.${t}.value`]).toBe(s.traits[t]);
    for (const k of SKILLS) expect(plan.system[`skills.${k}.value`]).toBe(s.skills[k]);
    expect(plan.system.nation).toBe('montaigne');
    expect(plan.items.filter((i) => !i.changes).length).toBe(s.bought.length);

    const owned = { backgrounds: s.backgrounds, advantages: [...s.free, ...s.bought] };
    const again = buildApplyPlan(s, owned, { newId });
    expect(again.items).toEqual([]);
    expect(again.system.nation).toBeUndefined();
  });

  test('a new Background records the free advantages it gives', () => {
    const s = suggest({ nation: 'castille', archetype: 'explorer', catalog });
    const plan = buildApplyPlan(s, {}, { newId });
    const recorded = plan.items.flatMap((i) => i.changes?.flags?.svnsea2e?.addedAdvantages ?? []);
    const created = plan.items.filter((i) => i.changes?._id).map((i) => i.changes._id);
    expect(recorded.sort()).toEqual(created.sort());
  });

  test('only adds missing copies of a stackable background advantage', () => {
    const hexe = catalog.background.find((b) => b.name === 'Hexe');
    const sorcery = catalog.advantage.find((a) => a.name === 'Stregoneria');
    const other = catalog.background.find((b) => b.name !== 'Hexe'
      && ['eisen', 'none'].includes(b.system.nation)
      && !b.system.advantages.includes('Stregoneria'));
    const owned = { backgrounds: [{ ...hexe, id: 'existing-hexe' }, { ...other, id: 'existing-other' }], advantages: [sorcery, sorcery] };
    const s = suggest({ nation: 'eisen', catalog, owned });
    const plan = buildApplyPlan(s, owned, { newId });
    expect(plan.items.filter((item) => item.uuid === sorcery.uuid)).toHaveLength(0);

    const oneOwned = { ...owned, advantages: [sorcery] };
    const partial = buildApplyPlan(s, oneOwned, { newId });
    expect(partial.items.filter((item) => item.uuid === sorcery.uuid)).toHaveLength(1);
    expect(partial.items.find((item) => item.uuid === sorcery.uuid).changes.flags.svnsea2e.grantedByBackground)
      .toBe('existing-hexe');
  });
});
