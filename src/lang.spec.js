// English and Italian ship complete: same keys, and a TYPES label for every document type in system.json.
const fs = require('fs');
const path = require('path');

const read = (file) => JSON.parse(fs.readFileSync(path.join(__dirname, '../public', file), 'utf8'));
const manifest = read('system.json');
const en = read('lang/en.json');
const it = read('lang/it.json');

test('en and it have the same keys', () => {
  expect(Object.keys(it).sort()).toEqual(Object.keys(en).sort());
});

test.each([['en', en], ['it', it]])('%s labels every document type', (_, lang) => {
  for (const [doc, types] of Object.entries(manifest.documentTypes))
    for (const type of Object.keys(types)) expect(lang[`TYPES.${doc}.${type}`]).toBeTruthy();
});

// Foundry expands dotted keys into a tree: a key that is also the parent of another one loses its translation.
test.each([['en', en], ['it', it]])('%s has no key that is the parent of another', (_, lang) => {
  const keys = new Set(Object.keys(lang));
  const parents = [...keys].filter((k) => [...keys].some((other) => other.startsWith(`${k}.`)));
  expect(parents).toEqual([]);
});
