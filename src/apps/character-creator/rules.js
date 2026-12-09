/**
 * Pure rules of the hero creation (core rulebook, chapter 3). No Foundry globals here:
 * the app keeps a draft of raw choices and every derived value is computed from it.
 *
 * A catalog is `{ background, advantage, virtue, hubris, secretsociety }`, each an array of
 * `{ uuid, name, type, system }` entries (see catalog.js).
 */
import { SVNSEA2E } from '../../config.js';
import { GLAMOR_NATIONS } from '../../helpers.js';

export const STEPS = [
  'concept',
  'nation',
  'traits',
  'backgrounds',
  'skills',
  'advantages',
  'arcana',
  'story',
  'final',
];

export const TRAITS = ['brawn', 'finesse', 'resolve', 'wits', 'panache'];
export const SKILLS = Object.keys(SVNSEA2E.skills);
export const QUESTIONS = 20;

export const TRAIT_POINTS = 2;
export const TRAIT_MAX = 5;
export const SKILL_POINTS = 10;
export const SKILL_CAP = 3;
export const ADVANTAGE_POINTS = 5;
export const SOCIETY_FAVOR = 2;

/** Nation bonus: +1 to one of these two traits (core rulebook nations). */
export const NATION_TRAITS = {
  avalon: ['resolve', 'panache'],
  inismore: ['wits', 'panache'],
  highland: ['brawn', 'finesse'],
  castille: ['finesse', 'wits'],
  eisen: ['brawn', 'resolve'],
  montaigne: ['finesse', 'panache'],
  sarmatia: ['brawn', 'panache'],
  ussura: ['resolve', 'wits'],
  vesten: ['brawn', 'wits'],
  vodacce: ['finesse', 'resolve'],
};

// shortcut: Sorcery is recognised by name (en/it), add names here if a pack translates it differently.
const STACKABLE = new Set(['sorcery', 'stregoneria']);

/** An item name as a match key: names, not ids, tie Backgrounds to their advantages. */
export const key = (name) => String(name ?? '').trim().toLowerCase();
export const isStackable = (name) => STACKABLE.has(key(name));
const sum = (values) => values.reduce((a, b) => a + (Number(b) || 0), 0);
const byUuid = (list = [], uuid) => list.find((e) => e.uuid === uuid);
const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Plain textarea text -> safe HTML for an HTMLField. */
const toHtml = (s) =>
  String(s ?? '').trim() ? `<p>${escapeHtml(String(s).trim()).replace(/\n/g, '<br>')}</p>` : '';

export const newDraft = () => ({
  step: 0,
  concept: {},
  traitPoints: Object.fromEntries(TRAITS.map((t) => [t, 0])),
  nation: '',
  nationTrait: '',
  backgrounds: [],
  swaps: {},
  skillPoints: {},
  advantages: [],
  virtue: '',
  hubris: '',
  story: { name: '', endings: '', steps: '', reward: '', rewardType: 'other', rewardTarget: '', acts: 1 },
  reputation: '',
  languages: [],
  secretSociety: '',
});

export const nationTraitsFor = (nation) => NATION_TRAITS[nation] ?? TRAITS;

export function traitTotals(draft) {
  const bonus = nationTraitsFor(draft.nation).includes(draft.nationTrait)
    ? draft.nationTrait
    : null;
  return Object.fromEntries(
    TRAITS.map((t) => [t, 2 + (Number(draft.traitPoints[t]) || 0) + (t === bonus ? 1 : 0)]),
  );
}

/** Glamour Isles backgrounds are open to Avalon, Inismore and the Highland Marches. */
export function backgroundAllowedFor(bgNation, nation) {
  if (!bgNation || bgNation === 'none' || bgNation === nation) return true;
  return bgNation === 'gisles' && GLAMOR_NATIONS.includes(nation);
}

const chosenBackgrounds = (draft, catalog) =>
  draft.backgrounds.map((uuid) => byUuid(catalog.background, uuid)).filter(Boolean);

/** Each background skill at rank 1, a skill shared by both backgrounds at rank 2. */
export function backgroundSkills(backgrounds) {
  const ranks = {};
  for (const bg of backgrounds)
    for (const s of bg.system.skills ?? []) ranks[s] = (ranks[s] ?? 0) + 1;
  return ranks;
}

export function advantageCost(adv, nation) {
  const cost = adv.system?.cost ?? {};
  const reduced = cost.reducecost != null && (cost.reducedFor ?? []).includes(nation);
  return Number(reduced ? cost.reducecost : (cost.normal ?? 1));
}

