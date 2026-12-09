// Pure 7th Sea 2e rules used by the actor data models (Manuale Base, cap. 4).
import { ActorType } from '../enums.js';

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

/** Dramatic wound effects on a Hero (Duro da Uccidere: at the 4th FD villains get +3 instead of Helpless, Helpless at 5th). */
export function woundEffects(dramaticWounds, { hardToKill = false } = {}) {
  return {
    bonusDice: dramaticWounds >= 1 ? 1 : 0,
    villainBonus: dramaticWounds < 2 ? 0 : (hardToKill && dramaticWounds >= 4 ? 3 : 2),
    explodes: dramaticWounds >= 3,
    helpless: dramaticWounds >= (hardToKill ? 5 : 4),
  };
}

/** Dramatic wounds reached on the track: a Hero's star every 5 boxes, a Villain's every Strength+1 wounds. */
export function dramaticFromWounds(wounds, woundsMax, dwoundsMax) {
  if (woundsMax <= 0 || dwoundsMax <= 0) return 0;
  return Math.trunc(wounds / Math.ceil(woundsMax / dwoundsMax));
}

export function legacyHeroWounds(system) {
  const { wounds, dwounds } = system;
  return wounds.value - dramaticFromWounds(wounds.value, system.woundTrackSize ?? wounds.max, dwounds.max);
}

export function normalHeroWounds(system) {
  return system.woundTrackVersion === 0 ? legacyHeroWounds(system) : system.wounds.value;
}

/** Hero tracks store the normal hearts separately from the dramatic hearts. */
export function heroWoundTrack(system) {
  const { wounds, dwounds } = system;
  const total = system.woundTrackSize ?? wounds.max;
  const perStep = Math.ceil(total / dwounds.max);
  const normal = normalHeroWounds(system);
  return Array.from({ length: total }, (_, index) => {
    const position = index + 1;
    const dramatic = position % perStep === 0;
    const value = dramatic ? position / perStep : position - Math.floor(position / perStep);
    return {
      dramatic,
      value,
      filled: dramatic ? dwounds.value >= value : normal >= value,
    };
  });
}

export function heroWoundsUpdate(system, wounds, dramatic = 0) {
  let normal = normalHeroWounds(system);
  let dw = system.dwounds.value;
  let remaining = wounds;
  for (const slot of heroWoundTrack(system)) {
    if (remaining <= 0) break;
    if (slot.filled) continue;
    if (slot.dramatic) dw++;
    else normal++;
    remaining--;
  }
  return {
    'system.wounds.value': normal,
    'system.dwounds.value': Math.min(dw + dramatic, system.dwounds.max),
  };
}

/** Dice in a Risk pool: help dice are worth 3, each rank of Fear removes one (cap. 4). */
export function computePool({
  skill = 0, trait = 0, bonus = 0, flair = false, interpretation = false,
  heroDice = 0, helpDice = 0, fear = 0,
}) {
  return Math.max(
    skill + trait + bonus + flair + interpretation + heroDice + helpDice * 3 - fear,
    0,
  );
}

const VILLAINOUS = [ActorType.VILLAIN, ActorType.MONSTER, ActorType.BRUTE];

/** Combat order: most raises first, Villains win ties against Heroes (cap. 4). */
export function compareInitiative(a, b) {
  const ia = Number.isFinite(a.initiative) ? a.initiative : -Infinity;
  const ib = Number.isFinite(b.initiative) ? b.initiative : -Infinity;
  const villain = (c) => VILLAINOUS.includes(c.actor?.type);
  return ib - ia || villain(b) - villain(a) || (a.id > b.id ? 1 : -1);
}

/** A ± click on a tracked counter (Favor, story acts): stays within 0..max. */
export function stepCounter(value, step, max = Infinity) {
  return Math.min(Math.max((value ?? 0) + step, 0), max);
}

/** A ship is Damaged once every Critical Hit box is taken; the next Hit sinks her (cap. 7). */
export function shipDerived(criticals, criticalsMax, crews = []) {
  return {
    damaged: criticals >= criticalsMax,
    crewTotal: crews.reduce((sum, c) => sum + (c.strength ?? 0), 0),
  };
}

/** Ship Hits track (cap. 7): 5 Hits per Critical Hit (6 for a Castillian ship), 4 Critical Hits (5 with Battaglia Famosa). */
export function shipTrack({ castille = false, famousBattle = false } = {}) {
  const hitsPerCritical = castille ? 6 : 5;
  const criticalsMax = famousBattle ? 5 : 4;
  return { hitsPerCritical, criticalsMax, hitsMax: hitsPerCritical * criticalsMax };
}

