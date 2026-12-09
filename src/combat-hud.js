// Frameless combat HUD: the Raises of the combatants this user plays, with Spend Raise and Inflict Wounds,
// so nobody has to dig in the tracker or its context menu during a fight. A ship has no Raises:
// the HUD shows one button per Crew that has not acted this Round instead (cap. 7).
import { hudCombatants, hudCrews, spendRaise } from './combat.js';
import { crewAttack, crewName, inflictWounds } from './wounds-chat.js';
import { ActorType } from './enums.js';
import { roundKey } from './actor/rules.js';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const combatantOf = (target) => game.combat?.combatants.get(target.dataset.combatantId);

export class CombatHud extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'svnsea-combat-hud',
    classes: ['svnsea-combat-hud'],
    window: { frame: false, positioned: false },
    actions: {
      spendRaise: (event, target) => {
        target.disabled = true;
        spendRaise(combatantOf(target));
      },
      inflict: (event, target) => inflictWounds(combatantOf(target)?.actor),
      crewAct: (event, target) => crewAttack(combatantOf(target)?.actor, Number(target.dataset.index)),
    },
  };

  static PARTS = {
    hud: { template: 'systems/svnsea2e/templates/combat/hud.hbs' },
  };

  /** @override */
  async _prepareContext() {
    const combatants = hudCombatants(game.combat, game.user).map((c) => ({
      id: c.id,
      img: c.img,
      name: c.name,
      initiative: c.initiative,
      ship: c.actor?.type === ActorType.SHIP,
      crews: hudCrews(c.actor, roundKey(game.combat)).map(({ index, name }) => ({ index, label: crewName({ name }, index) })),
    }));
    return { round: game.combat?.round, combatants };
  }

  /** Shown only while this user has someone in the started fight. */
  refresh() {
    if (game.combat?.started && hudCombatants(game.combat, game.user).length) this.render({ force: true });
    else if (this.rendered) this.close({ animate: false }); // frameless: no transition, so the animated close lingers 1s
  }
}
