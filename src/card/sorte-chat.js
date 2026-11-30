// Interactive chat cards for the Carte della Sorte: a drawn card with Reveal, Interpret, Discard,
// Pass to and Reshuffle. Operations on the shared deck, the discard pile and other hands run on the GM's
// client: a player's click becomes a query to the active GM, which checks who asked before it acts.
import { isFreshReveal, serializeSorteDraw, sorteMeaningKeys } from './sorte-deck-logic.js';
import { registerGmQuery, requestGm } from '../gm-query.js';
import {
  discardSorteCard,
  drawSorteCards,
  flagOf,
  getDiscardPile,
  getHand,
  getSorteDeck,
  reshuffleSorteDeck,
  discardPileName,
} from './sorte-deck.js';

const TEMPLATE = 'systems/svnsea2e/templates/chats/sorte-draw.hbs';
const ASSETS = 'systems/svnsea2e/assets/cards/sorte';
const QUERY = 'svnsea2e.sorte';

/** Renders the chat card from its state (the state lives in the message flags, shared by everyone). */
export function renderSorteDraw(state) {
  const keys = sorteMeaningKeys({ id: state.sorteId, arcana: state.arcana });
  const meaningKey = keys && (state.reversed ? keys.hubris : keys.virtue);
  const hasMeaning = Boolean(meaningKey && game.i18n.has(meaningKey));
  return foundry.applications.handlebars.renderTemplate(TEMPLATE, {
    ...state,
    name: game.i18n.localize(`SORTE.Card.${state.sorteId}`),
    face: `${ASSETS}/${state.sorteId}.webp`,
    back: `${ASSETS}/back.webp`,
    orientation: game.i18n.localize(state.reversed ? 'SORTE.Card.Reversed' : 'SORTE.Card.Upright'),
    meaningLabel: game.i18n.localize(state.reversed ? 'SORTE.Card.Hubris' : 'SORTE.Card.Virtue'),
    meaning: hasMeaning ? game.i18n.localize(meaningKey) : '',
    isMajor: state.arcana === 'major',
  });
}

/** Plays the optional Major Arcana sound on this client. A missing or broken file stays silent. */
export function playArcanaSound() {
  try {
    const src = game.settings.get('svnsea2e', 'sorteArcanaSoundPath');
    if (!src || !game.settings.get('svnsea2e', 'playSorteArcanaSound')) return;
    Promise.resolve(foundry.audio.AudioHelper.play({ src, volume: 0.5, autoplay: true, loop: false }, false)).catch(
      () => {},
    );
  } catch {
    // Sound is decoration: never let it break the reveal.
  }
}

/**
 * Plays the reveal on a card element: flips it from the back to the face, and for a Major Arcana adds the
 * golden glow and the sound. The face is in the DOM already, so the flip starts from `.is-flipped`.
 */
export function playSorteReveal(card) {
  if (!card) return;
  card.classList.add('is-flipped');
  // The hook can run before Foundry puts the card in the page: wait until it is there, so the turn animates.
  let frames = 0;
  const unflip = () => {
    if (!card.isConnected && ++frames < 30) return requestAnimationFrame(unflip);
    requestAnimationFrame(() => card.classList.remove('is-flipped'));
  };
  requestAnimationFrame(unflip);
  if (!card.classList.contains('is-major-arcana')) return;
  card.classList.add('is-glowing');
  // A timer, not animationend: with reduced motion no animation runs and the class would stay.
  // Keep it longer than the 1.2s majorArcanaGlow in _sorte.scss.
  setTimeout(() => card.classList.remove('is-glowing'), 1300);
  playArcanaSound();
}

const seenFaceDown = new Set();

/** Runs on every render of a message: animates the card only on the render that reveals it. */
export function animateSorteReveal(message, html) {
  const state = message.getFlag('svnsea2e', 'sorteDraw');
  if (!state || !isFreshReveal(seenFaceDown, message.id, state.revealed)) return;
  playSorteReveal(html.querySelector('.sorte-card'));
}

/** Posts a drawn card (a Card in `hand`, drawn from `deck`) as an interactive chat message by `author`. */
export async function postSorteDraw({ card, deck, hand, author }) {
  const state = {
    sorteId: flagOf(card, 'sorteId'),
    arcana: card.system.arcana,
    suit: card.system.suit,
    ...serializeSorteDraw({ deckId: deck.id, cardId: card.id, reversed: flagOf(card, 'reversed') }),
    hand: hand.id,
    revealed: false,
    discarded: false,
  };
  return ChatMessage.create({
    author: author.id,
    content: await renderSorteDraw(state),
    style: CONST.CHAT_MESSAGE_STYLES.OTHER,
    speaker: ChatMessage.getSpeaker({ user: author }),
    flags: { svnsea2e: { sorteDraw: state } },
  });
}

/** The GM and the owner of the hand holding the card can act on it: a passed card follows its new hand. */
const canActOn = (message, user) =>
  user.isGM ||
  Boolean(game.cards.get(message.getFlag('svnsea2e', 'sorteDraw')?.hand)?.testUserPermission(user, 'OWNER'));

/** Hides the buttons that this user cannot use on this card. Runs on every render of the message. */
export function hideSorteActions(message, html) {
  const state = message.getFlag('svnsea2e', 'sorteDraw');
  if (!state) return;
  html.querySelectorAll('[data-sorte-action]').forEach((button) => {
    const action = button.dataset.sorteAction;
    const hide =
      (action !== 'interpret' && !canActOn(message, game.user)) ||
      (action === 'interpret' && !state.revealed) ||
      (action === 'reveal' && state.revealed) ||
      ((action === 'reshuffle' || action === 'pass') && !game.user.isGM) ||
      ((action === 'discard' || action === 'pass') && state.discarded);
    if (hide) button.remove();
  });
}

