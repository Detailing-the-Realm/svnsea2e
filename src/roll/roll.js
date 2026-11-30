import { ActorType } from '../enums';
import { computePool } from '../actor/rules.js';
import { setRaisesFromRoll } from '../combat.js';
import { findBestPartition } from './partition.js';
import { chooseBlindReroll, chooseGroups, chooseReroll } from './choices.js';

function partitionRolls(
  rolls,
  skillDice,
  joieDeVivre,
  singleThreshold,
  doubleThreshold,
) {
  const special = joieDeVivre ? rolls.filter((die) => die <= skillDice) : [];
  const remaining = joieDeVivre
    ? rolls.filter((die) => die > skillDice)
    : rolls;
  const result = findBestPartition(remaining, singleThreshold, doubleThreshold);
  return {
    raises: result.raises + special.length,
    groups: [...special.map((die) => [die]), ...result.groups],
    leftovers: result.leftovers,
  };
}

const _hasHeroPoints = function (form, actor) {
  const heroDices = parseInt(form.useForMe?.value || 0);
  const heroPts = actor.system.heropts || 0;
  if (heroDices > heroPts) {
    ui.notifications.error(game.i18n.localize('SVNSEA2E.NotEnoughHero'));
    return false;
  }

  return true;
};

/**
 * Handle clickable rolls.
 * @param rolldata roll data from actor
 * @param rolldata.threshold the threshold to have a raise
 * @param rolldata.skilldice the skill value
 * @param rolldata.explode indicate if 10 explode or not
 * @param rolldata.reroll indicate if dice explose
 *
 * @param actor the actor use for roll
 * @param data the actor data
 *
 * @param form data of roll dialog
 * @param form.trait value of attribute
 * @param form.flairDice indicate if flairDice must be add
 * @param form.interpretationDice indicate if interpretationDice must be add
 * @param form.useForMe
 * @param form.useForHelpMe
 * @param form.bonusDice
 * @param form.increaseThreshold
 * @param form.addOneToDice
 * @param form.joieDeVivreAdvantage
 *
 * @param template url of roll chat template
 * @param title
 * @private
 */
