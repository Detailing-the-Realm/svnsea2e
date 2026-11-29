// Frameless combat HUD: the Raises of the combatants this user plays, with Spend Raise and Inflict Wounds,
// so nobody has to dig in the tracker or its context menu during a fight.
import { hudCombatants, spendRaise } from './combat.js';
import { inflictWounds } from './wounds-chat.js';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class CombatHud extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'svnsea-combat-hud',
    classes: ['svnsea-combat-hud'],
    window: { frame: false, positioned: false },
    actions: {
      spendRaise: (event, target) => {
        target.disabled = true;
        spendRaise(game.combat?.combatants.get(target.dataset.combatantId));
      },
      inflict: (event, target) => inflictWounds(game.combat?.combatants.get(target.dataset.combatantId)?.actor),
    },
  };

  static PARTS = {
    hud: { template: 'systems/svnsea2e/templates/combat/hud.hbs' },
  };

  /** @override */
  async _prepareContext() {
    return { round: game.combat?.round, combatants: hudCombatants(game.combat, game.user) };
  }

  /** Shown only while this user has someone in the started fight. */
  refresh() {
    if (game.combat?.started && hudCombatants(game.combat, game.user).length) this.render({ force: true });
    else if (this.rendered) this.close({ animate: false }); // frameless: no transition, so the animated close lingers 1s
  }
}