// shortcut: only Castille has a rule on the track, so only its translated labels are listed; add others when an Origin gains one
const ORIGIN_ALIASES = { castille: ['castilla', 'castilha'] };

/** The Origins' names in the current language, from their localization keys (`localize` is game.i18n.localize). */
export function shipOriginLabels(origins = {}, localize = (text) => text) {
  return Object.fromEntries(Object.entries(origins).map(([key, text]) => [key, localize(text)]));
}

/**
 * The Origin key of a ship's free-text origin: the key itself, its name in `labels` (from shipOriginLabels),
 * or a known translation, so every client finds the same Origin whatever its language.
 */
export function shipOriginKey(origin, labels = {}) {
  const value = origin?.trim().toLowerCase();
  if (!value) return null;
  return (
    Object.keys(labels).find(
      (k) => k === value || String(labels[k]).toLowerCase() === value || ORIGIN_ALIASES[k]?.includes(value),
    ) ?? null
  );
}

/** Actor update for `hits` more Hits on a ship: any Hit once she is Damaged (or past the track) sinks her (cap. 7). */
export function shipHitsUpdate(system, hits) {
  const update = woundsUpdate(system, hits, 0);
  if (hits > 0 && (system.damaged || system.wounds.value + hits > system.wounds.max)) update['system.sunk'] = true;
  return update;
}

/** A started fight's Round as "<combatId>:<round>", or null out of one. */
export const roundKey = (combat) => (combat?.started ? `${combat.id}:${combat.round}` : null);

/** A Crew acts once per Round of a fight (cap. 7): true when `ship` already sent Crew `index` in Round `round`. */
export const crewActed = (ship, index, round) => round !== null && ship?.flags?.svnsea2e?.crewActed?.[index] === round;

/** Actor update for `wounds` Wounds on one Crew: each Wound is a point of Strength lost, as for a Brute squad. */
export function crewWoundsUpdate(crews, index, wounds) {
  const next = crews.map((c, i) => (i === index ? { ...c, strength: Math.max((c.strength ?? 0) - wounds, 0) } : c));
  return { 'system.crews': next };
}

/** Hero Points left after paying `cost`, or null when the Hero can't afford it. */
export function spendHeroPoints(heroPoints, cost) {
  return heroPoints >= cost ? heroPoints - cost : null;
}

/**
 * A duel Maneuver (cap. 6): costs 1 Raise (Lunge spends them all) and deals or prevents
 * Wounds equal to the Weaponry rank. Feint and Bash deal 1 Wound plus a note on the next hit.
 */
export function maneuverResult(key, weaponry, raises) {
  switch (key) {
    case 'slash': return { cost: 1, wounds: weaponry, prevented: 0 };
    case 'parry': return { cost: 1, wounds: 0, prevented: weaponry };
    case 'feint': return { cost: 1, wounds: 1, prevented: 0 };
    case 'bash': return { cost: 1, wounds: 1, prevented: 0 };
    case 'riposte': return { cost: 1, wounds: weaponry, prevented: weaponry };
    case 'lunge': return { cost: raises, wounds: weaponry + raises, prevented: 0, unpreventable: true };
    default: return null;
  }
}

/** The same Maneuver can't be performed twice in a row within a Round. */
export function isRepeatedManeuver(last, key, round) {
  return last?.key === key && last?.round === round;
}

/**
 * Wounds a target takes (cap. 4): it prevents them 1:1 with Raises, in one single spend.
 * A firearm's Dramatic Wound can't be prevented.
 */
export function takeWounds({ wounds, dramatic = 0, prevent = 0, raises = 0 }) {
  const spent = Math.max(0, Math.min(prevent, wounds, raises));
  return { spent, wounds: wounds - spent, dramatic };
}

/**
 * Actor update for `wounds` more Wounds and `dramatic` more Dramatic Wounds. Dramatic Wounds are
 * written explicitly (the track's ones plus the extra), so Actor._preUpdate doesn't recount them.
 * Brutes have no Dramatic Wounds: a Wound is a point of Strength lost.
 */
export function woundsUpdate(system, wounds, dramatic) {
  const value = Math.min(system.wounds.value + wounds, system.wounds.max);
  if (!system.dwounds) return { 'system.wounds.value': value };
  const { dwounds } = system;
  const reached = Math.max(dramaticFromWounds(value, system.wounds.max, dwounds.max), dwounds.value);
  return { 'system.wounds.value': value, 'system.dwounds.value': Math.min(reached + dramatic, dwounds.max) };
}

/** Raises left after the owner spends one, or null when there is none to spend. */
export function raiseAfterSpend(initiative) {
  return initiative > 0 ? initiative - 1 : null;
}
