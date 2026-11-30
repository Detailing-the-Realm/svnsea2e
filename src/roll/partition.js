/**
 * Find a partition with the greatest number of raises.
 * Dice in a group are consumed only once.
 * shortcut: the search tries every group of dice, so a pool of ~28 dice takes 0.3 s and 32 dice 0.7 s; rewrite it if pools that big become common.
 */
export function findBestPartition(dice, singleThreshold, doubleThreshold) {
  const values = [...new Set(dice)].sort((a, b) => b - a);
  const counts = values.map(
    (value) => dice.filter((die) => die === value).length,
  );
  const cache = new Map();

  function solve(remaining) {
    const key = remaining.join(',');
    if (cache.has(key)) return cache.get(key);

    const first = remaining.findIndex((count) => count > 0);
    if (first === -1) return { raises: 0, groups: [], leftovers: [], waste: 0 };

    const withoutFirst = [...remaining];
    withoutFirst[first]--;
    const skipped = solve(withoutFirst);
    let best = {
      raises: skipped.raises,
      groups: skipped.groups,
      leftovers: [values[first], ...skipped.leftovers],
      waste: skipped.waste,
    };

    const group = [values[first]];
    const available = [...withoutFirst];

    function consider(index, total) {
      if (total >= singleThreshold) {
        const raises = doubleThreshold && total >= doubleThreshold ? 2 : 1;
        const target = raises === 2 ? doubleThreshold : singleThreshold;
        if (group.length === 1 || total - group[group.length - 1] < target) {
          const rest = solve(available);
          const candidate = {
            raises: rest.raises + raises,
            groups: [[...group], ...rest.groups],
            leftovers: rest.leftovers,
            waste: rest.waste + total - target,
          };
          if (
            candidate.raises > best.raises ||
            (candidate.raises === best.raises &&
              (candidate.waste < best.waste ||
                (candidate.waste === best.waste &&
                  candidate.leftovers.length > best.leftovers.length)))
          ) {
            best = candidate;
          }
        }
        if (!doubleThreshold || total >= doubleThreshold) return;
      }

      for (let i = index; i < values.length; i++) {
        if (!available[i]) continue;
        available[i]--;
        group.push(values[i]);
        consider(i, total + values[i]);
        group.pop();
        available[i]++;
      }
    }

    consider(first, values[first]);
    cache.set(key, best);
    return best;
  }

  const { raises, groups, leftovers } = solve(counts);
  return { raises, groups, leftovers };
}
