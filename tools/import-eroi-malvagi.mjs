// Generate the private "eroi-malvagi" Actor pack sources (packs-private/_source/eroi-malvagi, git-ignored) from
// the user's "7th Sea — Eroi & Malvagi" JSON and Markdown, then `npm run build:private` compiles them.
//   node tools/import-eroi-malvagi.mjs "<path>/7th Sea - Eroi e Malvagi.json" --book "<path>/Eroi e Malvagi.md"
// Re-runnable: ids are derived from names, so rebuilding updates the same documents. This file holds no book text.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { slugify } from './packs.mjs';

const PACK = 'eroi-malvagi';
const OUT = `packs-private/_source/${PACK}`;
const MANIFEST = 'packs-private/system.private.json';
const ADV_DIR = 'src/packs/advantages';
const SOURCE = 'Eroi & Malvagi';

const NATIONS = {
  'Castille': 'castille', 'Avalon': 'avalon', 'Inismore': 'inismore', 'Marche delle Highland': 'highland',
  'Montaigne': 'montaigne', 'Vodacce': 'vodacce', 'Eisen': 'eisen', 'Ussura': 'ussura',
  'Vestenmennavenjar': 'vesten', 'Confederazione Sarmatiana': 'sarmatia', 'Numa': 'numa',
};
const TRAITS = { Vigore: 'brawn', Grazia: 'finesse', Risolutezza: 'resolve', Acume: 'wits', Panache: 'panache' };
const SKILLS = {
  Allettare: 'tempt', 'Arte della Guerra': 'warfare', Atletica: 'athletics', Cavalcare: 'ride', Convincere: 'convince',
  Empatia: 'empathy', Esibirsi: 'perform', Furto: 'theft', Intimidire: 'intimidate', Istruzione: 'scholarship',
  Mira: 'aim', Mischia: 'weaponry', Nascondersi: 'hide', Navigazione: 'sailing', Notare: 'notice', Rissa: 'brawl',
};
// Feminine forms used in the book → the compendium's (masculine) entry.
const ADV_ALIAS = {
  'bevitrice emerita': 'bevitore emerito', 'dura da uccidere': 'duro da uccidere', 'sposata al mare': 'sposato al mare',
  'minuta': 'minuto', 'ricca': 'ricco', 'sola contro tutti': 'solo contro tutti', 'consacrata': 'consacrato',
  'esperta di sopravvivenza': 'esperto di sopravvivenza', 'rissosa': 'rissoso', 'scafata': 'scafato', 'virtuosa': 'virtuoso',
};
// New Advantages from the book's Appendix (not in the core compendium): cost only. Their text is read at
// runtime from the --book Markdown (see appendixText).
const NEW_ADV = { 'esecuzione perfetta': 2, 'duellante esperto': 3, 'studioso di lotta': 3, 'salvatore': 4 };

/**
 * Paragraphs under the heading whose whole text (bold and quotes removed) is `name`, up to the next heading.
 * "SALVATORE" matches `###### **SALVATORE**`, not `###### **NUOVO VANTAGGIO, “SALVATORE”**`. Null if absent.
 */
export function appendixText(md, name) {
  const lines = md.normalize('NFC').split(/\r?\n/);
  const isHeading = (l) => /^#{1,6}\s/.test(l);
  const at = lines.findIndex((l) => isHeading(l) && norm(l.replace(/^#+\s*/, '').replace(/[*“”"]/g, '')) === name);
  if (at < 0) return null;
  const end = lines.findIndex((l, i) => i > at && isHeading(l));
  const paras = lines.slice(at + 1, end < 0 ? undefined : end).join('\n').split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return paras.length ? paras.map((p) => `<p>${esc(p)}</p>`).join('') : null;
}

export const norm = (s) => s.normalize('NFC').replace(/[’‘]/g, "'").replace(/…/g, '').trim().toLowerCase();

/** Compendium key for a book Advantage name ("Sala d’Armi: Sabat", "Stregoneria: Sorte 2"). */
export const advKey = (name) => {
  const base = norm(name.split(':')[0]).replace(/\s+\d+$/, '');
  return ADV_ALIAS[base] ?? base;
};

const id = (...parts) => crypto.createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 16);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|\W)_(.+?)_(?=\W|$)/g, '$1<em>$2</em>');
const strip = (s) => s.replace(/^#+\s*/, '').replace(/[*_]/g, '').trim();

/** The book text only uses headings, paragraphs, bold and italics. */
const blocksToHtml = (blocks) => blocks.map((b) => (/^#+/.test(b)
  ? `<h3>${inline(b.replace(/^#+\s*/, '').replace(/^\*\*(.*)\*\*$/, '$1'))}</h3>`
  : `<p>${inline(b).replace(/\n/g, ' ')}</p>`)).join('\n');
const splitBlocks = (md) => (md ?? '').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);

/**
 * Villain text: the PDF conversion interleaves Story and Schemes after "Macchinazioni".
 * A Scheme is a "(n)" heading (plus continuation headings) and the paragraph right after it,
 * or a paragraph that itself starts with "(n)". Everything else stays in the Story, in order.
 */
