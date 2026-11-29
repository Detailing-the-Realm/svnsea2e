import { buildCatalog } from './catalog.js';
import { ARCHETYPE_IDS, SUGGEST_NATIONS, suggest, buildApplyPlan } from './suggest.js';
import { TRAITS, SKILLS, ADVANTAGE_POINTS } from './rules.js';

const loc = (key) => game.i18n.localize(key);
const fmt = (key, data) => game.i18n.format(key, data);
const T = 'systems/svnsea2e/templates/apps/suggest-preview.hbs';

const ownedOf = (actor, type) =>
  actor.items.filter((i) => i.type === type).map((i) => ({ id: i.id, name: i.name, system: i.toObject().system }));

const validNation = (nation) => (nation && nation !== 'none' && nation in CONFIG.SVNSEA2E.nations ? nation : '');

/** Quick picker, only for what the sheet does not say yet: the archetype (no Backgrounds) and the nation. */
function askBasics({ askNation, nation }) {
  const cfg = CONFIG.SVNSEA2E;
  const archetypes = ARCHETYPE_IDS.map(
    (id, i) => `<label class="suggest-archetype"><input type="radio" name="archetype" value="${id}"${i ? '' : ' checked'}>
      <span>${loc(`SVNSEA2E.Suggest.Archetype.${id}`)}</span></label>`,
  ).join('');
  const nations = askNation
    ? `<div class="form-group"><label for="suggest-nation">${loc('SVNSEA2E.Nation')}</label>
      <select id="suggest-nation" name="nation">${SUGGEST_NATIONS.map(
        (n) => `<option value="${n}">${loc(cfg.nations[n])}</option>`,
      ).join('')}</select></div>`
    : '';
  return foundry.applications.api.DialogV2.wait({
    window: { title: loc('SVNSEA2E.Suggest.Title'), icon: 'fa-solid fa-wand-magic-sparkles' },
    classes: ['svnsea2e', 'dialog', 'suggest-dialog'],
    content: `<p class="hint">${loc('SVNSEA2E.Suggest.PickHint')}</p>${nations}
      <fieldset class="suggest-archetypes"><legend>${loc('SVNSEA2E.Suggest.ArchetypeLabel')}</legend>${archetypes}</fieldset>`,
    buttons: [
      {
        action: 'next',
        icon: 'fa-solid fa-arrow-right',
        label: loc('SVNSEA2E.Suggest.Continue'),
        default: true,
        callback: (event, button) => ({
          archetype: button.form.elements.archetype.value,
          nation: button.form.elements.nation?.value ?? nation,
        }),
      },
    ],
    rejectClose: false,
  });
}

function previewContext(actor, s) {
  const cfg = CONFIG.SVNSEA2E;
  const rows = (keys, labels, now, next) =>
    keys.map((k) => ({ label: loc(labels[k]), current: now[k]?.value ?? 0, next: next[k] })).filter((r) => r.current || r.next);
  return {
    archetype: loc(`SVNSEA2E.Suggest.Archetype.${s.archetype}`),
    nation: s.draft.nation ? loc(cfg.nations[s.draft.nation]) : '',
    bonusTrait: s.bonusTrait ? loc(cfg.traits[s.bonusTrait]) : '',
    traits: rows(TRAITS, cfg.traits, actor.system.traits, s.traits),
    skills: rows(SKILLS, cfg.skills, actor.system.skills, s.skills),
    backgrounds: s.backgrounds.map((b) => ({ name: b.name, owned: b.owned })),
    free: s.free.map((a) => a.name),
    bought: s.bought.map((a) => a.name),
    budget: { used: s.spent.advantages + s.spent.held, max: ADVANTAGE_POINTS },
    noBackgrounds: !s.backgrounds.length,
    blockingErrors: s.blockingErrors.map(loc),
  };
}

async function preview(actor, s) {
  const content = await foundry.applications.handlebars.renderTemplate(T, previewContext(actor, s));
  return foundry.applications.api.DialogV2.wait({
    window: { title: loc('SVNSEA2E.Suggest.Title'), icon: 'fa-solid fa-wand-magic-sparkles' },
    classes: ['svnsea2e', 'dialog', 'suggest-dialog'],
    position: { width: 520 },
    content,
    buttons: [
      ...(!s.blockingErrors.length
        ? [{ action: 'apply', icon: 'fa-solid fa-check', label: loc('SVNSEA2E.Suggest.Apply'), default: true }]
        : []),
      { action: 'regenerate', icon: 'fa-solid fa-dice', label: loc('SVNSEA2E.Suggest.Regenerate'), default: !!s.blockingErrors.length },
    ],
    rejectClose: false,
  });
}

async function applySuggestion(actor, s, owned, setNation) {
  const { system, items } = buildApplyPlan(s, owned, { setNation });
  const itemData = await Promise.all(
    items.map(async ({ uuid, changes }) => {
      const doc = await fromUuid(uuid);
      if (!doc) throw new Error(fmt('SVNSEA2E.ItemDoesntExist', { name: uuid }));
      const data = doc.pack ? game.items.fromCompendium(doc) : doc.toObject();
      delete data._id;
      return changes ? foundry.utils.mergeObject(data, changes) : data;
    }),
  );
  const created = itemData.length ? await actor.createEmbeddedDocuments('Item', itemData, { keepId: true }) : [];
  try {
    await actor.update({ system: foundry.utils.expandObject(system) });
  } catch (err) {
    if (created.length) await actor.deleteEmbeddedDocuments('Item', created.map((i) => i.id));
    throw err;
  }
}

/**
 * Suggest a legal build for the sheet: ask for what is missing, preview it, apply it only on confirm.
 * Traits and Skills are overwritten; Backgrounds and Advantages are only added, never removed.
 */
export async function suggestBuild(actor) {
  const catalog = await buildCatalog();
  const owned = { backgrounds: ownedOf(actor, 'background'), advantages: ownedOf(actor, 'advantage') };
  let nation = validNation(actor.system.nation);
  let archetype;
  if (!nation || !owned.backgrounds.length) {
    const basics = await askBasics({ askNation: !nation, nation });
    if (!basics) return;
    ({ archetype, nation } = basics);
  }
  const setNation = !validNation(actor.system.nation);
  if (!catalog.background.length || !catalog.advantage.length)
    ui.notifications.warn(loc('SVNSEA2E.Suggest.WarnNoContent'));

  for (let seed = 0; ; seed++) {
    const suggestion = suggest({ nation, archetype, seed, catalog, owned });
    const choice = await preview(actor, suggestion);
    if (choice === 'regenerate') continue;
    if (choice !== 'apply' || suggestion.blockingErrors.length) return;
    try {
      await applySuggestion(actor, suggestion, owned, setNation);
      ui.notifications.info(loc('SVNSEA2E.Suggest.Applied'));
    } catch (err) {
      console.error('svnsea2e | build suggester', err);
      ui.notifications.error(fmt('SVNSEA2E.Suggest.ErrApply', { error: err.message }));
    }
    return;
  }
}
