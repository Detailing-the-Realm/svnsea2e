import {
  computePool,
  dramaticFromWounds,
  compareInitiative,
  villainDerived,
  bruteDerived,
  terrifyingFear,
  woundEffects,
  stepCounter,
  shipDerived,
  shipTrack,
  shipOriginKey,
  shipOriginLabels,
  shipHitsUpdate,
  crewWoundsUpdate,
  crewActed,
  roundKey,
  spendHeroPoints,
  maneuverResult,
  takeWounds,
  woundsUpdate,
  heroWoundsUpdate,
  heroWoundTrack,
  isRepeatedManeuver,
  raiseAfterSpend,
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
    expect(woundEffects(3, { hardToKill: true }).villainBonus).toBe(2);
  });
});

describe('dramaticFromWounds', () => {
  test.each([
    // wounds, woundsMax, dwoundsMax -> dramatic wounds
    [4, 20, 4, 0],
    [5, 20, 4, 1],
    [19, 20, 4, 3], // John, cap. 4: 19 Ferite = 3 FD
    [10, 44, 4, 0], // Malvagio Forza 10: l'undicesima Ferita è Drammatica
    [11, 44, 4, 1],
    [44, 44, 4, 4],
  ])('%i/%i Ferite -> %#', (wounds, max, dmax, dw) => {
    expect(dramaticFromWounds(wounds, max, dmax)).toBe(dw);
  });
});

describe('computePool', () => {
  test('sums every source; help dice count 3 each', () => {
    expect(
      computePool({ skill: 2, trait: 3, bonus: 1, flair: true, interpretation: true, heroDice: 1, helpDice: 1 }),
    ).toBe(12);
  });

  test('Fear removes dice but never below zero', () => {
    expect(computePool({ skill: 2, trait: 3, fear: 2 })).toBe(3);
    expect(computePool({ skill: 1, trait: 1, fear: 5 })).toBe(0);
  });
});

describe('compareInitiative', () => {
  const c = (id, initiative, type) => ({ id, initiative, actor: { type } });
  const order = (...cs) => cs.sort(compareInitiative).map((x) => x.id);

  test('more raises first', () => {
    expect(order(c('a', 2, 'playercharacter'), c('b', 5, 'playercharacter'))).toEqual(['b', 'a']);
  });

  test('villains win ties against heroes', () => {
    expect(order(c('a', 3, 'playercharacter'), c('b', 3, 'villain'))).toEqual(['b', 'a']);
    expect(order(c('a', 3, 'monster'), c('b', 3, 'hero'))).toEqual(['a', 'b']);
  });

  test('no initiative goes last', () => {
    expect(order(c('a', null, 'villain'), c('b', 0, 'playercharacter'))).toEqual(['b', 'a']);
  });

  test('a ship has no Raises of its own, so it follows every captain who rolled (cap. 7)', () => {
    expect(
      order(c('ship', null, 'ship'), c('a', 2, 'playercharacter'), c('b', 5, 'playercharacter'), c('c', 0, 'hero')),
    ).toEqual(['b', 'a', 'c', 'ship']);
  });
});

describe('stepCounter', () => {
  test.each([
    [2, 1, undefined, 3],
    [0, -1, undefined, 0],
    [3, 1, 3, 3],
    [undefined, 1, 4, 1],
  ])('%p %+i (max %p) -> %i', (value, step, max, expected) => {
    expect(stepCounter(value, step, max)).toBe(expected);
  });
});

describe('shipDerived', () => {
  test.each([
    [3, 4, false],
    [4, 4, true],
    [4, 5, false], // background with 5 Critical Hits
  ])('%i criticals of %i -> damaged %p', (criticals, max, damaged) => {
    expect(shipDerived(criticals, max).damaged).toBe(damaged);
  });

  it('sums crew strength', () => {
    expect(shipDerived(0, 4, [{ strength: 7 }, { strength: 3 }]).crewTotal).toBe(10);
  });
});

