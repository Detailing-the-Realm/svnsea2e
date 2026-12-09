// E2E for the compendiums generated from the books (tools/import-eroi-malvagi.mjs, tools/import-theah.mjs) on a
// live Foundry (default http://localhost:30000). Expected documents come from src/packs at runtime.
// Needs the world launched with the dev system; logs in as the first Gamemaster (password from FOUNDRY_PASSWORD, if any).
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const BOOK_PACKS = ['eroi-malvagi', 'theah-v1-actors', 'theah-v1-items'];
const APPROVED = {
  Actor: ['hero', 'monster', 'villain'],
  Item: ['advantage', 'background', 'duelstyle', 'secretsociety'],
};
const TEMP_FLAG = { svnsea2e: { e2e: true } };
const errors = [];
let page;

const system = JSON.parse(fs.readFileSync('public/system.json', 'utf8'));
const manifest = { packs: system.packs.filter((p) => BOOK_PACKS.includes(p.name)) };
/** Source documents of one pack (folders excluded). */
const sources = (pack) => {
  const dir = path.join('src/packs', pack);
  return fs.readdirSync(dir).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).filter((d) => !d._key.startsWith('!folders'));
};

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' || /deprecated/i.test(msg.text())) errors.push(`console ${msg.type()}: ${msg.text()}`);
  });
  await page.goto('/join');
  await expect(page, 'the world must be launched (not on /setup)').toHaveURL(/\/join/);
  const form = page.locator('form').filter({ has: page.locator('select') }).first();
  const select = form.locator('select').first();
  const gmId = await select.evaluate((el) => {
    const opts = [...el.options].filter((o) => o.value);
    return (opts.find((o) => /game ?master|\bgm\b/i.test(o.textContent)) ?? opts[0]).value;
  });
  await select.selectOption(gmId);
  await form.locator('input[type="password"]').fill(process.env.FOUNDRY_PASSWORD ?? '');
  await form.locator('button[type="submit"], button:not([type])').first().click();
  await page.waitForURL(/\/game/);
  await page.waitForFunction(() => window.game?.ready === true, null, { timeout: 90_000 });
  expect(await page.evaluate(() => game.user.isGM), 'logged in user must be a GM').toBe(true);
  // Off, the book packs are taken out of game.packs (src/settings.js)
  const enabled = await page.evaluate(() => game.settings.get('svnsea2e', 'officialCompendia'));
  expect(enabled, 'turn on "Abilita compendi ufficiali" in the world settings first').toBe(true);
});

test.afterAll(async () => {
  await page?.evaluate(async () => {
    const temp = (d) => d.getFlag('svnsea2e', 'e2e');
    await Actor.deleteDocuments(game.actors.filter(temp).map((d) => d.id));
    await Item.deleteDocuments(game.items.filter(temp).map((d) => d.id));
  }).catch(() => {});
  await page?.close();
});

test('book packs load with the approved types and counts, no console errors', async () => {
  for (const p of manifest.packs) {
    const expected = sources(p.name);
    const info = await page.evaluate(async (id) => {
      const pack = game.packs.get(id);
      if (!pack) return null;
      const index = await pack.getIndex({ fields: ['type'] });
      return { type: pack.documentName, count: index.size, types: [...new Set(index.map((e) => e.type))].sort(), folders: pack.folders.size };
    }, `svnsea2e.${p.name}`);
    expect(info, `pack svnsea2e.${p.name} is not loaded (restart Foundry after npm run build)`).not.toBeNull();
    console.log(`${p.name}: ${info.type}, ${info.count} documents, ${info.folders} folders, types ${info.types.join(', ')}`);
    expect(info.type).toBe(p.type);
    expect(info.count).toBe(expected.length);
    expect(APPROVED[p.type]).toEqual(expect.arrayContaining(info.types));
  }
  expect(errors, errors.join('\n')).toEqual([]);
});

