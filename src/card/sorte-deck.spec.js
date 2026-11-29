// Deck rules from the 7th Sea 2e rulebook and the card PDF: 22 Arcani + 4 suits x 14 minor cards = 78.
const fs = require('fs');
const path = require('path');
const {
  SORTE_CARD_COUNT,
  validateSorteManifest,
  sorteMeaningKeys,
  serializeSorteDraw,
  drawDistinct,
  orientation,
  isReadingLayout,
  isFreshReveal,
  arcanaPairs,
  pickArcana,
} = require('./sorte-deck-logic.js');

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'sorte-manifest.json'), 'utf8'));
const cards = manifest.cards;

describe('manifest', () => {
  test('is valid: 78 cards, unique names, page and sort in order, every suit and rank present', () => {
    expect(validateSorteManifest(manifest)).toEqual([]);
  });

  test('has 22 Arcani, then 56 minor cards, in the order of the PDF', () => {
    expect(cards).toHaveLength(SORTE_CARD_COUNT);
    expect(cards.filter((c) => c.arcana === 'major')).toHaveLength(22);
    expect(cards.slice(0, 22).every((c) => c.arcana === 'major')).toBe(true);
    expect(cards[0].id).toBe('major-00-the-fool');
    expect(cards[22].id).toBe('coins-01-ace');
    expect(cards[77].id).toBe('wands-14-king');
  });

  test('maps suit, rank and rankIndex for minor cards (Ace = 1, King = 14)', () => {
    expect(cards.find((c) => c.id === 'cups-13-queen')).toMatchObject({ arcana: 'minor', suit: 'cups', rank: 'queen', rankIndex: 13 });
    expect(cards.find((c) => c.id === 'swords-01-ace')).toMatchObject({ rankIndex: 1 });
    expect(cards.find((c) => c.id === 'wands-14-king')).toMatchObject({ rankIndex: 14 });
  });

  test('every image file referenced by the manifest exists in public/', () => {
    const publicDir = path.join(__dirname, '..', '..', 'public');
    const missing = cards.map((c) => c.file).filter((f) => !fs.existsSync(path.join(publicDir, f)));
    expect(missing).toEqual([]);
    expect(fs.existsSync(path.join(publicDir, manifest.back))).toBe(true);
  });

  test('validator rejects a deck with a duplicate name or a missing card', () => {
    const copy = JSON.parse(JSON.stringify(manifest));
    copy.cards[1].name = copy.cards[0].name;
    expect(validateSorteManifest(copy).join(' ')).toMatch(/duplicate card name/);
    expect(validateSorteManifest({ cards: cards.slice(0, 77) }).join(' ')).toMatch(/expected 78 cards/);
  });
});

describe('meaning and draw data', () => {
  test('Arcani carry virtue (upright) and hubris (reversed) keys; minor cards carry none', () => {
    expect(sorteMeaningKeys(cards[0])).toEqual({
      virtue: 'SORTE.Meaning.major-00-the-fool.virtue',
      hubris: 'SORTE.Meaning.major-00-the-fool.hubris',
    });
    expect(sorteMeaningKeys(cards[22])).toBeNull();
  });

  test('serializes a draw as flags with the deck id, card id and orientation', () => {
    expect(serializeSorteDraw({ deckId: 'd1', cardId: 'c9', reversed: 1 })).toEqual({ deck: 'd1', card: 'c9', reversed: true });
    expect(serializeSorteDraw({ deckId: 'd1', cardId: 'c9' })).toEqual({ deck: 'd1', card: 'c9', reversed: false });
  });
});

describe('drawing', () => {
  const ids = cards.map((c) => c.id);

  test('draws N distinct cards, never duplicates', () => {
    const drawn = drawDistinct(ids, 5);
    expect(drawn).toHaveLength(5);
    expect(new Set(drawn).size).toBe(5);
    drawn.forEach((id) => expect(ids).toContain(id));
  });

  test('drawing the whole deck loses and duplicates nothing', () => {
    const drawn = drawDistinct(ids, ids.length);
    expect([...drawn].sort()).toEqual([...ids].sort());
  });

  test('is deterministic with an injected random source', () => {
    expect(drawDistinct(['a', 'b', 'c', 'd'], 2, () => 0)).toEqual(['a', 'b']);
  });

  test('refuses to draw more cards than the pile holds', () => {
    expect(() => drawDistinct(['a'], 2)).toThrow(RangeError);
  });

  test('orientation returns one flag per card and follows the reversed chance', () => {
    expect(orientation(3, () => 0.9, 0.5)).toEqual([false, false, false]);
    expect(orientation(3, () => 0.1, 0.5)).toEqual([true, true, true]);
  });

  test('reading layouts are 1, 3 or 5 positions only', () => {
    expect([1, 3, 5].every(isReadingLayout)).toBe(true);
    expect(isReadingLayout(2)).toBe(false);
  });
});

describe('isFreshReveal', () => {
  test('fires once when a face-down card is revealed', () => {
    const seen = new Set();
    expect(isFreshReveal(seen, 'm1', false)).toBe(false);
    expect(isFreshReveal(seen, 'm1', true)).toBe(true);
    expect(isFreshReveal(seen, 'm1', true)).toBe(false);
  });

  test('does not fire for a card first seen already revealed (chat reload)', () => {
    expect(isFreshReveal(new Set(), 'm2', true)).toBe(false);
  });
});

describe('Arcana draw', () => {
  const e = (type, name, arcana) => ({ type, name, flags: { svnsea2e: { arcana } } });

  test('keeps only complete pairs, first entry of a kind wins', () => {
    const pairs = arcanaPairs([
      e('virtue', 'Scaltro', 'fool'),
      e('hubris', 'Curioso', 'fool'),
      e('hubris', 'Copia', 'fool'),
      e('virtue', 'Solo', 'sun'),
      e('advantage', 'X', 'sun'),
      { type: 'hubris', name: 'Senza flag' },
    ]);
    expect(Object.keys(pairs)).toEqual(['fool']);
    expect(pairs.fool.hubris.name).toBe('Curioso');
  });

  test('picks one pair, null when empty', () => {
    const pairs = { a: { virtue: 1, hubris: 2 }, b: { virtue: 3, hubris: 4 } };
    expect(pickArcana(pairs, () => 0.99)).toEqual({ sorteId: 'b', virtue: 3, hubris: 4 });
    expect(pickArcana({})).toBeNull();
  });

  test('every Arcano in the compendium has both a Virtue and a Hubris', () => {
    const dir = path.join(__dirname, '../packs/arcana');
    const items = fs.readdirSync(dir).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
    expect(items.every((i) => i.flags?.svnsea2e?.arcana)).toBe(true);
    expect(Object.keys(arcanaPairs(items))).toHaveLength(20);
  });
});
