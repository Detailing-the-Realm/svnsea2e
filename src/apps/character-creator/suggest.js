/**
 * Build suggester for hero creation (core rulebook, chapter 3). Pure: no Foundry globals.
 * It reuses the creator's rules, so a suggestion is a draft that passes `validate()`.
 *
 * Stricter than the creator on purpose: a free trait point never takes a trait above SUGGEST_TRAIT_MAX.
 */
import {
  TRAITS,
  SKILLS,
  SKILL_POINTS,
  SKILL_CAP,
  ADVANTAGE_POINTS,
  NATION_TRAITS,
  newDraft,
  nationTraitsFor,
  backgroundAllowedFor,
  backgroundSkills,
  backgroundAdvantages,
  skillTotals,
  traitTotals,
  advantageCost,
  isStackable,
  validate,
} from './rules.js';

export const SUGGEST_TRAIT_MAX = 4;
export const SUGGEST_NATIONS = Object.keys(NATION_TRAITS);

/**
 * `traits` and `skills` are priority ordered; `advantages` are preferred names (the packs are
 * Italian), anything missing from the catalog is skipped and the budget is filled by cost.
 */
export const ARCHETYPES = {
  duelist: {
    traits: ['finesse', 'panache', 'brawn', 'wits', 'resolve'],
    skills: ['weaponry', 'athletics', 'intimidate', 'notice', 'empathy', 'brawl'],
    advantages: ["Sala d'Armi", 'Schermidore', 'Riflessi Rapidi', 'Equilibrio Perfetto', 'Sguardo di Ghiaccio', 'Fama'],
  },
  courtier: {
    traits: ['panache', 'wits', 'resolve', 'finesse', 'brawn'],
    skills: ['convince', 'empathy', 'tempt', 'perform', 'notice', 'scholarship'],
    advantages: ['Amicizie Altolocate', 'Affascinare', 'Sorriso Disarmante', 'Scuola di Maniere', 'Contatto', 'Fama', 'Mecenate'],
  },
  explorer: {
    traits: ['finesse', 'resolve', 'wits', 'brawn', 'panache'],
    skills: ['sailing', 'athletics', 'notice', 'ride', 'hide', 'aim'],
    advantages: ["Senso dell'Orientamento", 'Esperto di Sopravvivenza', 'Gambe da Marinaio', 'Lavorare sui Tetti', 'Riflessi Rapidi', "Vista d'Aquila", 'Linguista'],
  },
  investigator: {
    traits: ['wits', 'resolve', 'panache', 'finesse', 'brawn'],
    skills: ['notice', 'scholarship', 'empathy', 'convince', 'hide', 'theft'],
    advantages: ['Università', 'Lampo di Genio', 'Linguista', "Vista d'Aquila", 'Contatto', 'Scafato', 'Cattedra'],
  },
};
export const ARCHETYPE_IDS = Object.keys(ARCHETYPES);

// Sorcery needs the matching Background: it is only ever given by one, never bought as a filler.
const NOT_FILLER = new Set(['stregoneria', 'sorcery', 'seidr']);

const key = (name) => String(name ?? '').trim().toLowerCase();
const sum = (values) => values.reduce((a, b) => a + (Number(b) || 0), 0);
const unique = (list) => [...new Set(list)];