test('mechanical fields match the generated sources after the data model loads them', async () => {
  for (const p of manifest.packs) {
    const loaded = await page.evaluate(async (id) => {
      const docs = await game.packs.get(id).getDocuments();
      return docs.map((d) => ({
        _id: d.id, type: d.type, system: d.system.toObject(), items: d.items ? d.items.map((i) => i.name).sort() : undefined,
      }));
    }, `svnsea2e.${p.name}`);
    const byId = new Map(loaded.map((d) => [d._id, d]));
    for (const src of sources(p.name)) {
      const doc = byId.get(src._id);
      expect(doc, `${src.name} missing`).toBeTruthy();
      expect(doc.type).toBe(src.type);
      // Every non-HTML value the generator wrote survives validation unchanged.
      for (const [k, v] of Object.entries(src.system)) {
        if (typeof v === 'string' && v.includes('<')) continue;
        if (Array.isArray(v)) expect(doc.system[k], `${src.name}: system.${k}`).toEqual(v);
        else if (typeof v === 'object') expect(doc.system[k], `${src.name}: system.${k}`).toMatchObject(v);
        else expect(doc.system[k], `${src.name}: system.${k}`).toBe(v);
      }
      if (src.items) expect(doc.items).toEqual(src.items.map((i) => i.name).sort());
    }
  }
});

test('one document of each type opens with the system sheet', async () => {
  for (const p of manifest.packs) {
    const opened = await page.evaluate(async (id) => {
      const pack = game.packs.get(id);
      const index = await pack.getIndex({ fields: ['type'] });
      const out = [];
      for (const type of new Set(index.map((e) => e.type))) {
        const doc = await pack.getDocument(index.find((e) => e.type === type)._id);
        await doc.sheet.render({ force: true });
        await new Promise((r) => setTimeout(r, 300));
        // Class names are minified in the build: check the registered default sheet and the system's root class
        const registered = CONFIG[pack.documentName].sheetClasses[type] ?? {};
        const isDefault = Object.values(registered).some((s) => s.default && s.cls === doc.sheet.constructor && s.id.startsWith('svnsea2e.'));
        out.push({ type, sheet: isDefault && doc.sheet.element.classList.contains('svnsea2e') ? 'svnsea2e' : 'other', rendered: doc.sheet.rendered });
        await doc.sheet.close();
      }
      return out;
    }, `svnsea2e.${p.name}`);
    for (const o of opened) {
      console.log(`${p.name}: ${o.type} → ${o.sheet}`);
      expect(o.rendered, `${o.type} sheet did not render`).toBe(true);
      expect(o.sheet, `${o.type} opened a sheet that is not the system's default`).toBe('svnsea2e');
    }
  }
  expect(errors, errors.join('\n')).toEqual([]);
});

test('importing from the compendium creates a world document with the same data', async () => {
  for (const p of manifest.packs) {
    // Prefer a document with embedded items (a monster with its qualities), else the first one.
    const src = sources(p.name).find((d) => d.items?.length) ?? sources(p.name)[0];
    const result = await page.evaluate(async ({ id, docId, flags, collection }) => {
      const doc = await game[collection].importFromCompendium(game.packs.get(id), docId, { flags });
      return { id: doc.id, type: doc.type, system: doc.system.toObject(), items: doc.items?.size ?? null, uuid: doc._stats.compendiumSource };
    }, { id: `svnsea2e.${p.name}`, docId: src._id, flags: TEMP_FLAG, collection: p.type === 'Actor' ? 'actors' : 'items' });
    console.log(`imported ${src.type} "${src.name}" (items: ${result.items ?? '-'})`);
    expect(result.type).toBe(src.type);
    expect(result.uuid).toBe(`Compendium.svnsea2e.${p.name}.${p.type}.${src._id}`);
    if (src.items) expect(result.items).toBe(src.items.length);
    if (src.system.traits?.strength) expect(result.system.traits.strength.value).toBe(src.system.traits.strength.value);
  }
  expect(errors, errors.join('\n')).toEqual([]);
});
