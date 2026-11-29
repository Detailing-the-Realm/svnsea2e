jest.mock('../../apps/character-creator/catalog.js', () => ({ buildCatalog: jest.fn() }));
jest.mock('../../apps/character-creator/suggest-dialog.js', () => ({ suggestBuild: jest.fn() }));

describe('personal story actions', () => {
  let sheet;
  let story;
  let button;

  beforeAll(() => {
    global.foundry = { applications: {
      api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (base) => base, DialogV2: { confirm: jest.fn() } },
      sheets: { ActorSheetV2: class {} },
    } };
    global.game = { i18n: { localize: (key) => key } };
    global.ui = { notifications: { info: jest.fn(), warn: jest.fn() } };
  });

  beforeEach(() => {
    const Sheet = require('./playercharacter.js').ActorSheetSS2ePlayerCharacter;
    story = {
      id: 's1', type: 'story', name: 'Story',
      system: { status: 'inprogress', acts: 2, actsDone: 1, rewardType: 'sorcery' },
      update: jest.fn(async (changes) => {
        for (const [key, value] of Object.entries(changes)) story.system[key.replace('system.', '')] = value;
      }),
    };
    const items = [story];
    items.contents = items;
    items.get = (id) => items.find((item) => item.id === id);
    sheet = Object.create(Sheet.prototype);
    sheet.actor = {
      uuid: 'Actor.hero', isOwner: true, items, system: { traits: {}, skills: {}, nation: '' },
      createEmbeddedDocuments: jest.fn(),
    };
    button = { dataset: { tick: '2' }, closest: () => ({ dataset: { itemId: 's1' } }) };
    require('../../apps/character-creator/catalog.js').buildCatalog.mockResolvedValue({ advantage: [] });
    ui.notifications.info.mockClear();
    ui.notifications.warn.mockClear();
    foundry.applications.api.DialogV2.confirm.mockReset();
  });

  test('tracks Acts without completing until the explicit action, then records once', async () => {
    await sheet._onStoryComplete(null, button);
    expect(story.update).not.toHaveBeenCalled();
    await sheet._onStoryTick(null, button);
    expect(story.system).toMatchObject({ actsDone: 2, status: 'inprogress' });
    await sheet._onStoryComplete(null, button);
    expect(story.system.status).toBe('complete');
    expect(story.system.rewardRedeemed).toBe(true);
    expect(Date.parse(story.system.completedAt)).not.toBeNaN();
    expect(ui.notifications.info).toHaveBeenCalledTimes(1);
    await sheet._onStoryComplete(null, button);
    expect(story.update).toHaveBeenCalledTimes(2);
  });

  test('does not complete a story when its required acts are stale', async () => {
    story.system.acts = 1;
    story.system.actsDone = 1;
    await sheet._onStoryComplete(null, button);
    expect(story.update).not.toHaveBeenCalled();
    expect(ui.notifications.warn).toHaveBeenCalledWith('SVNSEA2E.PersonalStory.InvalidReward', { localize: true });
  });

  test('blocks creating or reactivating a story while the only slot is occupied', async () => {
    const future = { id: 's2', type: 'story', name: 'Future', system: { status: 'future' }, update: jest.fn() };
    sheet.actor.items.push(future);
    await sheet._onStoryCreate(null, button);
    expect(sheet.actor.createEmbeddedDocuments).not.toHaveBeenCalled();
    button.closest = () => ({ dataset: { itemId: 's2' } });
    await sheet._onStoryActivate(null, button);
    expect(future.update).not.toHaveBeenCalled();
    expect(ui.notifications.warn).toHaveBeenCalledTimes(2);
    story.system.status = 'abandoned';
    await sheet._onStoryActivate(null, button);
    expect(future.update).toHaveBeenCalledWith({ 'system.status': 'inprogress' });
  });

  test('blocks dropping an active story at capacity but allows sorting and inactive stories', async () => {
    const base = require('./base.js').default.prototype;
    const drop = jest.spyOn(base, '_onDropItem').mockResolvedValue('allowed');
    try {
      const active = { type: 'story', name: 'Another', system: { status: 'current' } };
      expect(await sheet._onDropItem({}, active)).toBeNull();
      expect(drop).not.toHaveBeenCalled();
      expect(ui.notifications.warn).toHaveBeenCalledWith('SVNSEA2E.PersonalStory.Limit', { localize: true });
      expect(await sheet._onDropItem({}, { ...active, parent: { uuid: 'Actor.hero' } })).toBe('allowed');
      expect(await sheet._onDropItem({}, { ...active, system: { status: 'future' } })).toBe('allowed');
      story.system.status = 'complete';
      expect(await sheet._onDropItem({}, active)).toBe('allowed');
    } finally {
      drop.mockRestore();
    }
  });

  test('reopens history only after confirmation and when a slot is free', async () => {
    story.system = { ...story.system, status: 'complete', completedAt: '2026-01-01', rewardRedeemed: true };
    foundry.applications.api.DialogV2.confirm.mockResolvedValueOnce(false).mockResolvedValue(true);
    await sheet._onStoryActivate(null, button);
    expect(story.update).not.toHaveBeenCalled();
    sheet.actor.items.push({ type: 'story', name: 'Active', system: { status: 'inprogress' } });
    await sheet._onStoryActivate(null, button);
    expect(story.update).not.toHaveBeenCalled();
    sheet.actor.items.pop();
    await sheet._onStoryActivate(null, button);
    expect(story.system).toMatchObject({ status: 'inprogress', completedAt: '', rewardRedeemed: false, actsDone: 1 });
  });

  test('resolves a saved compendium reward even when the catalog contains a world duplicate', async () => {
    story.system = { status: 'inprogress', acts: 2, actsDone: 2, rewardType: 'advantage', rewardTarget: 'Compendium.adv' };
    const advantage = { uuid: 'Compendium.adv', type: 'advantage', name: 'Courage', system: { cost: { normal: 2 } } };
    require('../../apps/character-creator/catalog.js').buildCatalog.mockResolvedValue({
      advantage: [{ ...advantage, uuid: 'Item.world' }],
    });
    global.fromUuid = jest.fn().mockResolvedValue(advantage);
    await sheet._onStoryComplete(null, button);
    expect(fromUuid).toHaveBeenCalledWith('Compendium.adv');
    expect(story.system).toMatchObject({ status: 'complete', rewardRedeemed: true });
  });

  test('requires confirmation before deleting a logbook entry', async () => {
    story.system.status = 'complete';
    story.delete = jest.fn();
    foundry.applications.api.DialogV2.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await sheet._onStoryDelete(null, button);
    expect(story.delete).not.toHaveBeenCalled();
    await sheet._onStoryDelete(null, button);
    expect(story.delete).toHaveBeenCalledTimes(1);
  });
});
