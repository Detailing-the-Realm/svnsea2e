// The official book compendia: published, but hidden from everyone until the GM confirms owning the books.
const fs = require('fs');
const path = require('path');

const hooks = {};
global.Hooks = { once: (name, fn) => (hooks[name] = fn), on: (name, fn) => (hooks[name] = fn) };
const { OFFICIAL_PACKS } = require('./settings');

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/system.json'), 'utf8'));
const ids = OFFICIAL_PACKS.map((name) => `svnsea2e.${name}`);

function world({ enabled, config = {}, activeGM = true }) {
  const packs = new Map([...ids, 'svnsea2e.advantages'].map((id) => [id, {}]));
  packs.initializeTree = jest.fn();
  const set = jest.fn(async () => {});
  global.foundry = { utils: { deepClone: (o) => JSON.parse(JSON.stringify(o)) } };
  global.game = {
    packs,
    users: { activeGM: { isSelf: activeGM } },
    settings: { get: (ns, key) => (ns === 'core' ? config : enabled), set },
  };
  return { packs, set };
}

// A pack renamed in system.json but not in OFFICIAL_PACKS would show without the confirmation
test('every locked book pack is declared in system.json and has its sources', () => {
  const declared = manifest.packs.map((p) => p.name);
  const sources = fs.readdirSync(path.join(__dirname, 'packs'));
  expect(OFFICIAL_PACKS.filter((name) => !declared.includes(name) || !sources.includes(name))).toEqual([]);
});

describe('setup', () => {
  test('disabled: the book packs leave game.packs, for the GM too, and the tree is rebuilt', () => {
    const { packs } = world({ enabled: false });
    hooks.setup();
    expect([...packs.keys()]).toEqual(['svnsea2e.advantages']);
    expect(packs.initializeTree).toHaveBeenCalled();
  });

  test('enabled: every pack stays', () => {
    const { packs } = world({ enabled: true });
    hooks.setup();
    expect(packs.size).toBe(OFFICIAL_PACKS.length + 1);
  });
});

describe('ready: the active GM stores the players’ access on the server', () => {
  test('enabled: players and trusted players observe the packs', () => {
    const { set } = world({ enabled: true });
    hooks.ready();
    const [, , config] = set.mock.calls[0];
    for (const id of ids) expect(config[id].ownership).toEqual({ PLAYER: 'OBSERVER', TRUSTED: 'OBSERVER', ASSISTANT: 'OWNER' });
  });

  test('disabled: access goes back to none, other settings of the pack are kept', () => {
    const config = { [ids[0]]: { ownership: { PLAYER: 'OBSERVER' }, locked: true } };
    const { set } = world({ enabled: false, config });
    hooks.ready();
    const [, , saved] = set.mock.calls[0];
    expect(saved[ids[0]]).toEqual({ ownership: { PLAYER: 'NONE', TRUSTED: 'NONE', ASSISTANT: 'OWNER' }, locked: true });
    expect(config[ids[0]].ownership.PLAYER).toBe('OBSERVER'); // the live value is untouched until the save
  });

  test('a refused save is shown to the GM, not lost in the console', async () => {
    const { set } = world({ enabled: false, config: { [ids[0]]: { ownership: { PLAYER: 'OBSERVER' } } } });
    set.mockRejectedValue(new Error('refused'));
    global.ui = { notifications: { error: jest.fn() } };
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await hooks.ready();
    expect(ui.notifications.error).toHaveBeenCalled();
    console.error.mockRestore();
  });

  test('already aligned, or not the active GM: nothing is saved', () => {
    const level = { PLAYER: 'NONE', TRUSTED: 'NONE', ASSISTANT: 'OWNER' };
    const aligned = Object.fromEntries(ids.map((id) => [id, { ownership: level }]));
    const a = world({ enabled: false, config: aligned });
    hooks.ready();
    expect(a.set).not.toHaveBeenCalled();
    const b = world({ enabled: true, activeGM: false });
    hooks.ready();
    expect(b.set).not.toHaveBeenCalled();
  });
});
