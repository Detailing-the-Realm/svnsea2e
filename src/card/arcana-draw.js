// Random Arcana (core rulebook, cap. 3): one Major Arcano gives the hero its Virtue and its Hubris.
// The shared Sorte deck is not touched, so no GM needs to be online.
import { arcanaPairs, pickArcana } from './sorte-deck-logic.js';
import { renderSorteDraw } from './sorte-chat.js';

const FIELDS = ['flags.svnsea2e.arcana'];

/** Virtues and Hubris flagged with their Arcano: world items first, then every Item compendium. */
async function arcanaEntries() {
  const entries = [...game.items];
  for (const pack of game.packs.filter((p) => p.documentName === 'Item')) {
    try {
      entries.push(...(await pack.getIndex({ fields: FIELDS })));
    } catch (err) {
      console.warn(`svnsea2e | arcana draw skipped pack ${pack.collection}`, err);
    }
  }
  return entries;
}

/** Item data to embed, from a world item or a compendium index entry. */
async function itemData(entry) {
  const doc = await fromUuid(entry.uuid);
  if (!doc) throw new Error(game.i18n.localize('SVNSEA2E.ItemDoesntExist', { name: entry.name }));
  const data = doc.pack ? game.items.fromCompendium(doc) : doc.toObject();
  delete data._id;
  return data;
}

/** Draws an Arcano for `actor`, replaces its Virtue and Hubris (after a confirm) and shows the card in chat. */
export async function drawArcana(actor) {
  const picked = pickArcana(arcanaPairs(await arcanaEntries()));
  if (!picked) return ui.notifications.warn('SVNSEA2E.NoArcana', { localize: true });

  const old = actor.items.filter((i) => i.type === 'virtue' || i.type === 'hubris');
  if (old.length) {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: 'SVNSEA2E.DrawArcana' },
      content: `<p>${game.i18n.localize('SVNSEA2E.DrawArcanaReplace')}</p>`,
    });
    if (!ok) return;
  }

  // Load both first: a missing document must not leave the hero without its old Arcana.
  // Create before delete: if the create fails, the hero keeps the old Arcana.
  const data = await Promise.all([itemData(picked.virtue), itemData(picked.hubris)]);
  await actor.createEmbeddedDocuments('Item', data);
  if (old.length) await actor.deleteEmbeddedDocuments('Item', old.map((i) => i.id));

  // Posted face down and then revealed, so animateSorteReveal plays the flip, glow and sound everywhere.
  const state = {
    sorteId: picked.sorteId,
    arcana: 'major',
    suit: null,
    reversed: false,
    revealed: false,
    discarded: false,
    arcanaDraw: { virtue: data[0].name, hubris: data[1].name },
  };
  const message = await ChatMessage.create({
    content: await renderSorteDraw(state),
    style: CONST.CHAT_MESSAGE_STYLES.OTHER,
    speaker: ChatMessage.getSpeaker({ actor }),
    flags: { svnsea2e: { sorteDraw: state } },
  });
  const revealed = { ...state, revealed: true };
  return message?.update({ content: await renderSorteDraw(revealed), 'flags.svnsea2e.sorteDraw': revealed });
}
