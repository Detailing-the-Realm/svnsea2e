export const skillsToSheetData = (actorData, CONFIG) =>
  Object.entries(actorData.skills)
    .map(([s, skill]) => ({
      ...skill,
      name: s,
      label: CONFIG.SVNSEA2E.skills[s],
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

export const getItems = (data, type) =>
  data.items.filter((item) => item.type === type);

/** Index entries ({ name, uuid, ... }) of every advantage in the Item compendiums; load one with fromUuid. */
export async function getAllPackAdvantages() {
  const packs = game.packs.filter((p) => p.metadata.type === 'Item');
  const indexes = await Promise.all(packs.map((p) => p.getIndex()));
  return indexes.flatMap((index) => [...index].filter((i) => i.type === 'advantage'));
}

export const GLAMOR_NATIONS = ['highland', 'avalon', 'inismore'];

/**
 * Box `i` of a wound track with `total` boxes split into `steps` Dramatic Wounds:
 * `remain` 0 marks a Dramatic Wound box, `mod` is its number.
 */
export function woundBox(i, total, steps) {
  const perStep = Math.ceil(total / (steps || 4));
  return { mod: Math.trunc(i / perStep), remain: i % perStep };
}