export function splitSchemes(md) {
  const blocks = splitBlocks(md);
  const at = blocks.findIndex((b) => /^#+/.test(b) && /^macchinazioni$/i.test(strip(b)));
  if (at < 0) return { story: blocks, schemes: [] };
  const story = blocks.slice(0, at);
  const schemes = [];
  let collectingTitle = false;
  for (const b of blocks.slice(at + 1)) {
    const heading = /^#+/.test(b);
    const text = heading ? strip(b) : b;
    if (/^\(\d\)/.test(text)) {
      // A paragraph scheme "(1) Title. Text…": its first sentence is the title
      const inline = !heading && b.match(/^(\(\d\)[^.]*\.)\s+([\s\S]+)$/);
      if (heading) schemes.push({ title: text, body: [] });
      else if (inline) schemes.push({ title: inline[1], body: [inline[2]] });
      else schemes.push({ title: b, body: [] });
      collectingTitle = heading;
    } else if (heading && collectingTitle) {
      schemes.at(-1).title += ` ${text}`;
    } else if (!heading && collectingTitle) {
      schemes.at(-1).body.push(b);
      collectingTitle = false;
    } else {
      story.push(b);
      collectingTitle = false;
    }
  }
  return { story, schemes };
}

function arcanaItem(type, a) {
  if (!a) return null;
  const name = a.nome || a.testo.match(/^_([^_]+)_/)?.[1] || a.arcano;
  const text = a.testo.replace(/\n\*\*Storia:\*\*\s*$/, '').replace(/^_[^_]+_\.\s*/, '').trim();
  return { name, type, system: { description: `<p><em>${esc(a.arcano)}.</em> ${esc(text)}</p>`, infosource: SOURCE } };
}

function buildItems(c, advByKey, warnings, newAdvText) {
  const items = [];
  const notes = [];
  for (const v of c.vantaggi ?? []) {
    if (!v.pagina) { notes.push(v.nome); continue; } // e.g. Reinhard Vogel: a note, not an Advantage
    const key = advKey(v.nome);
    const src = advByKey.get(key);
    const name = v.nome.replace(/’/g, "'");
    if (src) {
      // effects too: Duro da Uccidere's rule lives in its Active Effect
      items.push({ name, type: 'advantage', system: structuredClone(src.system), effects: structuredClone(src.effects ?? []) });
    } else {
      const cost = NEW_ADV[key] ?? 1;
      const text = newAdvText[key];
      if (!NEW_ADV[key]) warnings.push(`${c.nome}: Vantaggio "${v.nome}" non trovato nel compendium`);
      else if (!text) warnings.push(`${c.nome}: testo del Vantaggio "${v.nome}" non trovato nel --book`);
      items.push({ name, type: 'advantage', system: {
        description: text ?? `<p>Manuale Base p. ${esc(v.pagina)}</p>`,
        infosource: SOURCE, cost: { normal: cost, reducecost: null, reducedFor: [] }, knack: false, innate: false,
      } });
    }
  }
  for (const it of [arcanaItem('virtue', c.virtu), arcanaItem('hubris', c.hubris)]) if (it) items.push(it);
  for (const q of c.peculiarita ?? []) {
    items.push({ name: q.nome, type: 'background', system: { quirk: `<p>${esc(q.testo)}</p>`, infosource: SOURCE } });
  }
  return { items, notes };
}

function concept(c, villain, notes) {
  const parts = [];
  if (c.citazione) parts.push(`<blockquote><p>${esc(c.citazione)}</p></blockquote>`);
  parts.push(`<p><strong>Tipologia:</strong> ${esc(c.tipologia)}</p>`);
  if (c.affiliazione) parts.push(`<p><strong>Affiliazione:</strong> ${esc(c.affiliazione)}</p>`);
  if (notes.length) parts.push(`<p><strong>Vantaggi:</strong> ${notes.map(esc).join(' ')}</p>`);
  if (villain) {
    const { story, schemes } = splitSchemes(c.testo_narrativo);
    parts.push(blocksToHtml(story));
    if (schemes.length) {
      parts.push('<h3>Macchinazioni</h3>');
      for (const s of schemes) parts.push((s.title ? `<h4>${inline(s.title)}</h4>\n` : '') + blocksToHtml(s.body));
    }
    if (c.qualita_mostruose) parts.push(`<h3>Qualità Mostruose</h3>\n<p>${esc(c.qualita_mostruose)}</p>`);
    if (c.redenzione) parts.push(`<h3>Redenzione</h3>\n<p>${esc(c.redenzione)}</p>`);
  } else {
    parts.push(blocksToHtml(splitBlocks(c.testo_narrativo)));
  }
  return parts.join('\n');
}

const sum = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);