describe('shipTrack', () => {
  test.each([
    [{}, 5, 4, 20],
    [{ castille: true }, 6, 4, 24],
    [{ famousBattle: true }, 5, 5, 25],
    [{ castille: true, famousBattle: true }, 6, 5, 30],
  ])('%p -> %i Hits per Critical, %i Criticals, %i Hits', (opts, perCritical, criticals, hits) => {
    expect(shipTrack(opts)).toEqual({ hitsPerCritical: perCritical, criticalsMax: criticals, hitsMax: hits });
  });

  it('keeps one Critical Hit every hitsPerCritical Hits on the track', () => {
    const { hitsMax, criticalsMax } = shipTrack({ castille: true });
    expect(dramaticFromWounds(6, hitsMax, criticalsMax)).toBe(1);
    expect(dramaticFromWounds(5, hitsMax, criticalsMax)).toBe(0);
  });
});

describe('shipOriginKey', () => {
  const labels = { castille: 'Castille', vesten: 'Vestenmennavenjar' };

  test.each([
    ['castille', 'castille'],
    ['  Castille ', 'castille'],
    ['Castilla', 'castille'], // a Spanish client's label: same track for an Italian GM
    ['Castilha', 'castille'],
    ['vestenmennavenjar', 'vesten'],
    ['Atlantide', null],
    ['', null],
    [undefined, null],
  ])('%p -> %p', (origin, key) => {
    expect(shipOriginKey(origin, labels)).toBe(key);
  });
});

describe('shipOriginLabels', () => {
  it('turns localization keys into names in the current language', () => {
    const origins = { castille: 'SVNSEA2E.NationCastille', vesten: 'SVNSEA2E.NationVesten' };
    const names = { 'SVNSEA2E.NationCastille': 'Castiglia', 'SVNSEA2E.NationVesten': 'Vesten' };
    const labels = shipOriginLabels(origins, (key) => names[key]);
    expect(labels).toEqual({ castille: 'Castiglia', vesten: 'Vesten' });
    expect(shipOriginKey('castiglia', labels)).toBe('castille');
  });
});

describe('shipHitsUpdate', () => {
  const ship = (value, damaged = false) => ({
    wounds: { value, max: 20 },
    dwounds: { value: damaged ? 4 : Math.trunc(value / 5), max: 4 },
    damaged,
  });

  it('adds Hits and the Critical Hits they reach', () => {
    expect(shipHitsUpdate(ship(3), 3)).toEqual({ 'system.wounds.value': 6, 'system.dwounds.value': 1 });
  });

  it('sinks a Damaged ship on the next Hit', () => {
    expect(shipHitsUpdate(ship(20, true), 1)['system.sunk']).toBe(true);
  });

  it('sinks a ship when the Hits go past the track', () => {
    expect(shipHitsUpdate(ship(18), 3)['system.sunk']).toBe(true);
  });

  it('does not sink on zero Hits or a Hit that only fills the track', () => {
    expect(shipHitsUpdate(ship(20, true), 0)['system.sunk']).toBeUndefined();
    expect(shipHitsUpdate(ship(19), 1)['system.sunk']).toBeUndefined();
  });
});

describe('a Crew acts once per Round (cap. 7)', () => {
  test('roundKey names a started fight Round, null out of one', () => {
    expect(roundKey({ id: 'c1', round: 2, started: true })).toBe('c1:2');
    expect(roundKey({ id: 'c1', round: 0, started: false })).toBeNull();
    expect(roundKey(undefined)).toBeNull();
  });

  test('crewActed is true only for the Crew that acted in this same Round', () => {
    const ship = { flags: { svnsea2e: { crewActed: { 0: 'c1:2' } } } };
    expect(crewActed(ship, 0, 'c1:2')).toBe(true);
    expect(crewActed(ship, 1, 'c1:2')).toBe(false);
    expect(crewActed(ship, 0, 'c1:3')).toBe(false);
    // Out of a fight there are no Rounds to count
    expect(crewActed(ship, 0, null)).toBe(false);
    expect(crewActed({}, 0, 'c1:2')).toBe(false);
  });
});

