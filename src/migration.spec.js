import { migrateActorData, migrateCompendium, migrateWorld, missingHardToKillEffect, needsMigration } from './migration';

describe('migrateCompendium', () => {
  it('relocks a pack even when reading it fails, and counts that as one failure', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const pack = {
      metadata: { type: 'Item' },
      collection: 'svnsea2e.test',
      locked: true,
      configure: jest.fn(async () => {}),
      getDocuments: jest.fn(async () => {
        throw new Error('unreadable');
      }),
    };
    expect(await migrateCompendium(pack)).toBe(1);
    expect(pack.configure).toHaveBeenLastCalledWith({ locked: true });
    console.error.mockRestore();
  });
});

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

  test('converts only the normal hearts of a legacy hero and is idempotent', () => {
    const system = { wounds: { value: 11, max: 20 }, dwounds: { value: 3, max: 4 }, woundTrackVersion: 0 };
    const actor = { type: 'hero', system };
    expect(migrateActorData(actor)).toEqual({ 'system.wounds.value': 9, 'system.woundTrackVersion': 1 });
    system.wounds.value = 9;
    system.woundTrackVersion = 1;
    expect(migrateActorData(actor)).toEqual({});
    expect(system.dwounds.value).toBe(3);
  });

  test('every returned key targets system data', () => {
    const actor = { type: 'hero', system: { nation: 'rahuris' } };
    for (const key of Object.keys(migrateActorData(actor))) {
      expect(key.startsWith('system.')).toBe(true);
    }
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

  describe('wound track migration', () => {
    test('migrates unlinked token actors before their base actors', async () => {
      const calls = [];
      const makeActor = (name) => ({
        type: 'hero', name, items: [],
        system: { wounds: { value: 5, max: 20 }, dwounds: { value: 1, max: 4 }, woundTrackVersion: 0 },
        update: jest.fn(async (data) => calls.push([name, data])),
      });
      const base = makeActor('base');
      const synthetic = makeActor('token');
      global.game = {
        system: { version: '5.8.0' },
        actors: [base],
        scenes: [{ name: 'scene', tokens: [{ actorLink: false, actor: synthetic }] }],
        items: [],
        packs: [],
        settings: { set: jest.fn() },
      };
      global.ui = { notifications: { info: jest.fn(), error: jest.fn() } };
      global.foundry = { utils: { isEmpty: (obj) => !Object.keys(obj).length } };

      await migrateWorld();

      expect(calls.map(([name]) => name)).toEqual(['token', 'base']);
      expect(calls[0][1]).toEqual({ 'system.wounds.value': 4, 'system.woundTrackVersion': 1 });
      expect(game.settings.set).toHaveBeenCalledWith('svnsea2e', 'systemMigrationVersion', '5.8.0');
    });
  });

  test('matches the English name, ignoring case and spaces', () => {
    expect(missingHardToKillEffect(adv({ name: ' Hard to Kill ' }))).not.toBeNull();
  });

  test('skips items that already have it or are something else', () => {
    const done = { system: { changes: [{ key: 'system.hardToKill' }] } };
    expect(missingHardToKillEffect(adv({ effects: [done] }))).toBeNull();
    expect(missingHardToKillEffect(adv({ name: 'Mischia' }))).toBeNull();
    expect(missingHardToKillEffect(adv({ type: 'background' }))).toBeNull();
  });
});
