// Pure 7th Sea 2e rules used by the actor data models (Manuale Base, cap. 4).

/** Villain/Monster: Villainy, wound track size and the Skill/Trait rank they count as. */
export function villainDerived(strength, influence, dwoundsMax) {
  return {
    villainy: strength + influence,
    woundsMax: (strength + 1) * dwoundsMax,
    skillEquivalent: Math.ceil(strength / 2),
  };
}

/** Brute squad: Strength is both wound track and damage dealt. */
export function bruteDerived(strength, wounds) {
  return { woundsMax: strength, damage: Math.max(strength - wounds, 0) };
}

/** Monstrous quality "Terrificante": Fear 1 + 1 per 5 Strength. */
export function terrifyingFear(strength) {
  return 1 + Math.floor(strength / 5);
}

/** Dramatic wound effects on a Hero (Duro da Uccidere shifts Helpless to 5 and the villain bonus to +3). */
export function woundEffects(dramaticWounds, { hardToKill = false } = {}) {
  return {
    bonusDice: dramaticWounds >= 1 ? 1 : 0,
    villainBonus: dramaticWounds >= 2 ? (hardToKill ? 3 : 2) : 0,
    explodes: dramaticWounds >= 3,
    helpless: dramaticWounds >= (hardToKill ? 5 : 4),
  };
}
