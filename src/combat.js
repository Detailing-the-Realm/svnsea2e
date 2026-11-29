import { raiseAfterSpend } from './actor/rules.js';

/** Sets the Raises of an actor: on its combatants in every active combat and on the base actor. */
export function updateInitiative(actorId, raise) {
  const initiative = parseFloat(raise);
  for (const combat of game.combats.filter((c) => c.active))
    for (const combatant of combat.combatants.filter((c) => c.actorId === actorId)) combatant.update({ initiative });
  game.actors.get(actorId)?.update({ system: { initiative } });
}

/**
 * An Approach roll in combat sets the Raises by itself, but only while the actor has none this Round:
 * a later roll must not overwrite Raises still being spent. The chat button still sets them by hand.
 */
export function setRaisesFromRoll(actorId, raises) {
  const combatants = game.combats.filter((c) => c.active).flatMap((c) => c.combatants.filter((x) => x.actorId === actorId));
  if (combatants.length && combatants.every((c) => !(c.initiative > 0))) updateInitiative(actorId, raises);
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
