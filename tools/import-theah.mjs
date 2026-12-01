// Compendium sources built at runtime from the user's Markdown conversion of a 7th Sea "Nazioni di Théah" volume;
// the book text is read from the .md files, never stored in this script.
//   node tools/import-theah.mjs <bookDir> --id theah-v1 --label "Nazioni di Théah vol. 1" [--sample]
//     → src/packs/<id>-actors, <id>-items (published: declare them in public/system.json)
//   node tools/import-theah.mjs <bookDir> --id theah-v2 --label "Nazioni di Théah vol. 2" --private [--sample]
//     → packs-private/_source (git-ignored), declared in packs-private/system.private.json
//   node tools/import-theah.mjs --build-private (part of `npm run build`)
//     → compiles packs-private/_source into dist/packs-private and declares them in dist/system.json only
// Mechanical fields are filled only where the book states them; everything else keeps the data model default.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { compilePack } from '@foundryvtt/foundryvtt-cli';
import { slugify } from './packs.mjs';

const PRIVATE = 'packs-private';
const PRIVATE_SRC = path.join(PRIVATE, '_source');
const PRIVATE_MANIFEST = path.join(PRIVATE, 'system.private.json');
const DIST = 'dist';

// Chapter file → nation key of SVNSEA2E.nations (vol. 1 and vol. 2 chapters).
const NATION_FILES = {
  Avalon: 'avalon', Castille: 'castille', Montaigne: 'montaigne', Vestenmennavenjar: 'vesten',
  Eisen: 'eisen', 'Confederazione-Sarmatiana': 'sarmatia', Ussura: 'ussura', Vodacce: 'vodacce',
};
const NATION_LABELS = {
  avalon: 'Avalon', castille: 'Castille', montaigne: 'Montaigne', vesten: 'Vestenmennavenjar',
  eisen: 'Eisen', sarmatia: 'Confederazione Sarmatiana', ussura: 'Ussura', vodacce: 'Vodacce',
};
/** The nation chapters present in the book folder, as [file, nation]. */
const chapters = (files) => Object.entries(NATION_FILES)
  .map(([key, nation]) => [files.find((f) => f.normalize('NFC').endsWith(`-${key}.md`)), nation])
  .filter(([f]) => f);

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
    if (s.level <= 2) { inside = h2.test(s.title); current = null; continue; }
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
const NATION_WORDS = { avalon: 'avalon', inismore: 'inismore', highland: 'highland', castille: 'castille', montaigne: 'montaigne', vesten: 'vesten', eisen: 'eisen', sarmatia: 'sarmatia', ussura: 'ussura', vodacce: 'vodacce' };
const FOLDER_OF = { ...NATION_LABELS, inismore: 'Inismore', highland: 'Marche delle Highland', gisles: 'Isole Incantate' };
const UNSURE = 'Nazione non certa';
// Nazioni di Théah vol. 1: backgrounds the page conversion moved away from their "Background di X" heading, with
// the nation their own text gives them. Names only.
const BACKGROUND_NATIONS = {
  BOTICARIO: 'castille', 'CONSERVATORE REALE': 'avalon', 'NAVIGATORE DELLE SHANNAGARY': 'highland',
  'LA JOVEN PROMESA': 'castille', 'SABUESO REAL': 'castille', TERCIO: 'castille',
};

