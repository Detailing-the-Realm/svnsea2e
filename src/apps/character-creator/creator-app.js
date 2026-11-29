import {
  STEPS,
  TRAITS,
  SKILLS,
  QUESTIONS,
  TRAIT_POINTS,
  TRAIT_MAX,
  SKILL_POINTS,
  SKILL_CAP,
  ADVANTAGE_POINTS,
  newDraft,
  traitTotals,
  nationTraitsFor,
  backgroundAllowedFor,
  backgroundSkills,
  backgroundAdvantages,
  skillTotals,
  advantageCost,
  spent,
  validate,
  reconcile,
  buildPayload,
  isStackable,
  ownedAdvantageNames,
} from './rules.js';
import { buildCatalog } from './catalog.js';
import { storyRewardContext } from './story-rules.js';
import { drawDistinct } from '../../card/sorte-deck-logic.js';
import sorteManifest from '../../card/sorte-manifest.json';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const T = 'systems/svnsea2e/templates/apps/creator';
const loc = (key, data) => game.i18n.localize(key, data);
const questionIds = Array.from({ length: QUESTIONS }, (_, i) => `q${i + 1}`);
// Catalog types a hero cannot be finished without, and the step that needs them. Secret societies are optional.
const REQUIRED_CONTENT = { background: 'backgrounds', advantage: 'advantages', virtue: 'arcana', hubris: 'arcana' };
const HERO_ARCANA = sorteManifest.cards.filter((card) => card.arcana === 'major' && card.sort < 20);

/** A player character with no items yet can be built (or rebuilt) by the creator. */
export const isBlankHero = (actor) =>
  actor?.type === 'playercharacter' && actor.isOwner && actor.items.size === 0;

/**
 * Guided hero creation (core rulebook, chapter 3). The choices live in an in-memory draft;
 * nothing is written until "Create", which builds the actor and its items in one go.
 */
