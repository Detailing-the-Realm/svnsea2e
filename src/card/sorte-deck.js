// Foundry glue for the Carte della Sorte: the world deck, the discard pile and each player's hand.
// Draws, passes and reshuffles use the native Cards API (draw, pass, recall, shuffle). Card identity is the
// flag svnsea2e.sorteId, because Foundry gives a card a new id each time it moves between Cards documents.
import { orientation } from './sorte-deck-logic.js';

export const SORTE_PACK = 'svnsea2e.sorte-deck';

export const flagOf = (doc, key) => doc.getFlag('svnsea2e', key);

/** The world deck: the GM's copy of the compendium deck, created on first use. */
export async function getSorteDeck() {
  const existing = game.cards.find((c) => c.type === 'deck' && flagOf(c, 'sorteDeck'));
  if (existing) return existing;
  if (!game.user.isGM) return null;
  const pack = game.packs.get(SORTE_PACK);
  const [source] = await pack.getDocuments();
  return game.cards.importFromCompendium(pack, source.id, { flags: { svnsea2e: { sorteDeck: true } } });
}

export const discardPileName = () => game.i18n.localize('SORTE.Pile.Discard');

/** The discard pile ("Scarti della Sorte"). */
export async function getDiscardPile(name) {
  const existing = game.cards.find((c) => c.type === 'pile' && flagOf(c, 'sorteDiscard'));
  if (existing || !game.user.isGM) return existing ?? null;
  return Cards.create({
    name,
    type: 'pile',
    flags: { svnsea2e: { sorteDiscard: true } },
  });
}

/** A player's hand. The owner can see and act on it; other players see nothing. */
export async function getHand(user, name) {
  const existing = game.cards.find((c) => c.type === 'hand' && flagOf(c, 'sorteHand') === user.id);
  if (existing || !game.user.isGM) return existing ?? null;
  return Cards.create({
    name,
    type: 'hand',
    ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE, [user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
    flags: { svnsea2e: { sorteHand: user.id } },
  });
}

/** Draws `count` cards from the deck into `hand` and sets each one's orientation. Returns the drawn cards. */
export async function drawSorteCards(deck, hand, count = 1, random = Math.random) {
  const before = new Set(hand.cards.map((c) => c.id));
  await hand.draw(deck, count);
  const drawn = hand.cards.filter((c) => !before.has(c.id));
  const turned = orientation(drawn.length, random);
  await hand.updateEmbeddedDocuments(
    'Card',
    drawn.map((card, i) => ({ _id: card.id, 'flags.svnsea2e.reversed': turned[i] })),
  );
  return drawn;
}

/** Moves a card from its hand to the discard pile. */
export async function discardSorteCard(hand, pile, card) {
  await hand.pass(pile, [card.id]);
}

/** Gathers the discard pile back into the deck and shuffles it. */
export async function reshuffleSorteDeck(deck, pile) {
  await pile.recall();
  await deck.shuffle();
}