export function storyReward(story, traits, skills, catalog, nation, owned = []) {
  const { rewardType, rewardTarget } = story;
  if (rewardType === 'other') {
    const acts = Number(story.acts);
    return Number.isInteger(acts) && acts >= 1 && acts <= 5 ? { acts } : null;
  }
  if (rewardType === 'sorcery') return { acts: 2 };
  if (rewardType === 'trait' || rewardType === 'skill') {
    const rank = (rewardType === 'trait' ? traits : skills)[rewardTarget];
    if (!Number.isInteger(rank) || rank < 0 || rank >= 5) return null;
    return { acts: rank + 1 };
  }
  if (rewardType === 'advantage') {
    const advantage = catalog.advantage.find((a) => a.uuid === rewardTarget);
    if (!advantage || advantage.system.innate || isStackable(advantage.name)
      || owned.some((name) => key(name) === key(advantage.name))) return null;
    const acts = advantageCost(advantage, nation);
    return Number.isInteger(acts) && acts > 0 ? { acts } : null;
  }
  return null;
}

/**
 * The advantages the backgrounds give for free. An advantage given twice (Sorcery aside)
 * becomes a duplicate to swap for another one of equal cost. `from[i]` is the uuid of the
 * background that gave `free[i]` (a swap counts for the background that repeated it).
 */
export function backgroundAdvantages(draft, catalog) {
  const free = [];
  const from = [];
  const duplicates = [];
  const dupFrom = [];
  const missing = [];
  const seen = new Set();
  for (const bg of chosenBackgrounds(draft, catalog)) {
    for (const name of bg.system.advantages ?? []) {
      const k = key(name);
      const adv = catalog.advantage.find((a) => key(a.name) === k);
      if (!adv) {
        missing.push(name);
        continue;
      }
      if (seen.has(k) && !STACKABLE.has(k)) {
        duplicates.push({
          key: k,
          name: adv.name,
          cost: advantageCost(adv, draft.nation),
          swap: draft.swaps[k] ?? null,
        });
        dupFrom.push(bg.uuid);
        continue;
      }
      seen.add(k);
      free.push(adv);
      from.push(bg.uuid);
    }
  }
  duplicates.forEach((d, i) => {
    const swap = byUuid(catalog.advantage, d.swap);
    if (!swap) return;
    free.push(swap);
    from.push(dupFrom[i]);
  });
  return { free, from, duplicates, missing };
}

export function skillTotals(draft, catalog) {
  const ranks = backgroundSkills(chosenBackgrounds(draft, catalog));
  return Object.fromEntries(
    SKILLS.map((s) => [s, (ranks[s] ?? 0) + (Number(draft.skillPoints[s]) || 0)]),
  );
}

const boughtAdvantages = (draft, catalog) =>
  draft.advantages.map((uuid) => byUuid(catalog.advantage, uuid)).filter(Boolean);

export const ownedAdvantageNames = (draft, catalog) =>
  [...backgroundAdvantages(draft, catalog).free, ...boughtAdvantages(draft, catalog)].map((a) => a.name);

const validSwap = (duplicate, draft, catalog, bgNames) => {
  const swap = byUuid(catalog.advantage, duplicate.swap);
  return swap && !bgNames.has(key(swap.name)) && advantageCost(swap, draft.nation) === duplicate.cost;
};

export const spent = (draft, catalog) => ({
  traits: sum(Object.values(draft.traitPoints)),
  skills: sum(Object.values(draft.skillPoints)),
  advantages: sum(boughtAdvantages(draft, catalog).map((a) => advantageCost(a, draft.nation))),
});

/** Errors (i18n keys) for each step, indexed like STEPS. An empty array means the step is done. */
export function validate(draft, catalog) {
  const errors = STEPS.map(() => []);
  const used = spent(draft, catalog);
  const traits = traitTotals(draft);

  if (!draft.nation || draft.nation === 'none' || !nationTraitsFor(draft.nation).includes(draft.nationTrait))
    errors[1].push('SVNSEA2E.Creator.ErrNation');

  if (
    used.traits !== TRAIT_POINTS ||
    Object.values(draft.traitPoints).some((p) => p < 0) ||
    Object.values(traits).some((v) => v > TRAIT_MAX)
  )
    errors[2].push('SVNSEA2E.Creator.ErrTraitPoints');

  const bgs = chosenBackgrounds(draft, catalog);
  if (bgs.length !== 2 || bgs[0].uuid === bgs[1].uuid)
    errors[3].push('SVNSEA2E.Creator.ErrTwoBackgrounds');
  if (bgs.some((bg) => !backgroundAllowedFor(bg.system.nation, draft.nation)))
    errors[3].push('SVNSEA2E.Creator.ErrBackgroundNation');
  const given = backgroundAdvantages(draft, catalog);
  const bgNames = new Set(bgs.flatMap((bg) => (bg.system.advantages ?? []).map(key)));
  const badSwap = given.duplicates.some((d) => !validSwap(d, draft, catalog, bgNames));
  if (badSwap) errors[3].push('SVNSEA2E.Creator.ErrSwap');

  if (used.skills !== SKILL_POINTS || Object.values(draft.skillPoints).some((p) => p < 0))
    errors[4].push('SVNSEA2E.Creator.ErrSkillPoints');
  if (Object.values(skillTotals(draft, catalog)).some((v) => v > SKILL_CAP))
    errors[4].push('SVNSEA2E.Creator.ErrSkillCap');

  if (used.advantages > ADVANTAGE_POINTS) errors[5].push('SVNSEA2E.Creator.ErrAdvantagePoints');
  const counts = {};
  for (const a of [...given.free, ...boughtAdvantages(draft, catalog)])
    counts[key(a.name)] = (counts[key(a.name)] ?? 0) + 1;
  if (Object.entries(counts).some(([k, n]) => n > 1 && !STACKABLE.has(k)))
    errors[5].push('SVNSEA2E.Creator.ErrAdvantageTwice');

  if (!byUuid(catalog.virtue, draft.virtue) || !byUuid(catalog.hubris, draft.hubris))
    errors[6].push('SVNSEA2E.Creator.ErrArcana');

  if (!draft.story.name?.trim()) errors[7].push('SVNSEA2E.Creator.ErrStory');
  const owned = [...given.free, ...boughtAdvantages(draft, catalog)].map((a) => a.name);
  if (draft.story.rewardType && !storyReward(draft.story, traits, skillTotals(draft, catalog), catalog, draft.nation, owned))
    errors[7].push('SVNSEA2E.PersonalStory.InvalidReward');

  if (draft.languages.length > traits.wits) errors[8].push('SVNSEA2E.Creator.ErrLanguages');

  return errors;
}

