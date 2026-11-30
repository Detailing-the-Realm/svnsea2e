// Compile src/packs/<pack>/*.json into the LevelDB packs Foundry loads (dist/packs), or extract them back.
//   node tools/packs.mjs build    → src/packs  → dist/packs
//   node tools/packs.mjs extract  → dist/packs → src/packs (close Foundry first: it locks the LevelDB)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { compilePack, extractPack } from '@foundryvtt/foundryvtt-cli';

const SRC = 'src/packs';
const DEST = 'dist/packs';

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
