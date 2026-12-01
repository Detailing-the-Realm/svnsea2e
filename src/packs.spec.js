// Validates every compendium source (src/packs/<pack>/*.json) against the real TypeDataModel schemas
// before `npm run build:packs` compiles them into LevelDB.
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'packs');
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/system.json'), 'utf8'));

// The models build their schema at import time from foundry.data.fields: stub the fields so each one
// records its kind and options, then import the real models.
const KINDS = { SchemaField: 'schema', ArrayField: 'array', NumberField: 'number', BooleanField: 'boolean' };
const fieldClass = (name) =>
  class {
    constructor(a, b) {
      this.kind = KINDS[name] ?? (/String|HTML|FilePath/.test(name) ? 'string' : 'any');
      const nested = this.kind === 'schema' || this.kind === 'array';
      this.inner = nested ? a : undefined;
      this.options = (nested ? b : a) ?? {};
    }
  };
global.foundry = {
  abstract: { TypeDataModel: class {} },
  data: { fields: new Proxy({}, { get: (_, name) => fieldClass(name) }) },
};
const { SVNSEA2E } = require('./config');

const MODELS = {
  Item: {
    advantage: require('./item/models/advantageModel').AdvantageModel,
    artifact: require('./item/models/artifactModel').ArtifactModel,
    background: require('./item/models/backgroundModel').BackgroundModel,
    duelstyle: require('./item/models/duelStyleModel').DuelStyleModel,
    hubris: require('./item/models/hubrisModel').HubrisModel,
    monsterquality: require('./item/models/monsterQualityModel').MonsterQualityModel,
    scheme: require('./item/models/schemeModel').SchemeModel,
    secretsociety: require('./item/models/secretSocietyModel').SecretSocietyModel,
    shipadventure: require('./item/models/shipAdventureModel').ShipAdventureModel,
    shipbackground: require('./item/models/shipBackgroundModel').ShipBackgroundModel,
    sorcery: require('./item/models/sorceryModel').SorceryModel,
    story: require('./item/models/storyModel').StoryModel,
    virtue: require('./item/models/virtueModel').VirtueModel,
  },
  Actor: {
    brute: require('./actor/models/bruteModel').BruteModel,
    hero: require('./actor/models/heroModel').HeroModel,
    monster: require('./actor/models/monsterModel').MonsterModel,
    villain: require('./actor/models/villainModel').VillainModel,
  },
  // Cards packs hold core Cards documents (deck, pile, hand); their cards carry the system subtypes.
  Card: {
    sorte: require('./card/card-sorte-model').SorteCardModel,
  },
};
const COLLECTION = { Item: 'items', Actor: 'actors', Cards: 'cards', JournalEntry: 'journal', Scene: 'scenes', Macro: 'macros' };
const TOP_LEVEL = new Set([
  '_id', '_key', 'name', 'type', 'img', 'system', 'effects', 'flags', 'folder', 'sort', 'ownership', '_stats',
  'items', 'prototypeToken', 'cards', 'description', 'pages',
  // Macro
  'scope', 'command',
  // Scene
  'navigation', 'navName', 'width', 'height', 'padding', 'initial', 'grid', 'tokenVision', 'levels', 'initialLevel',
  'environment', 'notes', 'drawings',
]);

