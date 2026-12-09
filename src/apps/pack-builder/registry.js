// Data registry of the Pack Builder: the pack sources that ship with the system. `tools/packs.mjs build` writes
// dist/pack-sources/index.json (the pack names) and one <pack>.json per pack (the src/packs files, Foundry CLI
// format). A book pack hidden by the "officialCompendia" setting is not in game.packs, so it is not listed either.
const BASE = 'systems/svnsea2e/pack-sources';
const fetchJson = (file) => foundry.utils.fetchJsonWithTimeout(foundry.utils.getRoute(`${BASE}/${file}`));

export class PackSourceRegistry {
  /** The system packs that have a shipped source, as CompendiumCollections. Empty when the index is missing. */
  static async packs() {
    let names;
    try {
      names = await fetchJson('index.json');
    } catch (err) {
      console.warn('SVNSEA2E | Pack Builder: no pack sources shipped', err);
      return [];
    }
    return names.map((name) => game.packs.get(`svnsea2e.${name}`)).filter(Boolean);
  }

  /** The source documents of one pack (folders included), with their fixed `_id`. */
  static load(pack) {
    return fetchJson(`${pack.metadata.name}.json`);
  }
}
