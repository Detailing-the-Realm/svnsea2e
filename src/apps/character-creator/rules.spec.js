import fs from 'fs';
import path from 'path';
import {
  newDraft,
  traitTotals,
  nationTraitsFor,
  backgroundAllowedFor,
  backgroundSkills,
  backgroundAdvantages,
  skillTotals,
  advantageCost,
  spent,
  validate,
  reconcile,
  buildPayload,
  STEPS,
} from './rules';

const adv = (uuid, name, normal = 1, extra = {}) => ({
  uuid,
  name,
  type: 'advantage',
  system: { cost: { normal, reducecost: extra.reducecost ?? null, reducedFor: extra.reducedFor ?? [] }, innate: !!extra.innate },
});
const bg = (uuid, name, skills, advantages, nation = 'none') => ({
  uuid,
  name,
  type: 'background',
  system: { skills, advantages, nation },
});

const catalog = {
  background: [
    bg('bg.sailor', 'Sailor', ['sailing', 'athletics'], ['Sea Legs']),
    bg('bg.pirate', 'Pirate', ['sailing', 'weaponry'], ['Sea Legs', 'Sorcery']),
    bg('bg.witch', 'Witch', ['empathy'], ['Sorcery'], 'vodacce'),
    bg('bg.bard', 'Bard', ['perform'], ['Ghost Advantage'], 'gisles'),
  ],
  advantage: [
    adv('adv.sealegs', 'Sea Legs', 2),
    adv('adv.direction', 'Direction Sense', 2),
    adv('adv.linguist', 'Linguist', 1),
    adv('adv.sorcery', 'Sorcery', 2),
    adv('adv.strong', 'Strength of Ten', 5, { reducecost: 3, reducedFor: ['ussura'] }),
    adv('adv.legend', 'Legendary Trait', 4, { innate: true }),
  ],
  virtue: [{ uuid: 'v.1', name: 'Friendly', type: 'virtue', system: {} }],
  hubris: [{ uuid: 'h.1', name: 'Curious', type: 'hubris', system: {} }],
  secretsociety: [{ uuid: 's.1', name: 'Explorers', type: 'secretsociety', system: {} }],
};

/** A draft that is valid on every step. */
const fullDraft = () => ({
  ...newDraft(),
  traitPoints: { brawn: 1, finesse: 1, resolve: 0, wits: 0, panache: 0 },
  nation: 'ussura',
  nationTrait: 'wits',
  backgrounds: ['bg.sailor', 'bg.pirate'],
  swaps: { 'sea legs': 'adv.direction' },
  skillPoints: { sailing: 1, athletics: 2, weaponry: 2, aim: 3, notice: 2 },
  advantages: ['adv.strong', 'adv.linguist'],
  virtue: 'v.1',
  hubris: 'h.1',
  story: { name: 'Revenge', endings: '', steps: '', reward: '' },
  languages: ['ussura', 'thean', 'vodacce'],
});

describe('traits', () => {
  test('nation comes before traits and validation follows the step order', () => {
    expect(STEPS.slice(0, 4)).toEqual(['concept', 'nation', 'traits', 'backgrounds']);
    const errors = validate(newDraft(), catalog);
    expect(errors[STEPS.indexOf('nation')]).toContain('SVNSEA2E.Creator.ErrNation');
    expect(errors[STEPS.indexOf('traits')]).toContain('SVNSEA2E.Creator.ErrTraitPoints');
  });

  test('start at 2, add points and the nation bonus on an allowed trait', () => {
    const d = { ...newDraft(), traitPoints: { brawn: 2 }, nation: 'eisen', nationTrait: 'brawn' };
    expect(traitTotals(d)).toEqual({ brawn: 5, finesse: 2, resolve: 2, wits: 2, panache: 2 });
  });

  test('ignores a nation bonus outside the nation pair', () => {
    const d = { ...newDraft(), nation: 'eisen', nationTrait: 'wits' };
    expect(traitTotals(d).wits).toBe(2);
  });

  test('nations without a table allow any trait', () => {
    expect(nationTraitsFor('eisen')).toEqual(['brawn', 'resolve']);
    expect(nationTraitsFor('aksum')).toHaveLength(5);
  });

  test('traits require exactly 2 points', () => {
    const d = { ...newDraft(), traitPoints: { brawn: 1 } };
    expect(validate(d, catalog)[STEPS.indexOf('traits')]).toContain('SVNSEA2E.Creator.ErrTraitPoints');
    d.traitPoints.wits = 1;
    expect(validate(d, catalog)[STEPS.indexOf('traits')]).toEqual([]);
    d.traitPoints.wits = 2;
    expect(validate(d, catalog)[STEPS.indexOf('traits')]).toContain('SVNSEA2E.Creator.ErrTraitPoints');
  });
});

