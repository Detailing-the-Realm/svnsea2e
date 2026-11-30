// E2E for the Théah atlas and the map importer on a live Foundry VTT (default http://localhost:30000).
// Needs the world launched; logs in as the first Gamemaster (password from FOUNDRY_PASSWORD, if any).
// Uses a system icon as the test image: no Chaosium file is needed. Everything created is deleted after the run.
import { test, expect } from '@playwright/test';

const SHOTS = 'tests/screenshots';
const TEMP = 'E2E Temp';
const TEST_IMAGE = 'systems/svnsea2e/icons/ship.jpg';
const errors = [];
let page;

test.describe.configure({ mode: 'serial' });

/** Deletes the atlas journal and scene (imported with their compendium ids) and the temp scenes. */
const sweep = () =>
  page.evaluate(async (prefix) => {
    const ids = async (pack) => [...(await game.packs.get(pack).getIndex())].map((e) => e._id);
    const atlas = await ids('svnsea2e.theah-atlas');
    const scenes = await ids('svnsea2e.theah-scenes');
    await JournalEntry.deleteDocuments(atlas.filter((id) => game.journal.has(id)));
    await Scene.deleteDocuments([
      ...scenes.filter((id) => game.scenes.has(id)),
      ...game.scenes.filter((s) => s.name.startsWith(prefix)).map((s) => s.id),
    ]);
  }, TEMP);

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
  await sweep();
  errors.length = 0;
});

test.afterAll(async () => {
  await sweep().catch(() => {});
  await page?.close();
});

test('new scenes default to gridless', async () => {
  expect(await page.evaluate(() => game.system.grid.type)).toBe(0);
});

test('Scene directory opens Import Map for the GM', async () => {
  await page.evaluate(() => {
    ui.sidebar.expand();
    ui.sidebar.changeTab('scenes', 'primary');
  });
  await page.locator('#scenes .directory-header button', { hasText: /Importa Mappa|Import Map/ }).click();
  await expect(page.locator('#svnsea2e-map-import')).toBeVisible();
});

test('creates a gridless scene with its attribution', async () => {
  const app = page.locator('#svnsea2e-map-import');
  await app.locator('[name="src"]').evaluate((el, src) => (el.value = src), TEST_IMAGE);
  await app.locator('[name="name"]').fill(`${TEMP} Porto`);
  await app.locator('[name="preset"]').selectOption('port');
  await app.locator('[name="attribution"]').fill('Map by Test');
  await app.locator('[name="license"]').selectOption('own');
  await app.locator('[data-action="create"]').click();
  await page.waitForFunction((n) => game.scenes.getName(n), `${TEMP} Porto`);
  const s = await page.evaluate((n) => {
    const scene = game.scenes.getName(n);
    return { grid: scene.grid.type, vision: scene.tokenVision, src: scene.firstLevel.background.src, credit: scene.drawings.contents[0]?.text };
  }, `${TEMP} Porto`);
  expect(s.grid).toBe(0);
  expect(s.vision).toBe(false);
  expect(s.src).toBe(TEST_IMAGE);
  expect(s.credit).toMatch(/^Map by Test \(/);
});

test('installs the Théah atlas with every pin linked', async () => {
  const app = page.locator('#svnsea2e-map-import');
  await app.locator('[name="src"]').evaluate((el, src) => (el.value = src), TEST_IMAGE);
  await app.locator('[data-action="installAtlas"]').click();
  await page.waitForFunction(() => canvas.scene?.name === 'Théah' && canvas.ready);
  const r = await page.evaluate(() => {
    const scene = canvas.scene;
    const broken = scene.notes.filter((n) => !game.journal.get(n.entryId)?.pages.get(n.pageId)).map((n) => n.text);
    return { grid: scene.grid.type, notes: scene.notes.size, broken, src: scene.firstLevel.background.src,
      credit: scene.drawings.some((d) => d.text === 'Map of Théah © Chaosium Inc.') };
  });
  expect(r).toEqual({ grid: 0, notes: 36, broken: [], src: TEST_IMAGE, credit: true });
  await page.screenshot({ path: `${SHOTS}/maps-theah-scene.png` });

  // A second install does not duplicate the credit
  await app.locator('[data-action="installAtlas"]').click();
  await expect
    .poll(() => page.evaluate(() => canvas.scene.drawings.filter((d) => d.text.startsWith('Map of Théah')).length))
    .toBe(1);
});

test('no errors or deprecations', async () => {
  expect(errors).toEqual([]);
});
