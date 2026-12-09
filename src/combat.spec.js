import { actorFromRef, updateInitiative, resetRaisesForRound, spendRaise, hudCombatants, hudCrews, setRaisesFromRoll, clearRaisesAfterCombat } from './combat.js';

describe('clearRaisesAfterCombat', () => {
  const fight = () => {
    const hero = { system: { initiative: 3 }, update: jest.fn() };
    const idle = { system: { initiative: 0 }, update: jest.fn() };
    return { hero, idle, combat: { combatants: [{ actor: hero }, { actor: idle }, { actor: null }] } };
  };

  it('the active GM clears the Raises left on the actors of a deleted fight', () => {
    const { hero, idle, combat } = fight();
    global.game = { users: { activeGM: { isSelf: true } } };
    clearRaisesAfterCombat(combat);
    expect(hero.update).toHaveBeenCalledWith({ system: { initiative: 0 } });
    expect(idle.update).not.toHaveBeenCalled();
  });

  it('other clients do nothing', () => {
    const { hero, combat } = fight();
    global.game = { users: { activeGM: { isSelf: false } } };
    clearRaisesAfterCombat(combat);
    expect(hero.update).not.toHaveBeenCalled();
  });
});

describe('updateInitiative', () => {
  it('still updates the fight when a combatant has lost its actor', () => {
    const mine = { actorId: 'a1', token: { actorLink: true }, update: jest.fn() };
    const orphan = { actorId: 'gone', actor: null, update: jest.fn() };
    const actor = { id: 'a1', isToken: false, update: jest.fn() };
    global.game = { combats: [{ active: true, combatants: [orphan, mine] }] };

    updateInitiative(actor, '3');

    expect(mine.update).toHaveBeenCalledWith({ initiative: 3 });
    expect(orphan.update).not.toHaveBeenCalled();
    expect(actor.update).toHaveBeenCalledWith({ system: { initiative: 3 } });
  });

  it('two unlinked copies of one monster keep their own Raises', () => {
    const wolf1 = { actorId: 'wolf', tokenId: 't1', token: { actorLink: false }, update: jest.fn() };
    const wolf2 = { actorId: 'wolf', tokenId: 't2', token: { actorLink: false }, update: jest.fn() };
    const tokenActor = { id: 'wolf', isToken: true, token: { id: 't1' }, update: jest.fn() };
    const baseActor = { id: 'wolf', isToken: false, update: jest.fn() };
    global.game = { combats: [{ active: true, combatants: [wolf1, wolf2] }] };

    updateInitiative(tokenActor, 4);
    expect(wolf1.update).toHaveBeenCalledWith({ initiative: 4 });
    expect(wolf2.update).not.toHaveBeenCalled();
    expect(tokenActor.update).toHaveBeenCalledWith({ system: { initiative: 4 } });

    // The base actor's sheet does not reach unlinked tokens
    updateInitiative(baseActor, 2);
    expect(wolf2.update).not.toHaveBeenCalled();
  });
});

describe('actorFromRef', () => {
  it('reads a uuid, or a bare id from cards posted before uuids', () => {
    const a1 = { id: 'a1' };
    global.fromUuidSync = jest.fn(() => 'token actor');
    global.game = { actors: new Map([['a1', a1]]) };
    expect(actorFromRef('Scene.s.Token.t.Actor.a1')).toBe('token actor');
    expect(actorFromRef('a1')).toBe(a1);
    expect(actorFromRef(undefined)).toBeUndefined();
  });
});

describe('resetRaisesForRound', () => {
  const mk = (isSelf) => {
    const a1 = { update: jest.fn() };
    const combat = {
      combatants: [{ id: 'c1', actorId: 'a1', actor: a1 }, { id: 'c2', actorId: 'gone', actor: null }],
      updateEmbeddedDocuments: jest.fn(),
    };
    global.game = { users: { activeGM: { isSelf } } };
    return { combat, a1 };
  };

  it('as the active GM, clears every combatant in one write and zeroes each actor', () => {
    const { combat, a1 } = mk(true);
    resetRaisesForRound(combat);
    expect(combat.updateEmbeddedDocuments).toHaveBeenCalledWith('Combatant', [
      { _id: 'c1', initiative: null },
      { _id: 'c2', initiative: null },
    ]);
    expect(a1.update).toHaveBeenCalledWith({ system: { initiative: 0 } });
  });

  it('tells the GM when a Raise could not be cleared', async () => {
    const { combat, a1 } = mk(true);
    a1.update.mockRejectedValue(new Error('offline'));
    global.ui = { notifications: { error: jest.fn() } };
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await resetRaisesForRound(combat);
    expect(ui.notifications.error).toHaveBeenCalled();
  });

  it('does nothing for anyone but the active GM, so there is one writer', () => {
    const { combat, a1 } = mk(false);
    resetRaisesForRound(combat);
    expect(combat.updateEmbeddedDocuments).not.toHaveBeenCalled();
    expect(a1.update).not.toHaveBeenCalled();
  });
});

