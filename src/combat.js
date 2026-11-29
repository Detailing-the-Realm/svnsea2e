import { raiseAfterSpend } from './actor/rules.js';

export function updateInitiative(actorId, raise) {
  const nRaise = parseFloat(raise);
  const activeCombat = game.combats.filter((combat) => combat.active);

  if (activeCombat.length > 0) {
    activeCombat.forEach((combat) => {
      const actors = combat.combatants.filter((c) => c.actorId === actorId);

      if (actors.length > 0) {
        combat.combatants
          .filter((c) => c.actorId === actorId)
          .map((c) => {
            c.update({ initiative: parseFloat(nRaise) });
          });
      }
    });
  }

  game.actors
    .filter((a) => a.id === actorId)
    .forEach((a) => {
      a.update({system: { initiative: nRaise }});
    });
}

/**
 * The owner spends one raise of this combatant only; ownership is re-checked here, not only in the UI.
 * The actor side goes to the base actor, the same place updateInitiative (rolls, maneuvers) writes.
 */
export function spendRaise(c) {
  const next = c?.isOwner ? raiseAfterSpend(c.initiative) : null;
  if (next === null) return;
  c.update({ initiative: next });
  game.actors.get(c.actorId)?.update({ system: { initiative: next } });
}

/** A new Round starts with no raises: one GM (the active one) zeroes every combatant and its actor. */
export function resetRaisesForRound(combat) {
  if (!game.users.activeGM?.isSelf) return;
  combat.updateEmbeddedDocuments('Combatant', combat.combatants.map((c) => ({ _id: c.id, initiative: 0 })));
  for (const c of combat.combatants) game.actors.get(c.actorId)?.update({ system: { initiative: 0 } });
}

/** Who the combat HUD shows: a player their own combatants, the GM (who owns everyone) only whoever acts now. */
export function hudCombatants(combat, user) {
  if (!combat) return [];
  if (user.isGM) return combat.combatant ? [combat.combatant] : [];
  return combat.combatants.filter((c) => c.isOwner);
}
