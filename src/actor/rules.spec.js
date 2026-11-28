import {
  villainDerived,
  bruteDerived,
  terrifyingFear,
  woundEffects,
} from './rules';

describe('villainDerived', () => {
  test.each([
    // strength, influence -> villainy, woundsMax, skillEquivalent
    [10, 5, 15, 44, 5],
    [5, 0, 5, 24, 3],
    [1, 2, 3, 8, 1],
    [15, 5, 20, 64, 8],
  ])('Forza %i Influenza %i', (strength, influence, villainy, woundsMax, skillEq) => {
    expect(villainDerived(strength, influence, 4)).toEqual({
      villainy,
      woundsMax,
      skillEquivalent: skillEq,
    });
  });
});

describe('bruteDerived', () => {
  test('wounds max equals strength, damage is remaining strength', () => {
    expect(bruteDerived(5, 0)).toEqual({ woundsMax: 5, damage: 5 });
    expect(bruteDerived(5, 3)).toEqual({ woundsMax: 5, damage: 2 });
    expect(bruteDerived(5, 9)).toEqual({ woundsMax: 5, damage: 0 });
  });
});

describe('terrifyingFear', () => {
  test.each([
    [1, 1],
    [4, 1],
    [5, 2],
    [12, 3],
    [20, 5],
  ])('Forza %i -> Paura %i', (strength, fear) => {
    expect(terrifyingFear(strength)).toBe(fear);
  });
});

describe('woundEffects', () => {
  test.each([
    // dramatic wounds -> bonusDice, villainBonus, explodes, helpless
    [0, 0, 0, false, false],
    [1, 1, 0, false, false],
    [2, 1, 2, false, false],
    [3, 1, 2, true, false],
    [4, 1, 2, true, true],
  ])('%i FD', (dw, bonusDice, villainBonus, explodes, helpless) => {
    expect(woundEffects(dw)).toEqual({ bonusDice, villainBonus, explodes, helpless });
  });

  test('Duro da Uccidere: helpless at 5, villains get +3', () => {
    expect(woundEffects(4, { hardToKill: true })).toMatchObject({
      helpless: false,
      villainBonus: 3,
    });
    expect(woundEffects(5, { hardToKill: true }).helpless).toBe(true);
  });
});
