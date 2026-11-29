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
