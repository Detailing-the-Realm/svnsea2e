// Inflicting Wounds (cap. 4) as an interactive chat card. The attacker spends Raises (a Brute squad deals
// its Strength left) on one targeted token; the target's owner prevents some with Raises and takes the rest.
// The card and the target belong to other users, so taking the Wounds runs on the active GM's client,
// which checks the requester owns the target, like the Sorte cards.
// At sea (cap. 7) the target can be a ship: Wounds become Hits on her, or Wounds on one of her Crews.
import { actorFromRef, updateInitiative } from './combat.js';
import { registerGmQuery, requestGm } from './gm-query.js';
import { ActorType, isHero } from './enums.js';
import { crewActed, crewWoundsUpdate, heroWoundsUpdate, roundKey, shipHitsUpdate, takeWounds, woundsUpdate } from './actor/rules.js';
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
    aim: ship ? aimName(target, state.apply) : null,
    hitCrew: ship && Number.isInteger(state.result?.crew) ? crewName(target.system.crews[state.result.crew], state.result.crew) : null,
    sunk: ship && target.system.sunk,
  });
}

export const crewName = (crew, index) => crew?.name || `${game.i18n.localize('SVNSEA2E.Crew')} ${index + 1}`;

/** Valid Crew index of `ship` that `apply` names, or null for the hull. */
function crewIndex(ship, apply) {
  const index = Number(apply);
  return apply !== 'hull' && Number.isInteger(index) && index >= 0 && index < ship.system.crews.length ? index : null;
}

const aimName = (ship, apply) => {
  const index = crewIndex(ship, apply);
  return index === null ? game.i18n.localize('SVNSEA2E.WoundCard.Hull') : crewName(ship.system.crews[index], index);
};

/** At sea the attacker gives the order (cap. 7): cannons on the hull (Hits) or Wounds on one of her Crews. */
function applyField(target) {
  if (!isShip(target)) return '';
  const options = target.system.crews
    .map((c, i) => `<option value="${i}">${foundry.utils.escapeHTML(crewName(c, i))}</option>`)
    .join('');
  return `<div class="form-group"><label>${game.i18n.localize('SVNSEA2E.WoundCard.ApplyTo')}</label>
    <select name="apply"><option value="hull">${game.i18n.localize('SVNSEA2E.WoundCard.Hull')}</option>${options}</select></div>`;
}

const pickTarget = () => (game.user.targets.size === 1 ? game.user.targets.first().actor : null);

async function postWoundsCard(actor, target, wounds, dramatic, extra = {}) {
  const state = { target: target.uuid, wounds, dramatic, result: null, ...extra };
  // The Crew is aimed at by its place in the list: keep its name and the count, so a later change is caught
  const index = isShip(target) ? crewIndex(target, extra.apply) : null;
  if (index !== null) state.aimCrew = { name: target.system.crews[index].name, count: target.system.crews.length };
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: await renderWoundsCard(state),
    flags: { svnsea2e: { wounds: state } },
  });
}

/** Attackers (an actor, or a ship's Crew) whose dialog is open: a second click would attack twice. */
const attacking = new Set();

async function once(key, attack) {
  if (attacking.has(key)) return;
  attacking.add(key);
  try {
    return await attack();
  } finally {
    attacking.delete(key);
  }
}

/** The owner of `actor` inflicts Wounds on the one token they target. */
export function inflictWounds(actor) {
  if (!actor?.isOwner) return;
  return once(actor, () => inflictOnce(actor));
}

async function inflictOnce(actor) {
  const target = pickTarget();
  if (!target?.system.wounds)
    return ui.notifications.warn('SVNSEA2E.WoundCard.PickTarget', { localize: true });

  let wounds = actor.system.damage ?? 0;
  let dramatic = 0;
  let apply = 'hull';
  let raisesLeft = null;
  if (actor.type !== ActorType.BRUTE) {
    const raises = raisesOf(actor);
    if (raises < 1) return ui.notifications.warn('SVNSEA2E.NotEnoughRaises', { localize: true });
    const choice = await askRaises(raises, target);
    if (!choice) return;
    // Read again: a Raise spent from the HUD while the dialog was open must stay spent
    const left = raisesOf(actor);
    if (left < 1) return ui.notifications.warn('SVNSEA2E.NotEnoughRaises', { localize: true });
    wounds = Math.min(Math.max(choice.raises || 1, 1), left);
    dramatic = choice.firearm ? 1 : 0;
    apply = choice.apply;
    raisesLeft = left - wounds;
  } else if (isShip(target)) {
    // A Brute squad has no dialog: ask only where it strikes the ship
    const choice = await askApply(target);
    if (choice === null) return;
    apply = choice;
  }
  // The card first: if it can't be posted, no Raises are spent
  const message = await postWoundsCard(actor, target, wounds, dramatic, isShip(target) ? { apply } : {});
  if (message && raisesLeft !== null) await updateInitiative(actor, raisesLeft);
  return message;
}

/**
 * A ship's Crew acts at the end of the Round (cap. 7): it rolls its Strength in dice and spends every Raise
 * on one target, as Hits with the cannons or as Wounds. A Damaged or sunk ship can't fire.
 */
export function crewAttack(ship, index) {
  return once(`${ship?.uuid}:${index}`, () => crewAttackOnce(ship, index));
}

