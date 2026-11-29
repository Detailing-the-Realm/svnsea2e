// E2E smoke suite for 7th Sea 2e on a live Foundry VTT (default http://localhost:30000).
// Needs the world launched; logs in as the first Gamemaster (password from FOUNDRY_PASSWORD, if any).
// Every document it creates is named "E2E Temp…" or flagged svnsea2e.e2e, and is deleted before and after the run.
import { test, expect } from '@playwright/test';

const SHOTS = 'tests/screenshots';
const TEMP = 'E2E Temp';
const errors = [];
let page;
const created = { actor: null };

test.describe.configure({ mode: 'serial' });

/** A message in the sidebar chat log (not the transient notification copy). */
const chatMessage = (id) => page.locator(`#sidebar [data-message-id="${id}"]`);

/** Deletes everything a run of this suite leaves in the world, including runs that failed midway. */
const sweepTempDocuments = () =>
  page.evaluate(async (prefix) => {
    const temp = (d) => d.name?.startsWith(prefix) || d.getFlag?.('svnsea2e', 'e2e');
    const actorIds = game.actors.filter(temp).map((a) => a.id);
    const messages = game.messages.filter(
      (m) => temp(m) || actorIds.includes(m.speaker?.actor) || m.speaker?.alias?.startsWith(prefix),
    );
    await Promise.all([
      ChatMessage.deleteDocuments(messages.map((m) => m.id)),
      Actor.deleteDocuments(actorIds),
      Cards.deleteDocuments(game.cards.filter(temp).map((c) => c.id)),
    ]);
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
});

test.afterAll(async () => {
  await sweepTempDocuments().catch(() => {});
  await page?.close();
});

