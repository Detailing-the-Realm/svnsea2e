// Reading of Fate: a configurable spread (1, 3 or 5 positions) drawn from the deck, turned card by card,
// and published to chat. Reading does not use up the cards: the deck is only read.
import { drawDistinct, isReadingLayout, orientation, SORTE_READING_LAYOUTS } from './sorte-deck-logic.js';
import { SORTE_PACK } from './sorte-deck.js';
import { drawSorteToChat } from './sorte-chat.js';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const ASSETS = 'systems/svnsea2e/assets/cards/sorte';
const TEMPLATE_CHAT = 'systems/svnsea2e/templates/chats/sorte-reading.hbs';

/** The cards a reading can draw from: the world deck if the GM has one, otherwise the compendium deck. */
async function readingPool() {
  const worldDeck = game.cards.find((c) => c.type === 'deck' && c.getFlag('svnsea2e', 'sorteDeck'));
  const deck = worldDeck ?? (await game.packs.get(SORTE_PACK)?.getDocuments())?.[0];
  return (deck?.cards ?? []).map((c) => ({ sorteId: c.getFlag('svnsea2e', 'sorteId'), arcana: c.system.arcana }));
}

const orientationKey = (reversed) => (reversed ? 'SORTE.Card.Reversed' : 'SORTE.Card.Upright');

export class SorteReadingApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'svnsea2e-sorte-reading',
    tag: 'div',
    classes: ['svnsea2e', 'sorte-reading-app'],
    window: { title: 'SORTE.Reading.Title', resizable: true },
    position: { width: 640, height: 'auto' },
    actions: {
      setLayout: SorteReadingApp.#onSetLayout,
      draw: SorteReadingApp.#onDraw,
      flip: SorteReadingApp.#onFlip,
      publish: SorteReadingApp.#onPublish,
      drawChat: SorteReadingApp.#onDrawChat,
    },
  };

  static PARTS = {
    main: { template: 'systems/svnsea2e/templates/apps/sorte-reading.hbs' },
  };

  #layout = 3;
  #spread = []; // { sorteId, reversed, revealed }

  async _prepareContext() {
    return {
      layouts: SORTE_READING_LAYOUTS.map((value) => ({
        value,
        label: game.i18n.localize('SORTE.Reading.Positions', { count: value }),
        active: value === this.#layout,
      })),
      cards: this.#spread.map((card, index) => ({
        ...card,
        index,
        name: game.i18n.localize(`SORTE.Card.${card.sorteId}`),
        face: `${ASSETS}/${card.sorteId}.webp`,
        back: `${ASSETS}/back.webp`,
        orientation: game.i18n.localize(orientationKey(card.reversed)),
      })),
    };
  }

  static #onSetLayout(event, target) {
    const layout = Number(target.dataset.layout);
    if (!isReadingLayout(layout)) return;
    this.#layout = layout;
    this.#spread = [];
    this.render();
  }

  static async #onDraw() {
    const pool = await readingPool();
    if (pool.length < this.#layout) return ui.notifications.warn(game.i18n.localize('SORTE.Reading.Empty'));
    const picked = drawDistinct(pool, this.#layout);
    const turned = orientation(this.#layout);
    this.#spread = picked.map((card, i) => ({ sorteId: card.sorteId, reversed: turned[i], revealed: false }));
    this.render();
  }

  static #onFlip(event, target) {
    const card = this.#spread[Number(target.dataset.index)];
    if (!card) return;
    card.revealed = !card.revealed;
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
    }));
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATE_CHAT, {
      title: game.i18n.localize('SORTE.Reading.Title'),
      cards,
    });
    await ChatMessage.create({ content, style: CONST.CHAT_MESSAGE_STYLES.OTHER, speaker: ChatMessage.getSpeaker() });
  }
}
