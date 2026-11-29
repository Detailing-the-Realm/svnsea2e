import { buildCatalog } from './catalog';

const pack = (documentName, index) => ({
  documentName,
  getIndex: jest.fn().mockResolvedValue(index),
});

describe('buildCatalog', () => {
  beforeEach(() => {
    global.game = {
      items: [
        { uuid: 'Item.w1', name: 'Sailor', type: 'background', system: { skills: ['sailing'] } },
        { uuid: 'Item.w2', name: 'Sword', type: 'artifact', system: {} },
      ],
      packs: [
        pack('Item', [
          { uuid: 'C.p1', name: 'sailor', type: 'background', system: { skills: ['aim'] } },
          { uuid: 'C.p2', name: 'Linguist', type: 'advantage', system: { cost: { normal: 1 } } },
          { uuid: 'C.p3', name: 'Curious', type: 'hubris' },
          { uuid: 'C.p4', name: 'Brute Squad', type: 'scheme', system: {} },
        ]),
        pack('Actor', [{ uuid: 'C.a1', name: 'Bob', type: 'hero' }]),
      ],
    };
  });

  test('collects world items first, then pack indexes, deduped by type and name', async () => {
    const c = await buildCatalog();
    expect(c.background).toEqual([
      { uuid: 'Item.w1', name: 'Sailor', type: 'background', system: { skills: ['sailing'] } },
    ]);
    expect(c.advantage.map((a) => a.uuid)).toEqual(['C.p2']);
    expect(c.hubris).toEqual([{ uuid: 'C.p3', name: 'Curious', type: 'hubris', system: {} }]);
    expect(c.virtue).toEqual([]);
    expect(c.secretsociety).toEqual([]);
    expect(c).not.toHaveProperty('scheme');
  });

  test('asks the index only for the fields the rules read, and skips non-Item packs', async () => {
    await buildCatalog();
    expect(game.packs[0].getIndex).toHaveBeenCalledWith({
      fields: expect.arrayContaining(['system.skills', 'system.advantages', 'system.nation', 'system.cost', 'flags.svnsea2e.arcana']),
    });
    expect(game.packs[1].getIndex).not.toHaveBeenCalled();
  });

  test('retains the arcana association when an unflagged world item wins by name', async () => {
    game.items.push({ uuid: 'Item.world', name: 'Curious', type: 'hubris' });
    game.packs[0].getIndex.mockResolvedValue([
      { uuid: 'C.pack', name: 'Curious', type: 'hubris', flags: { svnsea2e: { arcana: 'major-00-the-fool' } } },
    ]);
    const catalog = await buildCatalog();
    expect(catalog.hubris).toEqual([expect.objectContaining({
      uuid: 'Item.world', flags: { svnsea2e: { arcana: 'major-00-the-fool' } },
    })]);
  });

  test('a broken pack does not break the catalog', async () => {
    game.packs[0].getIndex.mockRejectedValue(new Error('locked'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const c = await buildCatalog();
    expect(c.background).toHaveLength(1);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  test('entries are sorted by name', async () => {
    game.items.push({ uuid: 'Item.w3', name: 'Archaeologist', type: 'background', system: {} });
    const c = await buildCatalog();
    expect(c.background.map((b) => b.name)).toEqual(['Archaeologist', 'Sailor']);
  });
});
