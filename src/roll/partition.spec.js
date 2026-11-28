import { findBestPartition } from './partition';

describe('findBestPartition', () => {
  it('finds raises that need more than three dice', () => {
    const result = findBestPartition([3, 3, 2, 2, 5, 5], 10);
    expect(result.raises).toBe(2);
    expect(result.groups).toHaveLength(2);
    expect(result.leftovers).toEqual([]);
  });

  it('chooses 15 for two raises when that is better', () => {
    const result = findBestPartition([9, 6, 7, 3], 10, 15);
    expect(result.raises).toBe(3);
    expect(result.groups).toHaveLength(2);
  });

  it('supports an increased threshold for both kinds of raises', () => {
    const result = findBestPartition([10, 10, 8, 7], 15, 20);
    expect(result.raises).toBe(3);
    expect(result.leftovers).toEqual([]);
  });

  it('leaves dice that cannot make a raise', () => {
    expect(findBestPartition([1, 2, 3], 10)).toEqual({
      raises: 0,
      groups: [],
      leftovers: [3, 2, 1],
    });
  });

  it('matches exhaustive search for small pools at all supported thresholds', () => {
    function exhaustive(
      dice,
      single,
      double,
      mask = (1 << dice.length) - 1,
      cache = new Map(),
    ) {
      if (!mask) return 0;
      if (cache.has(mask)) return cache.get(mask);
      let best = 0;
      for (let group = mask; group; group = (group - 1) & mask) {
        const sum = dice.reduce(
          (total, die, index) => total + (group & (1 << index) ? die : 0),
          0,
        );
        const value = double && sum >= double ? 2 : sum >= single ? 1 : 0;
        if (value)
          best = Math.max(
            best,
            value + exhaustive(dice, single, double, mask ^ group, cache),
          );
      }
      cache.set(mask, best);
      return best;
    }

    for (let seed = 0; seed < 30; seed++) {
      const dice = Array.from(
        { length: 7 },
        (_, index) => ((seed * 7 + index * 13 + index * seed) % 10) + 1,
      );
      for (const [single, double] of [[10], [10, 15], [15], [15, 20]]) {
        expect(findBestPartition(dice, single, double).raises).toBe(
          exhaustive(dice, single, double),
        );
      }
    }
  });
});
