// Private compendiums built at runtime from the user's own Markdown conversion of a 7th Sea book.
// Everything this script writes lives in packs-private/ (git-ignored); the script holds no book text.
//   node tools/private-packs.mjs generate <bookDir> --id theah-v1 --label "Nazioni di Théah vol. 1" [--sample]
//   node tools/private-packs.mjs build     → compile packs-private/_source → packs-private, copy into dist/
// Mechanical fields are filled only where the book states them; everything else keeps the data model default.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { compilePack } from '@foundryvtt/foundryvtt-cli';
import { slugify } from './packs.mjs';

const ROOT = 'packs-private';
const SRC = path.join(ROOT, '_source');
const MANIFEST = path.join(ROOT, 'system.private.json');
const DIST = 'dist';

// Chapter file → nation key of SVNSEA2E.nations.
const NATION_FILES = { Avalon: 'avalon', Castille: 'castille', Montaigne: 'montaigne', Vestenmennavenjar: 'vesten' };
const NATION_LABELS = { avalon: 'Avalon', castille: 'Castille', montaigne: 'Montaigne', vesten: 'Vestenmennavenjar' };

// Hero fields the book never gives for these NPCs: they keep the data model default.
const HERO_DEFAULTS = ['traits.*', 'skills.*', 'wounds', 'dwounds', 'age', 'religion', 'reputation', 'languages', 'equipment'];

/** Stable 16-char id from the parts, so regenerating updates the same documents. */
export const docId = (...parts) => crypto.createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 16);

/** Markdown → flat list of { level, title, lines } (level 0 = text before the first heading). */
export function parseSections(md) {
  const text = md.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/<!--[\s\S]*?-->/g, '');
  const sections = [{ level: 0, title: '', lines: [] }];
  for (const line of text.split(/\r?\n/)) {
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) sections.push({ level: h[1].length, title: h[2].trim(), lines: [] });
    else sections.at(-1).lines.push(line);
  }
  return sections;
}

/**
 * Entries at `level` inside the `##` sections whose title matches `h2`.
 * An entry owns the deeper sections that follow it (kept as sub-headings in its body).
 */
export function entriesUnder(sections, h2, level) {
  const out = [];
  let inside = false;
  let current = null;
  for (const s of sections) {
    if (s.level === 2) { inside = h2.test(s.title); current = null; continue; }
    if (!inside || s.level === 0) continue;
    if (s.level < level) current = null;
    else if (s.level === level) { current = { title: s.title, body: [...s.lines] }; out.push(current); }
    else if (current) current.body.push('', `${'#'.repeat(s.level)} ${s.title}`, '', ...s.lines);
  }
  return out;
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^\w])_(.+?)_(?=[^\w]|$)/g, '$1<em>$2</em>');

