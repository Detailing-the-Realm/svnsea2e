import { migrateActorData, migrateItemData, needsMigration } from './migration';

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
