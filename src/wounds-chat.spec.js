jest.mock('./combat.js', () => ({ updateInitiative: jest.fn(), actorFromRef: jest.fn() }));
import { crewAttack, hideWoundsControls, inflictWounds, registerWoundsQuery, resolveWounds } from './wounds-chat.js';

describe('taking Wounds on the GM client', () => {
  let target;
  let message;
  const owner = { user: { id: 'owner' } };
  // A card whose flag changes when it is saved, as in Foundry
  const cardMessage = (wounds) => {
    let state = { target: 'Actor.a1', wounds, dramatic: 0, result: null };
    return {
      getFlag: () => state,
      update: jest.fn(async (data) => {
        state = data['flags.svnsea2e.wounds'] ?? state;
      }),
    };
  };

  beforeEach(() => {
    const users = new Map([
      ['owner', { id: 'owner' }],
      ['intruder', { id: 'intruder' }],
    ]);
    target = {
      id: 'a1',
      type: 'hero',
      name: 'Isabella',
      system: { initiative: 2, wounds: { value: 0, max: 20 } },
      testUserPermission: (user) => user.id === 'owner',
      update: jest.fn(async () => {}),
    };
    message = cardMessage(3);
    global.game = { users, messages: new Map([['m1', message]]), actors: new Map([['a1', target]]) };
    global.CONFIG = { queries: {} };
    global.fromUuid = jest.fn(async () => target);
    global.fromUuidSync = () => target;
    global.foundry = { applications: { handlebars: { renderTemplate: jest.fn(async () => '') } } };
  });

  it('trusts the sender Foundry reports, not a userId inside the query data', async () => {
    registerWoundsQuery();
    const query = CONFIG.queries['svnsea2e.wounds'];
    await expect(query({ messageId: 'm1', prevent: 0, userId: 'owner' }, { user: { id: 'intruder' } })).rejects.toThrow(
      'not allowed',
    );
    expect(target.update).not.toHaveBeenCalled();
  });

  it('applies the Wounds once when two requests arrive together', async () => {
    registerWoundsQuery();
    const query = CONFIG.queries['svnsea2e.wounds'];
    const results = await Promise.allSettled([
      query({ messageId: 'm1', prevent: 0 }, owner),
      query({ messageId: 'm1', prevent: 0 }, owner),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
    expect(target.update).toHaveBeenCalledTimes(1);
    expect(target.update).toHaveBeenCalledWith({ 'system.wounds.value': 3 });
  });

  it('adds up the Wounds of two cards on the same target taken together', async () => {
    game.messages.set('m2', cardMessage(2));
    target.update.mockImplementation(async (data) => {
      target.system.wounds.value = data['system.wounds.value'];
    });
    registerWoundsQuery();
    const query = CONFIG.queries['svnsea2e.wounds'];
    await Promise.all([query({ messageId: 'm1', prevent: 0 }, owner), query({ messageId: 'm2', prevent: 0 }, owner)]);
    expect(target.system.wounds.value).toBe(5);
  });

  it('applies the fifth wound as a dramatic heart, without adding a normal wound', async () => {
    target.system.wounds = { value: 4, max: 20 };
    target.system.dwounds = { value: 0, max: 4 };
    message.getFlag = () => ({ target: 'Actor.a1', wounds: 1, dramatic: 0, result: null });
    await resolveWounds({ messageId: 'm1', prevent: 0, userId: 'owner' });
    expect(target.update).toHaveBeenCalledWith({ 'system.wounds.value': 4, 'system.dwounds.value': 1 });
  });

  it('reopens the card when the save fails, so a retry is the only way the Wounds land', async () => {
    target.update.mockRejectedValueOnce(new Error('offline'));
    await expect(resolveWounds({ messageId: 'm1', prevent: 0, userId: 'owner' })).rejects.toThrow('offline');
    // The card was marked taken before the save, and reopened after it failed
    const marks = message.update.mock.calls.map(([data]) => data['flags.svnsea2e.wounds'].result);
    expect(marks[0]).not.toBeNull();
    expect(marks.at(-1)).toBeNull();
  });
});

describe('taking Hits on a ship', () => {
  let ship;
  let hero;
  let message;
  const { updateInitiative } = jest.requireMock('./combat.js');

  beforeEach(() => {
    updateInitiative.mockClear();
    hero = { id: 'h1', type: 'hero', system: { initiative: 2 }, testUserPermission: (user) => user.id === 'owner' };
    ship = {
      id: 's1',
      type: 'ship',
      name: 'Sirena',
      system: {
        initiative: 0,
        damaged: false,
        wounds: { value: 0, max: 20 },
        dwounds: { value: 0, max: 4 },
        crews: [{ name: 'Prua', strength: 5 }],
      },
      testUserPermission: (user) => user.id === 'owner',
      update: jest.fn(async () => {}),
    };
    message = {
      getFlag: () => ({ target: 'Actor.s1', wounds: 3, dramatic: 0, result: null }),
      update: jest.fn(async () => {}),
    };
    global.game = {
      users: new Map([['owner', { id: 'owner', character: hero }]]),
      messages: new Map([['m1', message]]),
      i18n: { localize: (k) => k },
    };
    global.fromUuid = jest.fn(async () => ship);
    global.fromUuidSync = () => ship;
    global.foundry = { applications: { handlebars: { renderTemplate: jest.fn(async () => '') } } };
  });

  it('turns Wounds into Hits on the hull, prevented with the requester Hero Raises', async () => {
    await resolveWounds({ messageId: 'm1', prevent: 1, userId: 'owner' });
    expect(updateInitiative).toHaveBeenCalledWith(hero, 1);
    expect(ship.update).toHaveBeenCalledWith({ 'system.wounds.value': 2, 'system.dwounds.value': 0 });
  });

  it('does not spend the Raises of a Hero the requester does not own', async () => {
    hero.testUserPermission = () => false;
    await resolveWounds({ messageId: 'm1', prevent: 1, userId: 'owner' });
    expect(updateInitiative).not.toHaveBeenCalledWith(hero, expect.anything());
    expect(ship.update).toHaveBeenCalledWith({ 'system.wounds.value': 3, 'system.dwounds.value': 0 });
  });

  const aimAt = (apply) => (message.getFlag = () => ({ target: 'Actor.s1', wounds: 3, dramatic: 0, result: null, apply }));

  it('applies the Wounds to the Crew the attacker chose', async () => {
    aimAt('0');
    await resolveWounds({ messageId: 'm1', prevent: 0, userId: 'owner' });
    expect(ship.update).toHaveBeenCalledWith({ 'system.crews': [{ name: 'Prua', strength: 2 }] });
  });

  it('ignores a target owner who asks for a Crew when the attacker aimed at the hull', async () => {
    aimAt('hull');
    await resolveWounds({ messageId: 'm1', prevent: 0, apply: '0', userId: 'owner' });
    expect(ship.update).toHaveBeenCalledWith({ 'system.wounds.value': 3, 'system.dwounds.value': 0 });
  });

  it('refuses a card whose Crew was deleted or renamed after it was posted', async () => {
    const aimedAt = (aimCrew) =>
      (message.getFlag = () => ({ target: 'Actor.s1', wounds: 3, dramatic: 0, result: null, apply: '0', aimCrew }));
    aimedAt({ name: 'Poppa', count: 1 }); // renamed
    await expect(resolveWounds({ messageId: 'm1', prevent: 0, userId: 'owner' })).rejects.toThrow('crew changed');
    aimedAt({ name: 'Prua', count: 2 }); // one Crew deleted, the others moved up
    await expect(resolveWounds({ messageId: 'm1', prevent: 0, userId: 'owner' })).rejects.toThrow('crew changed');
    expect(ship.update).not.toHaveBeenCalled();
    expect(message.update).not.toHaveBeenCalled();

    aimedAt({ name: 'Prua', count: 1 });
    await resolveWounds({ messageId: 'm1', prevent: 0, userId: 'owner' });
    expect(ship.update).toHaveBeenCalledWith({ 'system.crews': [{ name: 'Prua', strength: 2 }] });
  });

  it('falls back to the hull for an unknown Crew index', async () => {
    aimAt('7');
    await resolveWounds({ messageId: 'm1', prevent: 0, userId: 'owner' });
    expect(ship.update).toHaveBeenCalledWith({ 'system.wounds.value': 3, 'system.dwounds.value': 0 });
  });

  it('hides the prevent field from an owner without a Hero, who could not spend Raises', () => {
    const card = () => {
      const prevent = { remove: jest.fn() };
      const html = {
        querySelector: (sel) => (sel === '[name=prevent]' ? { closest: () => prevent } : null),
      };
      return { html, prevent };
    };
    ship.isOwner = true;
    global.game.user = { character: null };
    const lonely = card();
    hideWoundsControls(message, lonely.html);
    expect(lonely.prevent.remove).toHaveBeenCalled();

    global.game.user = { character: hero };
    const crewed = card();
    hideWoundsControls(message, crewed.html);
    expect(crewed.prevent.remove).not.toHaveBeenCalled();
  });

  it('lets nobody prevent Hits on a Damaged ship, and the Hit sinks her', async () => {
    Object.assign(ship.system, { damaged: true, wounds: { value: 20, max: 20 }, dwounds: { value: 4, max: 4 } });
    await resolveWounds({ messageId: 'm1', prevent: 3, userId: 'owner' });
    expect(updateInitiative).not.toHaveBeenCalled();
    expect(ship.update).toHaveBeenCalledWith(expect.objectContaining({ 'system.sunk': true }));
  });
});

describe('a Crew acting at the end of the Round', () => {
  let ship;
  let enemy;
  let prompt;

  beforeEach(() => {
    enemy = { uuid: 'Actor.e1', type: 'ship', name: 'Nemica', system: { wounds: { value: 0 }, crews: [], damaged: false } };
    ship = {
      isOwner: true,
      system: { damaged: false, sunk: false, crews: [{ name: 'Prua', strength: 4 }, { name: '', strength: 0 }] },
    };
    prompt = jest.fn(async () => ({ bonus: 0, apply: '0' }));
    global.Roll = class {
      constructor(formula) {
        this.formula = formula;
      }
      async evaluate() {
        // 9+1 and 5+5: two Raises
        this.dice = [{ results: [9, 1, 5, 5].map((result) => ({ result })) }];
        return this;
      }
    };
    global.ChatMessage = { create: jest.fn(async (data) => data), getSpeaker: () => ({}) };
    global.ui = { notifications: { warn: jest.fn() } };
    global.game = {
      user: { targets: { size: 1, first: () => ({ actor: enemy }) } },
      i18n: { localize: (k) => k },
    };
    global.fromUuidSync = () => enemy;
    global.foundry = {
      applications: { api: { DialogV2: { prompt } }, handlebars: { renderTemplate: jest.fn(async () => '') } },
      utils: { escapeHTML: (t) => t },
    };
  });

  it('rolls its Strength and posts its Raises, plus the Adventure bonus', async () => {
    await crewAttack(ship, 0);
    expect(ChatMessage.create.mock.calls[0][0].flags.svnsea2e.wounds).toMatchObject({
      target: 'Actor.e1', wounds: 2, crew: 'Prua', dice: [9, 5, 5, 1], apply: '0',
    });

    prompt.mockResolvedValue({ bonus: 1, apply: 'hull' });
    await crewAttack(ship, 0);
    expect(ChatMessage.create.mock.calls[1][0].flags.svnsea2e.wounds.wounds).toBe(3);
  });

  it('does not act for a Damaged or sunk ship, a Crew with no Strength, or a wrong index', async () => {
    await crewAttack(ship, 1);
    await crewAttack(ship, 7);
    await crewAttack({ ...ship, system: { ...ship.system, damaged: true } }, 0);
    await crewAttack({ ...ship, system: { ...ship.system, sunk: true } }, 0);
    expect(ChatMessage.create).not.toHaveBeenCalled();
  });

  it('remembers which Crew of the enemy ship it aimed at, so the GM can check it is still there', async () => {
    enemy.system.crews = [{ name: 'Ponte', strength: 3 }];
    await crewAttack(ship, 0);
    expect(ChatMessage.create.mock.calls[0][0].flags.svnsea2e.wounds.aimCrew).toEqual({ name: 'Ponte', count: 1 });
  });

  it('a double click rolls the Crew once', async () => {
    await Promise.all([crewAttack(ship, 0), crewAttack(ship, 0)]);
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(ChatMessage.create).toHaveBeenCalledTimes(1);
  });

  it('in a fight, a Crew acts once per Round: a second order is refused until the next Round', async () => {
    ship.setFlag = jest.fn(async (scope, key, value) => {
      ship.flags = { [scope]: { crewActed: { [key.split('.')[1]]: value } } };
    });
    game.combat = { id: 'c1', round: 2, started: true };
    await crewAttack(ship, 0);
    expect(ship.setFlag).toHaveBeenCalledWith('svnsea2e', 'crewActed.0', 'c1:2');

    await crewAttack(ship, 0);
    expect(ChatMessage.create).toHaveBeenCalledTimes(1);
    expect(ui.notifications.warn).toHaveBeenCalledWith('SVNSEA2E.WoundCard.CrewActed', { localize: true });

    game.combat.round = 3;
    await crewAttack(ship, 0);
    expect(ChatMessage.create).toHaveBeenCalledTimes(2);
  });

  it('posts nothing when the dialog is closed', async () => {
    prompt.mockResolvedValue(null);
    await crewAttack(ship, 0);
    expect(ChatMessage.create).not.toHaveBeenCalled();
  });
});

describe('inflicting Wounds', () => {
  const { updateInitiative } = jest.requireMock('./combat.js');
  const hero = { isOwner: true, type: 'hero', system: { initiative: 3 } };
  const enemy = { uuid: 'Actor.e1', type: 'villain', name: 'Malvagio', system: { wounds: { value: 0 } } };

  beforeEach(() => {
    updateInitiative.mockClear();
    global.ChatMessage = { create: jest.fn(async (data) => data), getSpeaker: () => ({}) };
    global.ui = { notifications: { warn: jest.fn() } };
    global.game = { user: { targets: { size: 1, first: () => ({ actor: enemy }) } }, i18n: { localize: (k) => k } };
    global.fromUuidSync = () => enemy;
    global.foundry = {
      applications: {
        api: { DialogV2: { prompt: jest.fn(async () => ({ raises: 2, firearm: false, apply: 'hull' })) } },
        handlebars: { renderTemplate: jest.fn(async () => '') },
      },
      utils: { escapeHTML: (t) => t },
    };
  });

  it('spends the Raises once the card is posted', async () => {
    await inflictWounds(hero);
    expect(ChatMessage.create.mock.calls[0][0].flags.svnsea2e.wounds.wounds).toBe(2);
    expect(updateInitiative).toHaveBeenCalledWith(hero, 1);
  });

  it('a second click while the dialog is open deals no second set of Wounds', async () => {
    await Promise.all([inflictWounds(hero), inflictWounds(hero)]);
    expect(ChatMessage.create).toHaveBeenCalledTimes(1);
    expect(foundry.applications.api.DialogV2.prompt).toHaveBeenCalledTimes(1);
  });

  it('reads the Raises again after the dialog: one spent meanwhile stays spent', async () => {
    foundry.applications.api.DialogV2.prompt.mockImplementationOnce(async () => {
      hero.system.initiative = 2; // spent from the HUD while the dialog was open
      return { raises: 2, firearm: false, apply: 'hull' };
    });
    await inflictWounds(hero);
    hero.system.initiative = 3;
    expect(ChatMessage.create.mock.calls[0][0].flags.svnsea2e.wounds.wounds).toBe(2);
    expect(updateInitiative).toHaveBeenCalledWith(hero, 0);
  });

  it('posts nothing when every Raise was spent while the dialog was open', async () => {
    foundry.applications.api.DialogV2.prompt.mockImplementationOnce(async () => {
      hero.system.initiative = 0;
      return { raises: 2, firearm: false, apply: 'hull' };
    });
    await inflictWounds(hero);
    hero.system.initiative = 3;
    expect(ChatMessage.create).not.toHaveBeenCalled();
    expect(updateInitiative).not.toHaveBeenCalled();
  });

  it('keeps the Raises when the card cannot be posted', async () => {
    ChatMessage.create.mockRejectedValue(new Error('offline'));
    await expect(inflictWounds(hero)).rejects.toThrow('offline');
    expect(updateInitiative).not.toHaveBeenCalled();
  });
});