describe('crewWoundsUpdate', () => {
  const crews = [{ name: 'A', strength: 5 }, { name: 'B', strength: 2 }];

  it('lowers only that Crew, never below 0', () => {
    expect(crewWoundsUpdate(crews, 1, 3)).toEqual({
      'system.crews': [{ name: 'A', strength: 5 }, { name: 'B', strength: 0 }],
    });
    expect(crews[1].strength).toBe(2);
  });
});

describe('spendHeroPoints', () => {
  test.each([
    [2, 1, 1],
    [1, 1, 0],
    [0, 1, null],
    [0, 0, 0],
  ])('%i points, cost %i -> %p', (points, cost, expected) => {
    expect(spendHeroPoints(points, cost)).toBe(expected);
  });
});

describe('maneuverResult', () => {
  test.each([
    ['slash', 3, 5, { cost: 1, wounds: 3, prevented: 0 }],
    ['parry', 3, 5, { cost: 1, wounds: 0, prevented: 3 }],
    ['feint', 3, 5, { cost: 1, wounds: 1, prevented: 0 }],
    ['bash', 3, 5, { cost: 1, wounds: 1, prevented: 0 }],
    ['riposte', 2, 5, { cost: 1, wounds: 2, prevented: 2 }],
    ['lunge', 3, 4, { cost: 4, wounds: 7, prevented: 0, unpreventable: true }],
  ])('%s with Weaponry %i and %i Raises', (key, weaponry, raises, expected) => {
    expect(maneuverResult(key, weaponry, raises)).toEqual(expected);
  });

  it('rejects unknown maneuvers', () => {
    expect(maneuverResult('dance', 3, 3)).toBeNull();
  });
});

describe('isRepeatedManeuver', () => {
  it('blocks the same maneuver in the same round only', () => {
    expect(isRepeatedManeuver({ key: 'slash', round: 2 }, 'slash', 2)).toBe(true);
    expect(isRepeatedManeuver({ key: 'slash', round: 2 }, 'parry', 2)).toBe(false);
    expect(isRepeatedManeuver({ key: 'slash', round: 1 }, 'slash', 2)).toBe(false);
    expect(isRepeatedManeuver(undefined, 'slash', 0)).toBe(false);
  });
});

describe('raiseAfterSpend', () => {
  test('spending one raise leaves one less', () => {
    expect(raiseAfterSpend(3)).toBe(2);
    expect(raiseAfterSpend(1)).toBe(0);
  });

  test('no raise left (or no initiative yet) means nothing to spend', () => {
    expect(raiseAfterSpend(0)).toBeNull();
    expect(raiseAfterSpend(null)).toBeNull();
  });
});

describe('takeWounds', () => {
  test('each Raise prevents one Wound, never more than the Wounds or the Raises', () => {
    expect(takeWounds({ wounds: 3, prevent: 2, raises: 5 })).toEqual({ spent: 2, wounds: 1, dramatic: 0 });
    expect(takeWounds({ wounds: 3, prevent: 9, raises: 5 })).toEqual({ spent: 3, wounds: 0, dramatic: 0 });
    expect(takeWounds({ wounds: 3, prevent: 4, raises: 1 })).toEqual({ spent: 1, wounds: 2, dramatic: 0 });
    expect(takeWounds({ wounds: 3, prevent: -2, raises: 5 })).toEqual({ spent: 0, wounds: 3, dramatic: 0 });
  });

  test('the firearm Dramatic Wound cannot be prevented', () => {
    expect(takeWounds({ wounds: 2, dramatic: 1, prevent: 2, raises: 2 })).toEqual({ spent: 2, wounds: 0, dramatic: 1 });
  });
});