/**
 * Drop the choices a change made illegal (nation bonus, foreign backgrounds, invalid swaps,
 * advantages now given for free). Budget overruns are left for validate() to flag, so no
 * work silently disappears. Returns a new draft.
 */
export function reconcile(draft, catalog) {
  const next = structuredClone(draft);
  if (!nationTraitsFor(next.nation).includes(next.nationTrait)) next.nationTrait = '';
  next.backgrounds = next.backgrounds.filter((uuid) => {
    const bg = byUuid(catalog.background, uuid);
    return bg && backgroundAllowedFor(bg.system.nation, next.nation);
  });
  const { duplicates } = backgroundAdvantages(next, catalog);
  const bgNames = new Set(chosenBackgrounds(next, catalog).flatMap((bg) => (bg.system.advantages ?? []).map(key)));
  next.swaps = Object.fromEntries(
    duplicates.filter((d) => validSwap(d, next, catalog, bgNames)).map((d) => [d.key, d.swap]),
  );
  const { free } = backgroundAdvantages(next, catalog);
  const freeKeys = new Set(free.map((a) => key(a.name)));
  next.advantages = next.advantages.filter((uuid) => {
    const a = byUuid(catalog.advantage, uuid);
    return a && (STACKABLE.has(key(a.name)) || !freeKeys.has(key(a.name)));
  });
  return next;
}

/**
 * What finalizing writes: flat `system` update paths, the catalog items to copy (with optional
 * changes merged into their data) and the new story item.
 * @param {object} labels  question id (q1..q20) -> localized question, used in the concept HTML
 * @param {() => string} newId  makes a document id (injectable for tests)
 */
export function buildPayload(draft, catalog, labels = {}, newId = () => foundry.utils.randomID()) {
  const traits = traitTotals(draft);
  const skills = skillTotals(draft, catalog);
  const answers = Array.from({ length: QUESTIONS }, (_, i) => `q${i + 1}`)
    .filter((q) => draft.concept[q]?.trim())
    .map((q) => `<h3>${escapeHtml(labels[q] ?? q)}</h3>${toHtml(draft.concept[q])}`);

  const system = {
    nation: draft.nation,
    reputation: draft.reputation,
    languages: [...draft.languages],
    wealth: 0,
    ...(answers.length && { concept: answers.join('') }),
  };
  for (const t of TRAITS) system[`traits.${t}.value`] = traits[t];
  for (const s of SKILLS) system[`skills.${s}.value`] = skills[s];

  // Free advantages get their ids now, so each background records what it gave, as a sheet drop does:
  // removing the background later takes back only those.
  const given = backgroundAdvantages(draft, catalog);
  const givenIds = given.free.map(() => newId());
  const items = [
    ...draft.backgrounds.map((uuid) => ({
      uuid,
      changes: { flags: { svnsea2e: { addedAdvantages: givenIds.filter((_, i) => given.from[i] === uuid) } } },
    })),
    ...given.free.map((a, i) => ({ uuid: a.uuid, changes: { _id: givenIds[i] } })),
    ...[...draft.advantages, draft.virtue, draft.hubris].filter(Boolean).map((uuid) => ({ uuid })),
  ];
  if (draft.secretSociety)
    items.push({ uuid: draft.secretSociety, changes: { system: { favor: SOCIETY_FAVOR } } });

  const { name, endings, steps, reward, rewardType, rewardTarget, acts } = draft.story;
  const story = {
    name: name.trim(),
    type: 'story',
    system: {
      endings: toHtml(endings), steps: toHtml(steps), reward: toHtml(reward), status: 'inprogress',
      ...(rewardType && { rewardType, rewardTarget, acts: Number(acts) }),
    },
  };
  return { system, items, story };
}
