// Pure part of the Pack Builder: no game, no foundry. The sources are the files of src/packs in the
// format of the Foundry CLI (`_key` on every document), shipped by `tools/packs.mjs build` into dist/pack-sources.

/** A source value without the CLI's `_key`, at every level (embedded items, effects, pages, cards…). */
export function stripKeys(value) {
  if (Array.isArray(value)) return value.map(stripKeys);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).filter(([k]) => k !== '_key').map(([k, v]) => [k, stripKeys(v)]));
}

/** The folders of a pack source, parents before children, and its documents. */
export function splitSource(docs) {
  const isFolder = (d) => d._key?.startsWith('!folders!');
  const folders = docs.filter(isFolder).map(stripKeys);
  const byId = new Map(folders.map((f) => [f._id, f]));
  const depth = (folder) => {
    let n = 0;
    // n stops a folder loop in a hand-edited source
    for (let parent = folder.folder; parent && byId.has(parent) && n < byId.size; parent = byId.get(parent).folder) n++;
    return n;
  };
  folders.sort((a, b) => depth(a) - depth(b));
  return { folders, documents: docs.filter((d) => !isFolder(d)).map(stripKeys) };
}

/**
 * The upsert: source ids missing from the pack are created with that same id, the others updated, so
 * @UUID[Compendium.svnsea2e.<pack>.<id>] links survive any number of rebuilds. A clean rebuild also removes
 * what the source no longer has.
 */
export function planSync(sourceIds, existingIds, clean) {
  const existing = new Set(existingIds);
  const source = new Set(sourceIds);
  return {
    create: [...source].filter((id) => !existing.has(id)),
    update: [...source].filter((id) => existing.has(id)),
    remove: clean ? [...existing].filter((id) => !source.has(id)) : [],
  };
}