describe('woundsUpdate', () => {
  const hero = (w, dw) => ({ wounds: { value: w, max: 20 }, dwounds: { value: dw, max: 4 } });

  test('adds the Wounds and the Dramatic Wounds the track reaches', () => {
    expect(woundsUpdate(hero(3, 0), 2, 0)).toEqual({ 'system.wounds.value': 5, 'system.dwounds.value': 1 });
  });

  describe('heroWoundsUpdate', () => {
    const hero = (w, dw, max = 20, dmax = 4) => ({
      wounds: { value: w, max }, dwounds: { value: dw, max: dmax },
    });

    test('the fifth wound occupies only the dramatic slot', () => {
      let system = hero(0, 0);
      for (let i = 1; i <= 5; i++) {
        const update = heroWoundsUpdate(system, 1, 0);
        system = hero(update['system.wounds.value'], update['system.dwounds.value']);
        expect(system.wounds.value).toBe(Math.min(i, 4));
        expect(system.dwounds.value).toBe(i === 5 ? 1 : 0);
      }
      const slots = heroWoundTrack(system);
      expect(slots).toHaveLength(20);
      expect(slots.slice(0, 6).map(({ dramatic, filled }) => [dramatic, filled])).toEqual([
        [false, true], [false, true], [false, true], [false, true], [true, true], [false, false],
      ]);
    });

    test('fills available normal slots after scene healing without losing dramatic wounds', () => {
      expect(heroWoundsUpdate(hero(0, 1), 9, 0)).toEqual({
        'system.wounds.value': 8, 'system.dwounds.value': 2,
      });
    });

    test('interprets an unmigrated legacy track before applying damage', () => {
      const system = {
        ...hero(5, 1), wounds: { value: 5, max: 16 }, woundTrackSize: 20, woundTrackVersion: 0,
      };
      expect(heroWoundsUpdate(system, 1)).toEqual({
        'system.wounds.value': 5, 'system.dwounds.value': 1,
      });
    });

    test('uses the full track size rather than the derived normal wound maximum', () => {
      const system = { ...hero(4, 0), wounds: { value: 4, max: 16 }, woundTrackSize: 20 };
      expect(heroWoundTrack(system)).toHaveLength(20);
      expect(heroWoundsUpdate(system, 1)).toEqual({
        'system.wounds.value': 4, 'system.dwounds.value': 1,
      });
    });

    test('counts firearm dramatic wounds separately and caps the track', () => {
      expect(heroWoundsUpdate(hero(3, 0), 2, 1)).toEqual({
        'system.wounds.value': 4, 'system.dwounds.value': 2,
      });
      expect(heroWoundsUpdate(hero(15, 4), 10, 1)).toEqual({
        'system.wounds.value': 16, 'system.dwounds.value': 4,
      });
      expect(heroWoundsUpdate(hero(19, 4, 25, 5), 2, 0)).toEqual({
        'system.wounds.value': 20, 'system.dwounds.value': 5,
      });
    });
  });

  test('a firearm adds one Dramatic Wound on top, capped at the track', () => {
    expect(woundsUpdate(hero(3, 0), 2, 1)).toEqual({ 'system.wounds.value': 5, 'system.dwounds.value': 2 });
    expect(woundsUpdate(hero(19, 4), 5, 1)).toEqual({ 'system.wounds.value': 20, 'system.dwounds.value': 4 });
  });

  test('keeps Dramatic Wounds given directly before (Lunge, earlier firearm)', () => {
    expect(woundsUpdate(hero(1, 2), 1, 0)).toEqual({ 'system.wounds.value': 2, 'system.dwounds.value': 2 });
  });

  test('a Brute squad only loses Strength', () => {
    expect(woundsUpdate({ wounds: { value: 1, max: 5 } }, 6, 1)).toEqual({ 'system.wounds.value': 5 });
  });
});
