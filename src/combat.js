import { crewActed, raiseAfterSpend } from './actor/rules.js';
import { ActorType } from './enums.js';
import { saveFailed } from './helpers.js';

/**
 * The combatants that stand for `actor`: an unlinked token's actor is only its own combatant, a world actor
 * every combatant of its linked tokens. Two copies of the same monster keep their own Raises.
 */
const isCombatantOf = (actor) => (c) =>
  actor.isToken ? c.tokenId === actor.token?.id : c.actorId === actor.id && (!c.token || c.token.actorLink);

/** An actor from a chat card: a uuid (token actors too), or a bare id on cards posted before uuids. */
export const actorFromRef = (ref) => (ref?.includes('.') ? fromUuidSync(ref) : game.actors.get(ref));

/** Sets the Raises of an actor: on its combatants in every active combat and on the actor itself. */
export function updateInitiative(actor, raise) {
  if (!actor) return Promise.resolve();
  const initiative = parseFloat(raise);
  const saves = [];
  for (const combat of game.combats.filter((c) => c.active))
    for (const combatant of combat.combatants.filter(isCombatantOf(actor))) saves.push(combatant.update({ initiative }));
  saves.push(actor.update({ system: { initiative } }));
  return Promise.all(saves);
}

/**
 * An Approach roll in combat sets the Raises by itself, but only once per Round: a later roll must not
 * overwrite Raises still being spent, nor refill them once spent (0). A new Round clears them to null.
 * The chat button still sets them by hand.
 */
export function setRaisesFromRoll(actor, raises) {
  const combatants = game.combats.filter((c) => c.active).flatMap((c) => c.combatants.filter(isCombatantOf(actor)));
  if (combatants.length && combatants.every((c) => c.initiative == null))
    updateInitiative(actor, raises).catch(saveFailed);
}

/**
 * The owner spends one raise of this combatant only; ownership is re-checked here, not only in the UI.
 * The actor side goes to the combatant's own actor (the token's for an unlinked token), as updateInitiative.
 */
export async function spendRaise(c) {
  const next = c?.isOwner ? raiseAfterSpend(c.initiative) : null;
  // A second click while the first spend is saving would read the same Raise and spend nothing new
  if (next === null || spending.has(c.id)) return;
  spending.add(c.id);
  try {
    await Promise.all([c.update({ initiative: next }), c.actor?.update({ system: { initiative: next } })]);
  } finally {
    spending.delete(c.id);
  }
}

const spending = new Set();

/**
 * A new Round starts with no raises: one GM (the active one) clears every combatant and zeroes its actor.
 * The combatant gets null, not 0, so "not rolled yet" stays apart from "all spent" (see setRaisesFromRoll).
 */
export function resetRaisesForRound(combat) {
  if (!game.users.activeGM?.isSelf) return;
  return reportClearFailure([
    combat.updateEmbeddedDocuments('Combatant', combat.combatants.map((c) => ({ _id: c.id, initiative: null }))),
    ...combat.combatants.map((c) => c.actor?.update({ system: { initiative: 0 } })),
  ]);
}

/** A deleted fight leaves no Raises on its actors, or they could still be spent out of combat: the active GM clears them. */
export function clearRaisesAfterCombat(combat) {
  if (!game.users.activeGM?.isSelf) return;
  return reportClearFailure(
    combat.combatants.filter((c) => c.actor?.system.initiative).map((c) => c.actor.update({ system: { initiative: 0 } })),
  );
}

/** A Raise left uncleared could still be spent: tell the GM instead of failing in silence. */
function reportClearFailure(saves) {
  return Promise.all(saves).catch((err) => {
    console.error('SVNSEA2E | Clearing Raises failed', err);
    ui.notifications.error('7th Sea 2E: some Raises could not be cleared, see console.');
  });
}

/** Who the combat HUD shows: a player their own combatants, the GM (who owns everyone) only whoever acts now. */
export function hudCombatants(combat, user) {
  if (!combat) return [];
  if (user.isGM) return combat.combatant ? [combat.combatant] : [];
  return combat.combatants.filter((c) => c.isOwner);
}

/**
 * The Crews a ship can send into action from the HUD: those with Strength left that have not acted in `round`
 * (roundKey), none once she is Damaged or sunk (cap. 7).
 */
export function hudCrews(actor, round = null) {
  if (actor?.type !== ActorType.SHIP || actor.system.damaged || actor.system.sunk) return [];
  return actor.system.crews.flatMap((crew, index) =>
    crew.strength > 0 && !crewActed(actor, index, round) ? [{ index, name: crew.name }] : [],
  );
}
