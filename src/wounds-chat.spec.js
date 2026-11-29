jest.mock('./combat.js', () => ({ updateInitiative: jest.fn(), actorFromRef: jest.fn() }));
import { registerWoundsQuery, resolveWounds } from './wounds-chat.js';

describe('taking Wounds on the GM client', () => {
  let target;
  let message;

  beforeEach(() => {
    const users = new Map([
      ['owner', { id: 'owner' }],
      ['intruder', { id: 'intruder' }],
    ]);
    target = {
      id: 'a1',
      type: 'hero',
      name: 'Isabella',
      system: { initiative: 2, wounds: { value: 0, max: 20 } },
      testUserPermission: (user) => user.id === 'owner',
      update: jest.fn(async () => {}),
    };
    message = {
      getFlag: () => ({ target: 'Actor.a1', wounds: 3, dramatic: 0, result: null }),
      update: jest.fn(async () => {}),
    };
    global.game = { users, messages: new Map([['m1', message]]), actors: new Map([['a1', target]]) };
    global.CONFIG = { queries: {} };
    global.fromUuid = jest.fn(async () => target);
    global.fromUuidSync = () => target;
    global.foundry = { applications: { handlebars: { renderTemplate: jest.fn(async () => '') } } };
  });

  it('trusts the sender Foundry reports, not a userId inside the query data', async () => {
    registerWoundsQuery();
    const query = CONFIG.queries['svnsea2e.wounds'];
    await expect(query({ messageId: 'm1', prevent: 0, userId: 'owner' }, { user: { id: 'intruder' } })).rejects.toThrow(
      'not allowed',
    );
    expect(target.update).not.toHaveBeenCalled();
  });

  it('applies the Wounds once when two requests arrive together', async () => {
    const results = await Promise.allSettled([
      resolveWounds({ messageId: 'm1', prevent: 0, userId: 'owner' }),
      resolveWounds({ messageId: 'm1', prevent: 0, userId: 'owner' }),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
    expect(target.update).toHaveBeenCalledTimes(1);
    expect(target.update).toHaveBeenCalledWith({ 'system.wounds.value': 3 });
  });
});

describe('taking Hits on a ship', () => {
  let ship;
  let hero;
  let message;
  const { updateInitiative } = jest.requireMock('./combat.js');

  beforeEach(() => {
    updateInitiative.mockClear();
    hero = { id: 'h1', type: 'hero', system: { initiative: 2 } };
    ship = {
      id: 's1',
      type: 'ship',
      name: 'Sirena',
      system: {
        initiative: 0,
        damaged: false,
        wounds: { value: 0, max: 20 },
        dwounds: { value: 0, max: 4 },
        crews: [{ name: 'Prua', strength: 5 }],
      },
      testUserPermission: (user) => user.id === 'owner',
      update: jest.fn(async () => {}),
    };
    message = {
      getFlag: () => ({ target: 'Actor.s1', wounds: 3, dramatic: 0, result: null }),
      update: jest.fn(async () => {}),
    };
    global.game = {
      users: new Map([['owner', { id: 'owner', character: hero }]]),
      messages: new Map([['m1', message]]),
      i18n: { localize: (k) => k },
    };
    global.fromUuid = jest.fn(async () => ship);
    global.fromUuidSync = () => ship;
    global.foundry = { applications: { handlebars: { renderTemplate: jest.fn(async () => '') } } };
  });

  it('turns Wounds into Hits on the hull, prevented with the requester Hero Raises', async () => {
    await resolveWounds({ messageId: 'm1', prevent: 1, apply: 'hull', userId: 'owner' });
    expect(updateInitiative).toHaveBeenCalledWith(hero, 1);
    expect(ship.update).toHaveBeenCalledWith({ 'system.wounds.value': 2, 'system.dwounds.value': 0 });
  });

  it('applies the Wounds to the chosen Crew', async () => {
    await resolveWounds({ messageId: 'm1', prevent: 0, apply: '0', userId: 'owner' });
    expect(ship.update).toHaveBeenCalledWith({ 'system.crews': [{ name: 'Prua', strength: 2 }] });
  });

  it('falls back to the hull for an unknown Crew index', async () => {
    await resolveWounds({ messageId: 'm1', prevent: 0, apply: '7', userId: 'owner' });
    expect(ship.update).toHaveBeenCalledWith({ 'system.wounds.value': 3, 'system.dwounds.value': 0 });
  });

  it('lets nobody prevent Hits on a Damaged ship, and the Hit sinks her', async () => {
    Object.assign(ship.system, { damaged: true, wounds: { value: 20, max: 20 }, dwounds: { value: 4, max: 4 } });
    await resolveWounds({ messageId: 'm1', prevent: 3, apply: 'hull', userId: 'owner' });
    expect(updateInitiative).not.toHaveBeenCalled();
    expect(ship.update).toHaveBeenCalledWith(expect.objectContaining({ 'system.sunk': true }));
  });
});