describe('backgrounds', () => {
  test('Sarmatia offers eight national and 32 base backgrounds from the packs', () => {
    const dir = path.join(__dirname, '../../packs/backgrounds');
    const backgrounds = fs.readdirSync(dir)
      .filter((file) => file.endsWith('.json'))
      .map((file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')));
    const allowed = backgrounds.filter((b) => backgroundAllowedFor(b.system.nation, 'sarmatia'));
    expect(allowed).toHaveLength(40);
    expect(allowed.filter((b) => b.system.nation === 'sarmatia').map((b) => b.name).sort())
      .toEqual([
        'Macher', 'Mówca', 'Poseł (Inviato)', 'Rycerz Ludzi', 'Rycerz Senatu',
        'Tremtis (Esule)', 'Ussaro Alato', 'Žynys (Veggente)',
      ].sort());
    expect(allowed.filter((b) => !b.system.nation || b.system.nation === 'none')).toHaveLength(32);
    expect(new Set(allowed.map((b) => b.name.toLowerCase())).size).toBe(allowed.length);
    expect(allowed.find((b) => b.name === 'Žynys (Veggente)').system.advantages)
      .toEqual(['Linguista', 'Stregoneria', 'Stregoneria']);
  });

  test('supplement backgrounds grant their skills and resolvable advantages', () => {
    const load = (dir) => {
      const root = path.join(__dirname, '../../packs', dir);
      return fs.readdirSync(root).filter((file) => file.endsWith('.json')).map((file) => {
        const doc = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
        return { ...doc, uuid: `pack.${doc._id}` };
      });
    };
    const realCatalog = { ...catalog, background: load('backgrounds'), advantage: load('advantages') };
    const expected = [
      ['Macher', ['athletics', 'convince', 'theft', 'hide', 'notice'], ['Gioco di Squadra', 'Specialista']],
      ['Mówca', ['tempt', 'convince', 'empathy', 'scholarship', 'hide'], ['Appello Accorato', 'Un Semplice Malinteso']],
      ['Rycerz Ludzi', ['ride', 'convince', 'empathy', 'weaponry', 'notice'], ['Comando', 'Lama Fulminea', 'Linguista']],
      ['Rycerz Senatu', ['athletics', 'ride', 'convince', 'empathy', 'weaponry'], ['Linguista', 'Mecenate']],
    ];
    for (const [name, skills, advantages] of expected) {
      const bgDoc = realCatalog.background.find((b) => b.name === name);
      expect(bgDoc?.system.nation).toBe('sarmatia');
      expect(bgDoc.system.skills).toEqual(skills);
      expect(bgDoc.system.advantages).toEqual(advantages);
      expect(backgroundAllowedFor(bgDoc.system.nation, 'eisen')).toBe(false);
      const given = backgroundAdvantages({ ...newDraft(), nation: 'sarmatia', backgrounds: [bgDoc.uuid] }, realCatalog);
      expect(given.missing).toEqual([]);
      expect(given.free.map((a) => a.name)).toEqual(advantages);
    }
    expect(realCatalog.background.find((b) => b.name === 'Macher').system.description).toContain('Nascondersi');
    expect(realCatalog.background.find((b) => b.name === 'Rycerz Senatu').system.description).toContain('Senat');
    expect(advantageCost(realCatalog.advantage.find((a) => a.name === 'Appello Accorato'), 'sarmatia')).toBe(2);
    expect(advantageCost(realCatalog.advantage.find((a) => a.name === 'Lama Fulminea'), 'sarmatia')).toBe(3);
  });

  test('nation gate, Glamour Isles included', () => {
    expect(backgroundAllowedFor('none', 'castille')).toBe(true);
    expect(backgroundAllowedFor('', 'castille')).toBe(true);
    expect(backgroundAllowedFor('vodacce', 'vodacce')).toBe(true);
    expect(backgroundAllowedFor('vodacce', 'castille')).toBe(false);
    expect(backgroundAllowedFor('gisles', 'inismore')).toBe(true);
    expect(backgroundAllowedFor('gisles', 'eisen')).toBe(false);
  });

  test('skills at rank 1, shared skill at rank 2', () => {
    const bgs = [catalog.background[0], catalog.background[1]];
    expect(backgroundSkills(bgs)).toEqual({ sailing: 2, athletics: 1, weaponry: 1 });
  });

  test('shared advantage must be swapped, Sorcery stacks, unknown names reported', () => {
    const d = { ...newDraft(), backgrounds: ['bg.pirate', 'bg.sailor'] };
    let r = backgroundAdvantages(d, catalog);
    expect(r.free.map((a) => a.name)).toEqual(['Sea Legs', 'Sorcery']);
    expect(r.duplicates).toEqual([{ key: 'sea legs', name: 'Sea Legs', cost: 2, swap: null }]);

    d.swaps = { 'sea legs': 'adv.direction' };
    r = backgroundAdvantages(d, catalog);
    expect(r.free.map((a) => a.name)).toEqual(['Sea Legs', 'Sorcery', 'Direction Sense']);

    d.backgrounds = ['bg.witch', 'bg.pirate'];
    r = backgroundAdvantages(d, catalog);
    expect(r.free.map((a) => a.name)).toEqual(['Sorcery', 'Sea Legs', 'Sorcery']);
    expect(r.duplicates).toEqual([]);

    d.backgrounds = ['bg.bard', 'bg.sailor'];
    expect(backgroundAdvantages(d, catalog).missing).toEqual(['Ghost Advantage']);
  });

  test('step 3: two distinct allowed backgrounds and valid swaps', () => {
    const d = { ...newDraft(), nation: 'castille', backgrounds: ['bg.sailor'] };
    expect(validate(d, catalog)[3]).toContain('SVNSEA2E.Creator.ErrTwoBackgrounds');
    d.backgrounds = ['bg.sailor', 'bg.sailor'];
    expect(validate(d, catalog)[3]).toContain('SVNSEA2E.Creator.ErrTwoBackgrounds');
    d.backgrounds = ['bg.sailor', 'bg.witch'];
    expect(validate(d, catalog)[3]).toContain('SVNSEA2E.Creator.ErrBackgroundNation');
    d.backgrounds = ['bg.sailor', 'bg.pirate'];
    expect(validate(d, catalog)[3]).toContain('SVNSEA2E.Creator.ErrSwap');
    d.swaps = { 'sea legs': 'adv.linguist' }; // wrong cost
    expect(validate(d, catalog)[3]).toContain('SVNSEA2E.Creator.ErrSwap');
    d.swaps = { 'sea legs': 'adv.sealegs' }; // the duplicate itself
    expect(validate(d, catalog)[3]).toContain('SVNSEA2E.Creator.ErrSwap');
    d.swaps = { 'sea legs': 'adv.direction' };
    expect(validate(d, catalog)[3]).toEqual([]);
  });
});

describe('skills', () => {
  test('background ranks plus points', () => {
    const d = { ...newDraft(), backgrounds: ['bg.sailor', 'bg.pirate'], skillPoints: { sailing: 1, aim: 2 } };
    const t = skillTotals(d, catalog);
    expect(t.sailing).toBe(3);
    expect(t.aim).toBe(2);
    expect(t.hide).toBe(0);
    expect(spent(d, catalog).skills).toBe(3);
  });

  test('step 4: exactly 10 points, no skill above 3, no negatives', () => {
    const d = fullDraft();
    expect(validate(d, catalog)[4]).toEqual([]);
    d.skillPoints = { ...d.skillPoints, sailing: 2, notice: 1 }; // sailing 2+2 = 4
    expect(validate(d, catalog)[4]).toContain('SVNSEA2E.Creator.ErrSkillCap');
    d.skillPoints = { aim: 3 };
    expect(validate(d, catalog)[4]).toContain('SVNSEA2E.Creator.ErrSkillPoints');
    d.skillPoints = { aim: -1, hide: 3, notice: 3, ride: 3, tempt: 2 };
    expect(validate(d, catalog)[4]).toContain('SVNSEA2E.Creator.ErrSkillPoints');
  });
});

describe('advantages', () => {
  test('cost is reduced only for the listed nations', () => {
    const strong = catalog.advantage[4];
    expect(advantageCost(strong, 'ussura')).toBe(3);
    expect(advantageCost(strong, 'eisen')).toBe(5);
    expect(advantageCost({ name: 'Old', system: {} }, 'eisen')).toBe(1);
  });

  test('step 5: budget of 5, once each, free ones not bought again', () => {
    const d = fullDraft();
    expect(spent(d, catalog).advantages).toBe(4);
    expect(validate(d, catalog)[5]).toEqual([]);
    d.nation = 'eisen';
    d.nationTrait = 'brawn';
    expect(validate(d, catalog)[5]).toContain('SVNSEA2E.Creator.ErrAdvantagePoints');
    d.advantages = ['adv.linguist', 'adv.linguist'];
    expect(validate(d, catalog)[5]).toContain('SVNSEA2E.Creator.ErrAdvantageTwice');
    d.advantages = ['adv.sealegs'];
    expect(validate(d, catalog)[5]).toContain('SVNSEA2E.Creator.ErrAdvantageTwice');
    d.advantages = ['adv.sorcery', 'adv.sorcery', 'adv.linguist']; // Sorcery stacks
    expect(validate(d, catalog)[5]).toEqual([]);
    d.advantages = ['adv.legend', 'adv.linguist']; // Innate is fine at creation
    expect(validate(d, catalog)[5]).toEqual([]);
  });
});

describe('arcana, story, final touches', () => {
  test('virtue, hubris and story name are required', () => {
    const d = newDraft();
    expect(validate(d, catalog)[6]).toEqual(['SVNSEA2E.Creator.ErrArcana']);
    expect(validate(d, catalog)[7]).toEqual(['SVNSEA2E.Creator.ErrStory']);
  });

  test('languages up to Wits', () => {
    const d = fullDraft();
    expect(validate(d, catalog)[8]).toEqual([]);
    d.languages.push('eisen');
    expect(validate(d, catalog)[8]).toEqual(['SVNSEA2E.Creator.ErrLanguages']);
  });

  test('a complete draft is valid everywhere', () => {
    const v = validate(fullDraft(), catalog);
    expect(v).toHaveLength(STEPS.length);
    expect(v.flat()).toEqual([]);
  });
});

describe('reconcile', () => {
  test('back and forth keeps every choice', () => {
    const d = fullDraft();
    expect(reconcile({ ...d, step: 1 }, catalog)).toEqual({ ...d, step: 1 });
  });

  test('changing nation drops what became illegal, keeps the rest', () => {
    const d = { ...fullDraft(), backgrounds: ['bg.sailor', 'bg.witch'], nation: 'vodacce', nationTrait: 'finesse' };
    const r = reconcile({ ...d, nation: 'eisen' }, catalog);
    expect(r.nationTrait).toBe('');
    expect(r.backgrounds).toEqual(['bg.sailor']);
    expect(r.skillPoints).toEqual(d.skillPoints);
    expect(r.advantages).toEqual(d.advantages);
  });

  test('changing nation recalculates the bonus and flags dependent choices without losing points', () => {
    const original = fullDraft();
    const changed = reconcile({ ...original, step: STEPS.indexOf('nation'), nation: 'eisen' }, catalog);
    expect(changed.nationTrait).toBe('');
    expect(traitTotals(changed).wits).toBe(2);
    expect(changed.traitPoints).toEqual(original.traitPoints);
    expect(validate(changed, catalog)[STEPS.indexOf('final')]).toContain('SVNSEA2E.Creator.ErrLanguages');
    const selected = reconcile({ ...changed, nationTrait: 'brawn' }, catalog);
    expect(traitTotals(selected).brawn).toBe(4);
    expect(validate(selected, catalog)[STEPS.indexOf('advantages')]).toContain('SVNSEA2E.Creator.ErrAdvantagePoints');
  });

  test('changing nation removes a swap whose cost no longer matches', () => {
    const reducedCatalog = {
      ...catalog,
      advantage: catalog.advantage.map((a) => a.uuid === 'adv.sealegs'
        ? adv('adv.sealegs', 'Sea Legs', 2, { reducecost: 1, reducedFor: ['eisen'] })
        : a),
    };
    const changed = reconcile({ ...fullDraft(), nation: 'eisen', nationTrait: 'brawn' }, reducedCatalog);
    expect(changed.swaps).toEqual({});
    expect(validate(changed, reducedCatalog)[STEPS.indexOf('backgrounds')]).toContain('SVNSEA2E.Creator.ErrSwap');
  });

  test('changing backgrounds drops orphan swaps and advantages now given for free', () => {
    const d = { ...fullDraft(), advantages: ['adv.sealegs', 'adv.linguist'] };
    const r = reconcile({ ...d, backgrounds: ['bg.sailor', 'bg.witch'], nation: 'vodacce', nationTrait: 'finesse' }, catalog);
    expect(r.swaps).toEqual({});
    expect(r.advantages).toEqual(['adv.linguist']);
  });

  test('a valid swap given for free is not also kept as a bought advantage', () => {
    const d = { ...fullDraft(), advantages: ['adv.direction', 'adv.linguist'] };
    const r = reconcile(d, catalog);
    expect(r.swaps).toEqual({ 'sea legs': 'adv.direction' });
    expect(r.advantages).toEqual(['adv.linguist']);
  });

  test('does not mutate its input', () => {
    const d = { ...fullDraft(), nationTrait: 'brawn' };
    reconcile(d, catalog);
    expect(d.nationTrait).toBe('brawn');
  });
});

describe('buildPayload', () => {
  test('actor system values and the items to fetch', () => {
    const d = { ...fullDraft(), secretSociety: 's.1', reputation: 'Bold', concept: { q1: 'Ussuran', q4: '<b>x</b>' } };
    let n = 0;
    const p = buildPayload(d, catalog, {}, () => `id${++n}`);
    expect(p.system).toMatchObject({
      nation: 'ussura',
      reputation: 'Bold',
      languages: ['ussura', 'thean', 'vodacce'],
      wealth: 0,
      'traits.brawn.value': 3,
      'traits.wits.value': 3,
      'skills.sailing.value': 3,
      'skills.weaponry.value': 3,
      'skills.hide.value': 0,
    });
    expect(p.system.concept).toContain('Ussuran');
    expect(p.system.concept).not.toContain('<b>');
    expect(p.items.map((i) => i.uuid)).toEqual([
      'bg.sailor', 'bg.pirate',
      'adv.sealegs', 'adv.sorcery', 'adv.direction',
      'adv.strong', 'adv.linguist',
      'v.1', 'h.1', 's.1',
    ]);
    expect(p.items.at(-1).changes).toEqual({ system: { favor: 2 } });
    // Each background records the free advantages it gave; the Sea Legs swap counts for the Pirate.
    expect(p.items.slice(0, 5).map((i) => i.changes)).toEqual([
      { flags: { svnsea2e: { addedAdvantages: ['id1'] } } },
      { flags: { svnsea2e: { addedAdvantages: ['id2', 'id3'] } } },
      { _id: 'id1' },
      { _id: 'id2' },
      { _id: 'id3' },
    ]);
    expect(p.story).toEqual({ name: 'Revenge', type: 'story', system: { endings: '', steps: '', reward: '', status: 'inprogress' } });
  });

  test('free text becomes escaped HTML paragraphs', () => {
    const d = { ...fullDraft(), story: { name: ' Revenge ', endings: 'Win\n<script>x</script>', steps: '', reward: '' } };
    const p = buildPayload(d, catalog, {}, () => 'id');
    expect(p.story.name).toBe('Revenge');
    expect(p.story.system.endings).toBe('<p>Win<br>&#60;script&#62;x&#60;/script&#62;</p>');
    expect(buildPayload(newDraft(), catalog, {}, () => 'id').system).not.toHaveProperty('concept');
  });
});
