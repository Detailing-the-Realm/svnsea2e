import { planSync, splitSource, stripKeys } from './sync-plan.js';

describe('stripKeys', () => {
  test('drops the CLI _key at every level and keeps everything else', () => {
    const doc = {
      _id: 'a',
      _key: '!actors!a',
      items: [{ _id: 'i', _key: '!actors.items!a.i', effects: [{ _id: 'e', _key: '!actors.items.effects!a.i.e' }] }],
      system: { list: [1, 2], _keep: true },
    };
    expect(stripKeys(doc)).toEqual({ _id: 'a', items: [{ _id: 'i', effects: [{ _id: 'e' }] }], system: { list: [1, 2], _keep: true } });
  });
});

describe('splitSource', () => {
  test('separates folders from documents and creates parents before children', () => {
    const { folders, documents } = splitSource([
      { _id: 'grandchild', folder: 'child', _key: '!folders!grandchild' },
      { _id: 'doc', folder: 'child', _key: '!actors!doc' },
      { _id: 'child', folder: 'root', _key: '!folders!child' },
      { _id: 'root', folder: null, _key: '!folders!root' },
    ]);
    expect(folders.map((f) => f._id)).toEqual(['root', 'child', 'grandchild']);
    expect(documents).toEqual([{ _id: 'doc', folder: 'child' }]);
  });

  test('a folder loop does not hang', () => {
    const { folders } = splitSource([
      { _id: 'a', folder: 'b', _key: '!folders!a' },
      { _id: 'b', folder: 'a', _key: '!folders!b' },
    ]);
    expect(folders).toHaveLength(2);
  });
});

describe('planSync', () => {
  test('creates the missing ids and updates the existing ones, keeping the source ids', () => {
    expect(planSync(['a', 'b'], ['b', 'old'], false)).toEqual({ create: ['a'], update: ['b'], remove: [] });
  });

  test('a clean rebuild also removes what the source no longer has', () => {
    expect(planSync(['a', 'b'], ['b', 'old'], true)).toEqual({ create: ['a'], update: ['b'], remove: ['old'] });
  });

  test('an empty source removes nothing unless the rebuild is clean', () => {
    expect(planSync([], ['x'], false).remove).toEqual([]);
    expect(planSync([], ['x'], true).remove).toEqual(['x']);
  });
});
