import fs from 'fs';
import path from 'path';
import { GRIDLESS, LEVEL_ID, PRESETS, sceneData, attributionText } from './maps/scene-data.js';

const read = (p) => JSON.parse(fs.readFileSync(path.join(__dirname, p), 'utf8'));
const manifest = read('../public/system.json');
const atlas = read('packs/theah-atlas/atlante-di-theah.json');
const theah = read('packs/theah-scenes/theah.json');

describe('Théah atlas', () => {
  test('every pin opens an existing atlas page', () => {
    const pages = new Set(atlas.pages.map((p) => p._id));
    expect(theah.notes.length).toBeGreaterThan(0);
    const broken = theah.notes.filter((n) => n.entryId !== atlas._id || !pages.has(n.pageId)).map((n) => n.text);
    expect(broken).toEqual([]);
  });

  test('pins sit inside the map', () => {
    const outside = theah.notes.filter((n) => n.x < 0 || n.y < 0 || n.x > theah.width || n.y > theah.height);
    expect(outside.map((n) => n.text)).toEqual([]);
  });

  test('ships no map image: the GM imports it', () => {
    expect(theah.levels.every((l) => !l.background?.src)).toBe(true);
  });
});

describe('manifest', () => {
  test('new scenes are gridless by default', () => {
    expect(manifest.grid.type).toBe(GRIDLESS);
    expect(manifest).not.toHaveProperty('gridDistance');
  });

  test('mad-freecontent is optional', () => {
    expect(manifest.relationships.recommends.map((r) => r.id)).toContain('mad-freecontent');
    expect(JSON.stringify(manifest.relationships.requires ?? [])).not.toContain('mad-freecontent');
  });
});

describe('no Chaosium images in the package', () => {
  // Chaosium's Fan Material Policy excludes VTTs: the map and backgrounds are never redistributed.
  const walk = (d) =>
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
  test.each(['../public', '.'])('%s', (dir) => {
    const images = walk(path.join(__dirname, dir)).filter((f) => /\.(png|jpe?g|webp|avif|pdf)$/i.test(f));
    expect(images.filter((f) => /chaosium|th[eé]ah|7th.?sea.?background|nighttime|sunset/i.test(path.basename(f)))).toEqual([]);
  });
});

describe('sceneData', () => {
  const base = { name: ' Porto ', src: 'maps/port.webp', width: 3000, height: 2000 };

  test('is gridless, vision-free, with the image on the v14 level', () => {
    const d = sceneData(base);
    expect(d).toMatchObject({ name: 'Porto', grid: { type: GRIDLESS }, tokenVision: false, initialLevel: LEVEL_ID });
    expect(d.levels).toEqual([{ _id: LEVEL_ID, name: 'Porto', background: { src: 'maps/port.webp' } }]);
    expect(d.drawings).toEqual([]);
  });

  test('records attribution in flags and as a credit next to the image', () => {
    const d = sceneData({ ...base, attribution: 'Map by 2-Minute Tabletop', license: 'cc-by-nc', licenseLabel: 'CC BY-NC 4.0', sourceUrl: 'https://example.org' });
    expect(d.flags.svnsea2e).toEqual({ preset: 'world', attribution: 'Map by 2-Minute Tabletop (CC BY-NC 4.0)', license: 'cc-by-nc', sourceUrl: 'https://example.org' });
    expect(d.drawings).toHaveLength(1);
    expect(d.drawings[0]).toMatchObject({ text: 'Map by 2-Minute Tabletop (CC BY-NC 4.0)', locked: true });
    expect(d.drawings[0].y).toBeLessThan(2000);
  });

  test('presets set darkness; dark ones turn global light off', () => {
    expect(sceneData({ ...base, preset: 'alleys' }).environment).toEqual({ darknessLevel: PRESETS.alleys.darkness, globalLight: { enabled: false } });
    expect(sceneData({ ...base, preset: 'nope' }).environment.darknessLevel).toBe(0);
  });

  test('rejects a missing name or size', () => {
    expect(() => sceneData({ ...base, name: ' ' })).toThrow();
    expect(() => sceneData({ ...base, width: 0 })).toThrow();
  });

  test('attributionText', () => {
    expect(attributionText({ attribution: '  ' , licenseLabel: 'X' })).toBe('');
    expect(attributionText({ attribution: 'A' })).toBe('A');
  });
});
