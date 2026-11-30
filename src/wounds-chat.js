// Inflicting Wounds (cap. 4) as an interactive chat card. The attacker spends Raises (a Brute squad deals
// its Strength left) on one targeted token; the target's owner prevents some with Raises and takes the rest.
// The card and the target belong to other users, so taking the Wounds runs on the active GM's client,
// which checks the requester owns the target, like the Sorte cards.
// At sea (cap. 7) the target can be a ship: Wounds become Hits on her, or Wounds on one of her Crews.
import { actorFromRef, updateInitiative } from './combat.js';
import { registerGmQuery, requestGm } from './gm-query.js';
import { ActorType } from './enums.js';
import { crewWoundsUpdate, heroWoundsUpdate, shipHitsUpdate, takeWounds, woundsUpdate } from './actor/rules.js';
import { findBestPartition } from './roll/partition.js';

const TEMPLATE = 'systems/svnsea2e/templates/chats/wounds-card.hbs';
const QUERY = 'svnsea2e.wounds';
const stateOf = (message) => message.getFlag('svnsea2e', 'wounds');
// Raises live on the combatant's own actor (the token's for an unlinked token), where updateInitiative writes.
const raisesOf = (actor) => actor.system.initiative ?? 0;
const isShip = (actor) => actor?.type === ActorType.SHIP;

function renderWoundsCard(state) {
  const target = fromUuidSync(state.target);
  const ship = isShip(target);
  // A Damaged ship can't avoid enemy fire, so nobody prevents Hits on her
  const preventable = ship ? !target.system.damaged : target?.type !== ActorType.BRUTE;
  return foundry.applications.handlebars.renderTemplate(TEMPLATE, {
    ...state,
    targetName: target?.name ?? '?',
    canPrevent: preventable && state.wounds > 0,
    ship,
    crews: ship ? target.system.crews.map((c, i) => ({ index: i, name: crewName(c, i) })) : [],
    hitCrew: ship && Number.isInteger(state.result?.crew) ? crewName(target.system.crews[state.result.crew], state.result.crew) : null,
    sunk: ship && target.system.sunk,
  });
}

const crewName = (crew, index) => crew?.name || `${game.i18n.localize('SVNSEA2E.Crew')} ${index + 1}`;

const pickTarget = () => (game.user.targets.size === 1 ? game.user.targets.first().actor : null);

async function postWoundsCard(actor, target, wounds, dramatic, extra = {}) {
  const state = { target: target.uuid, wounds, dramatic, result: null, ...extra };
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: await renderWoundsCard(state),
    flags: { svnsea2e: { wounds: state } },
  });
}

/** The owner of `actor` inflicts Wounds on the one token they target. */
export async function inflictWounds(actor) {
  if (!actor?.isOwner) return;
  const target = pickTarget();
  if (!target?.system.wounds)
    return ui.notifications.warn('SVNSEA2E.WoundCard.PickTarget', { localize: true });

  let wounds = actor.system.damage ?? 0;
  let dramatic = 0;
  if (actor.type !== ActorType.BRUTE) {
    const raises = raisesOf(actor);
    if (raises < 1) return ui.notifications.warn('SVNSEA2E.NotEnoughRaises', { localize: true });
    const choice = await askRaises(raises, !isShip(target));
    if (!choice) return;
    wounds = Math.min(Math.max(choice.raises || 1, 1), raises);
    dramatic = choice.firearm ? 1 : 0;
    updateInitiative(actor, raises - wounds);
  }
  return postWoundsCard(actor, target, wounds, dramatic);
}

/**
 * A ship's Crew acts at the end of the Round (cap. 7): it rolls its Strength in dice and spends every Raise
 * on one target, as Hits with the cannons or as Wounds. A Damaged or sunk ship can't fire.
 */
export async function crewAttack(ship, index) {
  const crew = ship?.system.crews[index];
  if (!ship?.isOwner || !crew?.strength || ship.system.damaged || ship.system.sunk) return;
  const target = pickTarget();
  if (!target?.system.wounds) return ui.notifications.warn('SVNSEA2E.WoundCard.PickTarget', { localize: true });
  const bonus = await askCrewBonus();
  if (bonus === null) return;

  const roll = await new Roll(`${crew.strength}d10`).evaluate();
  if (game.dice3d) await game.dice3d.showForRoll(roll, game.user, true);
  const dice = roll.dice[0].results.map((r) => r.result).sort((a, b) => b - a);
  const { raises } = findBestPartition(dice, 10);
  return postWoundsCard(ship, target, raises + bonus, 0, { dice, crew: crewName(crew, index) });
}

function askRaises(raises, firearm) {
  const t = (key) => game.i18n.localize(`SVNSEA2E.WoundCard.${key}`);
  const firearmField = firearm
    ? `<div class="form-group"><label>${t('Firearm')}</label><input type="checkbox" name="firearm"></div>`
    : '';
  return foundry.applications.api.DialogV2.prompt({
    window: { title: t('Inflict') },
    content: `<div class="form-group"><label>${t('Raises')}</label>
      <input type="number" name="raises" min="1" max="${raises}" value="${raises}" autofocus></div>${firearmField}`,
    ok: {
      label: t('Inflict'),
      callback: (event, button) => ({
        raises: button.form.elements.raises.valueAsNumber,
        firearm: !!button.form.elements.firearm?.checked,
      }),
    },
  });
}

