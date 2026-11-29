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
};
