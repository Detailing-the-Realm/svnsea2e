// node --test tools/import-theah.test.mjs — synthetic fixtures only (no book text).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { docId, displayName, entriesUnder, extract, fuzzyName, mdToHtml, parseSections, takeNames, toSources } from './import-theah.mjs';

const CHAPTER = `---
fonte: "Libro Esempio"
---
## Storia
### Non una persona
Testo.
## Personalità Importanti di Avalon
### Capitano Esempio
Primo paragrafo con **grassetto**.
<!-- pagina 9 -->
#### Interpretare Esempio
- gancio uno
- gancio due
### Dama Fittizia
Altro.
## Luoghi
### Porto Inventato
`;

const APPENDIX = `## Nuovi Background
#### FINTO
## Nuovi Vantaggi
#### Vantaggi da 2 Punti
#### VANTAGGIO DI PROVA
Regola inventata.
#### Vantaggi da 3 Punti
#### ALTRO VANTAGGIO FINTO
Altra regola.
`;

test('entries are cut at the right headings and keep their sub-sections', () => {
  const e = entriesUnder(parseSections(CHAPTER), /^Personalit/, 3);
  assert.deepEqual(e.map((x) => x.title), ['Capitano Esempio', 'Dama Fittizia']);
  const html = mdToHtml(e[0].body);
  assert.match(html, /<strong>grassetto<\/strong>/);
  assert.match(html, /<h4>Interpretare Esempio<\/h4>/);
  assert.match(html, /<ul><li>gancio uno<\/li><li>gancio due<\/li><\/ul>/);
  assert.doesNotMatch(html, /pagina/);
});

test('extract: heroes keep defaults, advantages take the cost of their group', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  fs.writeFileSync(path.join(dir, '05-Avalon.md'), CHAPTER);
  fs.writeFileSync(path.join(dir, '09-Appendice.md'), APPENDIX);
  const { docs, skipped } = extract(dir, 'Libro Esempio');
  assert.deepEqual(docs.actors.map((a) => [a.name, a.type, a.system.nation]), [['Capitano Esempio', 'hero', 'avalon'], ['Dama Fittizia', 'hero', 'avalon']]);
  assert.equal(docs.actors[0].system.traits, undefined);
  assert.deepEqual(docs.items.map((i) => [i.name, i.system.cost.normal]), [['Vantaggio di Prova', 2], ['Altro Vantaggio Finto', 3]]);
  assert.equal(skipped.length, 7); // every nation chapter but Avalon is missing (vol. 1 and vol. 2 chapters)
});

test('creatures: stats only from a sentence that names a heading; backgrounds: names only when nothing is left over', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  fs.writeFileSync(path.join(dir, '05-Avalon.md'), `## Leggende di Avalon
#### Bestia Finta
#### La Verità
Una Bestia Finta è un Mostro con Forza 6, Influenza 2 e le Qualità Alata e Inventata.
#### Oggi
Hanno Forza 9 e la Qualità Rapido.
#### Altra Leggenda
Testo estraneo.
`);
  fs.writeFileSync(path.join(dir, '09-Appendice.md'), `## Nuovi Background
#### Background di Avalon
#### SCUDIERO FINTO
Intro.
#### Peculiarità
Ottiene un Punto Eroe di prova.
|Vantaggi|Abilità|
|---|---|
|Linguista|Mira Notare|
|Stregoneria|Rissa|
|(Cosa Inventata)|Furto Istruzione|
#### ARALDO FINTO
Intro.
#### Peculiarità
Altra prova.
|Vantaggi|Abilità|
|---|---|
|Nome Sconosciuto|Mira|
## Nuovi Vantaggi
`);
  const { docs, skipped } = extract(dir, 'Libro Esempio');
  const m = docs.actors.find((a) => a.type === 'monster');
  assert.equal(m.name, 'Bestia Finta');
  assert.deepEqual(m.system.traits, { strength: { value: 6 }, influence: { value: 2 } });
  assert.deepEqual(m.items.map((i) => i.name), ['Alato']);
  assert.equal(m.system.nation, 'avalon');
  assert.match(m.system.concept, /<h4>La Verità<\/h4>/);
  assert.doesNotMatch(m.system.concept, /estraneo/); // the next legend is not part of this creature
  assert.ok(skipped.some((s) => s.includes('"Inventata"')));
  assert.ok(skipped.some((s) => s.includes('Forza 9')));
  const [a, b] = docs.items.filter((i) => i.type === 'background');
  assert.equal(a.system.nation, 'avalon');
  assert.deepEqual(a.system.skills, ['aim', 'notice', 'brawl', 'theft', 'scholarship']);
  assert.deepEqual(a.system.advantages, ['Linguista', 'Stregoneria']);
  assert.ok(b.defaults.includes('skills') && b.defaults.includes('advantages'));
});