describe('spendRaise', () => {
  let actor;
  beforeEach(() => {
    actor = { update: jest.fn() };
  });
  const mk = (initiative, isOwner = true) => ({ initiative, isOwner, actorId: 'a1', actor, update: jest.fn() });

  it('spends one raise on this combatant only, and on its own actor like updateInitiative', () => {
    const c = mk(3);
    const twin = mk(3);
    spendRaise(c);
    expect(c.update).toHaveBeenCalledWith({ initiative: 2 });
    expect(actor.update).toHaveBeenCalledWith({ system: { initiative: 2 } });
    expect(twin.update).not.toHaveBeenCalled();
  });

  it('does nothing with no raise left or for a non-owner', () => {
    for (const c of [mk(0), mk(null), mk(3, false)]) {
      spendRaise(c);
      expect(c.update).not.toHaveBeenCalled();
    }
    expect(actor.update).not.toHaveBeenCalled();
    expect(() => spendRaise(undefined)).not.toThrow();
  });
});

describe('hudCombatants', () => {
  const mine = { id: 'c1', isOwner: true };
  const other = { id: 'c2', isOwner: false };
  const combat = { combatants: [mine, other], combatant: other };

  it('shows a player the combatants they own', () => {
    expect(hudCombatants(combat, { isGM: false })).toEqual([mine]);
  });

  it('shows the GM only whoever acts now, not the whole fight', () => {
    expect(hudCombatants(combat, { isGM: true })).toEqual([other]);
    expect(hudCombatants({ ...combat, combatant: null }, { isGM: true })).toEqual([]);
  });

  it('shows nothing without an active fight', () => {
    expect(hudCombatants(null, { isGM: false })).toEqual([]);
  });
});

describe('hudCrews', () => {
  const ship = (system) => ({
    type: 'ship',
    system: { damaged: false, sunk: false, crews: [{ name: 'Cannonieri', strength: 6 }, { name: '', strength: 0 }, { name: '', strength: 3 }], ...system },
  });

  it('gives a ship one entry per Crew that still has Strength, keeping its index', () => {
    expect(hudCrews(ship())).toEqual([
      { index: 0, name: 'Cannonieri' },
      { index: 2, name: '' },
    ]);
  });

  it('gives none to a Damaged or sunk ship, which cannot fire (cap. 7)', () => {
    expect(hudCrews(ship({ damaged: true }))).toEqual([]);
    expect(hudCrews(ship({ sunk: true }))).toEqual([]);
  });

  it('hides a Crew that already acted this Round, and shows it again next Round', () => {
    const acted = { ...ship(), flags: { svnsea2e: { crewActed: { 0: 'c1:2' } } } };
    expect(hudCrews(acted, 'c1:2')).toEqual([{ index: 2, name: '' }]);
    expect(hudCrews(acted, 'c1:3')).toHaveLength(2);
  });

  it('gives none to anyone but a ship', () => {
    expect(hudCrews({ type: 'playercharacter', system: {} })).toEqual([]);
    expect(hudCrews(null)).toEqual([]);
  });
});

describe('setRaisesFromRoll', () => {
  const actor = { id: 'a1', isToken: false };
  const mk = (initiative, active = true) => {
    const c = { actorId: 'a1', token: { actorLink: true }, initiative, update: jest.fn() };
    actor.update = jest.fn();
    global.game = { combats: [{ active, combatants: [c] }] };
    return { c, actorUpdate: actor.update };
  };

  test.each([[null], [undefined]])('sets the Raises when the actor has not rolled this Round (%p)', (initiative) => {
    const { c, actorUpdate } = mk(initiative);
    setRaisesFromRoll(actor, 3);
    expect(c.update).toHaveBeenCalledWith({ initiative: 3 });
    expect(actorUpdate).toHaveBeenCalledWith({ system: { initiative: 3 } });
  });

  test.each([
    ['still being spent', 2],
    ['all spent: a second roll this Round must not refill them', 0],
  ])('does not overwrite Raises %s', (_, initiative) => {
    const { c, actorUpdate } = mk(initiative);
    setRaisesFromRoll(actor, 5);
    expect(c.update).not.toHaveBeenCalled();
    expect(actorUpdate).not.toHaveBeenCalled();
  });

  test('does nothing out of combat', () => {
    const { c, actorUpdate } = mk(null, false);
    setRaisesFromRoll(actor, 3);
    expect(c.update).not.toHaveBeenCalled();
    expect(actorUpdate).not.toHaveBeenCalled();
  });
});
