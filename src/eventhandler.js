import { actorFromRef, updateInitiative } from './combat.js';
import { ActorType } from './enums.js';
import { isRepeatedManeuver, maneuverResult } from './actor/rules.js';

export function chatEventHandler() {
  // Delegated on document so it covers the chat log, its popout and chat notifications.
  document.addEventListener('click', (event) => {
    const target = event.target.closest('.initiative-tracker-add');
    if (target) _onAddToInitiativeTracker(event, target);
    const buy = event.target.closest('.gm-buy-dice');
    if (buy) _onBuyDice(event, buy).catch(saveFailed);
    const maneuver = event.target.closest('.duel-maneuver');
    if (maneuver) _onManeuver(event, maneuver).catch(saveFailed);
  });
}

/** A save that fails in a click handler would otherwise vanish as an unhandled promise rejection. */
function saveFailed(err) {
  console.error('SVNSEA2E | Saving from a chat card failed', err);
  ui.notifications.error('7th Sea 2E: the change could not be saved, see console.');
}

/** Hide "GM buys the dice" from players and once the dice are bought. */
export function hideBuyDice(message, html) {
  if (!game.user.isGM || message.getFlag('svnsea2e', 'diceBought'))
    html.querySelector('.gm-buy-dice')?.remove();
}

/** Hide "Add to initiative tracker" from users who do not own the actor: they cannot update it. */
export function hideTrackerAdd(message, html) {
  const button = html.querySelector('.initiative-tracker-add');
  if (button && !actorFromRef(button.dataset.actor)?.isOwner) button.remove();
}

/** Message ids whose dice are being bought right now (blocks a fast second click). */
const buying = new Set();

/** The GM buys the unused dice: +1 Hero Point to the Hero (cap. 4) and +1 Danger Point per die. */
async function _onBuyDice(event, target) {
  event.preventDefault();
  if (!game.user.isGM) return;
  const message = game.messages.get(target.closest('[data-message-id]')?.dataset.messageId);
  if (!message || message.getFlag('svnsea2e', 'diceBought') || buying.has(message.id)) return;
  const dice = Number(target.dataset.dice);
  const hero = actorFromRef(target.dataset.actor);
  const danger = game.actors.find((a) => a.type === ActorType.DANGERPOINTS);
  if (!hero) return;
  buying.add(message.id);
  const heroBefore = hero.system.heropts;
  // The Hero's cap (4) limits the Points gained; the GM pays Danger Points only for those.
  const heroAfter = Math.min(heroBefore + dice, 4);
  const gained = heroAfter - heroBefore;
  let heroPaid = false;
  try {
    // Mark the card first. If a save fails, the card is reopened and the Hero's Points are given back,
    // so the retry pays exactly once.
    await message.setFlag('svnsea2e', 'diceBought', true);
    try {
      await hero.update({ 'system.heropts': heroAfter });
      heroPaid = true;
      if (danger) await danger.update({ 'system.points': danger.system.points + gained });
      else ui.notifications.warn(game.i18n.localize('SVNSEA2E.NoDangerPointsActor'));
    } catch (err) {
      if (heroPaid) await hero.update({ 'system.heropts': heroBefore });
      await message.unsetFlag('svnsea2e', 'diceBought');
      throw err;
    }
  } finally {
    buying.delete(message.id);
  }
}

function _onAddToInitiativeTracker(event, target) {
  event.stopPropagation();
  event.preventDefault();

  const actor = actorFromRef(target.dataset.actor);
  if (!actor?.isOwner) return;
  updateInitiative(actor, target.dataset.raise);
}

/** A Maneuver button: spend the Raises, track it against repeats this Round, post the effect. */
/** Actors whose Maneuver is being posted right now: a fast second click must see the Raises already spent. */
const maneuvering = new Set();

async function _onManeuver(event, target) {
  event.preventDefault();
  const actor = actorFromRef(target.dataset.actor);
  if (!actor?.isOwner || maneuvering.has(actor.id)) return;
  maneuvering.add(actor.id);
  try {
    await performManeuver(actor, target.dataset.maneuver);
  } finally {
    maneuvering.delete(actor.id);
  }
}

async function performManeuver(actor, key) {
  const raises = actor.system.initiative ?? 0;
  const weaponry = actor.system.skills?.weaponry?.value ?? actor.system.skillEquivalent ?? 0;
  const result = maneuverResult(key, weaponry, raises);
  if (!result) return;
  if (raises < Math.max(result.cost, 1))
    return ui.notifications.warn('SVNSEA2E.NotEnoughRaises', { localize: true });
  const round = `${game.combat?.id ?? ''}:${game.combat?.round ?? 0}`;
  if (isRepeatedManeuver(actor.getFlag('svnsea2e', 'lastManeuver'), key, round))
    return ui.notifications.warn('SVNSEA2E.ManeuverRepeated', { localize: true });

  await updateInitiative(actor, raises - result.cost);
  await actor.setFlag('svnsea2e', 'lastManeuver', { key, round });
  const name = game.i18n.localize(CONFIG.SVNSEA2E.maneuvers[key]);
  const parts = [];
  // an attack still reports 0 Wounds (Weaponry 0), so the card is never empty
  if (result.wounds || !result.prevented) parts.push(game.i18n.localize('SVNSEA2E.ManeuverWounds', { n: result.wounds }));
  if (result.prevented) parts.push(game.i18n.localize('SVNSEA2E.ManeuverPrevents', { n: result.prevented }));
  const note = game.i18n.localize(`SVNSEA2E.ManeuverNote.${key}`);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: name,
    content: `<p>${parts.join(', ')}</p><p><em>${note}</em></p>`,
  });
}