test('backgrounds: Glamour Isles region, a moved quirk goes back to the background left without one', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  fs.writeFileSync(path.join(dir, '09-Appendice.md'), `## Nuovi Background
#### Background delle Isole Incantate
#### SCUDIERO FINTO
Intro.
#### Peculiarità
Prova.
#### Background di Castille
#### ORFANO FINTO
Intro.
#### PRIMO FINTO
Intro.
#### Peculiarità
Prima.
|Vantaggi|Abilità|
|---|---|
|Linguista|Mira Notare Rissa Furto Istruzione|
#### Peculiarità
Seconda.
#### Vantaggi Abilità
Linguista Mira Notare Rissa Furto Istruzione
## Nuovi Vantaggi
`);
  const bg = Object.fromEntries(extract(dir, 'Libro Esempio').docs.items.filter((i) => i.type === 'background').map((i) => [i.name, i]));
  assert.equal(bg['Scudiero Finto'].system.nation, 'gisles');
  assert.match(bg['Primo Finto'].system.quirk, /Prima/);
  assert.match(bg['Orfano Finto'].system.quirk, /Seconda/);
  assert.deepEqual(bg['Orfano Finto'].system.skills, ['aim', 'notice', 'brawl', 'theft', 'scholarship']);
  assert.deepEqual(bg['Orfano Finto'].system.advantages, ['Linguista']);
  assert.equal(bg['Orfano Finto'].system.nation, undefined); // the Castille block was mixed up: no nation guessed
});

test('fuzzyName matches one name written differently, never two', () => {
  assert.equal(fuzzyName('tutto è un’arma se usato', ['Tutto Puo’ Essere un’Arma se Usato', 'Altro Nome']), 'Tutto Puo’ Essere un’Arma se Usato');
  assert.equal(fuzzyName('nome', ['Nome Uno', 'Nome Due']), null);
});

test('takeNames keeps parentheses with the name and reports leftovers', () => {
  assert.deepEqual(takeNames('Mira Letale Stregoneria (Galdr) Boh', ['Mira Letale', 'Stregoneria']), { found: ['Mira Letale', 'Stregoneria'], rest: 'boh' });
  assert.equal(displayName('TURBINE D’ACCIAIO'), 'Turbine d’Acciaio');
});

test('ids are stable and folders come first', () => {
  assert.equal(docId('p', 'hero', 'X'), docId('p', 'hero', 'X'));
  assert.notEqual(docId('p', 'hero', 'X'), docId('p', 'hero', 'Y'));
  const src = toSources('p', 'Actor', [{ folder: 'Avalon', name: 'X', type: 'hero', system: {} }]);
  assert.equal(src[0]._key, `!folders!${src[0]._id}`);
  assert.equal(src[1].folder, src[0]._id);
  assert.equal(src[1]._key, `!actors!${src[1]._id}`);
  assert.equal(displayName('PROVA DELLA SPADA'), 'Prova della Spada');
  assert.equal(displayName('Regina Esempio'), 'Regina Esempio');
});