/** The converted book only uses headings, paragraphs, bullet lists, simple tables, bold and italics. */
export function mdToHtml(lines) {
  const blocks = lines.join('\n').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((b) => {
    const rows = b.split('\n');
    if (/^#+\s/.test(b)) return `<h4>${inline(b.replace(/^#+\s*/, ''))}</h4>`;
    if (rows.every((r) => /^[-*]\s/.test(r))) return `<ul>${rows.map((r) => `<li>${inline(r.replace(/^[-*]\s+/, ''))}</li>`).join('')}</ul>`;
    if (rows.every((r) => r.startsWith('|'))) {
      const cells = rows.filter((r) => !/^\|[\s|:-]+\|$/.test(r)).map((r) => r.replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim())));
      return `<table>${cells.map((c) => `<tr>${c.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</table>`;
    }
    return `<p>${inline(b).replace(/\n/g, ' ')}</p>`;
  }).join('\n');
}

// Articles and prepositions kept lower case inside a title (Italian, French, Spanish), also when elided ("d’").
const SMALL = new Set(['a', 'al', 'alla', 'con', 'd', 'da', 'dal', 'dalla', 'de', 'del', 'dell', 'della', 'dei', 'delle', 'des', 'di', 'du', 'e', 'el', 'gli', 'i', 'il', 'in', 'l', 'la', 'las', 'le', 'les', 'lo', 'los', 'nel', 'nella', 'per', 'por', 'se', 'su', 'un', 'una', 'y']);
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
/** Book headings in ALL CAPS → title case ("TURBINE D’ACCIAIO" → "Turbine d’Acciaio"); other names stay as written. */
export const displayName = (t) => {
  const s = t.replace(/[*_]/g, '').replace(/:$/, '').trim();
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().split(/\s+/).map((w, i) => w.split(/(?<=[’'-])/).map((part, j) => {
    const bare = part.replace(/[’'-]$/, '');
    return (i || j) && SMALL.has(bare) && /[’']$/.test(part) ? part : (i && !j && SMALL.has(bare) ? part : cap(part));
  }).join('')).join(' ');
};

const read = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf8').normalize('NFC');
export const norm = (s) => s.normalize('NFC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
const isCaps = (t) => { const s = t.replace(/[^\p{L}]/gu, ''); return s.length > 1 && s === s.toUpperCase(); };

/** Names of the documents in one of the repo's core packs (src/packs/<pack>), read at runtime. */
export function corePack(pack) {
  const dir = path.join('src/packs', pack);
  return fs.existsSync(dir) ? fs.readdirSync(dir).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) : [];
}

// The 16 Skills as the Italian books name them → system keys.
const SKILLS = {
  Allettare: 'tempt', 'Arte della Guerra': 'warfare', Atletica: 'athletics', Cavalcare: 'ride', Convincere: 'convince',
  Empatia: 'empathy', Esibirsi: 'perform', Furto: 'theft', Intimidire: 'intimidate', Istruzione: 'scholarship',
  Mira: 'aim', Mischia: 'weaponry', Nascondersi: 'hide', Navigazione: 'sailing', Notare: 'notice', Rissa: 'brawl',
};
const NATION_WORDS = { avalon: 'avalon', inismore: 'inismore', highland: 'highland', castille: 'castille', montaigne: 'montaigne', vesten: 'vesten' };
const FOLDER_OF = { ...NATION_LABELS, inismore: 'Inismore', highland: 'Marche delle Highland' };
const UNSURE = 'Nazione non certa';

/**
 * Remove every known name from `text` (longest first, word-bounded, case-insensitive) and return
 * what was found in order of appearance plus what is left. Parentheses after a name, e.g.
 * "Stregoneria (Galdr)", belong to it.
 */
export function takeNames(text, names) {
  let rest = ` ${norm(text)} `;
  const found = [];
  for (const name of [...names].sort((a, b) => b.length - a.length)) {
    const re = new RegExp(`(?<=[\\s|])${norm(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s*\\([^)]*\\))?(?=[\\s|])`, 'g');
    rest = rest.replace(re, (m, at) => { found.push([at, name]); return ' '.repeat(m.length); });
  }
  return { found: found.sort((a, b) => a[0] - b[0]).map(([, n]) => n), rest: rest.replace(/[|\s]+/g, ' ').trim() };
}

/** Important Personalities → NPC heroes. Group entries (an article or a lone plural noun) are not people. */
function personalities(files, bookDir, out) {
  for (const [key, nation] of Object.entries(NATION_FILES)) {
    const file = files.find((f) => f.normalize('NFC').endsWith(`-${key}.md`));
    if (!file) { out.skipped.push(`${key}: chapter file not found`); continue; }
    for (const e of entriesUnder(parseSections(read(bookDir, file)), /^Personalit/, 3)) {
      if (/^(I|Il|La|Le|Lo|Los|Las|El|Gli)\s/.test(e.title) || /^\p{Lu}\p{Ll}+i$/u.test(e.title)) {
        out.skipped.push(`hero "${e.title}": a group, not one person`);
        continue;
      }
      out.actors.push({ folder: NATION_LABELS[nation], name: displayName(e.title), type: 'hero', system: { nation, concept: mdToHtml(e.body) }, defaults: HERO_DEFAULTS });
    }
  }
}

/**
 * Creatures of the Legends/Myths sections. A sentence "… Forza N …" becomes a monster only when it names
 * one of the section's headings (5-letter word prefix); Influenza and Qualities come from that same sentence.
 */
// Sub-section labels the legends share: they belong to the creature above them.
const GENERIC_SUBS = /^(La Verità|Oggi|Apparizione|Leggenda)$/;

function creatures(files, bookDir, out) {
  const qualities = corePack('monster-qualities');
  const stem = (w) => norm(w).replace(/-/g, ' ').replace(/\s*\(.*\)$/, '').replace(/[aoe]$/, '');
  const qualityByStem = new Map(qualities.map((q) => [stem(q.name), q]));
  for (const [key, nation] of Object.entries(NATION_FILES)) {
    const file = files.find((f) => f.normalize('NFC').endsWith(`-${key}.md`));
    if (!file) continue;
    const sections = parseSections(read(bookDir, file));
    let inside = false;
    const heads = [];
    for (const s of sections) {
      if (s.level === 2) { inside = /^(Leggende|Miti)\b/.test(s.title); continue; }
      if (inside && s.level > 2) heads.push(s);
    }
    const keyWords = (t) => norm(t).split(/[\s,’'()]+/).filter((w) => w.length >= 4).map((w) => w.slice(0, 5));
    const taken = new Set();
    heads.forEach((h, i) => {
      for (const sentence of h.lines.join(' ').split(/(?<=\.)\s+/)) {
        const m = /\bForza (\d+)/.exec(sentence);
        if (!m) continue;
        const words = norm(sentence).split(/[^\p{L}]+/u).map((w) => w.slice(0, 5));
        const named = heads
          .map((x, j) => ({ x, j, k: keyWords(x.title) }))
          .filter(({ k }) => k.length && k.some((w) => words.includes(w)))
          .sort((a, b) => a.k.length - b.k.length || Math.abs(a.j - i) - Math.abs(b.j - i))[0];
        const label = `Forza ${m[1]} under "${h.title}"`;
        if (!named) { out.skipped.push(`monster (${label}): the sentence names no heading`); continue; }
        if (/\bMalvagi[oa]\b/.test(sentence) && !/Mostruos/.test(sentence)) { out.skipped.push(`villain (${label}): not a monster`); continue; }
        if (taken.has(named.j)) { out.skipped.push(`monster (${label}): "${named.x.title}" already has stats`); continue; }
        taken.add(named.j);
        const influence = /\bInfluenza (\d+)/.exec(sentence);
        const defaults = ['wounds', 'dwounds', 'fear (derived only by Terrificante)', 'age', 'religion', 'reputation', 'languages', 'equipment'];
        if (!influence) defaults.push('traits.influence');
        const qm = /Qualit[àa]\s+(.*?)(?:\.|$)/.exec(sentence);
        const items = [];
        if (qm && /seguent|una o più/i.test(sentence)) out.skipped.push(`qualities of "${named.x.title}": the book offers a choice`);
        else if (qm) {
          for (const q of qm[1].split(/,\s*|\s+ed?\s+/).map((x) => x.trim()).filter(Boolean)) {
            const core = qualityByStem.get(stem(q));
            if (core) items.push(core);
            else out.skipped.push(`quality "${q}" of "${named.x.title}": not in the core monster-qualities pack`);
          }
        }
        // Text: the named section, the generic sub-sections after it and those naming the creature, and at
        // least up to the section holding the stats sentence.
        const own = (t) => GENERIC_SUBS.test(t) || keyWords(t).some((w) => named.k.includes(w));
        let end = named.j + 1;
        while (end < heads.length && own(heads[end].title)) end++;
        const body = [...named.x.lines];
        for (const s of heads.slice(named.j + 1, Math.max(end, i + 1))) body.push('', `#### ${s.title}`, '', ...s.lines);
        out.actors.push({
          folder: NATION_LABELS[nation],
          name: displayName(named.x.title),
          type: 'monster',
          system: {
            nation,
            concept: mdToHtml(body),
            traits: { strength: { value: Number(m[1]) }, ...(influence ? { influence: { value: Number(influence[1]) } } : {}) },
          },
          items: items.map(({ name, type, system, effects }) => ({ name, type, system, effects: effects ?? [] })),
          defaults,
        });
      }
    });
  }
}

