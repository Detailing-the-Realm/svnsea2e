import { askGm, registerGmQuery, requestGm } from './gm-query.js';

describe("who runs a player's request", () => {
  const opts = { label: 'Test', warn: () => 'failed' };
  let query;

  beforeEach(() => {
    query = jest.fn(async () => 'done by GM');
    global.ui = { notifications: { warn: jest.fn() } };
  });

  it('the active GM runs it here, with their own id', async () => {
    global.game = { user: { id: 'gm' }, users: { activeGM: { isSelf: true, query } } };
    const runHere = jest.fn(async (payload) => payload);
    await expect(requestGm('q', { a: 1 }, runHere, opts)).resolves.toEqual({ a: 1, userId: 'gm' });
    expect(query).not.toHaveBeenCalled();
  });

  it('a player sends it to the active GM, never runs it here', async () => {
    global.game = { user: { id: 'p1' }, users: { activeGM: { isSelf: false, query } } };
    const runHere = jest.fn();
    await expect(requestGm('q', { a: 1 }, runHere, opts)).resolves.toBe('done by GM');
    expect(query).toHaveBeenCalledWith('q', { a: 1, userId: 'p1' }, { timeout: 15000 });
    expect(runHere).not.toHaveBeenCalled();
  });

  it('with no GM online nothing runs and the player is told', async () => {
    global.game = { user: { id: 'p1' }, users: { activeGM: null } };
    const runHere = jest.fn();
    await requestGm('q', {}, runHere, opts);
    expect(runHere).not.toHaveBeenCalled();
    expect(ui.notifications.warn).toHaveBeenCalledWith('SVNSEA2E.NoGM', { localize: true });
  });

  it('a failed request is shown to the player, not thrown', async () => {
    const fail = jest.fn(async () => {
      throw new Error('timeout');
    });
    global.game = { user: { id: 'p1' }, users: { activeGM: { isSelf: false, query: fail } } };
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(requestGm('q', {}, jest.fn(), opts)).resolves.toBeUndefined();
    expect(ui.notifications.warn).toHaveBeenCalledWith('failed');
    console.error.mockRestore();
  });
});

describe('requests run by the active GM', () => {
  beforeEach(() => {
    global.CONFIG = { queries: {} };
    global.game = { users: { activeGM: { isSelf: true } } };
  });

  it("runs a player's request and the GM's own one at a time, in order", async () => {
    const log = [];
    const slow = async ({ id }) => {
      log.push(`start ${id}`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      log.push(`end ${id}`);
    };
    registerGmQuery('q', slow);
    await Promise.all([CONFIG.queries.q({ id: 1 }, { user: { id: 'p' } }), askGm('q', { id: 2 }, slow)]);
    expect(log).toEqual(['start 1', 'end 1', 'start 2', 'end 2']);
  });

  it('a failed request does not block the next one', async () => {
    const fail = async () => {
      throw new Error('offline');
    };
    await expect(askGm('q', {}, fail)).rejects.toThrow('offline');
    await expect(askGm('q', { id: 2 }, async ({ id }) => id)).resolves.toBe(2);
  });
});
