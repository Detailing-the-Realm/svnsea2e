import { woundBox } from './helpers';

/** Box numbers that become Dramatic Wound stars, as the wound track template renders them. */
const stars = (total, steps) =>
  Array.from({ length: total }, (_, k) => k + 1).filter((i) => woundBox(i, total, steps).remain === 0);

describe('woundBox', () => {
  test.each([
    ['Hero', 20, 4, [5, 10, 15, 20]],
    ['Hero with Duro da Uccidere', 25, 5, [5, 10, 15, 20, 25]],
    ['Villain with Strength 6', 28, 4, [7, 14, 21, 28]],
    ['track without steps (brute)', 20, undefined, [5, 10, 15, 20]],
  ])('%s: a star every total/steps boxes', (_, total, steps, expected) => {
    expect(stars(total, steps)).toEqual(expected);
    expect(expected.map((i) => woundBox(i, total, steps).mod)).toEqual(expected.map((_, k) => k + 1));
  });
});