/** Secret Societies missing from the core pack; a following "Favore …" heading is how to earn Favor. */
function societies(files, bookDir, out) {
  const key = (s) => [...new Set(norm(s).split(/[^\p{L}]+/u).filter((w) => w.length > 3))].sort().join(' ');
  const core = new Set(corePack('secret-societies').map((d) => key(d.name)));
  for (const [chapter, nation] of Object.entries(NATION_FILES)) {
    const file = files.find((f) => f.normalize('NFC').endsWith(`-${chapter}.md`));
    if (!file) continue;
    let current = null;
    for (const e of entriesUnder(parseSections(read(bookDir, file)), /^Societ/, 4)) {
      if (/^Favore\b/.test(e.title)) { if (current) current.system.earnfavor = mdToHtml(e.body); continue; }
      if (e.title.split('/').every((part) => core.has(key(part)))) { current = null; continue; }
      current = { folder: NATION_LABELS[nation], name: displayName(e.title), type: 'secretsociety', system: { description: mdToHtml(e.body) }, defaults: ['concern', 'callupon', 'favor'] };
      out.items.push(current);
    }
  }
  for (const s of out.items.filter((i) => i.type === 'secretsociety' && !i.system.earnfavor)) s.defaults.push('earnfavor');
}

/** Duel styles: each "Bonus di Stile: X" pairs with the neighbouring entry X names, else the one before it. */
function duelStyles(files, bookDir, out, label) {
  const core = new Set(corePack('duel-styles').map((d) => norm(d.name)));
  for (const [chapter, nation] of Object.entries(NATION_FILES)) {
    const file = files.find((f) => f.normalize('NFC').endsWith(`-${chapter}.md`));
    if (!file) continue;
    const entries = entriesUnder(parseSections(read(bookDir, file)), /^Duello\b/, 4);
    entries.forEach((e, i) => {
      const b = /^Bonus di Stile:\s*(.+)$/.exec(e.title);
      if (!b) return;
      const next = entries[i + 1];
      const style = next && norm(b[1]).includes(norm(next.title)) ? next : entries[i - 1];
      if (!style || isCaps(style.title) || /^Bonus/.test(style.title)) { out.skipped.push(`duelstyle with bonus "${b[1]}": no entry is clearly its style`); return; }
      if (core.has(norm(style.title))) return;
      out.items.push({ folder: NATION_LABELS[nation], name: displayName(style.title), type: 'duelstyle', system: { description: mdToHtml(style.body), bonus: mdToHtml([`**${b[1]}**`, '', ...e.body]), infosource: label }, defaults: [] });
    });
  }
}