test('loads the world with zero JS errors', async () => {
  expect(await page.evaluate(() => game.system.id)).toBe('svnsea2e');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('character sheet: 5 traits, death spiral, rollables; light and dark theme', async () => {
  created.actor = await page.evaluate(async (name) => {
    const actor = await Actor.create({ name, type: 'playercharacter' });
    await actor.sheet.render({ force: true });
    return actor.id;
  }, `${TEMP} Hero`);
  const sheet = page.locator(`[id$="${created.actor}"].sheet`).first();
  await expect(sheet).toBeVisible();

  await sheet.locator('a.item[data-tab="traits"]').click();
  await expect(sheet.locator('.trait-card')).toHaveCount(5);
  await expect(sheet.locator('.wound-tracks')).toBeVisible();
  await expect(sheet.locator('.minor-wounds')).toBeVisible();
  await expect(sheet.locator('.dramatic-wounds')).toBeVisible();
  const rollables = sheet.locator('.rollable');
  expect(await rollables.count()).toBeGreaterThan(0);
  await expect(rollables.first()).toBeVisible();
  await expect(rollables.first()).toBeEnabled();

  for (const scheme of ['light', 'dark']) {
    await page.evaluate(async (s) => {
      const ui = game.settings.get('core', 'uiConfig');
      await game.settings.set('core', 'uiConfig', { ...ui, colorScheme: { applications: s, interface: s } });
    }, scheme);
    // Foundry puts the applications scheme on <body>; the sheet inherits it.
    await expect(page.locator('body')).toHaveClass(new RegExp(`theme-${scheme}`));
    await cleanScreen();
    await sheet.screenshot({ path: `${SHOTS}/character-sheet-${scheme}.png` });
  }
});

test('skill roll renders a chat card', async () => {
  const sheet = page.locator(`[id$="${created.actor}"].sheet`).first();
  const before = await page.evaluate(() => game.messages.size);

  await sheet.locator('.rollable').first().click();
  await page.locator('.application.dialog button[data-action="roll"]').click();

  // With 2+ dice the system asks to confirm the raise groups before posting the roll.
  await expect(async () => {
    const confirm = page.locator('.application.dialog button[data-action="confirm"]');
    if (await confirm.isVisible()) await confirm.click();
    expect(await page.evaluate(() => game.messages.size)).toBeGreaterThan(before);
  }).toPass({ timeout: 20_000 });
  const msgId = await page.evaluate(() => game.messages.contents.at(-1).id);

  await page.evaluate((id) => game.actors.get(id)?.sheet.close(), created.actor);
  await openSidebar();
  const card = chatMessage(msgId);
  await expect(card.locator('.svnsea2e-roll .dice-total')).toBeVisible();
  await expect(card.locator('.dice-rolls')).toBeAttached();
  await card.scrollIntoViewIfNeeded();
  await cleanScreen();
  await card.screenshot({ path: `${SHOTS}/chat-roll-card.png` });
});

test('Sorte: 3D flip, Major Arcana glow, minor without glow, sound without errors', async () => {
  const errorsBefore = errors.length;
  const ids = await page.evaluate(async (name) => {
    await game.settings.set('svnsea2e', 'playSorteArcanaSound', true);
    const hand = await Cards.create({
      name,
      type: 'hand',
      cards: [
        { name: 'The Fool', type: 'sorte', system: { arcana: 'major' }, flags: { svnsea2e: { sorteId: 'major-00-the-fool' } } },
        { name: 'Ace of Coins', type: 'sorte', system: { arcana: 'minor', suit: 'coins' }, flags: { svnsea2e: { sorteId: 'coins-01-ace' } } },
      ],
    });
    // The system's own poster; the temp hand stands in for the deck, so the world deck is not touched.
    const post = async (card) => {
      const msg = await game.svnsea2e.sorte.postSorteDraw({ card, deck: hand, hand, author: game.user });
      await msg.setFlag('svnsea2e', 'e2e', true);
      return msg.id;
    };
    const [major, minor] = hand.cards.contents;
    return { major: await post(major), minor: await post(minor) };
  }, `${TEMP} Sorte Hand`);

  await openSidebar();

  const major = chatMessage(ids.major).locator('.sorte-card');
  await expect(major).toHaveClass(/is-flipped/);
  await expect(major).toHaveClass(/is-major-arcana/);
  await chatMessage(ids.major).scrollIntoViewIfNeeded();
  await cleanScreen();
  await chatMessage(ids.major).screenshot({ path: `${SHOTS}/sorte-back.png` });

  // The flip is a CSS 3D transition on .card-inner.
  const style = await major.locator('.card-inner').evaluate((el) => {
    const cs = getComputedStyle(el);
    return { preserve3d: cs.transformStyle, duration: parseFloat(cs.transitionDuration) };
  });
  expect(style.preserve3d).toBe('preserve-3d');
  expect(style.duration).toBeGreaterThan(0);

  await chatMessage(ids.major).locator('[data-sorte-action="reveal"]').click();
  await expect(major.locator('img.card-front')).toBeAttached();
  await expect(major).toHaveClass(/is-glowing/, { timeout: 3_000 });
  await expect(major).toHaveClass(/is-major-arcana/);
  await expect(major).not.toHaveClass(/is-flipped/);
  await expect(major).not.toHaveClass(/is-glowing/, { timeout: 3_000 }); // glow ends after 1.3s
  await chatMessage(ids.major).scrollIntoViewIfNeeded();
  await cleanScreen();
  await chatMessage(ids.major).screenshot({ path: `${SHOTS}/sorte-major-revealed.png` });

  await chatMessage(ids.minor).locator('[data-sorte-action="reveal"]').click();
  const minor = chatMessage(ids.minor).locator('.sorte-card');
  await expect(minor.locator('img.card-front')).toBeAttached();
  await expect(minor).not.toHaveClass(/is-major-arcana/);
  await expect(minor).not.toHaveClass(/is-glowing/);

  expect(errors.slice(errorsBefore), errors.slice(errorsBefore).join('\n')).toEqual([]);
});

test('Sorte: real draw from the Cards sidebar into chat, then the card goes back to the deck', async () => {
  const errorsBefore = errors.length;
  // Remember which Sorte containers existed, so the run removes only what it created.
  const existed = await page.evaluate(() => ({
    cards: game.cards.map((c) => c.id),
    messages: game.messages.size,
  }));

  await openSidebar('cards');
  await page.locator('.sorte-sidebar-open').click();
  const app = page.locator('#svnsea2e-sorte-reading');
  await expect(app).toBeVisible();
  await app.locator('[data-action="drawChat"]').click();

  await page.waitForFunction((n) => game.messages.size > n, existed.messages);
  const drawn = await page.evaluate(async () => {
    const m = game.messages.contents.at(-1);
    await m.setFlag('svnsea2e', 'e2e', true); // swept even if the test fails below
    return { id: m.id, state: m.getFlag('svnsea2e', 'sorteDraw') };
  });
  expect(drawn.state, 'the draw posts a Sorte card').toBeTruthy();
  expect(drawn.state.revealed).toBe(false);

  await app.locator('.header-control[data-action="close"]').click();
  await openSidebar();
  const card = chatMessage(drawn.id);
  await expect(card.locator('.sorte-card')).toHaveClass(/is-flipped/);
  await card.locator('[data-sorte-action="reveal"]').click();
  await expect(card.locator('.sorte-card img.card-front')).toBeAttached();
  await expect(card.locator('.sorte-card')).toHaveClass(drawn.state.arcana === 'major' ? /is-major-arcana/ : /^(?!.*is-major-arcana)/);
  await expect(card.locator('.sorte-draw__name')).not.toBeEmpty();

  // Put the world back: the card returns to the deck, and containers created by this draw are removed.
  await page.evaluate(
    async ({ state, existedIds }) => {
      const hand = game.cards.get(state.hand);
      const deck = game.cards.get(state.deck);
      if (hand?.cards.has(state.card)) await hand.pass(deck, [state.card]);
      const newOnes = game.cards.filter((c) => !existedIds.includes(c.id));
      if (newOnes.some((c) => c.id === state.deck)) await deck.recall();
      await Cards.deleteDocuments(newOnes.map((c) => c.id));
    },
    { state: drawn.state, existedIds: existed.cards },
  );
  expect(
    await page.evaluate((s) => game.cards.get(s.deck)?.cards.get(s.card)?.drawn ?? false, drawn.state),
    'the drawn card is back in the deck',
  ).toBe(false);

  expect(errors.slice(errorsBefore), errors.slice(errorsBefore).join('\n')).toEqual([]);
});
