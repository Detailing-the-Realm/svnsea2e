// Builds the Carte della Sorte deck from its manifest and keeps every SORTE.* locale key in sync.
//   node tools/build-sorte-deck.mjs
// Reads:  src/card/sorte-manifest.json (made by tools/extract-sorte-cards.py), src/card/sorte-meanings.json
// Writes: src/packs/sorte-deck/sorte-deck.json (a Cards document of type "deck" with 78 embedded cards)
//         public/lang/en.json and public/lang/it.json (SORTE.* keys and TYPES.Card.sorte; other keys untouched)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
const SYSTEM_ASSETS = 'systems/svnsea2e/assets/cards/sorte';

// The manifest rules are checked by src/card/sorte-deck.spec.js (run `npm test` before building).
const manifest = read('src/card/sorte-manifest.json');
const meanings = read('src/card/sorte-meanings.json');
if (manifest.cards.length !== 78) throw new Error(`manifest has ${manifest.cards.length} cards, expected 78`);

const RANK_EN = { ace: 'Ace', two: 'Two', three: 'Three', four: 'Four', five: 'Five', six: 'Six', seven: 'Seven', eight: 'Eight', nine: 'Nine', ten: 'Ten', dame: 'Dame', knight: 'Knight', queen: 'Queen', king: 'King' };
const RANK_IT = { ace: 'Asso', two: 'Due', three: 'Tre', four: 'Quattro', five: 'Cinque', six: 'Sei', seven: 'Sette', eight: 'Otto', nine: 'Nove', ten: 'Dieci', dame: 'Dama', knight: 'Cavaliere', queen: 'Regina', king: 'Re' };
const SUIT_EN = { coins: 'Coins', cups: 'Cups', swords: 'Swords', wands: 'Wands' };
const SUIT_IT = { coins: 'Denari', cups: 'Coppe', swords: 'Spade', wands: 'Bastoni' };
// Italian titles of the Arcani, as named in the rulebook. The Betrayal has no verified title yet.
const MAJOR_IT = {
  'the-fool': 'Il Matto', 'the-lovers': 'Gli Amanti', 'the-magician': 'Il Mago', 'the-road': 'La Strada',
  'the-wheel': 'La Ruota', 'the-devil': 'Il Diavolo', 'the-tower': 'La Torre', 'the-beggar': 'Il Mendicante',
  'the-witch': 'La Strega', 'the-war': 'La Guerra', 'the-hanged-man': "L'Impiccato", coins: 'Le Monete',
  'the-thrones': 'I Troni', 'the-moonless-night': 'La Notte Senza Luna', 'the-sun': 'Il Sole', 'the-prophet': 'Il Profeta',
  reunion: 'Il Ritrovo', 'the-hero': "L'Eroe", 'the-glyph': 'Il Glifo', 'the-emperor': "L'Imperatore",
  'the-duel': 'Il Duello', 'the-betrayal': 'Il Tradimento',
};

const UI = {
  en: {
    'SORTE.Deck.Name': 'Fate Cards', 'SORTE.Deck.Title': 'Cards of Fate',
    'SORTE.Card.Upright': 'Upright', 'SORTE.Card.Reversed': 'Reversed',
    'SORTE.Card.Virtue': 'Virtue', 'SORTE.Card.Hubris': 'Hubris', 'SORTE.Card.Arcana': 'Arcana',
    'SORTE.Action.Reveal': 'Reveal', 'SORTE.Action.Interpret': 'Interpret', 'SORTE.Action.Discard': 'Discard',
    'SORTE.Action.PassTo': 'Pass to…', 'SORTE.Action.Reshuffle': 'Reshuffle the discard',
    'SORTE.Draw.Title': 'Draw of the Fate', 'SORTE.Draw.Hidden': 'Face down',
    'SORTE.Reading.Title': 'Reading of Fate', 'SORTE.Reading.Layout': 'Layout', 'SORTE.Reading.Draw': 'Draw',
    'SORTE.Reading.Publish': 'Publish to chat', 'SORTE.Reading.Flip': 'Flip', 'SORTE.Reading.Positions': '{count} positions', 'SORTE.Reading.PositionOne': '1 position',
    'SORTE.Reading.HouseRule': 'Layouts are configurable: the rulebook does not fix them.',
    'SORTE.Sidebar.Open': 'Reading of Fate', 'SORTE.Permission.Denied': 'Only the GM or the hand owner can do this.',
    'SORTE.Pile.Discard': 'Discards of Fate', 'SORTE.Pass.Title': 'Pass the card to',
    'SORTE.Reading.Empty': 'The deck has fewer cards than this layout needs.',
    'SORTE.Action.DrawToChat': 'Draw to chat',
    'SORTE.Deck.Empty': 'The deck is empty: the GM must reshuffle the discards.',
    'SORTE.Settings.Sound.Name': 'Sound on Major Arcana',
    'SORTE.Settings.Sound.Hint': 'Plays a sound on this client when a Major Arcana of the Cards of Fate is revealed.',
    'SORTE.Settings.SoundPath.Name': 'Major Arcana sound',
    'SORTE.Settings.SoundPath.Hint': 'Audio file played on Major Arcana reveals.',
  },
  it: {
    'SORTE.Deck.Name': 'Carte della Sorte', 'SORTE.Deck.Title': 'Carte della Sorte',
    'SORTE.Card.Upright': 'Al diritto', 'SORTE.Card.Reversed': 'Al rovescio',
    'SORTE.Card.Virtue': 'Virtù', 'SORTE.Card.Hubris': 'Hubris', 'SORTE.Card.Arcana': 'Arcano',
    'SORTE.Action.Reveal': 'Rivela', 'SORTE.Action.Interpret': 'Interpreta', 'SORTE.Action.Discard': 'Scarta',
    'SORTE.Action.PassTo': 'Passa a…', 'SORTE.Action.Reshuffle': 'Rimescola gli scarti',
    'SORTE.Draw.Title': 'Pescata della Sorte', 'SORTE.Draw.Hidden': 'Coperta',
    'SORTE.Reading.Title': 'Lettura della Sorte', 'SORTE.Reading.Layout': 'Schema', 'SORTE.Reading.Draw': 'Pesca',
    'SORTE.Reading.Publish': 'Pubblica in chat', 'SORTE.Reading.Flip': 'Gira', 'SORTE.Reading.Positions': '{count} posizioni', 'SORTE.Reading.PositionOne': '1 posizione',
    'SORTE.Reading.HouseRule': 'Gli schemi sono configurabili: il manuale non ne fissa uno.',
    'SORTE.Sidebar.Open': 'Lettura della Sorte', 'SORTE.Permission.Denied': 'Solo il GM o il proprietario della mano può farlo.',
    'SORTE.Pile.Discard': 'Scarti della Sorte', 'SORTE.Pass.Title': 'Passa la carta a',
    'SORTE.Reading.Empty': 'Il mazzo ha meno carte di quante ne richieda lo schema.',
    'SORTE.Action.DrawToChat': 'Pesca in chat',
    'SORTE.Deck.Empty': 'Il mazzo è vuoto: il GM deve rimescolare gli scarti.',
    'SORTE.Settings.Sound.Name': 'Suono sugli Arcani Maggiori',
    'SORTE.Settings.Sound.Hint': 'Riproduce un suono su questo client quando viene rivelato un Arcano Maggiore delle Carte della Sorte.',
    'SORTE.Settings.SoundPath.Name': 'Suono degli Arcani Maggiori',
    'SORTE.Settings.SoundPath.Hint': 'File audio riprodotto alla rivelazione di un Arcano Maggiore.',
  },
};

