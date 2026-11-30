// Foundry's localize ignores a data argument, so "{name}" would reach the user unfilled: format fills it.
import fs from 'fs';
import path from 'path';

const files = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return files(full);
    return /\.m?js$/.test(e.name) && !e.name.includes('.spec.') ? [full] : [];
  });

test('no i18n.localize call passes placeholder data', () => {
  const offenders = files(__dirname).filter((f) =>
    /i18n\.localize\(\s*[^()]*?,\s*\{/.test(fs.readFileSync(f, 'utf8')),
  );
  expect(offenders).toEqual([]);
});
