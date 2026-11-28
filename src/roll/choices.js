function dialogChoice(config) {
  return new Promise((resolve) => {
    let completed = false;
    const finish = (value) => {
      if (!completed) {
        completed = true;
        resolve(value);
      }
    };
    const buttons = Object.fromEntries(
      Object.entries(config.buttons).map(([key, button]) => [
        key,
        { ...button, callback: (html) => finish(button.callback(html)) },
      ]),
    );
    new Dialog(
      { ...config, buttons, close: () => finish(null) },
      { classes: ['svnsea2e', 'dialog'] },
    ).render(true);
  });
}

export async function chooseReroll(dice) {
  const options = dice
    .map((die, index) => `<option value="${index}">${die}</option>`)
    .join('');
  return dialogChoice({
    title: game.i18n.localize('SVNSEA2E.ChooseReroll'),
    content: `<form><div class="form-group"><label for="reroll-die">${game.i18n.localize(
      'SVNSEA2E.ChooseReroll',
    )}</label><select id="reroll-die" name="die">${options}</select></div><p>${game.i18n.localize(
      'SVNSEA2E.ClosingPostsRoll',
    )}</p></form>`,
    buttons: {
      reroll: {
        label: game.i18n.localize('SVNSEA2E.Roll'),
        callback: (html) => Number(html[0].querySelector('select').value),
      },
      keep: {
        label: game.i18n.localize('SVNSEA2E.KeepDice'),
        callback: () => -1,
      },
    },
    default: 'keep',
  });
}

export async function chooseBlindReroll() {
  return dialogChoice({
    title: game.i18n.localize('SVNSEA2E.ChooseReroll'),
    content: `<p>${game.i18n.localize('SVNSEA2E.BlindRerollInstructions')}</p>`,
    buttons: {
      reroll: {
        label: game.i18n.localize('SVNSEA2E.RerollOneDie'),
        callback: () => true,
      },
      keep: {
        label: game.i18n.localize('SVNSEA2E.KeepDice'),
        callback: () => false,
      },
    },
    default: 'keep',
  });
}

export function parseGroups(
  text,
  dice,
  singleThreshold,
  doubleThreshold,
  skillDice,
  joieDeVivre,
) {
  const unused = [...dice];
  const groups = [];
  let raises = 0;
  if (text.trim()) {
    for (const part of text.split(',')) {
      const trimmed = part.trim();
      if (!/^\d+(?:\s*\+\s*\d+)*$/.test(trimmed)) return null;
      const group = trimmed.split('+').map((die) => Number(die.trim()));
      for (const die of group) {
        const index = unused.indexOf(die);
        if (index === -1) return null;
        unused.splice(index, 1);
      }
      const sum = group.reduce((total, die) => total + die, 0);
      if (doubleThreshold && sum >= doubleThreshold) raises += 2;
      else if (
        sum >= singleThreshold ||
        (joieDeVivre && group.length === 1 && group[0] <= skillDice)
      )
        raises++;
      else return null;
      groups.push(group);
    }
  }
  return { raises, groups, leftovers: unused };
}

export async function chooseGroups(
  dice,
  suggested,
  singleThreshold,
  doubleThreshold,
  skillDice,
  joieDeVivre,
) {
  let text = suggested.groups.map((group) => group.join(' + ')).join(', ');
  while (true) {
    const choice = await dialogChoice({
      title: game.i18n.localize('SVNSEA2E.ChooseGroups'),
      content: `<form><p>${game.i18n.localize(
        'SVNSEA2E.GroupInstructions',
      )}</p><p>${game.i18n.localize(
        'SVNSEA2E.ClosingPostsRoll',
      )}</p><p>${dice.join(
        ', ',
      )}</p><div class="form-group"><label for="raise-groups">${game.i18n.localize(
        'SVNSEA2E.RaiseCombos',
      )}</label><input id="raise-groups" name="groups" type="text" /></div></form>`,
      render: (html) => {
        html[0].querySelector('input').value = text;
      },
      buttons: {
        confirm: {
          label: game.i18n.localize('SVNSEA2E.ConfirmGroups'),
          callback: (html) => html[0].querySelector('input').value,
        },
      },
      default: 'confirm',
    });
    if (choice === null) return null;
    text = choice;
    const result = parseGroups(
      text,
      dice,
      singleThreshold,
      doubleThreshold,
      skillDice,
      joieDeVivre,
    );
    if (result) return result;
    ui.notifications.error(game.i18n.localize('SVNSEA2E.InvalidGroups'));
  }
}