/** The Actor data (without items/concept/folder), pushing rule-check failures to `warnings`. */
export function actorData(c, villain, warnings) {
  const nation = NATIONS[c.nazione];
  if (!nation) warnings.push(`${c.nome}: nazione "${c.nazione}" senza chiave`);
  const system = { nation: nation ?? '' };
  if (villain) {
    const { forza, influenza, grado } = c.statistiche;
    if (forza + influenza !== grado) warnings.push(`${c.nome}: forza ${forza} + influenza ${influenza} ≠ grado ${grado}`);
    system.traits = { strength: { value: forza }, influence: { value: influenza } };
    system.servants = c.servitori ?? '';
  } else {
    if (sum(c.tratti) !== 13) warnings.push(`${c.nome}: Tratti totali ${sum(c.tratti)} (atteso 13)`);
    if (sum(c.abilita) !== 20) warnings.push(`${c.nome}: Abilità totali ${sum(c.abilita)} (atteso 20)`);
    system.traits = Object.fromEntries(Object.entries(c.tratti).map(([k, v]) => [TRAITS[k], { value: v }]));
    system.skills = Object.fromEntries(Object.entries(c.abilita).map(([k, v]) => [SKILLS[k], { value: v }]));
  }
  return { name: c.nome, type: villain ? 'villain' : 'hero', system };
}

/** Build every pack document: folders (Eroi/Malvagi → tipologia) and Actors with embedded Items. */
export function buildPack(data, advantages, newAdvText = {}) {
  const advByKey = new Map(advantages.map((d) => [advKey(d.name), d]));
  const warnings = [];
  const folders = new Map();
  const folder = (name, parent = null) => {
    const _id = id('folder', parent ?? '', name);
    if (!folders.has(_id)) folders.set(_id, { _id, name, type: 'Actor', folder: parent, sorting: 'a', sort: folders.size * 100000, color: null, description: '', flags: {}, _key: `!folders!${_id}` });
    return _id;
  };
  const top = { false: folder('Eroi'), true: folder('Malvagi') };

  const actors = [];
  const all = [...data.eroi.map((c) => [c, false]), ...data.malvagi.map((c) => [c, true])];
  for (const [c, villain] of all) {
    const _id = id('actor', c.nome);
    const actor = actorData(c, villain, warnings);
    const { items, notes } = buildItems(c, advByKey, warnings, newAdvText);
    actor.system.concept = concept(c, villain, notes);
    actors.push({
      _id, ...actor,
      folder: folder(c.tipologia ?? 'Altro', top[villain]),
      items: items.map((it, i) => {
        const itemId = id('item', _id, i, it.name);
        const effects = (it.effects ?? []).map((e, j) => {
          const effectId = id('effect', itemId, j);
          return { ...e, _id: effectId, _key: `!actors.items.effects!${_id}.${itemId}.${effectId}` };
        });
        return { _id: itemId, flags: {}, ...it, effects, _key: `!actors.items!${_id}.${itemId}` };
      }),
      effects: [], flags: {},
      _key: `!actors!${_id}`,
    });
  }
  return { folders: [...folders.values()], actors, warnings: [...(data.note?.da_verificare ?? []), ...warnings] };
}

async function main(jsonPath, bookPath) {
  if (!jsonPath || !bookPath) throw new Error('usage: node tools/import-eroi-malvagi.mjs <eroi-e-malvagi.json> --book <eroi-e-malvagi.md>');
  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const advantages = fs.readdirSync(ADV_DIR).map((f) => JSON.parse(fs.readFileSync(path.join(ADV_DIR, f), 'utf8')));
  const book = fs.readFileSync(bookPath, 'utf8');
  const newAdvText = Object.fromEntries(Object.keys(NEW_ADV).map((k) => [k, appendixText(book, k)]).filter(([, t]) => t));
  const { folders, actors, warnings } = buildPack(data, advantages, newAdvText);
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const doc of [...folders, ...actors]) {
    const file = path.join(OUT, `${doc._key.startsWith('!folders') ? '_folder-' : ''}${slugify(doc.name)}.json`);
    if (fs.existsSync(file)) throw new Error(`file duplicato: ${file}`);
    fs.writeFileSync(file, `${JSON.stringify(doc, null, 2)}\n`);
  }
  // Declared only in the git-ignored private manifest: the published system.json never lists this pack.
  const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : { packs: [], packFolders: [] };
  manifest.packs = [...manifest.packs.filter((p) => p.name !== PACK),
    { name: PACK, label: '7th Sea — Eroi & Malvagi', path: `packs-private/${PACK}`, type: 'Actor', system: 'svnsea2e', ownership: { PLAYER: 'NONE', ASSISTANT: 'OWNER' } }];
  manifest.packFolders = [...manifest.packFolders.filter((f) => f.name !== 'Eroi & Malvagi'), { name: 'Eroi & Malvagi', sorting: 'm', packs: [PACK] }];
  fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${actors.length} Actor (${data.eroi.length} Eroi, ${data.malvagi.length} Malvagi), ${folders.length} cartelle → ${OUT}`);
  console.log(`Appendix advantages with text: ${Object.keys(newAdvText).length}/${Object.keys(NEW_ADV).length}`);
  if (warnings.length) console.warn(`Da verificare:\n- ${warnings.join('\n- ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--book');
  await main(process.argv[2], i > 0 ? process.argv[i + 1] : undefined);
}