/** mulberry32: small seeded generator, so a seed always gives the same variant. */
function rng(seed) {
  let a = (seed + 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The archetype whose key skills best match the given Background skills. */
export function inferArchetype(backgrounds) {
  const ranks = backgroundSkills(backgrounds);
  const score = (a) => sum(ARCHETYPES[a].skills.map((s, i) => (ranks[s] ?? 0) * (ARCHETYPES[a].skills.length - i)));
  return ARCHETYPE_IDS.reduce((best, a) => (score(a) > score(best) ? a : best), ARCHETYPE_IDS[0]);
}

/** Free trait points: the archetype's top traits, never above SUGGEST_TRAIT_MAX. */
function distributeTraits(order, bonusTrait) {
  const points = Object.fromEntries(TRAITS.map((t) => [t, 0]));
  const total = (t) => 2 + points[t] + (t === bonusTrait ? 1 : 0);
  let left = 2;
  for (const t of order) {
    if (left && total(t) < SUGGEST_TRAIT_MAX) {
      points[t] += 1;
      left -= 1;
    }
  }
  // Only reachable when the two best traits are already capped: fall back on any trait with room.
  for (const t of order) {
    while (left && total(t) < SUGGEST_TRAIT_MAX) {
      points[t] += 1;
      left -= 1;
    }
  }
  return points;
}

/** 10 points: key skills to rank 3 first, the rest spread so the budget is always spent. */
function distributeSkills(focus, ranks) {
  const points = {};
  const total = (s) => (ranks[s] ?? 0) + (points[s] ?? 0);
  const add = (s) => {
    points[s] = (points[s] ?? 0) + 1;
  };
  let left = SKILL_POINTS;
  let atCap = SKILLS.filter((s) => total(s) >= SKILL_CAP).length;
  for (const s of focus) {
    if (atCap >= 4) break;
    const need = SKILL_CAP - total(s);
    if (need > 0 && need <= left) {
      for (let i = 0; i < need; i++) add(s);
      left -= need;
      atCap += 1;
    }
  }
  const rest = [...focus, ...SKILLS.filter((s) => !focus.includes(s))];
  while (left > 0) {
    const target = rest.find((s) => total(s) < SKILL_CAP);
    if (!target) break;
    add(target);
    left -= 1;
  }
  return points;
}

/**
 * @param {object} args
 * @param {string} args.nation   nation key, '' when the sheet has none
 * @param {string} [args.archetype]  one of ARCHETYPE_IDS; inferred from the Backgrounds when omitted
 * @param {number} [args.seed]   0 is the best proposal, higher seeds are variants
 * @param {{background:object[], advantage:object[]}} args.catalog
 * @param {{backgrounds?:object[], advantages?:object[]}} [args.owned]  entries `{ name, system }` already on the actor
 * @returns {{draft, catalog, archetype, bonusTrait, traits, skills, backgrounds, free, bought, spent, errors}}
 */
export function suggest({ nation, archetype, seed = 0, catalog, owned = {} }) {
  const random = rng(seed);
  const ownedBackgrounds = (owned.backgrounds ?? []).slice(0, 2).map((b, i) => ({
    uuid: `owned.${i}`,
    ownedId: b.id,
    name: b.name,
    type: 'background',
    owned: true,
    system: b.system ?? {},
  }));
  const ownedNames = new Set(ownedBackgrounds.map((b) => key(b.name)));
  const pool = {
    ...catalog,
    background: [
      ...ownedBackgrounds,
      ...catalog.background.filter((b) => !ownedNames.has(key(b.name))),
    ],
  };

  const arch = ARCHETYPES[archetype] ? archetype : inferArchetype(ownedBackgrounds);
  const spec = ARCHETYPES[arch];

  // A seed above 0 perturbs the priorities, so "regenerate" gives a real alternative.
  const traitOrder = seed ? shuffled(spec.traits.slice(0, 3), random).concat(spec.traits.slice(3)) : spec.traits;
  const focusSkills = seed ? shuffled(spec.skills.slice(0, 4), random).concat(spec.skills.slice(4)) : spec.skills;

  const nationTraits = nationTraitsFor(nation);
  const bonusTrait = traitOrder.find((t) => nationTraits.includes(t)) ?? '';
  const traitPoints = distributeTraits(traitOrder, nation && nation !== 'none' ? bonusTrait : null);

  const base = { ...newDraft(), nation: nation ?? '', nationTrait: nation ? bonusTrait : '', traitPoints };

  const weight = (s) => Math.max(0, focusSkills.length + 1 - focusSkills.indexOf(s));
  const score = (bg) => sum((bg.system.skills ?? []).map((s) => (focusSkills.includes(s) ? weight(s) : 0)));

  const allowed = pool.background.filter(
    (b) => !b.owned && backgroundAllowedFor(b.system?.nation, nation),
  );
  // Candidate Background sets: what the actor owns, completed with the best-scoring picks up to two.
  const need = 2 - ownedBackgrounds.length;
  let sets;
  if (!need) sets = [ownedBackgrounds];
  else if (need === 1)
    sets = allowed.map((b) => [...ownedBackgrounds, b]);
  else
    sets = allowed.flatMap((a, i) => allowed.slice(i + 1).map((b) => [a, b]));
  if (!sets.length) sets = [ownedBackgrounds]; // no compendium content: Traits and Skills only
  const rank = (set) => {
    const shared = Object.values(backgroundSkills(set)).filter((n) => n > 1).length;
    return sum(set.map(score)) + shared + (seed ? random() * 4 : 0);
  };
  sets = sets.map((set) => ({ set, rank: rank(set) })).sort((a, b) => b.rank - a.rank);

  const blockingErrors = ({ errors, spent }) => {
    const result = errors.slice(1, 6).flat();
    if ((owned.backgrounds ?? []).length > 2)
      result.push('SVNSEA2E.Suggest.ErrTooManyBackgrounds');
    if (spent.held + spent.advantages > ADVANTAGE_POINTS && !result.includes('SVNSEA2E.Creator.ErrAdvantagePoints'))
      result.push('SVNSEA2E.Creator.ErrAdvantagePoints');
    return result;
  };
  let best = null;
  for (const { set } of sets) {
    const attempt = completeAdvantages({ base, set, pool, nation, spec, random, seed, owned, focusSkills });
    attempt.blockingErrors = blockingErrors(attempt);
    if (!attempt.blockingErrors.length) {
      best = attempt;
      break;
    }
    best ??= attempt;
  }
  return { ...best, archetype: arch, bonusTrait: nation ? bonusTrait : '' };
}

function completeAdvantages({ base, set, pool, nation, spec, random, seed, owned, focusSkills }) {
  const draft = { ...base, backgrounds: set.map((b) => b.uuid) };
  draft.skillPoints = distributeSkills(
    unique([...focusSkills, ...Object.keys(backgroundSkills(set))]),
    backgroundSkills(set),
  );

  const preferred = seedOrder(spec.advantages, seed, random);
  const prefRank = (adv) => {
    const i = preferred.indexOf(key(adv.name));
    return i === -1 ? Infinity : i;
  };
  const freeNames = new Set(backgroundAdvantages(draft, pool).free.map((a) => key(a.name)));
  const bgAdvNames = new Set(set.flatMap((bg) => (bg.system.advantages ?? []).map(key)));

  // A duplicate between the two Backgrounds is swapped for another advantage of equal cost.
  const given = backgroundAdvantages(draft, pool);
  const taken = new Set([...freeNames, ...bgAdvNames]);
  for (const dup of given.duplicates) {
    const options = pool.advantage
      .filter((a) => advantageCost(a, nation) === dup.cost && !taken.has(key(a.name)) && !NOT_FILLER.has(key(a.name)))
      .sort((a, b) => prefRank(a) - prefRank(b) || a.name.localeCompare(b.name));
    const pick = options[0];
    if (!pick) continue;
    draft.swaps = { ...draft.swaps, [dup.key]: pick.uuid };
    taken.add(key(pick.name));
  }

  const free = backgroundAdvantages(draft, pool);
  const heldNames = new Set((owned.advantages ?? []).map((a) => key(a.name)));
  const freeCounts = new Map();
  for (const adv of free.free) {
    const name = key(adv.name);
    freeCounts.set(name, (freeCounts.get(name) ?? 0) + 1);
  }
  const heldCost = sum(
    (owned.advantages ?? [])
      .filter((a) => {
        const name = key(a.name);
        const count = freeCounts.get(name) ?? 0;
        if (!count) return true;
        freeCounts.set(name, count - 1);
        return false;
      })
      .map((a) => advantageCost(pool.advantage.find((c) => key(c.name) === key(a.name)) ?? a, nation)),
  );
  const start = Math.max(0, ADVANTAGE_POINTS - heldCost);
  let budget = start;

  const unavailable = new Set([...taken, ...free.free.map((a) => key(a.name)), ...heldNames]);
  const candidates = pool.advantage.filter((a) => !unavailable.has(key(a.name)));
  const byPreference = candidates.filter((a) => prefRank(a) !== Infinity).sort((a, b) => prefRank(a) - prefRank(b));
  const fillers = shuffled(
    candidates.filter((a) => prefRank(a) === Infinity && !NOT_FILLER.has(key(a.name)) && !a.system?.innate),
    random,
  );
  draft.advantages = [];
  for (const adv of [...byPreference, ...fillers]) {
    const cost = advantageCost(adv, nation);
    if (cost > budget || cost < 1) continue;
    draft.advantages.push(adv.uuid);
    budget -= cost;
    if (!budget) break;
  }

  const errors = validate(draft, pool);
  const byUuid = (list, uuid) => list.find((e) => e.uuid === uuid);
  return {
    draft,
    catalog: pool,
    traits: traitTotals(draft),
    skills: skillTotals(draft, pool),
    backgrounds: set,
    free: free.free,
    bought: draft.advantages.map((u) => byUuid(pool.advantage, u)).filter(Boolean),
    spent: { advantages: start - budget, held: heldCost },
    errors,
  };
}

const seedOrder = (names, seed, random) =>
  (seed ? shuffled(names.slice(0, 4), random).concat(names.slice(4)) : names).map(key);

/**
 * What applying a suggestion writes, in the shape the creator uses: flat `system` paths plus
 * catalog items to copy. Nothing the actor already has (matched by name) is copied again.
 * @param {object} suggestion  result of suggest()
 * @param {{advantages?:object[], backgrounds?:object[]}} owned  entries on the actor
 * @param {{ setNation?: boolean, newId?: () => string }} [options]
 */
export function buildApplyPlan(suggestion, owned = {}, { setNation = false, newId = () => foundry.utils.randomID() } = {}) {
  const system = {};
  for (const t of TRAITS) system[`traits.${t}.value`] = suggestion.traits[t];
  for (const s of SKILLS) system[`skills.${s}.value`] = suggestion.skills[s];
  if (setNation && suggestion.draft.nation) system.nation = suggestion.draft.nation;

  const have = new Set((owned.advantages ?? []).map((a) => key(a.name)));
  const availableCopies = new Map();
  for (const adv of owned.advantages ?? []) {
    const name = key(adv.name);
    availableCopies.set(name, (availableCopies.get(name) ?? 0) + 1);
  }
  const haveBackgrounds = new Set((owned.backgrounds ?? []).map((b) => key(b.name)));
  const given = backgroundAdvantages(suggestion.draft, suggestion.catalog);

  // The free advantages get ids now, so each new Background records what it gave (as a sheet drop does).
  const freeToAdd = given.free
    .map((adv, i) => ({ adv, from: given.from[i], id: newId() }))
    .filter(({ adv }) => {
      const name = key(adv.name);
      if (!isStackable(name)) return !have.has(name);
      const available = availableCopies.get(name) ?? 0;
      if (!available) return true;
      availableCopies.set(name, available - 1);
      return false;
    });
  const ownedSources = new Map(suggestion.backgrounds.filter((bg) => bg.owned).map((bg) => [bg.uuid, bg.ownedId]));
  for (const free of freeToAdd) {
    if (ownedSources.has(free.from) && !ownedSources.get(free.from))
      throw new Error(`Missing owned Background id for ${free.from}`);
  }
  const items = [
    ...suggestion.backgrounds
      .filter((bg) => !bg.owned && !haveBackgrounds.has(key(bg.name)))
      .map((bg) => ({
        uuid: bg.uuid,
        changes: {
          flags: { svnsea2e: { addedAdvantages: freeToAdd.filter((f) => f.from === bg.uuid).map((f) => f.id) } },
        },
      })),
    ...freeToAdd.map(({ adv, id, from }) => ({
      uuid: adv.uuid,
      changes: {
        _id: id,
        ...(ownedSources.has(from) && { flags: { svnsea2e: { grantedByBackground: ownedSources.get(from) } } }),
      },
    })),
    ...suggestion.bought
      .filter((adv) => !have.has(key(adv.name)) || isStackable(adv.name))
      .map((adv) => ({ uuid: adv.uuid })),
  ];
  return { system, items };
}
