import { updateInitiative } from './combat.js';

describe('updateInitiative', () => {
  it('still updates the fight when a combatant has lost its actor', () => {
    const mine = { actorId: 'a1', update: jest.fn() };
    const orphan = { actorId: 'gone', actor: null, update: jest.fn() };
    const actorUpdate = jest.fn();
    global.game = {
      combats: [{ active: true, combatants: [orphan, mine] }],
      actors: [{ id: 'a1', update: actorUpdate }],
    };

    updateInitiative('a1', '3');

    expect(mine.update).toHaveBeenCalledWith({ initiative: 3 });
    expect(orphan.update).not.toHaveBeenCalled();
    expect(actorUpdate).toHaveBeenCalledWith({ system: { initiative: 3 } });
  });
});