/** +1 Hit or Wound from an Adventure (Riempire il Mare di Spettri, Trascinateli…): the first time each Round. */
async function askCrewBonus() {
  const t = (key) => game.i18n.localize(`SVNSEA2E.WoundCard.${key}`);
  const result = await foundry.applications.api.DialogV2.prompt({
    window: { title: t('CrewAct') },
    content: `<div class="form-group"><label>${t('AdventureBonus')}</label><input type="checkbox" name="bonus"></div>`,
    ok: { label: t('CrewAct'), callback: (event, button) => (button.form.elements.bonus.checked ? 1 : 0) },
    rejectClose: false,
  });
  return result ?? null;
}

/** Only the target's owners see the controls, and only until the Wounds are taken. */
export function hideWoundsControls(message, html) {
  const state = stateOf(message);
  if (!state) return;
  const target = fromUuidSync(state.target);
  if (state.result || !target?.isOwner) return html.querySelector('.wounds-take')?.remove();
  // Hits on a ship are prevented with this user's own Hero: without one the field would be ignored
  if (isShip(target) && !game.user.character) html.querySelector('[name=prevent]')?.closest('label')?.remove();
}

export function woundsChatHandler() {
  document.addEventListener('click', (event) => {
    const inflict = event.target.closest('[data-wounds-action="inflict"]');
    if (inflict) return inflictWounds(actorFromRef(inflict.dataset.actor));
    const button = event.target.closest('[data-wounds-action="take"]');
    if (!button) return;
    event.preventDefault();
    button.disabled = true;
    const messageId = button.closest('[data-message-id]')?.dataset.messageId;
    const controls = button.closest('.wounds-take');
    const prevent = controls?.querySelector('[name=prevent]')?.valueAsNumber || 0;
    const apply = controls?.querySelector('[name=apply]')?.value ?? 'hull';
    request({ messageId, prevent, apply }).finally(() => (button.disabled = false));
  });
}

/** Call once: the GM's client answers the players' requests. */
export function registerWoundsQuery() {
  registerGmQuery(QUERY, resolveWounds);
}

const request = (data) =>
  requestGm(QUERY, data, resolveWounds, {
    label: 'Taking Wounds',
    warn: () => game.i18n.localize('SVNSEA2E.WoundCard.Failed'),
  });

/**
 * Who spends Raises to prevent the Wounds: the target itself, or for a ship the requester's own Hero
 * (a ship has no Raises). Nobody for a Brute squad or a Damaged ship.
 */
function preventerOf(target, requester) {
  if (isShip(target)) {
    // The requester picks their own character, so check they own it before spending its Raises.
    const hero = requester.character;
    if (target.system.damaged || !hero?.testUserPermission(requester, 'OWNER')) return null;
    return hero;
  }
  return target.type === ActorType.BRUTE ? null : target;
}

/** The ship update for the Wounds taken: Hits on the hull, or Strength lost by a valid Crew index. */
function shipUpdate(target, apply, wounds) {
  const index = Number(apply);
  const crews = target.system.toObject?.().crews ?? target.system.crews;
  if (apply !== 'hull' && Number.isInteger(index) && index >= 0 && index < crews.length)
    return { update: crewWoundsUpdate(crews, index, wounds), crew: index };
  return { update: shipHitsUpdate(target.system, wounds), crew: null };
}

/** Message ids being resolved right now: a second click (or player) can't apply the Wounds twice. */
const resolving = new Set();

/** Runs on the GM's client. Exported for tests. */
export async function resolveWounds({ messageId, prevent, apply = 'hull', userId }) {
  const requester = game.users.get(userId);
  const message = game.messages.get(messageId);
  const state = message && stateOf(message);
  if (!requester || !state || state.result || resolving.has(messageId)) throw new Error('nothing to resolve');
  // Lock before the first await: a second request arriving during it must see the lock.
  resolving.add(messageId);
  try {
    const target = await fromUuid(state.target);
    if (!target?.testUserPermission(requester, 'OWNER')) throw new Error('not allowed');
    const preventer = preventerOf(target, requester);
    const raises = preventer ? raisesOf(preventer) : 0;
    const result = takeWounds({ ...state, prevent: Number(prevent) || 0, raises });
    let update;
    if (isShip(target)) {
      const shipChange = shipUpdate(target, String(apply), result.wounds);
      result.crew = shipChange.crew;
      update = shipChange.update;
    } else {
      update = [ActorType.PLAYER, ActorType.HERO].includes(target.type) && target.system.dwounds
        ? heroWoundsUpdate(target.system, result.wounds, result.dramatic)
        : woundsUpdate(target.system, result.wounds, result.dramatic);
    }
    // Mark the card first. If the target's save fails, the card is reopened, so a retry cannot apply the Wounds twice.
    const next = { ...state, result };
    await message.update({ content: await renderWoundsCard(next), 'flags.svnsea2e.wounds': next });
    try {
      await target.update(update);
    } catch (err) {
      await message.update({ content: await renderWoundsCard(state), 'flags.svnsea2e.wounds': state });
      throw err;
    }
    if (result.spent) updateInitiative(preventer, raises - result.spent);
  } finally {
    resolving.delete(messageId);
  }
}