/**
 * Appendix backgrounds. Every `####` is a sibling: "Background di X" opens a nation block, ALL-CAPS titles are
 * backgrounds, Peculiarità/Abilità/Vantaggi belong to the background before them. A block whose layout is broken
 * (a background without Peculiarità or with two) gets no nation: the page conversion may have mixed it up.
 */
function backgrounds(sections, out, label, knownAdvantages) {
  let inside = false;
  const blocks = [];
  for (const s of sections) {
    if (s.level === 2) { inside = /^Nuovi Background/.test(s.title); continue; }
    if (!inside || s.level !== 4) continue;
    const g = /^Background (?:di|delle|del|della)\s+(.+)$/.exec(s.title);
    if (g) { blocks.push({ title: g[1], entries: [] }); continue; }
    const block = blocks.at(-1);
    if (!block) continue;
    if (isCaps(s.title) && !/^(PECULIARIT|ABILIT|VANTAGG)/.test(s.title)) block.entries.push({ title: s.title, intro: [...s.lines], quirks: [], tail: [] });
    else if (block.entries.length) {
      const e = block.entries.at(-1);
      if (/^Peculiarit/.test(s.title)) e.quirks.push([...s.lines]);
      else e.tail.push(s.title, ...s.lines);
    }
  }
  for (const block of blocks) {
    const words = norm(block.title).split(/\s+/);
    const nations = Object.keys(NATION_WORDS).filter((n) => words.some((w) => w.startsWith(n)));
    const broken = block.entries.some((e) => e.quirks.length !== 1);
    const nation = nations.length === 1 && !broken ? nations[0] : null;
    for (const e of block.entries) {
      const defaults = [];
      const system = { description: mdToHtml(e.intro.filter((l) => !l.startsWith('|'))), infosource: `${label}, Appendice` };
      if (nation) system.nation = nation; else defaults.push('nation');
      // Only the first Peculiarità is this background's: a second one belongs to an entry the conversion moved.
      const quirk = e.quirks[0] ?? [];
      const prose = quirk.filter((l) => !l.startsWith('|')).join('\n').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
      const table = [...quirk, ...e.intro].filter((l) => l.startsWith('|') && !/^\|[\s|:-]+\|$/.test(l) && !/^\|\s*Vantaggi/.test(l));
      if (prose.length) system.quirk = mdToHtml([prose[0]]);
      else defaults.push('quirk');
      let adv = null;
      let skills = null;
      if (table.length) {
        const cols = table.map((r) => r.replace(/^\||\|\s*$/g, '').split('|'));
        adv = takeNames(cols.map((c) => c[0] ?? '').join(' '), knownAdvantages);
        skills = takeNames(cols.map((c) => c[1] ?? '').join(' '), Object.keys(SKILLS));
      } else if (e.quirks.length === 1) {
        // No table: advantage and skill names run together after the quirk ("Vantaggi Abilità …").
        const line = [...prose.slice(1), ...e.tail].join(' ').replace(/(^|\s)(Vantaggi|Abilità)(?=\s|$)/g, ' ');
        const a = takeNames(line, knownAdvantages);
        skills = takeNames(a.rest, Object.keys(SKILLS));
        adv = { found: a.found, rest: skills.rest };
      }
      if (skills && !skills.rest && skills.found.length === 5 && new Set(skills.found).size === 5) system.skills = skills.found.map((s) => SKILLS[s]);
      else defaults.push('skills');
      if (adv && !adv.rest && adv.found.length) system.advantages = adv.found;
      else defaults.push('advantages');
      out.items.push({ folder: nation ? `Background — ${FOLDER_OF[nation]}` : `Background — ${UNSURE}`, name: displayName(e.title), type: 'background', system, defaults });
    }
  }
}

