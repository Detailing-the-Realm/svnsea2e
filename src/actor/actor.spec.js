describe('SvnSea2EActor._preUpdate', () => {
  let SvnSea2EActor;

  beforeAll(() => {
    global.Actor = class {
      async _preUpdate() {
        return true;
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
    SvnSea2EActor = require('./actor.js').SvnSea2EActor;
  });

  const hero = () => {
    const actor = Object.create(SvnSea2EActor.prototype);
    actor.system = {
      wounds: { value: 0, max: 20 },
      dwounds: { value: 0, max: 4 },
    };
    return actor;
  };

  it('fills a Dramatic Wound star when wounds reach the next step', async () => {
    const changed = { system: { wounds: { value: 10 } } };
    await hero()._preUpdate(changed, {}, {});
    expect(changed.system.dwounds.value).toBe(2);
  });

  it('keeps an explicit Dramatic Wound change', async () => {
    const changed = { system: { wounds: { value: 10 }, dwounds: { value: 0 } } };
    await hero()._preUpdate(changed, {}, {});
    expect(changed.system.dwounds.value).toBe(0);
  });
});
