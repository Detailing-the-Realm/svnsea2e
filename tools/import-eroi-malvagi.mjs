// Generate the "eroi-malvagi" Actor pack sources (src/packs/eroi-malvagi) from the
// "7th Sea — Eroi & Malvagi" JSON, then `node tools/packs.mjs build` compiles them.
//   node tools/import-eroi-malvagi.mjs "<path>/7th Sea - Eroi e Malvagi.json"
// Re-runnable: ids are derived from names, so rebuilding updates the same documents.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { slugify } from './packs.mjs';

const OUT = 'src/packs/eroi-malvagi';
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
// New Advantages from the book's Appendix (not in the core compendium): [cost, text].
const NEW_ADV = {
  'esecuzione perfetta': [2, "L'Eroe deve avere la capacità di eseguire Manovre da Duellante. L'Eroe sceglie una Manovra che conosce e potrà spendere un Punto Eroe invece di un Incremento per eseguirla. Tutte le altre regole relative alle Manovre si applicano normalmente (non è possibile eseguire la stessa Manovra per due Azioni consecutive, ecc.). Se l'effetto di una Manovra si basa sul numero di Incrementi spesi (come Affondo), eseguirla con questo Vantaggio conta come se si fossero spesi 0 Incrementi. Un Eroe può usare questo Vantaggio solo una volta per Round."],
  'duellante esperto': [3, "L'Eroe deve avere il Vantaggio Sala d'Armi. L'Eroe apprende un secondo Stile di Duello. Se acquisisce questo vantaggio di nuovo otterrà uno Stile di Duello aggiuntivo."],
  'studioso di lotta': [3, "L'Eroe apprende le Manovre Fendente, Parata e una terza a sua scelta non appartenente a uno Stile e potrà eseguirle come se fosse un Duellante. Il vantaggio Sala d'Armi gli costa solo 3 Punti."],
  'salvatore': [4, "Quando l'Eroe compie un Rischio volto direttamente a redimere un Malvagio potrà spendere un Punto Eroe invece di un Incremento per qualsiasi Azione. Se l'Azione dovesse richiedere Incrementi multipli occorrerà un solo Punto Eroe per compierla. Poiché non sta spendendo Incrementi, il turno rimarrà a lui, permettendogli di continuare ad agire finché gli restano Punti Eroe e le sue Azioni sono volte direttamente alla redenzione di un Malvagio."],
};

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

function buildItems(c, advByKey, warnings) {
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
      const [cost, text] = NEW_ADV[key] ?? [1, ''];
      if (!NEW_ADV[key]) warnings.push(`${c.nome}: Vantaggio "${v.nome}" non trovato nel compendium`);
      items.push({ name, type: 'advantage', system: {
        description: text ? `<p>${esc(text)}</p>` : `<p>Manuale Base p. ${esc(v.pagina)}</p>`,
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
export function buildPack(data, advantages) {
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
    const { items, notes } = buildItems(c, advByKey, warnings);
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

async function main(jsonPath) {
  if (!jsonPath) throw new Error('usage: node tools/import-eroi-malvagi.mjs <eroi-e-malvagi.json>');
  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const advantages = fs.readdirSync(ADV_DIR).map((f) => JSON.parse(fs.readFileSync(path.join(ADV_DIR, f), 'utf8')));
  const { folders, actors, warnings } = buildPack(data, advantages);
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const doc of [...folders, ...actors]) {
    const file = path.join(OUT, `${doc._key.startsWith('!folders') ? '_folder-' : ''}${slugify(doc.name)}.json`);
    if (fs.existsSync(file)) throw new Error(`file duplicato: ${file}`);
    fs.writeFileSync(file, `${JSON.stringify(doc, null, 2)}\n`);
  }
  console.log(`${actors.length} Actor (${data.eroi.length} Eroi, ${data.malvagi.length} Malvagi), ${folders.length} cartelle → ${OUT}`);
  if (warnings.length) console.warn(`Da verificare:\n- ${warnings.join('\n- ')}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
