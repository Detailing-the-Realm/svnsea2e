import { drawArcana } from './arcana-draw.js';

jest.mock('./sorte-chat.js', () => ({ renderSorteDraw: jest.fn(async () => '') }));

describe('drawing an Arcano replaces the Virtue and Hubris without losing them', () => {
  const virtue = { uuid: 'Item.v', name: 'Fede', type: 'virtue', flags: { svnsea2e: { arcana: 'major' } } };
  const hubris = { uuid: 'Item.h', name: 'Orgoglio', type: 'hubris', flags: { svnsea2e: { arcana: 'major' } } };
  let actor;
  let order;

  beforeEach(() => {
    order = [];
    actor = {
      items: [
        { id: 'old-v', type: 'virtue' },
        { id: 'old-h', type: 'hubris' },
      ],
      createEmbeddedDocuments: jest.fn(async (type, data) => {
        order.push('create');
        return data;
      }),
      deleteEmbeddedDocuments: jest.fn(async (type, ids) => {
        order.push(`delete ${ids.join(',')}`);
      }),
    };
    global.game = { items: [virtue, hubris], packs: [], i18n: { localize: (key) => key } };
    global.fromUuid = jest.fn(async (uuid) => ({
      pack: null,
      toObject: () => ({ _id: 'new', name: uuid, type: uuid === 'Item.v' ? 'virtue' : 'hubris' }),
    }));
    global.ui = { notifications: { warn: jest.fn() } };
    global.CONST = { CHAT_MESSAGE_STYLES: { OTHER: 0 } };
    global.ChatMessage = { create: jest.fn(async () => ({ update: jest.fn() })), getSpeaker: () => ({}) };
    global.foundry = { applications: { api: { DialogV2: { confirm: jest.fn(async () => true) } } } };
  });

  it('creates the new Virtue and Hubris before it deletes the old ones', async () => {
    await drawArcana(actor);
    expect(order).toEqual(['create', 'delete old-v,old-h']);
  });

  it('keeps the old Arcana when the new items cannot be created', async () => {
    actor.createEmbeddedDocuments.mockRejectedValueOnce(new Error('offline'));
    await expect(drawArcana(actor)).rejects.toThrow('offline');
    expect(actor.deleteEmbeddedDocuments).not.toHaveBeenCalled();
  });
});
