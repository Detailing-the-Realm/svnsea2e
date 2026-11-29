// Design gates for the sheet redesign. Run after `vite build`:  node tools/check-design.mjs
// 1. classes JS/Foundry bind to still exist in templates
// 2. WCAG AA contrast of the token pairs actually used for text
// 3. every compiled CSS selector is scoped under a system root
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';

const walk = (d, ext) =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p, ext) : p.endsWith(ext) ? [p] : [];
  });
let failures = 0;
const fail = (msg) => (failures++, console.log('  FAIL ' + msg));

// ---- Gate 1: JS-bound classes ------------------------------------------------
console.log('Gate 1: JS/Foundry selectors');
const js = walk('src', '.js').filter((f) => !f.includes('test')).map((f) => readFileSync(f, 'utf8')).join('\n');
const hbs = walk('public/templates', '.hbs').map((f) => readFileSync(f, 'utf8')).join('\n');
const selectorStrings = [
  ...js.matchAll(/(?:find|querySelector(?:All)?|closest|hasClass|classList\.contains|navSelector|contentSelector|dragSelector|dropSelector)\s*[(:]\s*['"]([^'"]+)['"]/g),
].map((m) => m[1]);
// Foundry core binds these inside system templates.
const core = ['sheet-tabs', 'sheet-body', 'tab', 'editor', 'item', 'item-name', 'items-list'];
// toggled at runtime, or emitted by Foundry's {{editor}} helper, not literal in templates
const generatedByJs = new Set(['expanded', 'inventory-header', 'editor', 'item-summary']);
// data-role: ship.hbs writes data-{{k}} from role.dataset; data-message-id: Foundry core, on each chat message
const dynamicData = new Set(['data-role', 'data-message-id']);
const classes = new Set(core);
for (const s of selectorStrings) for (const m of s.matchAll(/\.([\w-]+)/g)) classes.add(m[1]);
const hbsClassAttr = [...hbs.matchAll(/class="([^"]*)"/g)].map((m) => m[1]).join(' ');
for (const c of classes) {
  if (generatedByJs.has(c)) continue;
  // `}` / `{` count as boundaries: class="sorte-card{{#if x}} is-x{{/if}}"
  if (!new RegExp(`(^|[\\s"}])${c}([\\s"{]|$)`).test(' ' + hbsClassAttr + ' ')) fail(`.${c} used by JS but absent from templates`);
}
// data-* attributes JS reads through dataset
for (const a of new Set([...js.matchAll(/dataset\.(\w+)/g)].map((m) => m[1]))) {
  const attr = 'data-' + a.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  if (!dynamicData.has(attr) && !hbs.includes(attr)) fail(`${attr} read by JS but absent from templates`);
}
console.log(`  checked ${classes.size} classes`);

// ---- Gate 3: scoping ---------------------------------------------------------
console.log('Gate 3: scoping');
const css = readFileSync('dist/svnsea2e.css', 'utf8');
const roots = /\.svnsea2e\b|\.svnsea2e-roll\b|#svnsea-toolbox\b|#svnsea-combat-hud\b/;
const root = postcss.parse(css);
let rules = 0;
root.walkRules((r) => {
  if (r.parent.type === 'atrule' && /keyframes/.test(r.parent.name)) return;
  for (const sel of r.selectors) {
    rules++;
    if (!roots.test(sel)) fail(`unscoped selector: ${sel}`);
  }
});
root.walkAtRules('font-face', () => fail('@font-face declared globally'));
console.log(`  checked ${rules} selectors`);

// ---- Gate 2: contrast ---------------------------------------------------------
console.log('Gate 2: WCAG contrast');
const block = (selRe) => {
  const vars = {};
  root.walkRules((r) => {
    if (!selRe.test(r.selector)) return;
    r.walkDecls(/^--ss-/, (d) => (vars[d.prop] = d.value));
  });
  return vars;
};
const light = block(/^\.svnsea2e,/);
const dark = { ...light, ...block(/theme-dark/) };
const parse = (v, vars) => {
  for (let i = 0; i < 5 && /var\(/.test(v); i++) v = v.replace(/var\((--[\w-]+)\)/g, (_, n) => vars[n]);
  let m = v.match(/^#([0-9a-f]{6})$/i);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1);
  m = v.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map(Number);
    return [p[0], p[1], p[2], p[3] ?? 1];
  }
  throw new Error('cannot parse colour ' + v);
};
const over = (fg, bg) => fg.slice(0, 3).map((c, i) => c * fg[3] + bg[i] * (1 - fg[3])).concat(1);
const lum = (c) =>
  c.slice(0, 3).reduce((s, v, i) => {
    v /= 255;
    v = v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    return s + v * [0.2126, 0.7152, 0.0722][i];
  }, 0);
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
// [foreground, background, minimum]: 4.5 text, 3 for large text / UI parts (WCAG 1.4.11)
const pairs = [
  ['--ss-text', '--ss-bg', 4.5],
  ['--ss-text', '--ss-surface', 4.5],
  ['--ss-text', '--ss-surface-alt', 4.5],
  ['--ss-text', '--ss-surface-hover', 4.5],
  ['--ss-text', '--ss-input-bg', 4.5],
  ['--ss-text-muted', '--ss-bg', 4.5],
  ['--ss-text-muted', '--ss-surface', 4.5],
  ['--ss-heading', '--ss-bg', 4.5],
  ['--ss-heading', '--ss-surface', 4.5],
  ['--ss-danger', '--ss-bg', 4.5],
  ['--ss-on-header', '--ss-header-bg', 4.5],
  ['--ss-pip-full', '--ss-bg', 3],
  ['--ss-pip-empty', '--ss-bg', 3],
  ['--ss-focus', '--ss-bg', 3],
  ['--ss-line-strong', '--ss-bg', 3],
];
for (const [name, vars] of [['light', light], ['dark', dark]]) {
  const page = parse(vars['--ss-bg'], vars);
  for (const [f, b, min] of pairs) {
    const bg = over(parse(vars[b], vars), page);
    const r = ratio(over(parse(vars[f], vars), bg), bg);
    const line = `${name} ${f} on ${b}: ${r.toFixed(2)} (min ${min})`;
    r < min ? fail(line) : console.log('  ok   ' + line);
  }
}

console.log(failures ? `\n${failures} failure(s)` : '\nall gates pass');
process.exit(failures ? 1 : 0);
