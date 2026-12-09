// Compile src/packs/<pack>/*.json into the LevelDB packs Foundry loads (dist/packs), or extract them back.
//   node tools/packs.mjs build    → src/packs  → dist/packs, plus the sources as JSON in dist/pack-sources
//   node tools/packs.mjs extract  → dist/packs → src/packs (close Foundry first: it locks the LevelDB)
// dist/pack-sources feeds the in-game Pack Builder (src/apps/pack-builder). The book packs ship too: in game the
// "officialCompendia" setting hides them, from the Pack Builder as well, until the GM confirms owning the books.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { compilePack, extractPack } from '@foundryvtt/foundryvtt-cli';

const SRC = 'src/packs';
const DEST = 'dist/packs';
const SOURCES = 'dist/pack-sources';

/** The documents of one source pack folder, as the Pack Builder reads them. */
export const readSource = (dir) =>
  fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));

/** Writes <pack>.json and index.json into `out` for every pack folder of `src`. */
export function writeSources(src, out) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const names = packNames(src);
  for (const pack of names) fs.writeFileSync(path.join(out, `${pack}.json`), JSON.stringify(readSource(path.join(src, pack))));
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(names));
  return names;
}

export const slugify = (name) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const packNames = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
    : [];

async function main(mode) {
  if (mode === 'build') {
    for (const pack of packNames(SRC)) {
      fs.rmSync(path.join(DEST, pack), { recursive: true, force: true });
      await compilePack(path.join(SRC, pack), path.join(DEST, pack));
      console.log(`packed ${pack}`);
    }
    console.log(`pack sources: ${writeSources(SRC, SOURCES).length} → ${SOURCES}`);
  } else if (mode === 'extract') {
    for (const pack of packNames(DEST)) {
      await extractPack(path.join(DEST, pack), path.join(SRC, pack), {
        clean: true,
        transformName: (doc) => `${slugify(doc.name)}.json`,
      });
      console.log(`extracted ${pack}`);
    }
  } else {
    throw new Error('usage: node tools/packs.mjs build|extract');
  }
}

// argv[1] is missing under `node -e` or a REPL import
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
