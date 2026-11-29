// E2E for naval battles (cap. 7) on a live Foundry VTT (default http://localhost:30000).
// Native rules only: CLAUDE.md forbids causodes-shipcombat-core, so the HUD checked here is the system's own CombatHud.
// Needs the world launched; logs in as the first Gamemaster (password from FOUNDRY_PASSWORD, if any).
// Every document created here is named "E2E Temp…" or flagged svnsea2e.e2e, and is deleted before and after the run.
import { test, expect } from '@playwright/test';

const SHOTS = 'tests/screenshots';
const TEMP = 'E2E Temp';
const errors = [];
const loadErrors = [];
let page;

// Slow motion for watching the run headed; override with SLOWMO=0 for a fast run.
test.use({ launchOptions: { slowMo: Number(process.env.SLOWMO ?? 250) } });
test.describe.configure({ mode: 'serial' });

/** A message in the sidebar chat log (not the transient notification copy). */
const chatMessage = (id) => page.locator(`#sidebar [data-message-id="${id}"]`);

/** Deletes everything this suite leaves in the world, including runs that failed midway. */
const sweepTempDocuments = () =>
  page.evaluate(async (prefix) => {
    const temp = (d) => d.name?.startsWith(prefix) || d.getFlag?.('svnsea2e', 'e2e');
    const combatIds = game.combats.filter(temp).map((c) => c.id);
    const actorIds = game.actors.filter(temp).map((a) => a.id);
    const sceneIds = game.scenes.filter(temp).map((s) => s.id);
    const messages = game.messages.filter(
      (m) => temp(m) || actorIds.includes(m.speaker?.actor) || m.speaker?.alias?.startsWith(prefix),
    );
    await ChatMessage.deleteDocuments(messages.map((m) => m.id));
    await Combat.deleteDocuments(combatIds);
    await Actor.deleteDocuments(actorIds);
    await Scene.deleteDocuments(sceneIds);
  }, TEMP);

/** Hides what is not under test (toasts such as the headless "no hardware acceleration" warning). */
async function cleanScreen() {
  await page.evaluate(async () => {
    ui.notifications.clear();
    const finite = (a) => a.effect?.getComputedTiming().endTime !== Infinity;
    await Promise.all(document.getAnimations().filter(finite).map((a) => a.finished.catch(() => {})));
  });
}

async function openSidebar(tab = 'chat') {
  await page.evaluate((t) => {
    ui.sidebar.expand();
    ui.sidebar.changeTab(t, 'primary');
  }, tab);
  await page.waitForFunction(() => ui.sidebar.expanded);
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  // Foundry logs deprecations (logCompatibilityWarning) as warnings: on v14 any of them fails the test too
  page.on('console', (msg) => {
    if (msg.type() === 'error' || /deprecated/i.test(msg.text())) errors.push(`console ${msg.type()}: ${msg.text()}`);
  });

  await page.goto('/join');
  await expect(page, 'the world must be launched (not on /setup)').toHaveURL(/\/join/);

  // Locale-independent: the join form is the one holding the user select.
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
  await page.locator('#board').waitFor({ state: 'attached' });
  await page.waitForFunction(() => window.game?.ready === true, null, { timeout: 90_000 });
  expect(await page.evaluate(() => game.user.isGM), 'logged in user must be a GM').toBe(true);
  await sweepTempDocuments();
  // Load-time errors are asserted by the last test; later tests check only the errors they cause.
  loadErrors.push(...errors.splice(0));
});

test.afterAll(async () => {
  await sweepTempDocuments().catch(() => {});
  await page?.close();
});

test('world loads and the svnsea2e system is active', async () => {
  expect(await page.evaluate(() => game.system.id)).toBe('svnsea2e');
});