/** Every document this volume produces, plus a report of what was skipped. */
export function extract(bookDir, label) {
  const files = fs.readdirSync(bookDir);
  const out = { actors: [], items: [], skipped: [] };

  personalities(files, bookDir, out);
  creatures(files, bookDir, out);
  societies(files, bookDir, out);
  duelStyles(files, bookDir, out, label);

  const appendix = files.find((f) => /-Appendice\.md$/.test(f));
  if (appendix) {
    const sections = parseSections(read(bookDir, appendix));
    // "Nuovi Vantaggi": `#### Vantaggi da N Punt…` sets the cost of the entries that follow.
    const coreAdv = new Set(corePack('advantages').map((d) => norm(d.name)));
    let cost = null;
    for (const e of entriesUnder(sections, /^Nuovi Vantaggi/, 4)) {
      const c = /^Vantaggi da (\d+) Punt/i.exec(e.title);
      if (c) { cost = Number(c[1]); continue; }
      const name = displayName(e.title);
      if (coreAdv.has(norm(name))) { out.skipped.push(`advantage "${name}": already in the core pack`); continue; }
      const defaults = ['cost.reducecost', 'cost.reducedFor', 'knack', 'innate'];
      if (cost === null) defaults.push('cost.normal');
      out.items.push({
        folder: 'Vantaggi',
        name,
        type: 'advantage',
        system: { description: mdToHtml(e.body), infosource: `${label}, Appendice`, ...(cost === null ? {} : { cost: { normal: cost } }) },
        defaults,
      });
    }
    const coreNames = corePack('advantages').map((d) => d.name);
    const newNames = out.items.filter((i) => i.type === 'advantage').map((i) => i.name);
    backgrounds(sections, out, label, [...coreNames, ...newNames]);
  } else out.skipped.push('Appendice: chapter file not found');

  const { skipped, ...docs } = out;
  return { docs, skipped };
}

/** Foundry source documents (folders first) for one pack. */
export function toSources(pack, docType, entries) {
  const folders = new Map();
  const out = [];
  const coll = docType === 'Actor' ? 'actors' : 'items';
  for (const e of entries) {
    const fid = docId(pack, 'folder', e.folder);
    if (!folders.has(fid)) folders.set(fid, { _id: fid, name: e.folder, type: docType, folder: null, sorting: 'a', sort: 0, color: null, description: '', flags: {}, _key: `!folders!${fid}` });
    const _id = docId(pack, e.type, e.name);
    const doc = { _id, name: e.name, type: e.type, folder: fid, system: e.system, effects: [], flags: {}, _key: `!${coll}!${_id}` };
    if (docType === 'Actor') {
      // Embedded copies of core items (e.g. monster qualities); core effects are dropped rather than re-keyed.
      doc.items = (e.items ?? []).map((it) => {
        const iid = docId(_id, it.type, it.name);
        return { _id: iid, ...it, effects: [], flags: {}, _key: `!actors.items!${_id}.${iid}` };
      });
    }
    out.push(doc);
  }
  return [...folders.values(), ...out];
}

function writePack(pack, docs, root = SRC) {
  const dir = path.join(root, pack);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const seen = new Set();
  for (const d of docs) {
    if (seen.has(d._id)) throw new Error(`duplicate id ${d._id} (${d.name}) in ${pack}`);
    seen.add(d._id);
    const prefix = d._key.startsWith('!folders') ? '_folder-' : '';
    fs.writeFileSync(path.join(dir, `${prefix}${slugify(d.name)}-${d._id}.json`), `${JSON.stringify(d, null, 2)}\n`);
  }
}

