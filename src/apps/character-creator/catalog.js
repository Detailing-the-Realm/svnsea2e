/**
 * The content the creator offers: world items, then the indexes of every Item compendium.
 * Only indexes are read here; full documents are fetched by uuid when the hero is created.
 */
export const CATALOG_TYPES = ['background', 'advantage', 'virtue', 'hubris', 'secretsociety'];

const INDEX_FIELDS = [
  'system.skills',
  'system.advantages',
  'system.nation',
  'system.cost',
  'system.innate',
  'flags.svnsea2e.arcana',
];

const entry = ({ uuid, name, type, system, flags }) => ({
  uuid, name, type, system: system ?? {}, ...(flags?.svnsea2e?.arcana && { flags }),
});

export async function buildCatalog() {
  const catalog = Object.fromEntries(CATALOG_TYPES.map((t) => [t, []]));
  const seen = new Map();
  const add = (doc) => {
    if (!CATALOG_TYPES.includes(doc.type)) return;
    const k = `${doc.type}:${doc.name.trim().toLowerCase()}`;
    if (seen.has(k)) {
      // The selected world item can stand in for the identically named flagged pack item.
      const previous = seen.get(k);
      if (!previous.flags?.svnsea2e?.arcana && doc.flags?.svnsea2e?.arcana)
        previous.flags = doc.flags;
      return;
    }
    const item = entry(doc);
    seen.set(k, item); // world items win over packs, earlier packs over later ones
    catalog[doc.type].push(item);
  };

  for (const item of game.items) add(item);
  for (const pack of game.packs.filter((p) => p.documentName === 'Item')) {
    try {
      for (const e of await pack.getIndex({ fields: INDEX_FIELDS })) add(e);
    } catch (err) {
      console.warn(`svnsea2e | character creator skipped pack ${pack.collection}`, err);
    }
  }
  for (const list of Object.values(catalog)) list.sort((a, b) => a.name.localeCompare(b.name));
  return catalog;
}

/** Item data for each `{ uuid, changes }` of a build: a compendium copy or a world item's data, without its id. */
export function buildItemData(items) {
  return Promise.all(
    items.map(async ({ uuid, changes }) => {
      const doc = await fromUuid(uuid);
      if (!doc) throw new Error(game.i18n.format('SVNSEA2E.ItemDoesntExist', { name: uuid }));
      const data = doc.pack ? game.items.fromCompendium(doc) : doc.toObject();
      delete data._id;
      return changes ? foundry.utils.mergeObject(data, changes) : data;
    }),
  );
}

/**
 * Adds the build's items to an existing actor, then writes `update`; if that write fails the items are
 * taken back, so the actor is never left half built. keepId keeps the ids the backgrounds record.
 */
export async function applyBuild(actor, itemData, update) {
  const created = itemData.length ? await actor.createEmbeddedDocuments('Item', itemData, { keepId: true }) : [];
  try {
    await actor.update(update);
  } catch (err) {
    if (created.length) await actor.deleteEmbeddedDocuments('Item', created.map((i) => i.id));
    throw err;
  }
}