/** Delegated click handler for the buttons of Sorte chat cards. */
export function sorteChatHandler() {
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-sorte-action]');
    if (button) onSorteAction(event, button);
  });
}

/** Registers the query that the GM's client answers for player requests. Call once in `init`. */
export function registerSorteQuery() {
  registerGmQuery(QUERY, queued);
}

let queue = Promise.resolve();

/**
 * The GM runs one operation at a time: two first draws arriving together would otherwise both find
 * "no deck yet" (or "no hand yet") and create two.
 */
function queued(payload) {
  const run = queue.then(() => runSorteOperation(payload));
  queue = run.catch(() => {}); // one failed operation must not block the next ones
  return run;
}

/** Draws one card from the deck into the requester's hand and posts it to chat. */
export function drawSorteToChat() {
  return request({ action: 'draw' });
}

async function onSorteAction(event, button) {
  event.preventDefault();
  const action = button.dataset.sorteAction;

  // Interpret only opens the meaning on this screen, so anyone can use it.
  if (action === 'interpret') {
    button.closest('.sorte-draw')?.classList.toggle('is-open');
    return;
  }
  const messageId = button.closest('[data-message-id]')?.dataset.messageId;
  if (action === 'pass') {
    const targetUserId = await pickPlayer();
    if (!targetUserId) return;
    return request({ action, messageId, targetUserId });
  }
  return request({ action, messageId });
}

/** Runs on the requester's client. The GM runs the operation itself; a player asks the active GM. */
async function request(data) {
  if (!game.user.isGM && !game.users.activeGM) return ui.notifications.warn('SORTE.Permission.NoGM', { localize: true });
  return requestGm(QUERY, data, queued, {
    label: 'Sorte operation',
    // Errors meant for the user carry a translation key; anything else reads as a permission problem.
    warn: (err) => game.i18n.localize(game.i18n.has(err?.message) ? err.message : 'SORTE.Permission.Denied'),
  });
}

/** The operation, executed by the GM. Checks the requester before acting on the shared documents. Exported for tests. */
export async function runSorteOperation({ action, messageId, targetUserId, userId }) {
  const requester = game.users.get(userId);
  if (!requester) throw new Error('unknown requester');

  if (action === 'draw') {
    const deck = await getSorteDeck();
    const hand = await getHand(requester, requester.name);
    if (!deck || !hand) throw new Error('deck or hand missing');
    if (!deck.availableCards.length) throw new Error('SORTE.Deck.Empty');
    const [card] = await drawSorteCards(deck, hand, 1);
    return postSorteDraw({ card, deck, hand, author: requester });
  }

  const message = game.messages.get(messageId);
  if (!message) throw new Error('message not found');
  if (!canActOn(message, requester)) throw new Error('not allowed');
  const state = message.getFlag('svnsea2e', 'sorteDraw');

  if (action === 'reveal') return update(message, { ...state, revealed: true });
  if (action === 'discard') return discard(message, state);
  if (action === 'pass') {
    if (!requester.isGM) throw new Error('only the GM passes cards');
    return pass(message, state, targetUserId);
  }
  if (action === 'reshuffle') {
    if (!requester.isGM) throw new Error('only the GM reshuffles');
    const deck = await getSorteDeck();
    const pile = await getDiscardPile(discardPileName());
    if (deck && pile) await reshuffleSorteDeck(deck, pile);
    return;
  }
  throw new Error(`unknown action ${action}`);
}

/** Writes the new state to the message and re-renders its content for everyone. */
async function update(message, state) {
  const content = await renderSorteDraw(state);
  return message.update({ content, 'flags.svnsea2e.sorteDraw': state });
}

async function discard(message, state) {
  const hand = game.cards.get(state.hand);
  const card = hand?.cards.get(state.card);
  if (!card) throw new Error('card not in hand');
  const pile = await getDiscardPile(discardPileName());
  // The chat card is saved first. If the move fails, the old state comes back, so the buttons work again.
  await update(message, { ...state, discarded: true });
  try {
    await discardSorteCard(hand, pile, card);
  } catch (err) {
    await update(message, state);
    throw err;
  }
}

async function pass(message, state, targetUserId) {
  const hand = game.cards.get(state.hand);
  const card = hand?.cards.get(state.card);
  const user = game.users.get(targetUserId);
  if (!card || !user) throw new Error('card or target missing');
  const target = await getHand(user, user.name);
  await hand.pass(target, [card.id]);
  // Foundry gives the moved card a new id: find it again by its sorteId flag.
  const moved = target.cards.filter((c) => flagOf(c, 'sorteId') === state.sorteId).at(-1);
  try {
    return await update(message, { ...state, hand: target.id, card: moved?.id ?? null });
  } catch (err) {
    // The chat card still points at the old hand: move the card back so the buttons match the table.
    if (moved) await target.pass(hand, [moved.id]);
    throw err;
  }
}

/** A small dialog to choose the player who receives the card (shown on the requester's screen). */
async function pickPlayer() {
  const options = game.users
    .filter((u) => !u.isGM)
    .map((u) => `<option value="${u.id}">${foundry.utils.escapeHTML(u.name)}</option>`)
    .join('');
  if (!options) return null;
  return foundry.applications.api.DialogV2.prompt({
    window: { title: game.i18n.localize('SORTE.Pass.Title') },
    content: `<select name="user">${options}</select>`,
    ok: { label: game.i18n.localize('SORTE.Action.PassTo'), callback: (event, button) => button.form.elements.user.value },
  });
}
