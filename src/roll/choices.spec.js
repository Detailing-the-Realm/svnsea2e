import {
  chooseBlindReroll,
  chooseGroups,
  chooseReroll,
  parseGroups,
} from './choices';

describe('parseGroups', () => {
  it('accepts a player-selected partition and identifies unused dice', () => {
    expect(parseGroups('9 + 1, 8 + 2', [9, 8, 2, 1, 3], 10)).toEqual({
      raises: 2,
      groups: [
        [9, 1],
        [8, 2],
      ],
      leftovers: [3],
    });
  });

  it('counts double raises and the special single-die advantage', () => {
    expect(parseGroups('10 + 5, 2', [10, 5, 2], 10, 15, 2, true).raises).toBe(
      3,
    );
  });

  it('rejects reused dice, invalid groups and malformed input', () => {
    expect(parseGroups('5 + 5, 5 + 5', [5, 5], 10)).toBeNull();
    expect(parseGroups('5 + 2', [5, 2], 10)).toBeNull();
    expect(parseGroups('10 +', [10], 10)).toBeNull();
  });
});

describe('roll choice dialogs', () => {
  let actions;
  let contents;

  beforeEach(() => {
    actions = [];
    contents = [];
    global.game = { i18n: { localize: (key) => key, format: (key) => key } };
    global.ui = { notifications: { error: jest.fn() } };
    global.foundry = {
      applications: {
        api: {
          DialogV2: {
            async wait(config) {
              const field = { value: '' };
              const element = { querySelector: () => field };
              contents.push(config.content);
              config.render?.({}, { element });
              const action = actions.shift();
              if (action.value !== undefined) field.value = action.value;
              if (!action.button) return null;
              const button = config.buttons.find((b) => b.action === action.button);
              return button.callback({}, { form: element }) ?? button.action;
            },
          },
        },
      },
    };
  });

  it('allows the player to keep all dice or reroll a selected die', async () => {
    actions.push({ button: 'keep' }, { button: 'reroll', value: '1' });
    await expect(chooseReroll([2, 8])).resolves.toBe(-1);
    await expect(chooseReroll([2, 8])).resolves.toBe(1);
  });

  it('asks for a blind reroll before displaying dice and permits cancellation', async () => {
    actions.push({ button: 'reroll' }, { button: 'keep' }, {});
    await expect(chooseBlindReroll()).resolves.toBe(true);
    await expect(chooseBlindReroll()).resolves.toBe(false);
    await expect(chooseBlindReroll()).resolves.toBeNull();
    expect(contents[0]).toContain('SVNSEA2E.BlindRerollInstructions');
  });

  it('reopens invalid groups and accepts a valid player choice', async () => {
    actions.push(
      { button: 'confirm', value: '9 + 9' },
      { button: 'confirm', value: '9 + 1' },
    );
    const suggested = { groups: [[9, 1]], raises: 1, leftovers: [2] };
    await expect(chooseGroups([9, 1, 2], suggested, 10)).resolves.toEqual(
      suggested,
    );
    expect(ui.notifications.error).toHaveBeenCalledTimes(1);
    expect(contents[1]).not.toContain('9 + 9');
  });

  it('allows cancelling the group dialog', async () => {
    actions.push({});
    await expect(
      chooseGroups([10], { groups: [[10]] }, 10),
    ).resolves.toBeNull();
  });
});
