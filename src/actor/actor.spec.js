describe('SvnSea2EActor._preUpdate', () => {
  let SvnSea2EActor;

  beforeAll(() => {
    global.Actor = class {
      async _preUpdate() {
        return true;
      }
      async modifyTokenAttribute() {
        return 'default';
      }
    };
    global.foundry = {
      utils: {
        getProperty: (obj, path) =>
          path.split('.').reduce((o, k) => o?.[k], obj),
        setProperty: (obj, path, value) => {
          const keys = path.split('.');
          const last = keys.pop();
          keys.reduce((o, k) => (o[k] ??= {}), obj)[last] = value;
        },
      },
    };
    global.Hooks = { call: jest.fn(() => true) };
    SvnSea2EActor = require('./actor.js').SvnSea2EActor;
  });

  const hero = () => {
    const actor = Object.create(SvnSea2EActor.prototype);
    actor.type = 'hero';
    actor.system = {
      wounds: { value: 0, max: 20 },
      dwounds: { value: 0, max: 4 },
      woundTrackVersion: 1,
    };
    return actor;
  };

  it('applies damage from a token bar at the dramatic slot', async () => {
    const actor = hero();
    actor.system.wounds.value = 4;
    const changed = { system: { wounds: { value: 5 } } };
    await actor._preUpdate(changed, {}, {});
    expect(changed.system.wounds.value).toBe(4);
    expect(changed.system.dwounds.value).toBe(1);
  });

  it('handles multiple incoming wounds and preserves dramatic wounds on healing', async () => {
    const actor = hero();
    actor.system.dwounds.value = 1;
    const damage = { system: { wounds: { value: 9 } } };
    await actor._preUpdate(damage, {}, {});
    expect(damage.system.wounds.value).toBe(8);
    expect(damage.system.dwounds.value).toBe(2);
    const healing = { system: { wounds: { value: 0 } } };
    actor.system.wounds.value = 8;
    await actor._preUpdate(healing, {}, {});
    expect(healing.system.dwounds).toBeUndefined();
  });

  it('does not reinterpret an explicit legacy migration as damage', async () => {
    const actor = hero();
    actor.system.woundTrackVersion = 0;
    actor.system.wounds.value = 5;
    const changed = { system: { wounds: { value: 4 }, woundTrackVersion: 1 } };
    await actor._preUpdate(changed, {}, {});
    expect(changed.system.wounds.value).toBe(4);
    expect(changed.system.dwounds).toBeUndefined();
  });

  it('migrates a legacy wound track once without changing dramatic wounds', async () => {
    const actor = hero();
    actor.system.woundTrackVersion = 0;
    actor.system.wounds.value = 11;
    actor.system.dwounds.value = 3;
    const changed = { name: 'Isabella' };
    await actor._preUpdate(changed, {}, {});
    expect(changed.system.wounds.value).toBe(9);
    expect(changed.system.dwounds).toBeUndefined();
    expect(changed.system.woundTrackVersion).toBe(1);
  });

  it('keeps an explicit Dramatic Wound change', async () => {
    const changed = { system: { wounds: { value: 10 }, dwounds: { value: 0 } } };
    await hero()._preUpdate(changed, {}, {});
    expect(changed.system.wounds.value).toBe(10);
    expect(changed.system.dwounds.value).toBe(0);
  });

  it('fills the first five token-bar steps without double-counting', async () => {
    const actor = hero();
    actor.update = jest.fn(async (changes) => {
      actor.system.wounds.value = changes['system.wounds.value'];
      actor.system.dwounds.value = changes['system.dwounds.value'];
      return actor;
    });
    for (let i = 1; i <= 5; i++) {
      await actor.modifyTokenAttribute('wounds', 1, true, true);
      expect(actor.system.wounds.value).toBe(Math.min(i, 4));
      expect(actor.system.dwounds.value).toBe(i === 5 ? 1 : 0);
    }
  });

  it('lets a token bar inflict the final dramatic wound even at the normal maximum', async () => {
    const actor = hero();
    actor.system.wounds = { value: 16, max: 16 };
    actor.system.woundTrackSize = 20;
    actor.system.dwounds.value = 3;
    actor.update = jest.fn(async () => actor);
    await actor.modifyTokenAttribute('wounds', 1, true, true);
    expect(actor.update).toHaveBeenCalledWith({ 'system.wounds.value': 16, 'system.dwounds.value': 4 });
    expect(Hooks.call).toHaveBeenCalledWith(
      'modifyTokenAttribute',
      { attribute: 'wounds', value: 1, isDelta: true, isBar: true },
      { 'system.wounds.value': 16, 'system.dwounds.value': 4 },
      actor,
    );
  });

  it('leaves other token bar updates to Foundry', async () => {
    expect(await hero().modifyTokenAttribute('wounds', -1, true, true)).toBe('default');
    expect(await hero().modifyTokenAttribute('initiative', 1, true, false)).toBe('default');
  });

  it('respects token attribute hook cancellation', async () => {
    const actor = hero();
    actor.update = jest.fn();
    Hooks.call.mockReturnValueOnce(false);
    await actor.modifyTokenAttribute('wounds', 1, true, true);
    expect(actor.update).not.toHaveBeenCalled();
  });

  const sunkShip = () => {
    const actor = Object.create(SvnSea2EActor.prototype);
    actor.type = 'ship';
    actor.system = { wounds: { value: 20, max: 20 }, dwounds: { value: 4, max: 4 }, sunk: true };
    return actor;
  };

  it('refloats a sunk ship when her Hits go back below the full track', async () => {
    const changed = { system: { wounds: { value: 19 } } };
    await sunkShip()._preUpdate(changed, {}, {});
    expect(changed.system.sunk).toBe(false);
  });

  it('leaves sunk alone when the update sets it or the track stays full', async () => {
    const sinking = { system: { wounds: { value: 20 }, sunk: true } };
    await sunkShip()._preUpdate(sinking, {}, {});
    expect(sinking.system.sunk).toBe(true);
    const full = { system: { wounds: { value: 20 } } };
    await sunkShip()._preUpdate(full, {}, {});
    expect(full.system.sunk).toBeUndefined();
  });
});
