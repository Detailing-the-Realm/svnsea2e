// TypeDataModel for the "sorte" Card subtype: the fixed data of each card of the deck.
// Upright/reversed is not stored here: it is a state of a card in play, kept in the Card's flags.
import { SORTE_RANKS, SORTE_SUITS } from './sorte-deck-logic.js';

const { NumberField, StringField } = foundry.data.fields;

export class SorteCardModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      arcana: new StringField({ required: true, blank: false, choices: ['major', 'minor'], initial: 'major' }),
      // Empty for the Arcani (they have no suit or rank).
      suit: new StringField({ blank: true, choices: [...SORTE_SUITS, ''], initial: '' }),
      rank: new StringField({ blank: true, choices: [...SORTE_RANKS, ''], initial: '' }),
      // 1 (Ace) to 14 (King) for minor cards, 0 for Arcani.
      rankIndex: new NumberField({ required: true, integer: true, min: 0, max: 14, initial: 0 }),
    };
  }
}
