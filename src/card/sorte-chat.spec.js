jest.mock('./sorte-deck.js', () => ({
  discardSorteCard: jest.fn(),
  drawSorteCards: jest.fn(async () => []),
  getDiscardPile: jest.fn(async () => ({})),
  getHand: jest.fn(async () => ({ id: 'h1' })),
  getSorteDeck: jest.fn(async () => ({ id: 'd1', availableCards: [] })),
  reshuffleSorteDeck: jest.fn(),
  discardPileName: () => 'Discards',
  flagOf: (doc, key) => doc.getFlag('svnsea2e', key),
}));
import { registerSorteQuery } from './sorte-chat.js';
import { drawSorteCards, reshuffleSorteDeck } from './sorte-deck.js';

describe('Sorte operations on the GM client', () => {
  const gm = { id: 'gm', isGM: true, name: 'GM' };
  const player = { id: 'p1', isGM: false, name: 'Player' };
  const other = { id: 'p2', isGM: false, name: 'Other' };
  let query;

  beforeEach(() => {
    const message = { author: player, getFlag: () => ({ sorteId: 'major-00-the-fool', hand: 'h2', card: 'c1' }) };
    // The GM passed p1's card to p2: hand h2 now belongs to p2.
    const hand = { id: 'h2', cards: new Map([['c1', { id: 'c1' }]]), testUserPermission: (u) => u.id === 'p2' };
    global.game = {
      users: new Map([['gm', gm], ['p1', player], ['p2', other]]),
      messages: new Map([['m1', message]]),
      cards: new Map([['h2', hand]]),
    };
    global.CONFIG = { queries: {} };
    registerSorteQuery();
    query = CONFIG.queries['svnsea2e.sorte'];
  });

  it('after a pass, the drawer can no longer act on the card and the new holder can', async () => {
    const { discardSorteCard } = jest.requireMock('./sorte-deck.js');
    await expect(query({ action: 'discard', messageId: 'm1' }, { user: player })).rejects.toThrow('not allowed');
    expect(discardSorteCard).not.toHaveBeenCalled();
    game.messages.get('m1').update = jest.fn();
    global.foundry = { applications: { handlebars: { renderTemplate: async () => '' } } };
    game.i18n = { localize: (k) => k, has: () => false };
    await query({ action: 'discard', messageId: 'm1' }, { user: other });
    expect(discardSorteCard).toHaveBeenCalledTimes(1);
  });

  it('a player cannot reshuffle by putting the GM id in the query data', async () => {
    await expect(query({ action: 'reshuffle', messageId: 'm1', userId: 'gm' }, { user: other })).rejects.toThrow(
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