test('setup: scene, two ships with origin and crew, captain, tokens and combat', async () => {
  await page.evaluate(async (prefix) => {
    const scene = await Scene.create({ name: `${prefix} Naval Battle`, flags: { svnsea2e: { e2e: true } } });
    await scene.activate();

    const isabella = await Actor.create({
      name: `${prefix} La Isabella`,
      type: 'ship',
      system: { origin: 'castille', crewMax: 10, crews: [{ name: 'Cannonieri', strength: 6 }, { name: 'Marinai', strength: 4 }] },
    });
    const vendetta = await Actor.create({
      name: `${prefix} Vendetta del Mare`,
      type: 'ship',
      system: { origin: 'eisen', crewMax: 15, crews: [{ name: 'Cannonieri', strength: 7 }, { name: 'Marinai', strength: 8 }] },
    });
    const captain = await Actor.create({ name: `${prefix} Capitano`, type: 'playercharacter' });
    await isabella.update({ 'flags.svnsea2e.shipsCrew': { members: [captain.id] } });
    await captain.setCrewMemberRole(isabella.id, 'captain');

    const [tokenA, tokenB] = await scene.createEmbeddedDocuments('Token', [
      { name: isabella.name, actorId: isabella.id, x: 400, y: 400, actorLink: true },
      { name: vendetta.name, actorId: vendetta.id, x: 1000, y: 400, actorLink: true },
    ]);

    const combat = await Combat.create({ scene: scene.id, active: true, flags: { svnsea2e: { e2e: true } } });
    await combat.createEmbeddedDocuments('Combatant', [
      { tokenId: tokenA.id, actorId: isabella.id, sceneId: scene.id },
      { tokenId: tokenB.id, actorId: vendetta.id, sceneId: scene.id },
    ]);
  }, TEMP);

  const state = await page.evaluate((prefix) => {
    const ships = game.actors.filter((a) => a.type === 'ship' && a.name.startsWith(prefix));
    return {
      scene: game.scenes.active?.name,
      combatants: game.combat?.combatants.size,
      origins: ships.map((a) => a.system.origin),
      track: ships.map((a) => a.system.wounds.max),
    };
  }, TEMP);
  expect(state.scene, 'the temporary scene is active').toBe(`${TEMP} Naval Battle`);
  expect(state.combatants, 'both ships are in the Combat Tracker').toBe(2);
  expect(state.origins).toEqual(['castille', 'eisen']);
  // Castille: 6 Hits per Critical, 4 Criticals = 24 Hits. Other origins: 5 x 4 = 20.
  expect(state.track.sort((a, b) => a - b)).toEqual([20, 24]);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('initiative: the Combat Tracker orders by Raises, not by a d20', async () => {
  const rollsBefore = await page.evaluate(() => game.messages.contents.filter((m) => m.isRoll).length);

  // Each ship's Raises: its actor's `initiative` and its combatant's, as updateInitiative writes them.
  const order = await page.evaluate(async (prefix) => {
    const combat = game.combat;
    const raises = { [`${prefix} La Isabella`]: 2, [`${prefix} Vendetta del Mare`]: 5 };
    for (const c of combat.combatants) {
      const r = raises[c.actor.name];
      await c.update({ initiative: r });
      await c.actor.update({ system: { initiative: r } });
    }
    return combat.setupTurns().map((c) => ({ name: c.actor.name, initiative: c.initiative }));
  }, TEMP);

  // Vendetta has 5 Raises, La Isabella 2: the higher Raise count acts first.
  expect(order.map((o) => o.name)).toEqual([`${TEMP} Vendetta del Mare`, `${TEMP} La Isabella`]);
  expect(order.map((o) => o.initiative)).toEqual([5, 2]);
  // No d20 roll was posted for the approach: Raises are the only initiative source.
  const rollsAfter = await page.evaluate(() => game.messages.contents.filter((m) => m.isRoll).length);
  expect(rollsAfter, 'no initiative roll is posted').toBe(rollsBefore);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('HUD: the naval combat HUD opens with no overlapping controls', async () => {
  await page.evaluate(async () => {
    await game.combat.startCombat();
    game.svnsea2e.combatHud.render({ force: true });
  });
  const hud = page.locator('#svnsea-combat-hud');
  await expect(hud).toBeVisible();

  // Buttons must not overlap each other.
  const boxes = await hud.locator('button:visible').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { t: r.top, l: r.left, b: r.bottom, r: r.right, label: el.textContent.trim() };
    }),
  );
  const overlaps = [];
  boxes.forEach((a, i) =>
    boxes.slice(i + 1).forEach((b) => {
      if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) overlaps.push(`${a.label} / ${b.label}`);
    }),
  );
  expect(overlaps, `overlapping controls: ${overlaps.join(', ')}`).toEqual([]);

  await cleanScreen();
  await hud.screenshot({ path: `${SHOTS}/naval-combat-hud.png` });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('broadside: crew act posts a Chat Card; taking the Hits updates the target ship', async () => {
  const { isabella, vendetta } = await page.evaluate((prefix) => ({
    isabella: game.actors.getName(`${prefix} La Isabella`).id,
    vendetta: game.actors.getName(`${prefix} Vendetta del Mare`).id,
  }), TEMP);
  const before = await page.evaluate((id) => {
    const s = game.actors.get(id).system;
    return { hits: s.wounds.value, crews: s.crews.map((c) => c.strength) };
  }, vendetta);

  // Target Vendetta, then the first crew of La Isabella acts from the ship's own sheet.
  await page.evaluate((id) => {
    const token = canvas.tokens.placeables.find((t) => t.actor?.id === id);
    token.setTarget(true, { user: game.user, releaseOthers: true });
  }, vendetta);
  await page.evaluate((id) => game.actors.get(id).sheet.render({ force: true }), isabella);
  const sheet = page.locator(`[id$="${isabella}"].sheet`).first();
  await expect(sheet).toBeVisible();
  await sheet.locator('[data-action="crewAct"][data-index="0"]').click();

  // The Adventure bonus prompt: none for this check.
  const dialog = page.locator('.application.dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('button[data-action="ok"]').click();

  // The card is posted by the GM's client and carries the dice rolled and the Raises spent.
  let msgId;
  await expect(async () => {
    msgId = await page.evaluate(() => game.messages.contents.findLast((m) => m.getFlag('svnsea2e', 'wounds'))?.id);
    expect(msgId).toBeTruthy();
  }).toPass({ timeout: 20_000 });
  const flag = await page.evaluate((id) => game.messages.get(id).getFlag('svnsea2e', 'wounds'), msgId);
  expect(flag.crew).toBe('Cannonieri');
  expect(flag.dice, 'one die per point of Strength').toHaveLength(6);
  expect(flag.wounds).toBeGreaterThanOrEqual(0);
  expect(flag.target).toBe(`Actor.${vendetta}`);

  await openSidebar();
  const card = chatMessage(msgId);
  await expect(card.locator('.wounds-crew')).toBeVisible();
  await expect(card.locator('.wounds-die')).toHaveCount(6);

  // Taking the Hits applies them to Vendetta's hull (Apply: Hull by default).
  await card.locator('[data-wounds-action="take"]').click();
  await expect(card.locator('.svnsea2e-wounds strong')).toBeVisible();

  const after = await page.evaluate(
    (id) => {
      const s = game.actors.get(id).system;
      return { hits: s.wounds.value, crews: s.crews.map((c) => c.strength), damaged: s.damaged };
    },
    vendetta,
  );
  const expectedHits = Math.min(before.hits + flag.wounds, 20);
  expect(after.hits, 'hull Hits on the target').toBe(expectedHits);
  expect(after.crews, 'Vendetta crews keep their Strength (Hits go to the hull)').toEqual(before.crews);

  const attackerCrews = await page.evaluate((id) => game.actors.get(id).system.crews.map((c) => c.strength), isabella);
  expect(attackerCrews, 'the attacking crew keeps its Strength').toEqual([6, 4]);

  await card.scrollIntoViewIfNeeded();
  await cleanScreen();
  await card.screenshot({ path: `${SHOTS}/naval-combat-chat.png` });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('teardown: combat, tokens, actors and scene are removed', async () => {
  await sweepTempDocuments();
  const left = await page.evaluate((prefix) => ({
    actors: game.actors.filter((a) => a.name.startsWith(prefix)).length,
    scenes: game.scenes.filter((s) => s.name.startsWith(prefix)).length,
    combats: game.combats.filter((c) => c.flags?.svnsea2e?.e2e).length,
  }), TEMP);
  expect(left).toEqual({ actors: 0, scenes: 0, combats: 0 });
});

test('load: zero JS errors while the world loaded', async () => {
  expect(loadErrors, loadErrors.join('\n')).toEqual([]);
});