/** The non-text fields of a system object, for the report (HTML fields hold book text: never printed). */
const mechanics = (sys) => Object.fromEntries(Object.entries(sys).filter(([, v]) => !(typeof v === 'string' && v.includes('<'))));

function generate(bookDir, id, label, sample, publish) {
  if (!bookDir || !id || !label) throw new Error('usage: generate <bookDir> --id <volume-id> --label "<label>" [--sample] [--public]');
  const { docs, skipped } = extract(bookDir, label);
  if (sample) {
    docs.actors = docs.actors.filter((d) => d.folder === 'Avalon').slice(0, 1);
    docs.items = docs.items.slice(0, 1);
  }
  const packs = [
    { name: `${id}-actors`, label: `${label} — PNG`, type: 'Actor', docs: docs.actors },
    { name: `${id}-items`, label: `${label} — Oggetti`, type: 'Item', docs: docs.items },
  ];

  if (publish) {
    // Published packs: sources in src/packs (versioned, compiled by tools/packs.mjs), declared in public/system.json.
    for (const p of packs) writePack(p.name, toSources(p.name, p.type, p.docs), 'src/packs');
  } else {
    fs.mkdirSync(ROOT, { recursive: true });
    const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : { packs: [], packFolders: [] };
    for (const p of packs) {
      writePack(p.name, toSources(p.name, p.type, p.docs));
      manifest.packs = manifest.packs.filter((x) => x.name !== p.name);
      manifest.packs.push({ name: p.name, label: p.label, path: `packs-private/${p.name}`, type: p.type, system: 'svnsea2e', ownership: { PLAYER: 'NONE', ASSISTANT: 'OWNER' } });
    }
    manifest.packFolders = manifest.packFolders.filter((f) => f.name !== label);
    manifest.packFolders.push({ name: label, sorting: 'm', packs: packs.map((p) => p.name) });
    fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  }

  // Names, types and numbers only: no book text in the console.
  for (const p of packs) {
    const byType = p.docs.reduce((a, d) => ({ ...a, [d.type]: (a[d.type] ?? 0) + 1 }), {});
    console.log(`${p.name}: ${JSON.stringify(byType)}`);
    for (const d of p.docs) {
      const items = d.items?.length ? ` items: ${d.items.map((i) => i.name).join(', ')}` : '';
      console.log(`  [${d.folder}] ${d.type} "${d.name}" ${JSON.stringify(mechanics(d.system))}${items}  default: ${d.defaults.join(', ') || '-'}`);
    }
  }
  for (const s of skipped) console.log(`skipped: ${s}`);
}

async function build() {
  if (!fs.existsSync(MANIFEST)) throw new Error(`${MANIFEST} not found: run "generate" first`);
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  for (const p of manifest.packs) {
    const out = path.join(ROOT, p.name);
    fs.rmSync(out, { recursive: true, force: true });
    await compilePack(path.join(SRC, p.name), out);
    console.log(`packed ${p.name}`);
  }
  // Foundry loads the system from dist/ (see link-package): copy the packs there and declare them
  // in dist/system.json only. vite build empties dist/, so rerun this after every build.
  const sysFile = path.join(DIST, 'system.json');
  if (!fs.existsSync(sysFile)) { console.log('dist/system.json not found: run "npm run build" first, then this again'); return; }
  const sys = JSON.parse(fs.readFileSync(sysFile, 'utf8'));
  const names = new Set(manifest.packs.map((p) => p.name));
  sys.packs = [...sys.packs.filter((p) => !names.has(p.name)), ...manifest.packs];
  const labels = new Set(manifest.packFolders.map((f) => f.name));
  sys.packFolders = [...(sys.packFolders ?? []).filter((f) => !labels.has(f.name)), ...manifest.packFolders];
  for (const p of manifest.packs) {
    const dest = path.join(DIST, p.path);
    fs.rmSync(dest, { recursive: true, force: true });
    fs.cpSync(path.join(ROOT, p.name), dest, { recursive: true });
  }
  fs.writeFileSync(sysFile, `${JSON.stringify(sys, null, 2)}\n`);
  console.log(`dist/system.json: ${manifest.packs.length} private packs declared (restart Foundry to load them)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, bookDir] = process.argv.slice(2);
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  if (mode === 'generate') generate(bookDir, arg('--id'), arg('--label'), process.argv.includes('--sample'), process.argv.includes('--public'));
  else if (mode === 'build') await build();
  else throw new Error('usage: node tools/private-packs.mjs generate|build');
}