const idFor = (text) => createHash('sha1').update(`sorte:${text}`).digest('hex').slice(0, 16);
const slugOf = (card) => card.id.replace(/^(major-\d{2}-|[a-z]+-\d{2}-)/, '');

function localizedName(card, lang) {
  if (card.arcana === 'major') return lang === 'it' ? MAJOR_IT[slugOf(card)] : card.name;
  const suit = lang === 'it' ? SUIT_IT[card.suit] : SUIT_EN[card.suit];
  return lang === 'it' ? `${RANK_IT[card.rank]} di ${suit}` : `${RANK_EN[card.rank]} of ${suit}`;
}

function englishCardName(card) {
  return localizedName(card, 'en');
}

// Foundry pack: one Cards document of type "deck", its cards embedded. The pack compiler needs a _key on
// every document, embedded cards included (!cards.cards!<deck>.<card>).
const deckId = idFor('sorte-deck');
const cards = manifest.cards.map((card) => ({
  _id: idFor(card.id),
  _key: `!cards.cards!${deckId}.${idFor(card.id)}`,
  name: englishCardName(card),
  type: 'sorte',
  img: `${SYSTEM_ASSETS}/${card.id}.webp`,
  faces: [{ name: englishCardName(card), img: `${SYSTEM_ASSETS}/${card.id}.webp` }],
  back: { name: 'Dorso', img: `${SYSTEM_ASSETS}/back.webp` },
  face: null,
  sort: card.sort * 10,
  system: {
    arcana: card.arcana,
    suit: card.suit ?? '',
    rank: card.rank ?? '',
    rankIndex: card.rankIndex ?? 0,
  },
  flags: { svnsea2e: { sorteId: card.id } },
}));

const deck = {
  _id: deckId,
  _key: `!cards!${deckId}`,
  name: 'Carte della Sorte',
  type: 'deck',
  description: '<p>Mazzo della Sorte di Vodacce, 78 carte (22 Arcani e 56 minori).</p>',
  img: `${SYSTEM_ASSETS}/back.webp`,
  cards,
  flags: {},
};

const outDir = path.join(ROOT, 'src/packs/sorte-deck');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'sorte-deck.json'), JSON.stringify(deck, null, 2) + '\n', 'utf8');

// Locale keys: SORTE.* and TYPES.Card.sorte are owned by this script. Other keys are left in place.
for (const lang of ['en', 'it']) {
  const file = path.join(ROOT, 'public/lang', `${lang}.json`);
  const current = JSON.parse(fs.readFileSync(file, 'utf8'));
  const kept = Object.fromEntries(Object.entries(current).filter(([k]) => !k.startsWith('SORTE.') && !k.startsWith('TYPES.Card.')));
  const generated = { 'TYPES.Card.sorte': lang === 'it' ? 'Carta della Sorte' : 'Fate Card', ...UI[lang] };
  for (const card of manifest.cards) {
    generated[`SORTE.Card.${card.id}`] = localizedName(card, lang);
    const meaning = meanings[slugOf(card)];
    if (card.arcana === 'major' && meaning) {
      if (meaning.virtue) generated[`SORTE.Meaning.${card.id}.virtue`] = meaning.virtue[lang];
      if (meaning.hubris) generated[`SORTE.Meaning.${card.id}.hubris`] = meaning.hubris[lang];
    }
  }
  for (const suit of Object.keys(SUIT_EN)) generated[`SORTE.Suit.${suit}`] = lang === 'it' ? SUIT_IT[suit] : SUIT_EN[suit];
  fs.writeFileSync(file, JSON.stringify({ ...kept, ...generated }, null, 2) + '\n', 'utf8');
}

console.log(`built ${cards.length} cards into src/packs/sorte-deck/sorte-deck.json and synced SORTE.* keys in en and it`);
