import { cleanRichText, woundBox } from './helpers';

describe('cleanRichText without a browser DOM (escapes everything)', () => {
  it('turns markup into plain text, so no tag or handler survives', () => {
    const out = cleanRichText('<img src=x onerror="alert(1)"><script>alert(2)</script>');
    expect(out).not.toMatch(/<\w/);
    expect(out).toContain('&lt;script&gt;');
  });

  it('leaves plain text readable and handles empty input', () => {
    expect(cleanRichText('Isabella & "Bella"')).toBe('Isabella &amp; &quot;Bella&quot;');
    expect(cleanRichText(undefined)).toBe('');
  });
});

describe('cleanRichText in Foundry', () => {
  afterEach(() => delete global.foundry);

  it("uses the core allow-list cleaner, so a link like java&#9;script: can't get through", () => {
    const cleanHTML = jest.fn(() => '<a>x</a>');
    global.foundry = { utils: { cleanHTML } };
    expect(cleanRichText('<a href="java&#9;script:alert(1)">x</a>')).toBe('<a>x</a>');
    expect(cleanHTML).toHaveBeenCalledWith('<a href="java&#9;script:alert(1)">x</a>');
  });
});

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
