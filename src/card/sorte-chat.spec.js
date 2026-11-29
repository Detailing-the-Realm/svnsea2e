jest.mock('./sorte-deck.js', () => ({
  discardSorteCard: jest.fn(),
  drawSorteCards: jest.fn(async () => []),
  getDiscardPile: jest.fn(async () => ({})),
  getHand: jest.fn(async () => ({ id: 'h1' })),
  getSorteDeck: jest.fn(async () => ({ id: 'd1', availableCards: [] })),
  reshuffleSorteDeck: jest.fn(),
  discardPileName: () => 'Discards',
}));
import { registerSorteQuery } from './sorte-chat.js';
import { drawSorteCards, reshuffleSorteDeck } from './sorte-deck.js';

describe('Sorte operations on the GM client', () => {
  const gm = { id: 'gm', isGM: true, name: 'GM' };
  const player = { id: 'p1', isGM: false, name: 'Player' };
  let query;

  beforeEach(() => {
    const message = { author: player, getFlag: () => ({ sorteId: 'major-00-the-fool', hand: 'h1', card: 'c1' }) };
    global.game = { users: new Map([['gm', gm], ['p1', player]]), messages: new Map([['m1', message]]) };
    global.CONFIG = { queries: {} };
    registerSorteQuery();
    query = CONFIG.queries['svnsea2e.sorte'];
  });

  it('a player cannot reshuffle by putting the GM id in the query data', async () => {
    await expect(query({ action: 'reshuffle', messageId: 'm1', userId: 'gm' }, { user: player })).rejects.toThrow(
      'only the GM reshuffles',
    );
    expect(reshuffleSorteDeck).not.toHaveBeenCalled();
  });

  it('runs two draws one after the other, so the first-use deck is created once', async () => {
    const { getSorteDeck } = jest.requireMock('./sorte-deck.js');
    let running = 0;
    let overlapped = false;
    getSorteDeck.mockImplementation(async () => {
      overlapped ||= running > 0;
      running++;
      await new Promise((r) => setTimeout(r, 5));
      running--;
      return { id: 'd1', availableCards: [] };
    });
    const results = await Promise.allSettled([query({ action: 'draw' }, { user: player }), query({ action: 'draw' }, { user: gm })]);
    expect(overlapped).toBe(false);
    // The first failure (empty deck) does not block the second one
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(getSorteDeck).toHaveBeenCalledTimes(2);
    getSorteDeck.mockImplementation(async () => ({ id: 'd1', availableCards: [] }));
  });

  it('an empty deck fails with a message the player can read, before drawing', async () => {
    await expect(query({ action: 'draw' }, { user: player })).rejects.toThrow('SORTE.Deck.Empty');
    expect(drawSorteCards).not.toHaveBeenCalled();
  });
});
