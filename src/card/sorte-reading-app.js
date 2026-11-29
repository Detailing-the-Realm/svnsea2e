// Reading of Fate: a configurable spread (1, 3 or 5 positions) drawn from the deck, turned card by card,
// and published to chat. Reading does not use up the cards: the deck is only read.
import { drawDistinct, isReadingLayout, orientation, sorteMeaningKeys, SORTE_READING_LAYOUTS } from './sorte-deck-logic.js';
import { SORTE_PACK } from './sorte-deck.js';
import { drawSorteToChat, playSorteReveal } from './sorte-chat.js';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const ASSETS = 'systems/svnsea2e/assets/cards/sorte';
const TEMPLATE_CHAT = 'systems/svnsea2e/templates/chats/sorte-reading.hbs';

/** The compendium deck, loaded once: its content never changes during a session. */
let packDeck;

/** The cards a reading can draw from: the world deck if the GM has one, otherwise the compendium deck. */
async function readingPool() {
  const worldDeck = game.cards.find((c) => c.type === 'deck' && c.getFlag('svnsea2e', 'sorteDeck'));
  if (!worldDeck) packDeck ??= (await game.packs.get(SORTE_PACK)?.getDocuments())?.[0];
  const deck = worldDeck ?? packDeck;
  return (deck?.cards ?? []).map((c) => ({ sorteId: c.getFlag('svnsea2e', 'sorteId'), arcana: c.system.arcana, suit: c.system.suit }));
}

const orientationKey = (reversed) => (reversed ? 'SORTE.Card.Reversed' : 'SORTE.Card.Upright');

export class SorteReadingApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'svnsea2e-sorte-reading',
    tag: 'div',
    classes: ['svnsea2e', 'sorte-reading-app'],
    window: { title: 'SORTE.Reading.Title', resizable: true },
    // Fixed height: the spread scrolls inside, so cards never push the action buttons off screen.
    position: { width: 780, height: 560 },
    actions: {
      setLayout: SorteReadingApp.#onSetLayout,
      draw: SorteReadingApp.#onDraw,
      select: SorteReadingApp.#onSelect,
      flip: SorteReadingApp.#onFlip,
      publish: SorteReadingApp.#onPublish,
      drawChat: SorteReadingApp.#onDrawChat,
    },
  };

  static PARTS = {
    main: { template: 'systems/svnsea2e/templates/apps/sorte-reading.hbs' },
  };

  #layout = 3;
  #spread = []; // { sorteId, arcana, suit, reversed, revealed }
  #justRevealed = null; // index of the card to animate on the next render
  #selected = 0; // index of the card shown in the preview pane

  async _prepareContext() {
    const cards = this.#spread.map((card, index) => ({
      ...card,
      index,
      name: game.i18n.localize(`SORTE.Card.${card.sorteId}`),
      face: `${ASSETS}/${card.sorteId}.webp`,
      back: `${ASSETS}/back.webp`,
      orientation: game.i18n.localize(orientationKey(card.reversed)),
      isMajor: card.arcana === 'major',
      active: index === this.#selected,
    }));
    const selected = cards[this.#selected];
    if (selected) {
      const keys = sorteMeaningKeys({ id: selected.sorteId, arcana: selected.arcana });
      const meaningKey = keys && (selected.reversed ? keys.hubris : keys.virtue);
      selected.meaningLabel = game.i18n.localize(selected.reversed ? 'SORTE.Card.Hubris' : 'SORTE.Card.Virtue');
      selected.meaning = meaningKey && game.i18n.has(meaningKey) ? game.i18n.localize(meaningKey) : '';
    }
    return {
      selected,
      layouts: SORTE_READING_LAYOUTS.map((value) => ({
        value,
        label: game.i18n.localize(value === 1 ? 'SORTE.Reading.PositionOne' : 'SORTE.Reading.Positions', { count: value }),
        active: value === this.#layout,
      })),
      cards,
    };
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    if (this.#justRevealed === null) return;
    playSorteReveal(this.element.querySelector('.sorte-reading__preview .sorte-card'));
    this.#justRevealed = null;
  }

  static #onSetLayout(event, target) {
    const layout = Number(target.dataset.layout);
    if (!isReadingLayout(layout)) return;
    this.#layout = layout;
    this.#spread = [];
    this.#selected = 0;
    this.render();
  }

  static async #onDraw() {
    const pool = await readingPool();
    if (pool.length < this.#layout) return ui.notifications.warn(game.i18n.localize('SORTE.Reading.Empty'));
    const picked = drawDistinct(pool, this.#layout);
    const turned = orientation(this.#layout);
    this.#spread = picked.map((card, i) => ({ ...card, reversed: turned[i], revealed: false }));
    this.#selected = 0;
    this.render();
  }

  /** A thumbnail brings its card into the preview, turning it face up the first time. */
  static #onSelect(event, target) {
    const index = Number(target.dataset.index);
    const card = this.#spread[index];
    if (!card) return;
    this.#selected = index;
    this.#justRevealed = card.revealed ? null : index;
    card.revealed = true;
    this.render();
  }

  /** The preview card turns back and forth. */
  static #onFlip(event, target) {
    const card = this.#spread[Number(target.dataset.index)];
    if (!card) return;
    card.revealed = !card.revealed;
    this.#justRevealed = card.revealed ? Number(target.dataset.index) : null;
    this.render();
  }

  /** Draws one card into the requester's hand and posts it to chat as an interactive card. */
  static async #onDrawChat() {
    await drawSorteToChat();
  }

  static async #onPublish() {
    if (!this.#spread.length) return;
    const cards = this.#spread.map((card) => ({
      ...card,
      revealed: true,
      img: `${ASSETS}/${card.sorteId}.webp`,
      name: game.i18n.localize(`SORTE.Card.${card.sorteId}`),
      orientation: game.i18n.localize(orientationKey(card.reversed)),
      isMajor: card.arcana === 'major',
    }));
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATE_CHAT, {
      title: game.i18n.localize('SORTE.Reading.Title'),
      cards,
    });
    await ChatMessage.create({ content, style: CONST.CHAT_MESSAGE_STYLES.OTHER, speaker: ChatMessage.getSpeaker() });
  }
}
