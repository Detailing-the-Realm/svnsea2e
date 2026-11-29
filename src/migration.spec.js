import { migrateActorData, migrateItemData, missingHardToKillEffect, needsMigration } from './migration';

describe('needsMigration', () => {
  test.each([
    [undefined, '5.0.0', true],
    ['', '5.0.0', true],
    ['4.2.1', '5.0.0', true],
    ['5.0.0', '5.0.0', false],
    ['5.1.0', '5.0.0', false],
    ['5.0.0', '5.1.0-beta', true],
    ['5.1.0-beta', '5.1.0', false],
    ['5.1.0', '5.1.1-beta', true],
  ])('stored %p, system %p -> %p', (stored, current, expected) => {
    expect(needsMigration(stored, current)).toBe(expected);
  });
});

describe('migrateActorData', () => {
  test('renames the legacy rahuris nation under system.', () => {
    const actor = { type: 'playercharacter', system: { nation: 'rahuris' } };
    expect(migrateActorData(actor)).toEqual({ 'system.nation': 'rahuri' });
  });

  test('leaves gameplay values alone', () => {
    const villain = {
      type: 'villain',
      system: { nation: 'castille', wounds: { max: 44 } },
    };
    const danger = { type: 'dangerpts', system: { points: 2 } };
    expect(migrateActorData(villain)).toEqual({});
    expect(migrateActorData(danger)).toEqual({});
  });

  test('every returned key targets system data', () => {
    const actor = { type: 'hero', system: { nation: 'rahuris' } };
    for (const key of Object.keys(migrateActorData(actor))) {
      expect(key.startsWith('system.')).toBe(true);
    }
  });
});

describe('migrateItemData', () => {
  test('returns no update for current items', () => {
    expect(migrateItemData({ type: 'story', system: {} })).toEqual({});
  });
});

describe('missingHardToKillEffect', () => {
  const adv = (over) => ({ type: 'advantage', name: 'Duro da Uccidere', effects: [], ...over });

  test('adds the effect to an old Hard to Kill advantage', () => {
    const effect = missingHardToKillEffect(adv());
    expect(effect.transfer).toBe(true);
    expect(effect.system.changes.map((c) => c.key)).toEqual(
      ['system.hardToKill', 'system.dwounds.max', 'system.wounds.max']);
  });

  test('matches a renamed copy by compendium source and the English name', () => {
    expect(missingHardToKillEffect(adv({ name: 'Tough', _stats: {
      compendiumSource: 'Compendium.svnsea2e.advantages.Item.96f3394083446c79' } }))).not.toBeNull();
    expect(missingHardToKillEffect(adv({ name: ' Hard to Kill ' }))).not.toBeNull();
  });

  test('skips items that already have it or are something else', () => {
    const done = { system: { changes: [{ key: 'system.hardToKill' }] } };
    expect(missingHardToKillEffect(adv({ effects: [done] }))).toBeNull();
    expect(missingHardToKillEffect(adv({ name: 'Mischia' }))).toBeNull();
    expect(missingHardToKillEffect(adv({ type: 'background' }))).toBeNull();
  });
});
