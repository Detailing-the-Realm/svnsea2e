// node --test tools/packs.test.mjs — the pack sources shipped for the in-game Pack Builder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeSources } from './packs.mjs';

test('writes one JSON per pack and the index, with the documents as they are in the source', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'svnsea2e-packs-'));
  const src = path.join(tmp, 'src');
  fs.mkdirSync(path.join(src, 'advantages'), { recursive: true });
  const doc = { _id: 'a1', name: 'Duro da Uccidere', _key: '!items!a1' };
  fs.writeFileSync(path.join(src, 'advantages', 'duro.json'), JSON.stringify(doc));
  fs.writeFileSync(path.join(src, 'advantages', 'notes.txt'), 'ignored');

  const out = path.join(tmp, 'out');
  fs.mkdirSync(out);
  fs.writeFileSync(path.join(out, 'stale.json'), '[]');
  assert.deepEqual(writeSources(src, out), ['advantages']);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'index.json'), 'utf8')), ['advantages']);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'advantages.json'), 'utf8')), [doc]);
  assert.equal(fs.existsSync(path.join(out, 'stale.json')), false, 'a pack removed from the source leaves no file');
  fs.rmSync(tmp, { recursive: true, force: true });
});