/** A leftover that is one known name written differently: each of its 4+ letter words is in exactly one name. */
export function fuzzyName(rest, names) {
  const words = (s) => norm(s).split(/[^\p{L}']+/u).filter((w) => w.length >= 4);
  const want = words(rest);
  if (!want.length) return null;
  const hits = names.filter((n) => { const have = new Set(words(n)); return want.every((w) => have.has(w)); });
  return hits.length === 1 ? hits[0] : null;
}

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
const isGroup = (t) => /^(I|Il|La|Le|Lo|Los|Las|El|Gli)\s/.test(t) || /^\p{Lu}\p{Ll}+i$/u.test(t);
// Groups whose `####` entries are each one person (names only). Other groups mix people with rules and story hooks.
const GROUPS_OF_PEOPLE = new Set(['gli eisenfürsten']);

function personalities(files, bookDir, out) {
  for (const [file, nation] of chapters(files)) {
    const hero = (title, body) => out.actors.push({ folder: NATION_LABELS[nation], name: displayName(title), type: 'hero', system: { nation, concept: mdToHtml(body) }, defaults: HERO_DEFAULTS });
    for (const e of entriesUnder(parseSections(read(bookDir, file)), /^Personalit/, 3)) {
      if (!isGroup(e.title)) { hero(e.title, e.body); continue; }
      out.skipped.push(`hero "${e.title}": a group, not one person`);
      if (!GROUPS_OF_PEOPLE.has(norm(e.title))) continue;
      // Its `####` entries are its members; an ALL-CAPS heading belongs to the member above it, a group heading
      // ends the member.
      let member = null;
      const members = [];
      for (const s of parseSections(e.body.join('\n')).filter((x) => x.level === 4)) {
        if (isCaps(s.title)) { member?.body.push('', `#### ${s.title}`, '', ...s.lines); continue; }
        if (isGroup(s.title)) { member = null; out.skipped.push(`hero "${s.title}": a group, not one person`); continue; }
        member = { title: s.title, body: [...s.lines] };
        members.push(member);
      }
      for (const m of members) hero(m.title, m.body);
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
  for (const [file, nation] of chapters(files)) {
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
        if (/\bSquadr[ae]\b(?! di Mostri)/.test(sentence)) { out.skipped.push(`brute squad (${label}): not a monster`); continue; }
        if (taken.has(named.j)) { out.skipped.push(`monster (${label}): "${named.x.title}" already has stats`); continue; }
        taken.add(named.j);
        const influence = /\bInfluenza (\d+)/.exec(sentence);
        // "da Forza 5 a 7": a range, not a value
        const ranged = new RegExp(`Forza ${m[1]} a \\d`).test(sentence);
        const defaults = ['wounds', 'dwounds', 'fear (derived only by Terrificante)', 'age', 'religion', 'reputation', 'languages', 'equipment'];
        if (ranged) defaults.push('traits.strength (the book gives a range)');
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
            traits: { ...(ranged ? {} : { strength: { value: Number(m[1]) } }), ...(influence ? { influence: { value: Number(influence[1]) } } : {}) },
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
  for (const [file, nation] of chapters(files)) {
    let current = null;
    for (const e of entriesUnder(parseSections(read(bookDir, file)), /^Societ/, 4)) {
      if (/^Favore\b/.test(e.title)) { if (current) current.system.earnfavor = mdToHtml(e.body); continue; }
      if (e.title.split('/').every((part) => core.has(key(part)))) { current = null; continue; }
      // The same heading twice in a row is one society that the conversion split: its text joins the first.
      const prev = out.items.at(-1);
      if (prev?.type === 'secretsociety' && prev.name === displayName(e.title) && prev.folder === NATION_LABELS[nation]) {
        prev.system.description += mdToHtml(e.body);
        continue;
      }
      current = { folder: NATION_LABELS[nation], name: displayName(e.title), type: 'secretsociety', system: { description: mdToHtml(e.body) }, defaults: ['concern', 'callupon', 'favor'] };
      out.items.push(current);
    }
  }
  for (const s of out.items.filter((i) => i.type === 'secretsociety' && !i.system.earnfavor)) s.defaults.push('earnfavor');
}

/** Duel styles: each "Bonus di Stile: X" pairs with the neighbouring entry X names, else the one before it. */
function duelStyles(files, bookDir, out, label) {
  const core = new Set(corePack('duel-styles').map((d) => norm(d.name)));
  for (const [file, nation] of chapters(files)) {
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

// Sorcery list headings → [sorctype, sorccat, sorcsubcat]. Sections without such a heading (Sanderis, Dar Matushki,
// Sorte in vol. 2) only explain rules and give no entries.
const SORCERY_LISTS = [
  [/^Unguenti Maggiori$/, ['hex', 'unguents', 'major']],
  [/^Unguenti Minori$/, ['hex', 'unguents', 'minor']],
  [/^Doni$/, ['tura', 'gift', '']],
  [/^Compiti$/, ['tura', 'task', '']],
];
const SORCERY_SECTIONS = /^(Hexenwerk|Sanderis|Dar Matushki|Tocco di Tur|Sorte|Glamour|Porte|Alquimia|Galdr)\b/;

/**
 * Sorcery entries: the `####` after a list heading, until the next list heading, a title seen before (the book's
 * worked examples repeat them), an italic sub-heading or ALL-CAPS box, or the end of the section.
 */
function sorcery(files, bookDir, out, label) {
  const core = new Set(corePack('sorcery').map((d) => norm(d.name)));
  for (const [file] of chapters(files)) {
    let section = null;
    let list = null;
    let seen = new Set();
    let found = 0;
    const close = () => { if (section && !found) out.skipped.push(`sorcery "${section}": rules only, no list of entries`); };
    for (const s of parseSections(read(bookDir, file))) {
      if (s.level <= 2) {
        close();
        section = s.level === 2 && SORCERY_SECTIONS.test(s.title) ? s.title : null;
        list = null; seen = new Set(); found = 0;
        continue;
      }
      if (!section || s.level !== 4) continue;
      const head = SORCERY_LISTS.find(([re]) => re.test(s.title));
      if (head) { list = head[1]; found++; continue; }
      if (!list) continue;
      if (seen.has(norm(s.title)) || /^_/.test(s.title) || isCaps(s.title)) { list = null; continue; }
      seen.add(norm(s.title));
      const name = displayName(s.title);
      if (core.has(norm(name))) { out.skipped.push(`sorcery "${name}": already in the core pack`); continue; }
      const [sorctype, sorccat, sorcsubcat] = list;
      const defaults = ['sorcdur', 'heroPointCost'];
      if (!sorcsubcat) defaults.push('sorcsubcat');
      out.items.push({ folder: 'Stregoneria', name, type: 'sorcery', system: { description: mdToHtml(s.lines), infosource: label, sorctype, sorccat, ...(sorcsubcat ? { sorcsubcat } : {}) }, defaults });
    }
    close();
  }
}

/**
 * Appendix backgrounds. Every `####` is a sibling: "Background di X" opens a nation block, ALL-CAPS titles are
 * backgrounds, Peculiarità opens a quirk of the background before it, and Abilità/Vantaggi belong to that quirk.
 * The page conversion sometimes moves a background's quirk under another one: a background's second quirk goes,
 * in order, to a background left without one. A block with such a mix-up gives its backgrounds no nation unless
 * BACKGROUND_NATIONS names it; the Isole Incantate are the system's Glamour Isles region ("gisles").
 */
function backgrounds(sections, out, label, knownAdvantages) {
  const coreBackgrounds = new Set(corePack('backgrounds').map((d) => norm(d.name)));
  let inside = false;
  const entries = [];
  let block = null;
  for (const s of sections) {
    if (s.level <= 2) { inside = /^Nuovi Background/.test(s.title); continue; }
    if (!inside || s.level !== 4) continue;
    const g = /^Background (?:di|delle|del|della)\s+(.+)$/.exec(s.title);
    if (g) { block = { title: g[1], entries: [] }; continue; }
    if (!block) continue;
    if (isCaps(s.title) && !/^(PECULIARIT|ABILIT|VANTAGG)/.test(s.title)) {
      const e = { title: s.title, intro: [...s.lines], quirks: [], block };
      block.entries.push(e);
      entries.push(e);
    } else if (block.entries.length) {
      const e = block.entries.at(-1);
      if (/^Peculiarit/.test(s.title)) e.quirks.push({ lines: [...s.lines], tail: [] });
      else e.quirks.at(-1)?.tail.push(s.title, ...s.lines);
    }
  }
  const nationOf = (b) => {
    if (/isole incantate/.test(norm(b.title))) return 'gisles';
    const words = norm(b.title).split(/\s+/);
    const nations = Object.keys(NATION_WORDS).filter((n) => words.some((w) => w.startsWith(n)));
    return nations.length === 1 && b.entries.every((e) => e.quirks.length === 1) ? nations[0] : null;
  };
  const blockNation = new Map(entries.map((e) => [e.block, nationOf(e.block)]));
  const extras = entries.flatMap((e) => e.quirks.slice(1));
  for (const e of entries) e.quirks = e.quirks.slice(0, 1);
  for (const e of entries.filter((x) => !x.quirks.length)) if (extras.length) e.quirks = [extras.shift()];
  if (extras.length) out.skipped.push(`backgrounds: ${extras.length} Peculiarità with no background to give it to`);

  for (const e of entries) {
    const defaults = [];
    const nation = BACKGROUND_NATIONS[e.title] ?? blockNation.get(e.block);
    const system = { description: mdToHtml(e.intro.filter((l) => !l.startsWith('|'))), infosource: label };
    if (nation) system.nation = nation; else defaults.push('nation');
    const quirk = e.quirks[0];
    const lines = quirk?.lines ?? [];
    const prose = lines.filter((l) => !l.startsWith('|')).join('\n').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    const table = [...lines, ...e.intro].filter((l) => l.startsWith('|') && !/^\|[\s|:-]+\|$/.test(l) && !/^\|\s*Vantaggi/.test(l));
    if (prose.length) system.quirk = mdToHtml([prose[0]]);
    else defaults.push('quirk');
    let adv = null;
    let skills = null;
    if (table.length) {
      const cols = table.map((r) => r.replace(/^\||\|\s*$/g, '').split('|'));
      adv = takeNames(cols.map((c) => c[0] ?? '').join(' '), knownAdvantages);
      skills = takeNames(cols.map((c) => c[1] ?? '').join(' '), Object.keys(SKILLS));
    } else if (quirk) {
      // No table: advantage and skill names run together after the quirk ("Vantaggi Abilità …").
      const line = [...prose.slice(1), ...quirk.tail].join(' ').replace(/(^|\s)(Vantaggi|Abilità)(?=\s|$)/g, ' ');
      const a = takeNames(line, knownAdvantages);
      skills = takeNames(a.rest, Object.keys(SKILLS));
      adv = { found: a.found, rest: skills.rest };
    }
    // A name the book spells differently in the table ("Tutto è un'Arma…" for "Tutto Puo' Essere un'Arma…")
    const alias = adv?.rest && fuzzyName(adv.rest, knownAdvantages);
    if (alias) adv = { found: [...adv.found, alias], rest: '' };
    if (skills && !skills.rest && skills.found.length === 5 && new Set(skills.found).size === 5) system.skills = skills.found.map((s) => SKILLS[s]);
    else defaults.push('skills');
    if (adv && !adv.rest && adv.found.length) system.advantages = adv.found;
    else defaults.push('advantages');
    const name = displayName(e.title);
    if (coreBackgrounds.has(norm(name))) { out.skipped.push(`background "${name}": already in the core pack`); continue; }
    out.items.push({ folder: nation ? `Background — ${FOLDER_OF[nation]}` : `Background — ${UNSURE}`, name, type: 'background', system, defaults });
  }
}

/** Every document this volume produces, plus a report of what was skipped. */
export function extract(bookDir, label) {
  const files = fs.readdirSync(bookDir);
  const out = { actors: [], items: [], skipped: [] };
  for (const [key] of Object.entries(NATION_FILES)) {
    if (!files.some((f) => f.normalize('NFC').endsWith(`-${key}.md`))) out.skipped.push(`${key}: chapter file not found`);
  }

  personalities(files, bookDir, out);
  creatures(files, bookDir, out);
  societies(files, bookDir, out);
  duelStyles(files, bookDir, out, label);
  sorcery(files, bookDir, out, label);

  // Vol. 1 keeps new backgrounds and advantages in one Appendice; vol. 2 has a file for each.
  const appendix = files.find((f) => /-Appendice\.md$/.test(f));
  const extras = files.filter((f) => /-Nuovi-(Background|Vantaggi)\.md$/.test(f.normalize('NFC')));
  const parts = appendix ? [appendix] : extras;
  if (parts.length) {
    const source = appendix ? `${label}, Appendice` : label;
    const sections = parts.flatMap((f) => parseSections(read(bookDir, f)));
    // "Nuovi Vantaggi": `#### Vantaggi da N Punt…` sets the cost of the entries that follow.
    const coreAdv = new Set(corePack('advantages').map((d) => norm(d.name)));
    let cost = null;
    for (const e of entriesUnder(sections, /^Nuovi Vantaggi/, 4)) {
      const c = /^Vantaggi?o? da (\d+) Punt/i.exec(e.title);
      if (c) { cost = Number(c[1]); continue; }
      if (/^Nuovi Vantaggi/.test(e.title)) continue; // vol. 2 repeats the chapter title as a `####`
      const name = displayName(e.title);
      if (coreAdv.has(norm(name))) { out.skipped.push(`advantage "${name}": already in the core pack`); continue; }
      const defaults = ['cost.reducecost', 'cost.reducedFor', 'knack', 'innate'];
      if (cost === null) defaults.push('cost.normal');
      out.items.push({
        folder: 'Vantaggi',
        name,
        type: 'advantage',
        system: { description: mdToHtml(e.body), infosource: source, ...(cost === null ? {} : { cost: { normal: cost } }) },
        defaults,
      });
    }
    const coreNames = corePack('advantages').map((d) => d.name);
    const newNames = out.items.filter((i) => i.type === 'advantage').map((i) => i.name);
    backgrounds(sections, out, source, [...coreNames, ...newNames]);
  } else out.skipped.push('backgrounds and advantages: no Appendice or Nuovi-Background/Nuovi-Vantaggi file');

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

function writePack(root, pack, docs) {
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

function generate(bookDir, id, label, { sample, priv }) {
  if (!bookDir || !id || !label) throw new Error('usage: node tools/import-theah.mjs <bookDir> --id <volume-id> --label "<label>" [--private] [--sample]');
  const { docs, skipped } = extract(bookDir, label);
  if (sample) {
    // One NPC of the book's first nation chapter and one advantage.
    docs.actors = docs.actors.filter((d) => d.type === 'hero' && d.folder === docs.actors[0]?.folder).slice(0, 1);
    docs.items = docs.items.filter((d) => d.type === 'advantage').slice(0, 1);
  }
  const packs = [
    { name: `${id}-actors`, label: `${label} — PNG`, type: 'Actor', docs: docs.actors },
    { name: `${id}-items`, label: `${label} — Oggetti`, type: 'Item', docs: docs.items },
  ];
  for (const p of packs) writePack(priv ? PRIVATE_SRC : 'src/packs', p.name, toSources(p.name, p.type, p.docs));
  if (priv) {
    const manifest = fs.existsSync(PRIVATE_MANIFEST) ? JSON.parse(fs.readFileSync(PRIVATE_MANIFEST, 'utf8')) : { packs: [], packFolders: [] };
    const names = new Set(packs.map((p) => p.name));
    manifest.packs = [
      ...manifest.packs.filter((x) => !names.has(x.name)),
      ...packs.map((p) => ({ name: p.name, label: p.label, path: `${PRIVATE}/${p.name}`, type: p.type, system: 'svnsea2e', ownership: { PLAYER: 'NONE', ASSISTANT: 'OWNER' } })),
    ];
    manifest.packFolders = [...manifest.packFolders.filter((f) => f.name !== label), { name: label, sorting: 'm', packs: [...names] }];
    fs.writeFileSync(PRIVATE_MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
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

/**
 * Compile the private packs into dist/packs-private and declare them in dist/system.json only (Foundry loads the
 * system from dist/). public/system.json and the repo never mention them. No manifest (e.g. CI) → nothing to do.
 */
async function buildPrivate() {
  if (!fs.existsSync(PRIVATE_MANIFEST)) return console.log('no private packs');
  const sysFile = path.join(DIST, 'system.json');
  if (!fs.existsSync(sysFile)) throw new Error('dist/system.json not found: run "npm run build"');
  const manifest = JSON.parse(fs.readFileSync(PRIVATE_MANIFEST, 'utf8'));
  for (const p of manifest.packs) {
    const out = path.join(PRIVATE, p.name);
    fs.rmSync(out, { recursive: true, force: true });
    await compilePack(path.join(PRIVATE_SRC, p.name), out);
    const dest = path.join(DIST, p.path);
    fs.rmSync(dest, { recursive: true, force: true });
    fs.cpSync(out, dest, { recursive: true });
    console.log(`packed ${p.name} (private)`);
  }
  const sys = JSON.parse(fs.readFileSync(sysFile, 'utf8'));
  const names = new Set(manifest.packs.map((p) => p.name));
  const labels = new Set(manifest.packFolders.map((f) => f.name));
  sys.packs = [...sys.packs.filter((p) => !names.has(p.name)), ...manifest.packs];
  sys.packFolders = [...(sys.packFolders ?? []).filter((f) => !labels.has(f.name)), ...manifest.packFolders];
  fs.writeFileSync(sysFile, `${JSON.stringify(sys, null, 2)}\n`);
  console.log(`dist/system.json: ${names.size} private packs declared (restart Foundry to load them)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  if (process.argv.includes('--build-private')) await buildPrivate();
  else generate(process.argv[2], arg('--id'), arg('--label'), { sample: process.argv.includes('--sample'), priv: process.argv.includes('--private') });
}
