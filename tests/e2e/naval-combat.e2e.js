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

/** Hides what is not under test: toasts (such as the headless "no hardware acceleration" warning), sheets and dialogs. */
async function cleanScreen() {
  await page.evaluate(async () => {
    ui.notifications.clear();
    const { api, instances } = foundry.applications;
    const covering = [...instances.values()].filter(
      (app) => app instanceof api.DocumentSheetV2 || app instanceof api.DialogV2,
    );
    await Promise.all(covering.map((app) => app.close({ animate: false })));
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

async function rollApproach(actorId) {
  await page.evaluate((id) => game.actors.get(id).sheet.render({ force: true }), actorId);
  const sheet = page.locator(`[id$="${actorId}"].sheet`).first();
  await expect(sheet).toBeVisible();
  await sheet.locator('[data-action="heroRoll"][data-label="aim"]').click();

  const dialogs = page.locator('.application.dialog');
  const approach = dialogs.last();
  await expect(approach.locator('select[name="trait"]')).toBeVisible();
  await expect(approach.locator('[data-roll-kind="approach"]')).toHaveAttribute(
    'data-actor-uuid',
    `Actor.${actorId}`,
  );
  await dialogs.last().locator('select[name="trait"]').selectOption('5');
  await dialogs.last().locator('button[data-action="roll"]').click();

  const keep = dialogs.last().locator('button[data-action="keep"]');
  if (await keep.count()) await keep.click();
  await expect(dialogs.last().locator('input[name="groups"]')).toBeVisible();
  await dialogs.last().locator('button[data-action="confirm"]').click();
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

test('world loads on Foundry v14 with the svnsea2e system active', async () => {
  const runtime = await page.evaluate(() => ({
    foundry: game.release.generation,
    system: game.system.id,
  }));
  expect(runtime.foundry).toBe(14);
  expect(runtime.system).toBe('svnsea2e');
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
      system: {
        origin: 'eisen',
        crewMax: 15,
        crews: [{ name: 'Cannonieri', strength: 7 }, { name: 'Marinai', strength: 8 }],
        wounds: { value: 18 },
        dwounds: { value: 3 },
      },
    });
    const makeCaptain = (name) => Actor.create({
      name: `${prefix} ${name}`,
      type: 'playercharacter',
      system: {
        traits: {
          brawn: { value: 5 },
          finesse: { value: 5 },
          resolve: { value: 5 },
          wits: { value: 5 },
          panache: { value: 5 },
        },
        skills: { aim: { value: 5 } },
      },
    });
    const [captainA, captainB] = await Promise.all([
      makeCaptain('Capitano Isabella'),
      makeCaptain('Capitano Vendetta'),
    ]);
    await isabella.update({ 'flags.svnsea2e.shipsCrew': { members: [captainA.id] } });
    await vendetta.update({ 'flags.svnsea2e.shipsCrew': { members: [captainB.id] } });
    await captainA.setCrewMemberRole(isabella.id, 'captain');
    await captainB.setCrewMemberRole(vendetta.id, 'captain');

    const tokens = await scene.createEmbeddedDocuments('Token', [
      { name: isabella.name, actorId: isabella.id, x: 400, y: 400, actorLink: true },
      { name: vendetta.name, actorId: vendetta.id, x: 1000, y: 400, actorLink: true },
      { name: captainA.name, actorId: captainA.id, x: 550, y: 550, actorLink: true },
      { name: captainB.name, actorId: captainB.id, x: 1150, y: 550, actorLink: true },
    ]);

    // Pair each token with its own actor by id, not by position: the returned order is not guaranteed, and a
    // combatant whose actorId differs from its token's actor gets its Raises under one name and shows another.
    const combat = await Combat.create({ scene: scene.id, active: true, flags: { svnsea2e: { e2e: true } } });
    await combat.createEmbeddedDocuments(
      'Combatant',
      tokens.map((t) => ({ tokenId: t.id, actorId: t.actorId, sceneId: scene.id })),
    );
  }, TEMP);

  const state = await page.evaluate((prefix) => {
    const ships = game.actors.filter((a) => a.type === 'ship' && a.name.startsWith(prefix));
    return {
      scene: game.scenes.active?.name,
      combatants: game.combat?.combatants.size,
      mismatched: game.combat?.combatants.filter((c) => c.actorId !== c.token?.actorId).map((c) => c.name),
      origins: ships.map((a) => a.system.origin),
      track: ships.map((a) => a.system.wounds.max),
    };
  }, TEMP);
  expect(state.scene, 'the temporary scene is active').toBe(`${TEMP} Naval Battle`);
  expect(state.combatants, 'both ships and their captains are in the Combat Tracker').toBe(4);
  expect(state.mismatched, 'every combatant stands for its own token').toEqual([]);
  expect(state.origins).toEqual(['castille', 'eisen']);
  // Castille: 6 Hits per Critical, 4 Criticals = 24 Hits. Other origins: 5 x 4 = 20.
  expect(state.track.sort((a, b) => a - b)).toEqual([20, 24]);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('initiative: both captains roll an Approach and the Combat Tracker orders their Raises', async () => {
  const beforeMessageIds = await page.evaluate(() => game.messages.contents.map((m) => m.id));
  const captains = await page.evaluate((prefix) =>
    game.actors
      .filter((a) => a.type === 'playercharacter' && a.name.startsWith(`${prefix} Capitano`))
      .map((a) => a.id),
  TEMP);
  expect(captains).toHaveLength(2);

  await rollApproach(captains[0]);
  await rollApproach(captains[1]);
  await page.waitForFunction(
    (ids) =>
      ids.every((id) => {
        const combatant = game.combat.combatants.find((c) => c.actorId === id);
        const actor = game.actors.get(id);
        return (
          combatant &&
          actor &&
          combatant.initiative != null &&
          actor.system.initiative === combatant.initiative
        );
      }),
    captains,
    { timeout: 20_000 },
  );

  const result = await page.evaluate(
    ({ captainIds, previousMessageIds }) => {
      const combat = game.combat;
      const combatants = captainIds.map((id) =>
        combat.combatants.find((c) => c.actorId === id),
      );
      const order = combat.setupTurns()
        .filter((c) => captainIds.includes(c.actorId))
        .map((c) => ({ actorId: c.actorId, initiative: c.initiative }));
      const rolls = game.messages.contents.filter(
        (m) =>
          !previousMessageIds.includes(m.id) &&
          captainIds.includes(m.speaker?.actor) &&
          m.content.includes('svnsea2e-roll'),
      );
      return {
        order,
        raises: combatants.map((c) => c.initiative),
        actorRaises: captainIds.map((id) => game.actors.get(id).system.initiative),
        rollMessageIds: rolls.map((message) => message.id),
      };
    },
    { captainIds: captains, previousMessageIds: beforeMessageIds },
  );

  expect(result.order).toHaveLength(2);
  expect(result.order.map((entry) => entry.initiative)).toEqual(
    [...result.raises].sort((a, b) => b - a),
  );
  expect(result.raises.every(Number.isInteger)).toBe(true);
  expect(result.actorRaises).toEqual(result.raises);
  expect(result.order.map((entry) => entry.actorId).sort()).toEqual([...captains].sort());
  expect(result.rollMessageIds).toHaveLength(2);
  await openSidebar();
  for (const messageId of result.rollMessageIds) {
    const card = chatMessage(messageId);
    const d10 = card.locator('.svnsea2e-roll .dice-rolls .roll.d10');
    await expect(d10.first()).toBeVisible();
    expect(await d10.count()).toBeGreaterThanOrEqual(10);
    await expect(card.locator('.svnsea2e-roll .dice-rolls .roll.d20')).toHaveCount(0);
  }

  // The rows the GM sees in the Combat Tracker: captains by Raises, then the ships, which have no Raises of their own.
  const expected = await page.evaluate(
    ({ captainIds, prefix }) => {
      const ofActor = (id) => game.combat.combatants.find((c) => c.actorId === id);
      const captainRows = captainIds
        .map(ofActor)
        // Two Heroes tied on Raises keep the tracker's stable order, by id (compareInitiative).
        .sort((a, b) => b.initiative - a.initiative || (a.id > b.id ? 1 : -1))
        .map((c) => c.id);
      const shipRows = game.combat.combatants
        .filter((c) => c.actor?.type === 'ship' && c.actor.name.startsWith(prefix))
        .map((c) => c.id);
      return { captainRows, shipRows };
    },
    { captainIds: captains, prefix: TEMP },
  );
  await openSidebar('combat');
  const rows = page.locator('#sidebar li.combatant[data-combatant-id]');
  await expect(async () => {
    const shown = await rows.evaluateAll((els) => els.map((el) => el.dataset.combatantId));
    // On failure, name every row and every combatant: a bare id says nothing.
    const why = await page.evaluate(
      (ids) =>
        JSON.stringify({
          shown: ids.map((id) => `${id} ${game.combat.combatants.get(id)?.name ?? '(not in game.combat)'}`),
          combat: game.combat.combatants.map((c) => `${c.id} ${c.name} ${c.actor?.type} ${c.initiative}`),
        }),
      shown,
    );
    expect(shown.slice(0, 2), `captains ordered by Raises in the tracker ${why}`).toEqual(expected.captainRows);
    expect(shown.slice(2).sort(), `ships after the captains ${why}`).toEqual([...expected.shipRows].sort());
  }).toPass({ timeout: 10_000 });
  await openSidebar();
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
  // Centre the view on the four tokens placed in setup (x 400–1150, y 400–550).
  await page.evaluate(() => canvas.pan({ x: 800, y: 500, scale: 1 }));
  await page.screenshot({ path: `${SHOTS}/naval-combat-scene.png` });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('broadside: crew act posts a Chat Card; taking the Hits updates the target ship', async () => {
  const { isabella, vendetta } = await page.evaluate((prefix) => ({
    isabella: game.actors.getName(`${prefix} La Isabella`).id,
    vendetta: game.actors.getName(`${prefix} Vendetta del Mare`).id,
  }), TEMP);
  const before = await page.evaluate((id) => {
    const s = game.actors.get(id).system;
    return {
      hits: s.wounds.value,
      criticals: s.dwounds.value,
      crews: s.crews.map((c) => c.strength),
    };
  }, vendetta);
  expect(before).toMatchObject({ hits: 18, criticals: 3 });

  // Target Vendetta: the first crew of La Isabella acts from the HUD, then from the ship's own sheet.
  await page.evaluate((id) => {
    const token = canvas.tokens.placeables.find((t) => t.actor?.id === id);
    token.setTarget(true, { user: game.user, releaseOthers: true });
  }, vendetta);

  const attack = async (apply, button) => {
    await button.click();
    const dialog = page.locator('.application.dialog');
    await expect(dialog).toBeVisible();
    if (apply !== 'hull') await dialog.locator('select[name="apply"]').selectOption(apply);
    await dialog.locator('input[name="bonus"]').check();
    await dialog.locator('button[data-action="ok"]').click();

    let messageId;
    await expect(async () => {
      messageId = await page.evaluate(() =>
        game.messages.contents.findLast((m) => m.getFlag('svnsea2e', 'wounds'))?.id,
      );
      expect(messageId).toBeTruthy();
    }).toPass({ timeout: 20_000 });
    const flag = await page.evaluate(
      (id) => game.messages.get(id).getFlag('svnsea2e', 'wounds'),
      messageId,
    );
    expect(flag.crew).toBe('Cannonieri');
    expect(flag.dice, 'one die per point of Strength').toHaveLength(6);
    expect(flag.wounds, 'the selected Adventure bonus guarantees one Hit/Wound').toBeGreaterThanOrEqual(1);
    expect(flag.target).toBe(`Actor.${vendetta}`);

    await openSidebar();
    const card = chatMessage(messageId);
    await expect(card.locator('.wounds-crew')).toBeVisible();
    await expect(card.locator('.wounds-die')).toHaveCount(6);
    await expect(card.locator('.svnsea2e-wounds h4')).toContainText(String(flag.wounds));
    await card.locator('[data-wounds-action="take"]').click();
    await expect(card.locator('.svnsea2e-wounds strong')).toBeVisible();
    return { card, flag };
  };

  // On La Isabella's turn the HUD offers one Crew Act per Crew with Strength, and no Raises to spend.
  await page.evaluate((id) => {
    const turn = game.combat.turns.findIndex((c) => c.actorId === id);
    return game.combat.update({ turn });
  }, isabella);
  const hud = page.locator('#svnsea-combat-hud');
  await expect(hud.locator('[data-action="crewAct"]')).toHaveCount(2);
  await expect(hud.locator('[data-action="spendRaise"], [data-action="inflict"]')).toHaveCount(0);
  await cleanScreen();
  await hud.screenshot({ path: `${SHOTS}/naval-combat-hud.png` });

  // Apply Wounds to an enemy Crew first, from the HUD, verifying that each Wound removes one Strength.
  const crewStrike = await attack('0', hud.locator('[data-action="crewAct"][data-index="0"]'));
  expect(crewStrike.flag.apply).toBe('0');
  const afterCrewStrike = await page.evaluate(
    (id) => game.actors.get(id).system.crews.map((c) => c.strength),
    vendetta,
  );
  expect(afterCrewStrike).toEqual([
    Math.max(before.crews[0] - crewStrike.flag.wounds, 0),
    before.crews[1],
  ]);

  // Vendetta del Mare's turn: her two Crews still have Strength, so the HUD offers both.
  await page.evaluate((id) => {
    const turn = game.combat.turns.findIndex((c) => c.actorId === id);
    return game.combat.update({ turn });
  }, vendetta);
  await expect(hud.locator('[data-action="crewAct"]')).toHaveCount(2);

  // Then fire on the hull from 18 Hits, this time from the ship's own sheet: the next Critical makes Vendetta Damaged.
  await page.evaluate((id) => game.actors.get(id).sheet.render({ force: true }), isabella);
  const sheet = page.locator(`[id$="${isabella}"].sheet`).first();
  await expect(sheet).toBeVisible();
  const broadside = await attack('hull', sheet.locator('[data-action="crewAct"][data-index="0"]'));
  expect(broadside.flag.apply).toBe('hull');

  const after = await page.evaluate(
    (id) => {
      const s = game.actors.get(id).system;
      return {
        hits: s.wounds.value,
        criticals: s.dwounds.value,
        crews: s.crews.map((c) => c.strength),
        damaged: s.damaged,
        sunk: s.sunk,
      };
    },
    vendetta,
  );
  const expectedHits = Math.min(before.hits + broadside.flag.wounds, 20);
  expect(after.hits, 'hull Hits on the target').toBe(expectedHits);
  expect(after.criticals, 'the Critical Hit track advances with hull Hits').toBe(4);
  expect(after.damaged, 'four Critical Hits leave Vendetta Damaged').toBe(true);
  expect(after.sunk, 'a Hit after reaching the final Critical Hit sinks the ship').toBe(
    before.hits + broadside.flag.wounds > 20,
  );
  expect(after.crews, 'hull Hits do not affect crew Strength').toEqual(afterCrewStrike);

  const attackerCrews = await page.evaluate((id) => game.actors.get(id).system.crews.map((c) => c.strength), isabella);
  expect(attackerCrews, 'the attacking crew keeps its Strength').toEqual([6, 4]);

  // A Damaged ship can't fire (cap. 7): still on her turn, the HUD drops her Crews and her sheet disables them.
  await expect(hud.locator('[data-action="crewAct"]'), 'no Crew Act for a Damaged ship').toHaveCount(0);
  await page.evaluate((id) => game.actors.get(id).sheet.render({ force: true }), vendetta);
  const vendettaSheet = page.locator(`[id$="${vendetta}"].sheet`).first();
  await expect(vendettaSheet.locator('[data-action="crewAct"]')).toHaveCount(2);
  await expect(vendettaSheet.locator('[data-action="crewAct"]:enabled')).toHaveCount(0);
  await page.evaluate((id) => game.actors.get(id).sheet.close({ animate: false }), vendetta);

  // ...and can't prevent Hits: a new card against her has no Prevent field, only Take.
  const lastWoundsId = () =>
    page.evaluate(() => game.messages.contents.findLast((m) => m.getFlag('svnsea2e', 'wounds'))?.id);
  const broadsideId = await lastWoundsId();
  await sheet.locator('[data-action="crewAct"][data-index="1"]').click();
  const marinaiDialog = page.locator('.application.dialog');
  await expect(marinaiDialog).toBeVisible();
  await marinaiDialog.locator('input[name="bonus"]').check();
  await marinaiDialog.locator('button[data-action="ok"]').click();
  let followUpId;
  await expect(async () => {
    followUpId = await lastWoundsId();
    expect(followUpId).not.toBe(broadsideId);
  }).toPass({ timeout: 20_000 });
  const followUp = chatMessage(followUpId);
  await expect(followUp.locator('[data-wounds-action="take"]')).toBeVisible();
  await expect(followUp.locator('input[name="prevent"]'), 'nobody prevents Hits on a Damaged ship').toHaveCount(0);

  await broadside.card.scrollIntoViewIfNeeded();
  await cleanScreen();
  await broadside.card.screenshot({ path: `${SHOTS}/naval-combat-chat.png` });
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
