// Every Sorte card, and every verified Virtù/Hubris, has a name in both shipped languages.
const fs = require('fs');
const path = require('path');

const read = (file) => JSON.parse(fs.readFileSync(path.join(__dirname, '../../public', file), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'sorte-manifest.json'), 'utf8'));
const meanings = JSON.parse(fs.readFileSync(path.join(__dirname, 'sorte-meanings.json'), 'utf8'));
const deck = JSON.parse(fs.readFileSync(path.join(__dirname, '../packs/sorte-deck/sorte-deck.json'), 'utf8'));
const slugOf = (id) => id.replace(/^(major-\d{2}-|[a-z]+-\d{2}-)/, '');

test.each(['en', 'it'])('%s names all 78 cards and the Cards pack uses the same ids', (lang) => {
  const strings = read(`lang/${lang}.json`);
  const missing = manifest.cards.map((c) => `SORTE.Card.${c.id}`).filter((k) => !strings[k]);
  expect(missing).toEqual([]);
  expect(deck.cards.map((c) => c.flags.svnsea2e.sorteId)).toEqual(manifest.cards.map((c) => c.id));
});

test.each(['en', 'it'])('%s has the Virtù and Hubris text for every verified Arcano', (lang) => {
  const strings = read(`lang/${lang}.json`);
  const expected = manifest.cards
    .filter((c) => c.arcana === 'major')
    .flatMap((c) => {
      const entry = meanings[slugOf(c.id)];
      return ['virtue', 'hubris'].filter((side) => entry?.[side]).map((side) => `SORTE.Meaning.${c.id}.${side}`);
    });
  expect(expected.length).toBeGreaterThan(0);
  expect(expected.filter((k) => !strings[k])).toEqual([]);
});