/** Collect schema violations of `value` against `field` into `errors`. */
function check(field, value, at, errors) {
  if (value === undefined) {
    if (field.options.required && field.options.initial === undefined) errors.push(`${at}: required`);
    return;
  }
  if (value === null) {
    if (field.kind !== 'number' || field.options.required) errors.push(`${at}: null not allowed`);
    return;
  }
  const { options: o } = field;
  switch (field.kind) {
    case 'schema':
      if (typeof value !== 'object' || Array.isArray(value)) return errors.push(`${at}: expected object`);
      for (const k of Object.keys(value)) if (!field.inner[k]) errors.push(`${at}.${k}: not in schema`);
      for (const [k, f] of Object.entries(field.inner)) check(f, value[k], `${at}.${k}`, errors);
      return;
    case 'array':
      if (!Array.isArray(value)) return errors.push(`${at}: expected array`);
      value.forEach((v, i) => check(field.inner, v, `${at}[${i}]`, errors));
      return;
    case 'number':
      if (typeof value !== 'number' || Number.isNaN(value)) return errors.push(`${at}: expected number`);
      if (o.integer && !Number.isInteger(value)) errors.push(`${at}: expected integer`);
      if (o.min !== undefined && value < o.min) errors.push(`${at}: below ${o.min}`);
      if (o.max !== undefined && value > o.max) errors.push(`${at}: above ${o.max}`);
      return;
    case 'boolean':
      if (typeof value !== 'boolean') errors.push(`${at}: expected boolean`);
      return;
    case 'string':
      if (typeof value !== 'string') return errors.push(`${at}: expected string`);
      if (o.choices && !o.choices.includes(value)) errors.push(`${at}: "${value}" not in choices`);
  }
}

const sources = (manifest.packs ?? []).map((pack) => {
  const dir = path.join(SRC, path.basename(pack.path));
  const docs = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((file) => ({
      file: `${path.basename(dir)}/${file}`,
      doc: JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')),
    }))
    : [];
  return { pack, dir, docs };
});
const isFolder = ({ doc }) => doc._key?.startsWith('!folders!');
const all = sources.flatMap(({ pack, docs }) => docs.filter((d) => !isFolder(d)).map((d) => ({ ...d, pack })));
const folders = sources.flatMap(({ pack, docs }) => docs.filter(isFolder).map((d) => ({ ...d, pack })));
const byType = (type) => all.filter(({ doc }) => doc.type === type).map(({ doc }) => doc);

