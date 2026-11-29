import { personalStories, storyLimit } from './story.js';
import { storyReward } from '../apps/character-creator/rules.js';

const story = (status, completedAt = '') => ({ type: 'story', system: { status, completedAt } });
const catalog = { advantage: [
  { uuid: 'a', name: 'Advantage', system: { cost: { normal: 4, reducecost: 2, reducedFor: ['eisen'] } } },
  { uuid: 'b', name: 'Innate', system: { innate: true, cost: { normal: 1 } } },
  { uuid: 'c', name: 'Stregoneria', system: { innate: true, cost: { normal: 2 } } },
] };

test('calculates story lengths and rejects invalid or already-owned rewards', () => {
  const traits = { brawn: 2, finesse: 5 };
  const skills = { brawl: 3 };
  const reward = (rewardType, rewardTarget = '', acts = 1, nation = '', owned = []) =>
    storyReward({ rewardType, rewardTarget, acts }, traits, skills, catalog, nation, owned);
  expect(reward('trait', 'brawn')).toEqual({ acts: 3 });
  expect(reward('skill', 'brawl')).toEqual({ acts: 4 });
  expect(reward('trait', 'finesse')).toBeNull();
  expect(reward('advantage', 'a')).toEqual({ acts: 4 });
  expect(reward('advantage', 'a', 1, 'eisen')).toEqual({ acts: 2 });
  expect(reward('advantage', 'a', 1, '', ['ADVANTAGE'])).toBeNull();
  expect(reward('advantage', 'b')).toBeNull();
  expect(reward('advantage', 'c')).toBeNull();
  expect(reward('sorcery')).toEqual({ acts: 2 });
  expect(reward('other', '', 5)).toEqual({ acts: 5 });
  expect(reward('other', '', 6)).toBeNull();
});

test('counts existing active stories without discarding history or excess legacy stories', () => {
  const items = [story('current'), story('inprogress'), story('future'), story('abandoned'),
    story('complete', '2025-01-01'), story('complete', '2026-01-01')];
  const result = personalStories(items);
  expect(result.active).toHaveLength(2);
  expect(result.limit).toBe(1);
  expect(result.history.map((s) => s.system.completedAt)).toEqual(['2026-01-01', '2025-01-01']);
  expect(storyLimit([...items, { type: 'advantage', name: 'In Balia degli Eventi' }])).toBe(2);
  expect(storyLimit([...items, {
    type: 'advantage', name: 'Renamed', flags: { core: { sourceId: 'Compendium.test.fa40001a8bb4c2f3' } },
  }])).toBe(2);
});
