import { ActorType } from './enums';
import { legacyHeroWounds } from './actor/rules';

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

  let failures = 0;
  // Migrate synthetic actors before their base actors, so legacy token overrides
  // cannot inherit the new track version before they have been converted.
  for (const scene of game.scenes) {
    for (const token of scene.tokens) {
      if (token.actorLink || !token.actor) continue;
      try {
        const updateData = migrateActorData(token.actor);
        if (!foundry.utils.isEmpty(updateData)) await token.actor.update(updateData);
      } catch (err) {
        failures++;
        console.error(`Failed to migrate token ${token.name} in scene ${scene.name}`, err);
      }
    }
  }
  if (failures) {
    ui.notifications.error(
      `7th Sea 2E: ${failures} token(s) failed to migrate, see console. The migration will run again on the next start.`,
      { permanent: true },
    );
    return;
  }

  for (const a of game.actors) {
    try {
      const updateData = migrateActorData(a);
      if (!foundry.utils.isEmpty(updateData)) {
        console.log(`Migrating Actor ${a.name}`);
        await a.update(updateData);
      }
      await addMissingEffects(a.items);
    } catch (err) {
      failures++;
      console.error(err);
    }
  }

  for (const i of game.items) {
    try {
      await addMissingEffects([i]);
    } catch (err) {
      failures++;
      console.error(err);
    }
  }

  const packs = game.packs.filter(
    (p) =>
      p.metadata.packageType === 'world' &&
      ['Actor', 'Item'].includes(p.metadata.type),
  );
  for (const p of packs) {
    failures += await migrateCompendium(p);
  }

  // Keep the old version when something failed, so the next start retries the migration.
  if (failures) {
    ui.notifications.error(
      `7th Sea 2E: ${failures} document(s) failed to migrate, see console. The migration will run again on the next start.`,
      { permanent: true },
    );
    return;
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
 * @return {Promise<number>}  how many documents failed
 */
export const migrateCompendium = async function (pack) {
  const type = pack.metadata.type;
  if (!['Actor', 'Item'].includes(type)) return 0;

  const wasLocked = pack.locked;
  if (wasLocked) await pack.configure({ locked: false });

  let failures = 0;
  try {
    let docs;
    try {
      docs = await pack.getDocuments();
    } catch (err) {
      // Counted as a failure, so the migration runs again on the next start
      console.error(err);
      return 1;
    }
    for (const doc of docs) {
      try {
        const updateData = type === 'Actor' && migrateActorData(doc);
        if (updateData && !foundry.utils.isEmpty(updateData)) {
          await doc.update(updateData);
          console.log(`Migrated ${type} ${doc.name} in ${pack.collection}`);
        }
        await addMissingEffects(type === 'Item' ? [doc] : doc.items);
      } catch (err) {
        failures++;
        console.error(err);
      }
    }
  } finally {
    // Relock even when reading or writing the pack failed
    if (wasLocked) await pack.configure({ locked: true });
  }
  return failures;
};

/**
 * Migrate a single Actor to the latest data model.
 * Only rules still relevant to V14 worlds are kept; values the GM can set
 * during play (danger points, wound max, trait ranges) are preserved.
 * @param {Actor} actor
 * @return {Object} updateData (keys under `system.`)
 */
export const migrateActorData = function (actor) {
  const updateData = {};

  if ([ActorType.PLAYER, ActorType.HERO].includes(actor.type) &&
      actor.system.wounds && actor.system.dwounds && !actor.system.woundTrackVersion) {
    updateData['system.wounds.value'] = legacyHeroWounds(actor.system);
    updateData['system.woundTrackVersion'] = 1;
  }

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

/** Changes of the "Duro da Uccidere" effect; packs.spec keeps the compendium copy in sync. */
export const HARD_TO_KILL_CHANGES = [
  { key: 'system.hardToKill', type: 'override', value: true, phase: 'initial' },
  { key: 'system.dwounds.max', type: 'add', value: 1, phase: 'initial' },
  { key: 'system.wounds.max', type: 'add', value: 5, phase: 'initial' },
];
const HARD_TO_KILL_NAMES = ['duro da uccidere', 'dura da uccidere', 'hard to kill'];

/**
 * Effect data for a Hard to Kill advantage created before 5.1.0 (no Active Effect yet), else null.
 * @param {Item} item
 */
export function missingHardToKillEffect(item) {
  if (item.type !== 'advantage') return null;
  // 5.0.0 shipped no compendium, so older copies are hand-made and only the name identifies them
  if (!HARD_TO_KILL_NAMES.includes(item.name?.trim().toLowerCase())) return null;
  const has = [...item.effects].some((e) => e.system?.changes?.some((c) => c.key === 'system.hardToKill'));
  if (has) return null;
  return {
    name: item.name, img: 'icons/svg/regen.svg', type: 'base', transfer: true, disabled: false,
    system: { changes: HARD_TO_KILL_CHANGES.map((c) => ({ ...c })) },
  };
}

async function addMissingEffects(items) {
  for (const item of items) {
    const effect = missingHardToKillEffect(item);
    if (effect) await item.createEmbeddedDocuments('ActiveEffect', [effect]);
  }
}