export async function roll({
  rolldata = {},
  actor = {},
  data = {},
  form = {},
  template,
  title,
}) {
  //We don't use Hero points with a Villain or a monster
  const spendsHeroPoints =
    actor.type !== ActorType.VILLAIN && actor.type !== ActorType.MONSTER;
  if (spendsHeroPoints && !_hasHeroPoints(form, actor)) {
    console.error('not enought hero point');
    return false;
  }

  const skillDice = parseInt(rolldata['skilldice']);
  const nd = computePool({
    skill: skillDice,
    trait: parseInt(form.trait.value),
    bonus: parseInt(form.bonusDice.value) || 0,
    flair: !!form.flairDice?.checked,
    interpretation: !!form.interpretationDice?.checked,
    heroDice: parseInt(form.useForMe?.value || 0),
    helpDice: parseInt(form.useForHelpMe?.value || 0),
    fear: parseInt(form.fear?.value || 0),
  });

  const incThreshold =
    form.increaseThreshold !== undefined ? form.increaseThreshold.checked : 0;
  const addOneToDice =
    form.addOneToDice !== undefined ? form.addOneToDice.checked : false;

  const messageMode = game.settings.get('core', 'messageMode');
  const hiddenFromRoller = messageMode === 'blind' && !game.user.isGM;
  let blindReroll = false;
  if (hiddenFromRoller && rolldata.reroll && nd > 0) {
    blindReroll = await chooseBlindReroll();
    if (blindReroll === null) {
      ui.notifications.warn(game.i18n.localize('SVNSEA2E.RollCancelled'));
      return false;
    }
  }

  if (spendsHeroPoints) {
    const heroDice = parseInt(form.useForMe?.value || 0);
    if (heroDice > 0) {
      await actor.update({ 'system.heropts': actor.system.heropts - heroDice });
    }
  }

  const r = new Roll(`${nd}d10${rolldata['explode'] ? 'x' : ''}`);
  await r.evaluate();
  const sortedRolls = getSortedRolls(r);
  const exploded = rolldata['explode'];

  if (game.dice3d) {
    await game.dice3d.showForRoll(r, game.user, false, null, hiddenFromRoller);
  }

  let rerolled = false;
  let reroll = '';
  let closedAfterRoll = false;
  if (rolldata.reroll && sortedRolls.length > 0) {
    const index = hiddenFromRoller
      ? blindReroll
        ? sortedRolls.indexOf(r.terms[0].results[0].result)
        : -1
      : await chooseReroll(
          sortedRolls.map((die) => die + (addOneToDice ? 1 : 0)),
        );
    if (index === null) {
      closedAfterRoll = true;
    }
    if (index !== -1 && index !== null) {
      const original = sortedRolls[index];
      const rerollRoll = new Roll(`1d10${exploded ? 'x' : ''}`);
      await rerollRoll.evaluate();
      if (game.dice3d) {
        await game.dice3d.showForRoll(
          rerollRoll,
          game.user,
          false,
          null,
          hiddenFromRoller,
        );
      }
      const rerollDice = getSortedRolls(rerollRoll);
      sortedRolls.splice(index, 1, ...rerollDice);
      sortedRolls.sort(rollComparator);
      reroll = game.i18n.localize('SVNSEA2E.Reroll', {
        roll1: original,
        roll2: rerollDice.join(', '),
      });
      rerolled = true;
    }
  }

  const threshold = rolldata.threshold + (incThreshold ? 5 : 0);
  const doubleThreshold = rolldata.threshold === 15 ? threshold : undefined;
  const singleThreshold = doubleThreshold ? threshold - 5 : threshold;
  const effectiveDice = sortedRolls.map((die) => die + (addOneToDice ? 1 : 0));
  const suggested = partitionRolls(
    effectiveDice,
    skillDice,
    form.joieDeVivreAdvantage?.checked,
    singleThreshold,
    doubleThreshold,
  );
  let result = suggested;
  if (!hiddenFromRoller && !closedAfterRoll) {
    const chosen = await chooseGroups(
      effectiveDice,
      suggested,
      singleThreshold,
      doubleThreshold,
      skillDice,
      form.joieDeVivreAdvantage?.checked,
    );
    if (chosen === null) closedAfterRoll = true;
    else result = chosen;
  }

  const raises = result.raises;
  // In combat the Approach roll is the initiative (cap. 4): its Raises go to the tracker
  setRaisesFromRoll(actor, raises);
  const combos = result.groups.map((group) =>
    group.sort(rollComparator).join(' + '),
  );
  let thresholdmsg = threshold.toString();

  if (incThreshold)
    thresholdmsg =
      threshold.toString() +
      ' ' +
      game.i18n.localize('SVNSEA2E.GMIncreasedThreshold');

  const unusedDice = result.leftovers.length;

  const templateData = {
    actor: actor,
    raisetxt:
      raises > 1
        ? game.i18n.localize('SVNSEA2E.Raises')
        : game.i18n.localize('SVNSEA2E.Raise'),
    unusedDiceTxt:
      unusedDice > 1
        ? game.i18n.localize('SVNSEA2E.UnusedDice')
        : game.i18n.localize('SVNSEA2E.UnusedDie'),
    data: data,
    exploded: exploded,
    explosions: game.i18n.localize('SVNSEA2E.RollsExploded'),
    hasAddOneToDice: addOneToDice,
    addOneToDiced: game.i18n.localize('SVNSEA2E.AddOneToDiced'),
    labels: data.labels,
    rolls: sortedRolls,
    raises: raises,
    rCombos: game.i18n.localize('SVNSEA2E.RaiseCombos'),
    combos: combos.map((c) => `${c}`),
    rerolled: rerolled,
    reroll: reroll,
    unusedDice,
    canBuyDice: unusedDice > 0 && actor.type === ActorType.PLAYER,
    // Duelists (anyone with a Duel Style) get Maneuver buttons
    maneuvers: actor.items?.some((i) => i.type === 'duelstyle') ? CONFIG.SVNSEA2E.maneuvers : null,
    dicesNumber: nd,
    threshold: game.i18n.localize('SVNSEA2E.RollThreshold', {
      threshold: thresholdmsg,
    }),
  };

  const html = await foundry.applications.handlebars.renderTemplate(
    template,
    templateData,
  );
  // Basic chat message
  const chatData = {
    user: game.user.id,
    style: CONST.CHAT_MESSAGE_STYLES.OTHER,
    content: html,
    image: actor.img,
    // getSpeaker also sets the scene, so an unlinked token's card points at the token, not the world actor
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: title,
  };
  ChatMessage.applyMode(chatData, messageMode);

  await ChatMessage.create(chatData);
  if (closedAfterRoll) {
    ui.notifications.info(game.i18n.localize('SVNSEA2E.RollPostedOnClose'));
  }

  return r;
}

function rollComparator(a, b) {
  return a - b;
}

function getSortedRolls(roll) {
  return roll.terms[0].results.map((dr) => dr.result).sort((a, b) => a - b);
}
