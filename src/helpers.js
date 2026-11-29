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

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * Stored rich text for a sheet that prints it unescaped (triple braces). In a browser it drops scripts,
 * frames, event-handler attributes and javascript: links. Without a DOM parser it escapes everything.
 */
export function cleanRichText(html) {
  const text = String(html ?? '');
  if (typeof DOMParser === 'undefined') return text.replace(/[&<>"']/g, (c) => ESCAPES[c]);
  const { body } = new DOMParser().parseFromString(text, 'text/html');
  body.querySelectorAll('script,style,iframe,object,embed,link,meta,base,form').forEach((el) => el.remove());
  for (const el of body.querySelectorAll('*')) {
    for (const { name, value } of [...el.attributes]) {
      if (name.startsWith('on') || /^[\s\x00-\x1f]*(javascript|vbscript):/i.test(value)) el.removeAttribute(name);
    }
  }
  return body.innerHTML;
}