async function crewAttackOnce(ship, index) {
  const crew = ship?.system.crews[index];
  if (!ship?.isOwner || !crew?.strength || ship.system.damaged || ship.system.sunk) return;
  const round = roundKey(game.combat);
  if (crewActed(ship, index, round)) return ui.notifications.warn('SVNSEA2E.WoundCard.CrewActed', { localize: true });
  const target = pickTarget();
  if (!target?.system.wounds) return ui.notifications.warn('SVNSEA2E.WoundCard.PickTarget', { localize: true });
  const order = await askCrewOrder(target);
  if (!order) return;

  const roll = await new Roll(`${crew.strength}d10`).evaluate();
  if (game.dice3d) await game.dice3d.showForRoll(roll, game.user, true);
  const dice = roll.dice[0].results.map((r) => r.result).sort((a, b) => b - a);
  const { raises } = findBestPartition(dice, 10);
  const extra = { dice, crew: crewName(crew, index), ...(isShip(target) && { apply: order.apply }) };
  const message = await postWoundsCard(ship, target, raises + order.bonus, 0, extra);
  if (message && round) await ship.setFlag('svnsea2e', `crewActed.${index}`, round);
  return message;
}

const applyOf = (form) => form.elements.apply?.value ?? 'hull';

function askRaises(raises, target) {
  const t = (key) => game.i18n.localize(`SVNSEA2E.WoundCard.${key}`);
  const firearmField = isShip(target)
    ? ''
    : `<div class="form-group"><label>${t('Firearm')}</label><input type="checkbox" name="firearm"></div>`;
  return foundry.applications.api.DialogV2.prompt({
    window: { title: t('Inflict') },
    content: `<div class="form-group"><label>${t('Raises')}</label>
      <input type="number" name="raises" min="1" max="${raises}" value="${raises}" autofocus></div>${firearmField}${applyField(target)}`,
    ok: {
      label: t('Inflict'),
      callback: (event, button) => ({
        raises: button.form.elements.raises.valueAsNumber,
        firearm: !!button.form.elements.firearm?.checked,
        apply: applyOf(button.form),
      }),
    },
  });
}

/** Where a Brute squad strikes a ship: the hull or one of her Crews. Null when closed. */
async function askApply(target) {
  const t = (key) => game.i18n.localize(`SVNSEA2E.WoundCard.${key}`);
  const result = await foundry.applications.api.DialogV2.prompt({
    window: { title: t('Inflict') },
    content: applyField(target),
    ok: { label: t('Inflict'), callback: (event, button) => applyOf(button.form) },
    rejectClose: false,
  });
  return result ?? null;
}

/**
 * The Crew's order: where it strikes a ship, and +1 Hit or Wound from an Adventure (Riempire il Mare di
 * Spettri, Trascinateli…) the first time each Round. Null when closed.
 */
async function askCrewOrder(target) {
  const t = (key) => game.i18n.localize(`SVNSEA2E.WoundCard.${key}`);
  const result = await foundry.applications.api.DialogV2.prompt({
    window: { title: t('CrewAct') },
    content: `${applyField(target)}<div class="form-group"><label>${t('AdventureBonus')}</label><input type="checkbox" name="bonus"></div>`,
    ok: {
      label: t('CrewAct'),
      callback: (event, button) => ({ bonus: button.form.elements.bonus.checked ? 1 : 0, apply: applyOf(button.form) }),
    },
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
    request({ messageId, prevent }).finally(() => (button.disabled = false));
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

/**
 * The ship update for the Wounds taken: Hits on the hull, or Strength lost by a valid Crew index. A Crew
 * renamed, added or deleted since the card was posted (`aimCrew`) is refused: the index may name another one.
 */
function shipUpdate(target, apply, wounds, aimCrew) {
  const crews = target.system.toObject?.().crews ?? target.system.crews;
  if (aimCrew && (crews.length !== aimCrew.count || crews[Number(apply)]?.name !== aimCrew.name))
    throw new Error('crew changed');
  const index = crewIndex(target, apply);
  if (index === null) return { update: shipHitsUpdate(target.system, wounds), crew: null };
  return { update: crewWoundsUpdate(crews, index, wounds), crew: index };
}

/**
 * Runs on the GM's client, one request at a time (gm-query): a second click on a taken card finds its result
 * and stops, and two cards on one target read her Wounds one after the other. Exported for tests.
 */
export async function resolveWounds({ messageId, prevent, userId }) {
  const requester = game.users.get(userId);
  const message = game.messages.get(messageId);
  const state = message && stateOf(message);
  if (!requester || !state || state.result) throw new Error('nothing to resolve');
  const target = await fromUuid(state.target);
  if (!target?.testUserPermission(requester, 'OWNER')) throw new Error('not allowed');
  const preventer = preventerOf(target, requester);
  const raises = preventer ? raisesOf(preventer) : 0;
  const result = takeWounds({ ...state, prevent: Number(prevent) || 0, raises });
  let update;
  if (isShip(target)) {
    // The attacker chose where on the card; the target's owner only takes it
    const shipChange = shipUpdate(target, String(state.apply ?? 'hull'), result.wounds, state.aimCrew);
    result.crew = shipChange.crew;
    update = shipChange.update;
  } else {
    update = isHero(target.type) && target.system.dwounds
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
  // Awaited: a failed save must reach the requester, not leave the prevention unpaid in silence
  if (result.spent) await updateInitiative(preventer, raises - result.spent);
}
