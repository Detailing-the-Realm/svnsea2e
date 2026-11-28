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
    global.ui = { notifications: { warn: jest.fn() } };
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

  it('caps hero points at 4', async () => {
    hero.system.heropts = 3;
    click();
    await settle();
    expect(hero.update).toHaveBeenCalledWith({ 'system.heropts': 4 });
  });
});