describe('compendium manifest', () => {
  test('declares at least one pack', () => expect(sources.length).toBeGreaterThan(0));

  test.each(sources.map((s) => [s.pack.name, s]))('%s has a source folder with documents', (_, { pack, dir, docs }) => {
    expect(pack.system).toBe(manifest.id);
    expect(pack.path).toBe(`packs/${pack.name}`);
    expect(Object.keys(COLLECTION)).toContain(pack.type);
    expect(fs.existsSync(dir)).toBe(true);
    expect(docs.length).toBeGreaterThan(0);
  });

  test('every source folder is declared in system.json', () => {
    const declared = new Set(sources.map((s) => path.basename(s.dir)));
    const folders = fs.readdirSync(SRC, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    expect(folders.filter((f) => !declared.has(f))).toEqual([]);
  });
});

describe('compendium documents', () => {
  test('ids are unique across all packs', () => {
    const seen = new Map();
    const dupes = all.filter(({ doc, file }) => seen.has(doc._id) || !seen.set(doc._id, file));
    expect(dupes.map((d) => `${d.file} duplicates ${seen.get(d.doc._id)}`)).toEqual([]);
  });

  test('names are unique per type', () => {
    const seen = new Set();
    const dupes = all.filter(({ doc }) => {
      const k = `${doc.type}:${doc.name.toLowerCase()}`;
      return seen.has(k) || !seen.add(k);
    });
    expect(dupes.map((d) => d.file)).toEqual([]);
  });

  test.each(all.map((d) => [d.file, d]))('%s is valid', (_, { doc, pack }) => {
    const errors = [];
    if (!/^[A-Za-z0-9]{16}$/.test(doc._id)) errors.push(`_id "${doc._id}" is not 16 alphanumerics`);
    if (doc._key !== `!${COLLECTION[pack.type]}!${doc._id}`) errors.push(`_key "${doc._key}" does not match _id`);
    if (typeof doc.name !== 'string' || !doc.name.trim()) errors.push('name missing');
    for (const k of Object.keys(doc)) if (!TOP_LEVEL.has(k)) errors.push(`${k}: unknown top-level key`);
    if (pack.type === 'Cards') {
      // A Cards document (deck, pile or hand) is core: each embedded card is checked against its subtype.
      for (const card of doc.cards ?? []) {
        const model = MODELS.Card[card.type];
        if (!model || !(card.type in manifest.documentTypes.Card)) errors.push(`card "${card.name}" type "${card.type}" not declared`);
        else check({ kind: 'schema', inner: model.defineSchema(), options: {} }, card.system ?? {}, `card ${card.name}.system`, errors);
      }
    } else if (pack.type === 'JournalEntry') {
      // v14 JournalEntryPage: HTML text pages, each keyed under its entry
      for (const page of doc.pages ?? []) {
        if (page._key !== `!journal.pages!${doc._id}.${page._id}`) errors.push(`page "${page.name}" _key mismatch`);
        if (page.type !== 'text' || page.text?.format !== 1 || !page.text?.content)
          errors.push(`page "${page.name}" is not an HTML text page`);
      }
      if (!doc.pages?.length) errors.push('no pages');
    } else if (pack.type === 'Macro') {
      // Core document: no system data model; "script" runs its command, "chat" posts a message
      if (!['script', 'chat'].includes(doc.type)) errors.push(`macro type "${doc.type}" is not script or chat`);
      if (!doc.command?.trim()) errors.push('macro has no command');
    } else if (pack.type === 'Scene') {
      // 7th Sea does not count squares: every scene is gridless, with its v14 Level and keyed embedded docs
      if (doc.grid?.type !== 0) errors.push('scene is not gridless');
      if (!doc.levels?.some((l) => l._id === doc.initialLevel)) errors.push('initialLevel missing from levels');
      for (const [coll, list] of [['levels', doc.levels], ['notes', doc.notes], ['drawings', doc.drawings]])
        for (const e of list ?? []) if (e._key !== `!scenes.${coll}!${doc._id}.${e._id}`) errors.push(`${coll} ${e._id} _key mismatch`);
    } else {
      if (!(doc.type in manifest.documentTypes[pack.type])) errors.push(`type "${doc.type}" not in documentTypes`);
      const model = MODELS[pack.type][doc.type];
      if (!model) errors.push(`type "${doc.type}" has no model in this test`);
      else check({ kind: 'schema', inner: model.defineSchema(), options: {} }, doc.system ?? {}, 'system', errors);
      // embedded Items of an Actor are checked against their own subtype models
      for (const item of doc.items ?? []) {
        if (item._key !== `!actors.items!${doc._id}.${item._id}`) errors.push(`item "${item.name}" _key mismatch`);
        for (const e of item.effects ?? [])
          if (e._key !== `!actors.items.effects!${doc._id}.${item._id}.${e._id}`) errors.push(`effect of "${item.name}" _key mismatch`);
        const itemModel = MODELS.Item[item.type];
        if (!itemModel) errors.push(`item "${item.name}" type "${item.type}" has no model`);
        else check({ kind: 'schema', inner: itemModel.defineSchema(), options: {} }, item.system ?? {}, `item ${item.name}.system`, errors);
      }
      if (doc.folder && !folders.some((f) => f.pack === pack && f.doc._id === doc.folder)) errors.push(`folder "${doc.folder}" missing`);
    }
    expect(errors).toEqual([]);
  });

  test.each(folders.map((d) => [d.file, d]))('%s is a valid pack folder', (_, { doc, pack }) => {
    expect(doc._key).toBe(`!folders!${doc._id}`);
    expect(doc.type).toBe(pack.type);
    if (doc.folder) expect(folders.some((f) => f.pack === pack && f.doc._id === doc.folder)).toBe(true);
  });
});

describe('cross references', () => {
  const advantageNames = new Set(byType('advantage').map((a) => a.name.toLowerCase()));
  const enumCheck = (docs, field, table) =>
    docs.filter((d) => d.system[field] && !(d.system[field] in table)).map((d) => `${d.name}: ${d.system[field]}`);

  test('background advantages name an existing advantage', () => {
    const missing = byType('background').flatMap((b) =>
      (b.system.advantages ?? []).filter((n) => !advantageNames.has(n.toLowerCase())).map((n) => `${b.name}: ${n}`));
    expect(missing).toEqual([]);
  });

  test('background skills and nations are config keys', () => {
    const bad = byType('background').flatMap((b) =>
      (b.system.skills ?? []).filter((s) => !(s in SVNSEA2E.skills)).map((s) => `${b.name}: ${s}`));
    expect(bad).toEqual([]);
    // The background sheet offers natTypes: the nations plus the Glamour Isles region (svnsea2e.mjs, init)
    expect(enumCheck(byType('background'), 'nation', { ...SVNSEA2E.nations, gisles: '' })).toEqual([]);
  });

  test('advantage reducedFor are nation keys', () => {
    const bad = byType('advantage').flatMap((a) =>
      (a.system.cost?.reducedFor ?? []).filter((n) => !(n in SVNSEA2E.nations)).map((n) => `${a.name}: ${n}`));
    expect(bad).toEqual([]);
  });

  test('sorcery type/category/subcategory are config keys', () => {
    const docs = byType('sorcery');
    expect(enumCheck(docs, 'sorctype', SVNSEA2E.sorceryTypes)).toEqual([]);
    expect(enumCheck(docs, 'sorccat', SVNSEA2E.sorceryCats)).toEqual([]);
    expect(enumCheck(docs, 'sorcsubcat', SVNSEA2E.sorcerySubcats)).toEqual([]);
  });
});

// Generated by tools/import-eroi-malvagi.mjs: these catch a parser regression when the pack is rebuilt.
describe('Eroi & Malvagi', () => {
  const docs = all.filter(({ pack }) => pack.name === 'eroi-malvagi').map(({ doc }) => doc);
  const { HARD_TO_KILL_CHANGES } = require('./migration');

  test('holds the 40 Heroes and 40 Villains', () => {
    expect(docs.filter((d) => d.type === 'hero')).toHaveLength(40);
    expect(docs.filter((d) => d.type === 'villain')).toHaveLength(40);
  });

  test('every book Advantage found its compendium entry or Appendix text', () => {
    const placeholders = docs.flatMap((d) => d.items
      .filter((i) => i.type === 'advantage' && /^<p>Manuale Base p\./.test(i.system.description))
      .map((i) => `${d.name}: ${i.name}`));
    expect(placeholders).toEqual([]);
  });

  test('Duro/Dura da Uccidere keeps its Active Effect', () => {
    const copies = docs.flatMap((d) => d.items.filter((i) => /^dur[oa] da uccidere$/i.test(i.name)));
    expect(copies.length).toBeGreaterThan(0);
    for (const i of copies) expect(i.effects[0]?.system.changes).toEqual(HARD_TO_KILL_CHANGES);
  });

  test('every Villain has its three Schemes split from the Story', () => {
    const bad = docs.filter((d) => d.type === 'villain')
      .filter((d) => (d.system.concept.match(/<h4>\(\d\)/g) ?? []).length !== 3).map((d) => d.name);
    expect(bad).toEqual([]);
  });
});

test('Duro da Uccidere carries the effect the world migration adds', () => {
  const { HARD_TO_KILL_CHANGES } = require('./migration');
  const adv = JSON.parse(fs.readFileSync(path.join(SRC, 'advantages/duro-da-uccidere.json'), 'utf8'));
  expect(adv.effects).toHaveLength(1);
  expect(adv.effects[0]).toMatchObject({ transfer: true, _key: `!items.effects!${adv._id}.${adv.effects[0]._id}` });
  expect(adv.effects[0].system.changes).toEqual(HARD_TO_KILL_CHANGES);
});
