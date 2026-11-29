import { updateInitiative, resetRaisesForRound, spendRaise, hudCombatants, setRaisesFromRoll } from './combat.js';

describe('updateInitiative', () => {
  it('still updates the fight when a combatant has lost its actor', () => {
    const mine = { actorId: 'a1', update: jest.fn() };
    const orphan = { actorId: 'gone', actor: null, update: jest.fn() };
    const actorUpdate = jest.fn();
    global.game = {
      combats: [{ active: true, combatants: [orphan, mine] }],
      actors: new Map([['a1', { id: 'a1', update: actorUpdate }]]),
    };

    updateInitiative('a1', '3');

    expect(mine.update).toHaveBeenCalledWith({ initiative: 3 });
    expect(orphan.update).not.toHaveBeenCalled();
    expect(actorUpdate).toHaveBeenCalledWith({ system: { initiative: 3 } });
  });
});

describe('resetRaisesForRound', () => {
  const mk = (isSelf) => {
    const a1 = { update: jest.fn() };
    const combat = {
      combatants: [{ id: 'c1', actorId: 'a1' }, { id: 'c2', actorId: 'gone' }],
      updateEmbeddedDocuments: jest.fn(),
    };
    global.game = { users: { activeGM: { isSelf } }, actors: new Map([['a1', a1]]) };
    return { combat, a1 };
  };

  it('as the active GM, zeroes every combatant in one write and each actor', () => {
    const { combat, a1 } = mk(true);
    resetRaisesForRound(combat);
    expect(combat.updateEmbeddedDocuments).toHaveBeenCalledWith('Combatant', [
      { _id: 'c1', initiative: 0 },
      { _id: 'c2', initiative: 0 },
    ]);
    expect(a1.update).toHaveBeenCalledWith({ system: { initiative: 0 } });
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
    global.game = { actors: new Map([['a1', actor]]) };
  });
  const mk = (initiative, isOwner = true) => ({ initiative, isOwner, actorId: 'a1', update: jest.fn() });

  it('spends one raise on this combatant only, and on the base actor like updateInitiative', () => {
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

describe('setRaisesFromRoll', () => {
  const mk = (initiative, active = true) => {
    const c = { actorId: 'a1', initiative, update: jest.fn() };
    const actorUpdate = jest.fn();
    global.game = {
      combats: [{ active, combatants: [c] }],
      actors: new Map([['a1', { update: actorUpdate }]]),
    };
    return { c, actorUpdate };
  };

  test.each([[null], [0]])('sets the Raises when the actor has none yet (%p)', (initiative) => {
    const { c, actorUpdate } = mk(initiative);
    setRaisesFromRoll('a1', 3);
    expect(c.update).toHaveBeenCalledWith({ initiative: 3 });
    expect(actorUpdate).toHaveBeenCalledWith({ system: { initiative: 3 } });
  });

  test('does not overwrite Raises still being spent this Round', () => {
    const { c, actorUpdate } = mk(2);
    setRaisesFromRoll('a1', 5);
    expect(c.update).not.toHaveBeenCalled();
    expect(actorUpdate).not.toHaveBeenCalled();
  });

  test('does nothing out of combat', () => {
    const { c, actorUpdate } = mk(null, false);
    setRaisesFromRoll('a1', 3);
    expect(c.update).not.toHaveBeenCalled();
    expect(actorUpdate).not.toHaveBeenCalled();
  });
});
