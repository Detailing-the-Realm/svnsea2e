import { saveFailed } from './helpers.js';

export const registerSystemSettings = function () {
  /**
   * Track the system version upon which point a migration was last applied
   */
  game.settings.register('svnsea2e', 'systemMigrationVersion', {
    name: 'System Migration Version',
    scope: 'world',
    config: false,
    type: String,
    default: 0,
  });

  // Carte della Sorte: optional sound when a Major Arcana is revealed. Per client, so each player chooses.
  game.settings.register('svnsea2e', 'playSorteArcanaSound', {
    name: 'SORTE.Settings.Sound.Name',
    hint: 'SORTE.Settings.Sound.Hint',
    scope: 'client',
    config: true,
    type: Boolean,
    default: true,
  });
  game.settings.register('svnsea2e', 'sorteArcanaSoundPath', {
    name: 'SORTE.Settings.SoundPath.Name',
    hint: 'SORTE.Settings.SoundPath.Hint',
    scope: 'client',
    config: true,
    type: String,
    filePicker: 'audio',
    default: 'sounds/notify.wav',
  });

  // Nazioni di Théah vol. 1-2 and Eroi e Malvagi: hidden from everyone, GM included, until the GM confirms owning the books
  game.settings.register('svnsea2e', 'officialCompendia', {
    name: 'SVNSEA2E.Settings.OfficialCompendia.Name',
    hint: 'SVNSEA2E.Settings.OfficialCompendia.Hint',
    scope: 'world',
    config: true,
    restricted: true,
    requiresReload: true,
    type: Boolean,
    default: false,
  });
};

export const OFFICIAL_PACKS = ['eroi-malvagi', 'theah-v1-actors', 'theah-v1-items', 'theah-v2-actors', 'theah-v2-items'];

// The GM sees every pack whatever its ownership: a disabled pack is taken out of game.packs.
// The tree is built before setup, so it is built again.
Hooks.once('setup', () => {
  if (game.settings.get('svnsea2e', 'officialCompendia')) return;
  for (const name of OFFICIAL_PACKS) game.packs.delete(`svnsea2e.${name}`);
  game.packs.initializeTree();
});

// Players can open the packs only when enabled. Stored on the server, so a player cannot reach them through the API either.
Hooks.once('ready', () => {
  if (!game.users.activeGM?.isSelf) return;
  const level = game.settings.get('svnsea2e', 'officialCompendia') ? 'OBSERVER' : 'NONE';
  // A copy: get returns the client's live value, which a failed save would leave changed
  const config = foundry.utils.deepClone(game.settings.get('core', 'compendiumConfiguration') ?? {});
  const ownership = { PLAYER: level, TRUSTED: level, ASSISTANT: 'OWNER' };
  const stale = OFFICIAL_PACKS.map((name) => `svnsea2e.${name}`).filter((id) => config[id]?.ownership?.PLAYER !== level);
  if (!stale.length) return;
  for (const id of stale) config[id] = { ...config[id], ownership };
  // A refused save would leave the players' old access: the GM must see it
  return game.settings.set('core', 'compendiumConfiguration', config).catch(saveFailed);
});

// Ask before the checkbox is saved: No, or a closed dialog, unchecks it
Hooks.on('renderSettingsConfig', (app, element) => {
  const input = element.querySelector('[name="svnsea2e.officialCompendia"]');
  input?.addEventListener('change', async () => {
    if (!input.checked) return;
    input.checked = false;
    input.checked = await foundry.applications.api.DialogV2.confirm({
      window: { title: 'SVNSEA2E.Settings.OfficialCompendia.Title' },
      content: `<p>${game.i18n.localize('SVNSEA2E.Settings.OfficialCompendia.Warning')}</p>`,
      rejectClose: false,
    });
  });
});
