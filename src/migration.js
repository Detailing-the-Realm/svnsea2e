import { ActorType } from './enums';

/**
 * True when the world was last migrated by an older system version (or never).
 * @param {string|undefined} stored   systemMigrationVersion setting
 * @param {string} current            game.system.version
 */
export function needsMigration(stored, current) {
  if (!stored) return true;
  // parseInt so prerelease parts like "1-beta" compare as 1
  const a = String(stored).split('.').map((p) => parseInt(p, 10));
  const b = String(current).split('.').map((p) => parseInt(p, 10));
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff < 0;
  }
  return false;
}

/**
 * Perform a system migration for the entire World, applying migrations for Actors, Items, and Compendium packs
 * @return {Promise}      A Promise which resolves once the migration is completed
 */
export const migrateWorld = async function () {
  ui.notifications.info(
    `Applying 7th Sea 2E System Migration for version ${game.system.version}. Please be patient and do not close your game or shut down your server.`,
    { permanent: true },
  );

  for (const a of game.actors) {
    try {
      const updateData = migrateActorData(a);
      if (!foundry.utils.isEmpty(updateData)) {
        console.log(`Migrating Actor ${a.name}`);
        await a.update(updateData);
      }
    } catch (err) {
      console.error(err);
    }
  }

  for (const i of game.items) {
    try {
      const updateData = migrateItemData(i);
      if (!foundry.utils.isEmpty(updateData)) {
        console.log(`Migrating Item ${i.name}`);
        await i.update(updateData);
      }
    } catch (err) {
      console.error(err);
    }
  }

  const packs = game.packs.filter(
    (p) =>
      p.metadata.packageType === 'world' &&
      ['Actor', 'Item'].includes(p.metadata.type),
  );
  for (const p of packs) {
    await migrateCompendium(p);
  }

  await game.settings.set(
    'svnsea2e',
    'systemMigrationVersion',
    game.system.version,
  );
  ui.notifications.info(
    `7th Sea 2E System Migration to version ${game.system.version} completed!`,
    { permanent: true },
  );
};

/**
 * Apply migration rules to all Documents within a single Compendium pack
 * @param {CompendiumCollection} pack
 * @return {Promise}
 */
export const migrateCompendium = async function (pack) {
  const type = pack.metadata.type;
  if (!['Actor', 'Item'].includes(type)) return;

  const wasLocked = pack.locked;
  if (wasLocked) await pack.configure({ locked: false });

  for (const doc of await pack.getDocuments()) {
    try {
      const updateData =
        type === 'Item' ? migrateItemData(doc) : migrateActorData(doc);
      if (!foundry.utils.isEmpty(updateData)) {
        await doc.update(updateData);
        console.log(`Migrated ${type} ${doc.name} in ${pack.collection}`);
      }
    } catch (err) {
      console.error(err);
    }
  }

  if (wasLocked) await pack.configure({ locked: true });
};

/**
 * Migrate a single Actor to the latest data model.
 * Only rules still relevant to V14 worlds are kept; values the GM can set
 * during play (danger points, wound max, trait ranges) are never touched.
 * @param {Actor} actor
 * @return {Object} updateData (keys under `system.`)
 */
export const migrateActorData = function (actor) {
  const updateData = {};

  if (
    [ActorType.PLAYER, ActorType.HERO, ActorType.VILLAIN].includes(
      actor.type,
    ) &&
    actor.system.nation === 'rahuris'
  ) {
    updateData['system.nation'] = 'rahuri';
  }

  return updateData;
};

/**
 * Migrate a single Item to the latest data model.
 * @param {Item} item
 * @return {Object} updateData (keys under `system.`)
 */
// eslint-disable-next-line no-unused-vars
export const migrateItemData = function (item) {
  return {};
};
