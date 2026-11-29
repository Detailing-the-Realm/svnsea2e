import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const LANGS = ['en', 'it', 'de', 'fr', 'es', 'pt-BR'];
const load = (lang) =>
  JSON.parse(readFileSync(join(__dirname, '../../../public/lang', `${lang}.json`), 'utf8'));
const creatorKeys = (data) =>
  Object.keys(data).filter((k) => k.startsWith('SVNSEA2E.Creator.')).sort();

describe('character creator i18n', () => {
  const en = creatorKeys(load('en'));

  test.each(LANGS)('%s has every creator key', (lang) => {
    expect(creatorKeys(load(lang))).toEqual(en);
  });

  test('every key used by the code and templates exists in en.json', () => {
    const files = [
      'src/apps/character-creator/rules.js',
      'src/apps/character-creator/creator-app.js',
      ...['header', 'footer', 'summary'].map((p) => `public/templates/apps/creator/${p}.hbs`),
      ...['concept', 'traits', 'nation', 'backgrounds', 'skills', 'advantages', 'arcana', 'story', 'final'].map(
        (s) => `public/templates/apps/creator/steps/${s}.hbs`,
      ),
    ];
    const root = join(__dirname, '../../..');
    const used = files.flatMap((f) =>
      [...readFileSync(join(root, f), 'utf8').matchAll(/SVNSEA2E\.Creator\.[A-Za-z]+(?:\.[A-Za-z0-9]+)?/g)].map((m) => m[0]),
    );
    // Keys built at runtime: Step.<id> and Question.q<n>.
    const dynamic = /^SVNSEA2E\.Creator\.(Step|Question)$/;
    const missing = [...new Set(used)].filter((k) => !dynamic.test(k) && !en.includes(k));
    expect(missing).toEqual([]);
  });
});
