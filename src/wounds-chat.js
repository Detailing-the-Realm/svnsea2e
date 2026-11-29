// Inflicting Wounds (cap. 4) as an interactive chat card. The attacker spends Raises (a Brute squad deals
// its Strength left) on one targeted token; the target's owner prevents some with Raises and takes the rest.
// The card and the target belong to other users, so taking the Wounds runs on the active GM's client,
// which checks the requester owns the target, like the Sorte cards.
import { updateInitiative } from './combat.js';
import { ActorType } from './enums.js';
import { takeWounds, woundsUpdate } from './actor/rules.js';

const TEMPLATE = 'systems/svnsea2e/templates/chats/wounds-card.hbs';
const QUERY = 'svnsea2e.wounds';
const stateOf = (message) => message.getFlag('svnsea2e', 'wounds');
// Raises live on the base actor (updateInitiative writes there); an unlinked token's copy goes stale.
const raisesOf = (actor) => (game.actors.get(actor.id) ?? actor).system.initiative ?? 0;

function renderWoundsCard(state) {
  const target = fromUuidSync(state.target);
  return foundry.applications.handlebars.renderTemplate(TEMPLATE, {
    ...state,
    targetName: target?.name ?? '?',
    canPrevent: target?.type !== ActorType.BRUTE && state.wounds > 0,
  });
}

/** The owner of `actor` inflicts Wounds on the one token they target. */
export async function inflictWounds(actor) {
  if (!actor?.isOwner) return;
  const target = game.user.targets.size === 1 ? game.user.targets.first().actor : null;
  if (!target?.system.wounds)
    return ui.notifications.warn('SVNSEA2E.WoundCard.PickTarget', { localize: true });

  let wounds = actor.system.damage ?? 0;
  let dramatic = 0;
  if (actor.type !== ActorType.BRUTE) {
    const raises = raisesOf(actor);
    if (raises < 1) return ui.notifications.warn('SVNSEA2E.NotEnoughRaises', { localize: true });
    const choice = await askRaises(raises);
    if (!choice) return;
    wounds = Math.min(Math.max(choice.raises || 1, 1), raises);
    dramatic = choice.firearm ? 1 : 0;
    updateInitiative(actor.id, raises - wounds);
  }
  const state = { target: target.uuid, wounds, dramatic, result: null };
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: await renderWoundsCard(state),
    flags: { svnsea2e: { wounds: state } },
  });
}

function askRaises(raises) {
  const t = (key) => game.i18n.localize(`SVNSEA2E.WoundCard.${key}`);
  return foundry.applications.api.DialogV2.prompt({
    window: { title: t('Inflict') },
    content: `<div class="form-group"><label>${t('Raises')}</label>
      <input type="number" name="raises" min="1" max="${raises}" value="${raises}" autofocus></div>
      <div class="form-group"><label>${t('Firearm')}</label><input type="checkbox" name="firearm"></div>`,
    ok: {
      label: t('Inflict'),
      callback: (event, button) => ({
        raises: button.form.elements.raises.valueAsNumber,
        firearm: button.form.elements.firearm.checked,
      }),
    },
  });
}

/** Only the target's owners see the controls, and only until the Wounds are taken. */
export function hideWoundsControls(message, html) {
  const state = stateOf(message);
  if (state && (state.result || !fromUuidSync(state.target)?.isOwner))
    html.querySelector('.wounds-take')?.remove();
}

export function woundsChatHandler() {
  document.addEventListener('click', (event) => {
    const inflict = event.target.closest('[data-wounds-action="inflict"]');
    if (inflict) return inflictWounds(game.actors.get(inflict.dataset.actor));
    const button = event.target.closest('[data-wounds-action="take"]');
    if (!button) return;
    event.preventDefault();
    button.disabled = true;
    const messageId = button.closest('[data-message-id]')?.dataset.messageId;
    const prevent = button.closest('.wounds-take')?.querySelector('[name=prevent]')?.valueAsNumber || 0;
    request({ messageId, prevent }).finally(() => (button.disabled = false));
  });
}

/** Call once: the GM's client answers the players' requests. */
export function registerWoundsQuery() {
  // Foundry passes the real sender: never trust a userId inside the query data.
  CONFIG.queries[QUERY] = (data, { user }) => resolveWounds({ ...data, userId: user.id });
}

async function request(data) {
  const payload = { ...data, userId: game.user.id };
  try {
    if (game.user.isGM) return await resolveWounds(payload);
    return await game.users.activeGM.query(QUERY, payload, { timeout: 15000 });
  } catch (err) {
    console.error('SVNSEA2E | Taking Wounds failed', err);
    ui.notifications.warn('SVNSEA2E.WoundCard.Failed', { localize: true });
  }
}

/** Message ids being resolved right now: a second click (or player) can't apply the Wounds twice. */
const resolving = new Set();

/** Runs on the GM's client. Exported for tests. */
export async function resolveWounds({ messageId, prevent, userId }) {
  const requester = game.users.get(userId);
  const message = game.messages.get(messageId);
  const state = message && stateOf(message);
  if (!requester || !state || state.result || resolving.has(messageId)) throw new Error('nothing to resolve');
  // Lock before the first await: a second request arriving during it must see the lock.
  resolving.add(messageId);
  try {
    const target = await fromUuid(state.target);
    if (!target?.testUserPermission(requester, 'OWNER')) throw new Error('not allowed');
    const raises = target.type === ActorType.BRUTE ? 0 : raisesOf(target);
    const result = takeWounds({ ...state, prevent: Number(prevent) || 0, raises });
    if (result.spent) updateInitiative(target.id, raises - result.spent);
    await target.update(woundsUpdate(target.system, result.wounds, result.dramatic));
    const next = { ...state, result };
    return message.update({ content: await renderWoundsCard(next), 'flags.svnsea2e.wounds': next });
  } finally {
    resolving.delete(messageId);
  }
}