export default class CharacterCreatorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: 'form',
    classes: ['svnsea2e', 'character-creator'],
    window: { title: 'SVNSEA2E.Creator.Title', icon: 'fa-solid fa-feather', resizable: true },
    position: { width: 900, height: 700 },
    form: { handler: CharacterCreatorApp.#onChange, submitOnChange: true, closeOnSubmit: false },
    actions: {
      next: CharacterCreatorApp.#onNext,
      prev: CharacterCreatorApp.#onPrev,
      goto: CharacterCreatorApp.#onGoto,
      inc: CharacterCreatorApp.#onStep,
      dec: CharacterCreatorApp.#onStep,
      toggle: CharacterCreatorApp.#onToggle,
      drawArcana: CharacterCreatorApp.#onDrawArcana,
      finalize: CharacterCreatorApp.#onFinalize,
    },
  };

  static PARTS = {
    header: { template: `${T}/header.hbs` },
    step: { template: `${T}/steps/concept.hbs`, scrollable: [''] },
    summary: { template: `${T}/summary.hbs`, scrollable: [''] },
    footer: { template: `${T}/footer.hbs` },
  };

  /** @type {Actor|null} a blank actor to fill in, or null to create a new one */
  actor;

  #draft;

  #catalog;

  #busy = false;

  #arcanaDraws = {};

  constructor({ actor = null, ...options } = {}) {
    super(options);
    this.actor = actor;
    this.#draft = { ...newDraft(), name: actor?.name ?? '' };
  }

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    parts.step.template = `${T}/steps/${STEPS[this.#draft.step]}.hbs`;
    return parts;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    this.#catalog ??= await buildCatalog();
    const draft = this.#draft;
    const catalog = this.#catalog;
    const errors = validate(draft, catalog);
    const firstInvalid = errors.findIndex((e) => e.length);
    return {
      ...context,
      draft,
      catalog,
      errors,
      traits: traitTotals(draft),
      skills: skillTotals(draft, catalog),
      spent: spent(draft, catalog),
      given: backgroundAdvantages(draft, catalog),
      step: draft.step,
      stepId: STEPS[draft.step],
      isLast: draft.step === STEPS.length - 1,
      canNext: !errors[draft.step].length,
      canFinish: firstInvalid === -1 && !this.#busy,
      reachable: (i) => firstInvalid === -1 || i <= firstInvalid,
    };
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    const part = await super._preparePartContext(partId, context, options);
    switch (partId) {
      case 'header':
        part.steps = STEPS.map((id, i) => ({
          index: i,
          label: loc(`SVNSEA2E.Creator.Step.${id}`),
          active: i === context.step,
          // A later step with nothing to fix is not "done" while an earlier one blocks the way.
          done: !context.errors[i].length && context.reachable(i),
          disabled: !context.reachable(i),
        }));
        break;
      case 'step':
        Object.assign(part, this.#stepContext(context));
        break;
      case 'summary':
        part.summary = this.#summaryContext(context);
        break;
      case 'footer':
        part.stepErrors = context.errors[context.step].map((k) => loc(k));
        break;
    }
    return part;
  }

  #stepContext({ draft, catalog, traits, skills, spent: used, given }) {
    const cfg = CONFIG.SVNSEA2E;
    switch (STEPS[draft.step]) {
      case 'concept':
        return {
          // Warn on the first step, not when the player gets stuck at Backgrounds.
          missingContent: [
            ...new Set(
              Object.entries(REQUIRED_CONTENT)
                .filter(([type]) => !catalog[type].length)
                .map(([, step]) => loc(`SVNSEA2E.Creator.Step.${step}`)),
            ),
          ].join(', '),
          questions: questionIds.map((id) => ({
            id,
            label: loc(`SVNSEA2E.Creator.Question.${id}`),
            value: draft.concept[id] ?? '',
          })),
        };
      case 'traits':
        return {
          remaining: TRAIT_POINTS - used.traits,
          rows: TRAITS.map((t) => ({
            key: t,
            label: loc(cfg.traits[t]),
            points: draft.traitPoints[t] ?? 0,
            total: traits[t],
            canInc: used.traits < TRAIT_POINTS && traits[t] < TRAIT_MAX,
            canDec: (draft.traitPoints[t] ?? 0) > 0,
          })),
        };
      case 'nation':
        return {
          nations: Object.fromEntries(
            Object.entries(cfg.nations).filter(([k]) => k !== 'none'),
          ),
          bonusTraits: draft.nation
            ? nationTraitsFor(draft.nation).map((t) => ({
              key: t,
              label: loc(cfg.traits[t]),
              chosen: draft.nationTrait === t,
            }))
            : [],
        };
      case 'backgrounds': {
        const bgNames = new Set(
          draft.backgrounds
            .flatMap((u) => catalog.background.find((b) => b.uuid === u)?.system.advantages ?? [])
            .map((n) => n.toLowerCase()),
        );
        return {
          backgrounds: catalog.background
            .filter((bg) => backgroundAllowedFor(bg.system.nation, draft.nation))
            .map((bg) => ({
              uuid: bg.uuid,
              name: bg.name,
              chosen: draft.backgrounds.includes(bg.uuid),
              skills: (bg.system.skills ?? []).map((s) => loc(cfg.skills[s] ?? s)).join(', '),
              advantages: (bg.system.advantages ?? []).join(', '),
            })),
          duplicates: given.duplicates.map((d) => ({
            ...d,
            options: Object.fromEntries(
              catalog.advantage
                .filter((a) => advantageCost(a, draft.nation) === d.cost && !bgNames.has(a.name.toLowerCase()))
                .map((a) => [a.uuid, a.name]),
            ),
          })),
          missing: given.missing.join(', '),
        };
      }
      case 'skills': {
        const base = backgroundSkills(
          draft.backgrounds.map((u) => catalog.background.find((b) => b.uuid === u)).filter(Boolean),
        );
        return {
          remaining: SKILL_POINTS - used.skills,
          rows: SKILLS.map((s) => ({
            key: s,
            label: loc(cfg.skills[s]),
            base: base[s] ?? 0,
            points: draft.skillPoints[s] ?? 0,
            total: skills[s],
            canInc: used.skills < SKILL_POINTS && skills[s] < SKILL_CAP,
            canDec: (draft.skillPoints[s] ?? 0) > 0,
          })).sort((a, b) => a.label.localeCompare(b.label)),
        };
      }
      case 'advantages': {
        const freeNames = new Set(given.free.map((a) => a.name.toLowerCase()));
        const remaining = ADVANTAGE_POINTS - used.advantages;
        return {
          remaining,
          free: given.free.map((a) => a.name).join(', '),
          rows: catalog.advantage
            .filter((a) => !freeNames.has(a.name.toLowerCase()) || isStackable(a.name))
            .map((a) => {
              const cost = advantageCost(a, draft.nation);
              const count = draft.advantages.filter((u) => u === a.uuid).length;
              return {
                uuid: a.uuid,
                name: a.name,
                cost,
                count,
                innate: a.system.innate,
                canInc: cost <= remaining,
                canDec: count > 0,
              };
            }),
        };
      }
      case 'arcana':
        return {
          virtues: Object.fromEntries(catalog.virtue.map((v) => [v.uuid, v.name])),
          hubrises: Object.fromEntries(catalog.hubris.map((h) => [h.uuid, h.name])),
          arcanaDraws: this.#arcanaDraws,
        };
      case 'story':
        return storyRewardContext(draft.story, traits, skills, catalog, draft.nation, ownedAdvantageNames(draft, catalog));
      case 'final':
        return {
          maxLanguages: traits.wits,
          languages: Object.entries(cfg.languages).map(([k, label]) => ({
            key: k,
            label: loc(label),
            chosen: draft.languages.includes(k),
          })),
          societies: Object.fromEntries(catalog.secretsociety.map((s) => [s.uuid, s.name])),
        };
    }
    return {};
  }

  #summaryContext({ draft, catalog, traits, skills, spent: used, given }) {
    const cfg = CONFIG.SVNSEA2E;
    const name = (list, uuid) => list.find((e) => e.uuid === uuid)?.name;
    return {
      name: draft.name,
      nation: draft.nation ? loc(cfg.nations[draft.nation]) : '',
      traits: TRAITS.map((t) => ({ label: loc(cfg.traits[t]), value: traits[t] })),
      skills: SKILLS.filter((s) => skills[s] > 0).map((s) => ({ label: loc(cfg.skills[s]), value: skills[s] })),
      backgrounds: draft.backgrounds.map((u) => name(catalog.background, u)).filter(Boolean),
      advantages: [
        ...given.free.map((a) => a.name),
        ...draft.advantages.map((u) => name(catalog.advantage, u)).filter(Boolean),
      ],
      virtue: name(catalog.virtue, draft.virtue),
      hubris: name(catalog.hubris, draft.hubris),
      story: draft.story.name,
      budgets: [
        { label: loc('SVNSEA2E.Creator.Step.traits'), used: used.traits, max: TRAIT_POINTS },
        { label: loc('SVNSEA2E.Creator.Step.skills'), used: used.skills, max: SKILL_POINTS },
        { label: loc('SVNSEA2E.Creator.Step.advantages'), used: used.advantages, max: ADVANTAGE_POINTS },
      ],
    };
  }

  /** Apply a change to the draft, drop what it made illegal and re-render. */
  #commit(mutate, parts) {
    mutate(this.#draft);
    this.#draft = reconcile(this.#draft, this.#catalog);
    const story = this.#draft.story;
    const reward = storyRewardContext(
      story, traitTotals(this.#draft), skillTotals(this.#draft, this.#catalog), this.#catalog, this.#draft.nation,
      ownedAdvantageNames(this.#draft, this.#catalog),
    );
    if (!reward.manualActs && reward.requiredActs) story.acts = reward.requiredActs;
    return this.render(parts ? { parts } : undefined);
  }

  /** Form fields are named after draft paths (`nation`, `concept.q3`, `story.name`, `swaps.<key>`). */
  static #onChange(event, form, formData) {
    const data = foundry.utils.expandObject(formData.object);
    const isText = event.target?.matches?.('input[type="text"], textarea');
    if (['virtue', 'hubris'].includes(event.target?.name)) delete this.#arcanaDraws[event.target.name];
    // Text fields re-render around the step only, so the field being typed in keeps focus.
    return this.#commit(
      (draft) => {
        for (const [k, v] of Object.entries(data)) {
          if (!(k in draft)) continue;
          if (['concept', 'story', 'swaps'].includes(k)) Object.assign(draft[k], v);
          else if (typeof draft[k] === 'string') draft[k] = String(v ?? '');
        }
        if (event.target?.name === 'story.rewardType') draft.story.rewardTarget = '';
      },
      isText ? ['header', 'summary', 'footer'] : null,
    );
  }

  static #onDrawArcana(event, target) {
    const { field } = target.dataset;
    if (!['virtue', 'hubris'].includes(field)) return;
    const entries = HERO_ARCANA.map((card) => ({
      card,
      item: this.#catalog[field].find((item) => item.flags?.svnsea2e?.arcana === card.id),
    }));
    if (entries.some(({ item }) => !item)) {
      ui.notifications.warn('SVNSEA2E.Creator.ErrArcanaDraw', { localize: true });
      return;
    }
    const [{ card, item }] = drawDistinct(entries, 1);
    this.#arcanaDraws[field] = game.i18n.format('SVNSEA2E.Creator.ArcanaDrawResult', {
      card: loc(`SORTE.Card.${card.id}`),
      orientation: loc(field === 'virtue' ? 'SORTE.Card.Upright' : 'SORTE.Card.Reversed'),
      type: loc(field === 'virtue' ? 'SVNSEA2E.Virtue' : 'SVNSEA2E.Hubris'),
      name: item.name,
    });
    return this.#commit((draft) => { draft[field] = item.uuid; });
  }

  static #onNext() {
    const errors = validate(this.#draft, this.#catalog);
    if (errors[this.#draft.step].length || this.#draft.step >= STEPS.length - 1) return;
    this.#draft.step += 1;
    return this.render();
  }

  static #onPrev() {
    if (this.#draft.step === 0) return;
    this.#draft.step -= 1;
    return this.render();
  }

  static #onGoto(event, target) {
    const step = Number(target.dataset.step);
    const firstInvalid = validate(this.#draft, this.#catalog).findIndex((e) => e.length);
    if (firstInvalid !== -1 && step > firstInvalid) return;
    this.#draft.step = step;
    return this.render();
  }

  /** +/- on traitPoints / skillPoints (data-key) and on bought advantages (data-key = uuid). */
  static #onStep(event, target) {
    const { field, key } = target.dataset;
    const delta = target.dataset.action === 'inc' ? 1 : -1;
    return this.#commit((draft) => {
      if (field === 'advantages') {
        if (delta > 0) draft.advantages.push(key);
        else draft.advantages.splice(draft.advantages.indexOf(key), 1);
      } else if (field === 'traitPoints' || field === 'skillPoints') {
        draft[field][key] = Math.max(0, (draft[field][key] ?? 0) + delta);
      }
    });
  }

  /** Pick/unpick a background (at most two) or a language. */
  static #onToggle(event, target) {
    const { field, key } = target.dataset;
    if (!['backgrounds', 'languages'].includes(field)) return;
    return this.#commit((draft) => {
      const list = draft[field];
      if (list.includes(key)) list.splice(list.indexOf(key), 1);
      else if (field !== 'backgrounds' || list.length < 2) list.push(key);
    });
  }

  static async #onFinalize() {
    if (this.#busy) return;
    // The form is client input: check the whole draft again before writing anything.
    if (validate(this.#draft, this.#catalog).flat().length)
      return ui.notifications.error(loc('SVNSEA2E.Creator.ErrIncomplete'));
    this.#busy = true;
    try {
      const actor = await this.#create();
      await this.close();
      actor.sheet.render({ force: true });
    } catch (err) {
      console.error('svnsea2e | character creator', err);
      ui.notifications.error(loc('SVNSEA2E.Creator.ErrCreate', { error: err.message }));
      this.#busy = false;
      this.render();
    }
  }

  async #create() {
    const labels = Object.fromEntries(questionIds.map((q) => [q, loc(`SVNSEA2E.Creator.Question.${q}`)]));
    const { system, items, story } = buildPayload(this.#draft, this.#catalog, labels);
    story.system.rewardLabel = storyRewardContext(
      this.#draft.story, traitTotals(this.#draft), skillTotals(this.#draft, this.#catalog), this.#catalog, this.#draft.nation,
      ownedAdvantageNames(this.#draft, this.#catalog),
    ).rewardLabel ?? '';
    const itemData = await Promise.all(
      items.map(async ({ uuid, changes }) => {
        const doc = await fromUuid(uuid);
        if (!doc) throw new Error(loc('SVNSEA2E.ItemDoesntExist', { name: uuid }));
        const data = doc.pack ? game.items.fromCompendium(doc) : doc.toObject();
        delete data._id;
        return changes ? foundry.utils.mergeObject(data, changes) : data;
      }),
    );
    itemData.push(story);
    const name = this.#draft.name.trim() || loc('SVNSEA2E.Creator.DefaultName');
    const systemData = foundry.utils.expandObject(system);

    // A new hero is a single database operation: actor and items succeed or fail together.
    // Embedded ids are kept by default there; keepId below keeps the free advantages' ids the backgrounds record.
    if (!this.actor)
      return Actor.create({ name, type: 'playercharacter', system: systemData, items: itemData });

    if (!isBlankHero(this.actor)) throw new Error(loc('SVNSEA2E.Creator.ErrNotBlank'));
    const created = await this.actor.createEmbeddedDocuments('Item', itemData, { keepId: true });
    try {
      await this.actor.update({ name, system: systemData });
    } catch (err) {
      await this.actor.deleteEmbeddedDocuments('Item', created.map((i) => i.id));
      throw err;
    }
    return this.actor;
  }
}
