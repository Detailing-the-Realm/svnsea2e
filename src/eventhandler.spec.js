import { chatEventHandler } from './eventhandler.js';

describe('GM buys the unused dice', () => {
  let onClick;
  let hero;
  let danger;
  let message;

  const click = () => {
    const button = {
      dataset: { dice: '2', actor: 'h1' },
      closest: () => ({ dataset: { messageId: 'm1' } }),
    };
    onClick({
      target: { closest: (sel) => (sel === '.gm-buy-dice' ? button : null) },
      preventDefault() {},
    });
  };
  // Wait until every fake save has finished, so no purchase is still in progress.
  const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

  beforeEach(() => {
    global.document = { addEventListener: (type, fn) => (onClick = fn) };
    message = {
      id: 'm1',
      flagged: false,
      getFlag: () => message.flagged,
      unsetFlag: jest.fn(async () => {
        message.flagged = false;
      }),
      // Like Foundry: the flag only changes after the server has saved it.
      setFlag: jest.fn(
        () =>
          new Promise((resolve) =>
            setTimeout(() => {
              message.flagged = true;
              resolve();
            }, 0),
          ),
      ),
    };
    hero = { system: { heropts: 1 }, update: jest.fn(async () => {}) };
    danger = { system: { points: 0 }, update: jest.fn(async () => {}) };
    global.ui = { notifications: { warn: jest.fn(), error: jest.fn() } };
    global.game = {
      user: { isGM: true },
      messages: { get: () => message },
      actors: { get: () => hero, find: () => danger },
      i18n: { localize: (key) => key, format: (key) => key },
    };
    chatEventHandler();
  });

  it('pays once when the button is clicked twice before the save finishes', async () => {
    click();
    click();
    await settle();
    expect(hero.update).toHaveBeenCalledTimes(1);
    expect(hero.update).toHaveBeenCalledWith({ 'system.heropts': 3 });
    expect(danger.update).toHaveBeenCalledTimes(1);
  });

  it('has no Hero Point cap: each bought die gives 1 Hero Point and 1 Danger Point (cap. 4)', async () => {
    hero.system.heropts = 4;
    click();
    await settle();
    expect(hero.update).toHaveBeenCalledWith({ 'system.heropts': 6 });
    expect(danger.update).toHaveBeenCalledWith({ 'system.points': 2 });
  });

  it('gives the Hero Points back when a save fails, so a retry pays exactly once', async () => {
    danger.update.mockRejectedValueOnce(new Error('offline'));
    click();
    await settle();
    expect(hero.update).toHaveBeenLastCalledWith({ 'system.heropts': 1 });
    expect(message.flagged).toBe(false);
    expect(ui.notifications.error).toHaveBeenCalled();

    click();
    await settle();
    expect(hero.update).toHaveBeenLastCalledWith({ 'system.heropts': 3 });
    expect(danger.update).toHaveBeenCalledTimes(2);
  });
});

describe('a Duelist maneuver', () => {
  let onClick;
  let actor;
  const click = () => {
    const button = { dataset: { actor: 'h1', maneuver: 'slash' } };
    onClick({
      target: { closest: (sel) => (sel === '.duel-maneuver' ? button : null) },
      preventDefault() {},
    });
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

  beforeEach(() => {
    global.document = { addEventListener: (type, fn) => (onClick = fn) };
    actor = {
      id: 'h1',
      isOwner: true,
      type: 'hero',
      system: { initiative: 2, skills: { weaponry: { value: 3 } } },
      items: [{ type: 'duelstyle' }],
      lastManeuver: null,
      update: jest.fn(async () => {}),
      getFlag: () => actor.lastManeuver,
      // Like Foundry: the flag is only set once the server has saved it.
      setFlag: jest.fn(
        (scope, key, value) =>
          new Promise((resolve) =>
            setTimeout(() => {
              actor.lastManeuver = value;
              resolve();
            }, 0),
          ),
      ),
    };
    global.ui = { notifications: { warn: jest.fn(), error: jest.fn() } };
    global.ChatMessage = { create: jest.fn(async () => {}), getSpeaker: () => ({}) };
    global.CONFIG = { SVNSEA2E: { maneuvers: { slash: 'SVNSEA2E.Slash' } } };
    global.game = {
      combats: [],
      actors: { get: () => actor },
      i18n: { localize: (key) => key, format: (key) => key },
    };
    chatEventHandler();
  });

  it('a second click before the first is posted spends the Raise and posts only once', async () => {
    click();
    click();
    await settle();
    expect(ChatMessage.create).toHaveBeenCalledTimes(1);
    expect(actor.update).toHaveBeenCalledTimes(1);
    expect(actor.update).toHaveBeenCalledWith({ system: { initiative: 1 } });
  });
});
