import { askGm, registerGmQuery } from './gm-query.js';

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
