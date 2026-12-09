// Pack synchronizer of the Pack Builder: writes a pack source into its compendium as an upsert with fixed ids.
import { planSync, splitSource } from './sync-plan.js';

/** The first readable line of a save error (a TypeDataModel validation lists every failing field). */
const reason = (err) => String(err?.message ?? err).split('\n').slice(0, 3).join(' ');

export class CompendiumSyncEngine {
  /**
   * Synchronizes `pack` with `source` (CLI documents). Unlocks the pack for the time of the write and locks it
   * again even when a write fails. Folders first, so documents find theirs.
   * @param {CompendiumCollection} pack
   * @param {object[]} source
   * @param {{clean?: boolean, onProgress?: (done: number, total: number) => void}} [options]
   * @returns {Promise<{label: string, created: number, updated: number, removed: number, errors: {name: string, message: string}[]}>}
   */
  static async sync(pack, source, { clean = false, onProgress = () => {} } = {}) {
    const { folders, documents } = splitSource(source);
    const report = { label: pack.title, created: 0, updated: 0, removed: 0, errors: [] };
    const wasLocked = pack.locked;
    if (wasLocked) await pack.configure({ locked: false });
    try {
      const folderPlan = planSync(folders.map((f) => f._id), [...pack.folders.keys()], clean);
      const index = await pack.getIndex();
      const plan = planSync(documents.map((d) => d._id), [...index.keys()], clean);
      const total = folders.length + documents.length + folderPlan.remove.length + plan.remove.length;
      let done = 0;
      const step = async (name, kind, write) => {
        try {
          await write();
          report[kind]++;
        } catch (err) {
          report.errors.push({ name, message: reason(err) });
        }
        onProgress(++done, total);
      };

      await this.#upsert(Folder, folders, folderPlan, pack, step);
      await this.#upsert(pack.documentClass, documents, plan, pack, step);
      // Documents before folders: a deleted folder would move its documents to the root first
      for (const id of plan.remove) await step(index.get(id)?.name ?? id, 'removed', () => pack.documentClass.deleteDocuments([id], { pack: pack.collection }));
      for (const id of folderPlan.remove)
        await step(pack.folders.get(id)?.name ?? id, 'removed', () => Folder.deleteDocuments([id], { pack: pack.collection }));
    } finally {
      if (wasLocked) await pack.configure({ locked: true });
    }
    return report;
  }

  /**
   * One write per document, so a document that fails validation is reported by name and the others still save.
   * shortcut: one round trip per document (seconds for the ~500 of this system); batch them if packs grow to thousands.
   */
  static async #upsert(cls, docs, plan, pack, step) {
    const create = new Set(plan.create);
    for (const data of docs) {
      if (create.has(data._id)) await step(data.name, 'created', () => cls.createDocuments([data], { pack: pack.collection, keepId: true }));
      // recursive: false replaces every root key, embedded items, pages and cards included, so nothing stale is left
      else await step(data.name, 'updated', () => cls.updateDocuments([data], { pack: pack.collection, diff: false, recursive: false }));
    }
  }
}
