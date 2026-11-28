import { updateInitiative } from './combat.js';
import { ActorType } from './enums.js';

export function chatEventHandler() {
  // Delegated on document so it covers the chat log, its popout and chat notifications.
  document.addEventListener('click', (event) => {
    const target = event.target.closest('.initiative-tracker-add');
    if (target) _onAddToInitiativeTracker(event, target);
    const buy = event.target.closest('.gm-buy-dice');
    if (buy) _onBuyDice(event, buy);
  });
}

/** Hide "GM buys the dice" from players and once the dice are bought. */
export function hideBuyDice(message, html) {
  if (!game.user.isGM || message.getFlag('svnsea2e', 'diceBought'))
    html.querySelector('.gm-buy-dice')?.remove();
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
  const hero = game.actors.get(target.dataset.actor);
  const danger = game.actors.find((a) => a.type === ActorType.DANGERPOINTS);
  if (!hero) return;
  buying.add(message.id);
  try {
    // Pay first, mark the card last: if a save fails, the button stays and the GM can retry.
    await hero.update({ 'system.heropts': Math.min(hero.system.heropts + dice, 4) });
    if (danger) await danger.update({ 'system.points': danger.system.points + dice });
    else ui.notifications.warn(game.i18n.localize('SVNSEA2E.NoDangerPointsActor'));
    await message.setFlag('svnsea2e', 'diceBought', true);
  } finally {
    buying.delete(message.id);
  }
}

function _onAddToInitiativeTracker(event, target) {
  event.stopPropagation();
  event.preventDefault();

  const dataset = target.dataset;

  updateInitiative(dataset.actor, dataset.raise);
}
