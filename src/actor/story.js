export const isActiveStory = (item) =>
  item.type === 'story' && !['complete', 'abandoned', 'future', 'none'].includes(item.system.status);

export function storyLimit(items) {
  const second = items.some((item) => item.type === 'advantage' && (
    item.id === 'fa40001a8bb4c2f3'
    || item._stats?.compendiumSource?.endsWith('.fa40001a8bb4c2f3')
    || item.flags?.core?.sourceId?.endsWith('.fa40001a8bb4c2f3')
    || ['in balia degli eventi', 'at the mercy of events'].includes(item.name.trim().toLowerCase())
  ));
  return second ? 2 : 1;
}

export function personalStories(items) {
  const active = items.filter(isActiveStory);
  const history = items.filter((item) => item.type === 'story' && item.system.status === 'complete')
    .sort((a, b) => (b.system.completedAt ?? '').localeCompare(a.system.completedAt ?? ''));
  return { active, history, limit: storyLimit(items) };
}
