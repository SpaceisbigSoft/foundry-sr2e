/**
 * v0.99.5 C: the combat tracker in SR2e's look (the owner's exception to "one theme per window", 29 Nov 2026:
 * the WHOLE tracker, its sidebar tab and its pop-out). Everything sits under the body class sr2e-look-tracker,
 * uses palette variables only, and the pairs it relies on (the wound chips, the acting row) read in every theme.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { THEMES, PRESETS, palette, contrast, paletteVars } from '../rules/look.ts';
import { trackerPaletteCss, TRACKER_LOOK_CLASS, TRACKER_SCOPE } from '../applications/look.ts';

const read = (...p: string[]) => readFileSync(join(process.cwd(), ...p), 'utf8');
const ALL = read('public', 'style', 'sr2e.css');
const START = "/* ==== v0.99.5 C: the combat tracker in SR2e's look ==== */";
const END = '/* ==== end v0.99.5 C ==== */';
const BLOCK = ALL.slice(ALL.indexOf(START), ALL.indexOf(END) + END.length);
const BARE = BLOCK.replace(/\/\*[\s\S]*?\*\//g, '');

const topLevel = (sel: string) => { const out: string[] = []; let depth = 0; let cur = '';
  for (const ch of sel) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch; }
  out.push(cur); return out.map((x) => x.trim()).filter(Boolean); };
const selectors = [...BARE.matchAll(/(^|\})\s*([^{}@]+)\{/g)].map((m) => m[2]!.trim()).filter(Boolean);

describe('v0.99.5 C: the tracker block', () => {
  test('the block is there, once, and not empty', () => {
    assert.equal(ALL.split(START).length, 2);
    assert.equal(ALL.split(END).length, 2);
    assert.ok(selectors.length > 30);
  });

  test('every selector is under the body class and the tracker root', () => {
    for (const s of selectors) for (const part of topLevel(s)) {
      assert.match(part, /^body\.sr2e-look-tracker[.:\s]/, part);
      assert.ok(part.includes(':is(#combat, #combat-popout, .combat-sidebar)'), part);
    }
  });

  test('no hard-coded colours, no fades, no grey filters', () => {
    assert.ok(!/#[0-9a-f]{3,8}\b/i.test(BARE), 'a hex colour');
    assert.ok(!/\b(rgba?|hsla?)\(/i.test(BARE), 'an rgb/hsl colour');
    assert.ok(!/opacity:\s*0?\.\d/.test(BARE), 'an opacity fade');
    assert.ok(!/grayscale/.test(BARE), 'a grey filter');
    for (const v of BARE.matchAll(/var\((--[a-z0-9-]+)/g)) assert.match(v[1]!, /^--sr2e-/, v[1]);
  });

  test('every palette variable the block reads exists', () => {
    const known = new Set([...Object.keys(paletteVars(palette('street', 'cyan'))), '--sr2e-font-head', '--sr2e-font-body', '--sr2e-font-num']);
    for (const v of BARE.matchAll(/var\((--sr2e-[a-z0-9-]+)/g)) assert.ok(known.has(v[1]!), v[1]);
  });

  test('the whole tracker is styled: header, rows, footer, buttons, acting, delaying, defeated, banner, strip, chips', () => {
    for (const part of ['.combat-tracker-header', '.combat-controls', 'li.combatant', '.token-initiative', 'li.combatant:is(.active, .sr2e-acting)',
      'sr2e-delayed', 'li.sr2e-tracker-group', '.defeated', '.sr2e-pass-banner', '.sr2e-init-mode', '.sr2e-tracker-wound.sr2e-wound-L',
      '.sr2e-tracker-wound.sr2e-wound-M', '.sr2e-tracker-wound.sr2e-wound-S', '.sr2e-tracker-wound.sr2e-wound-D', '.sr2e-badge-fd',
      '.sr2e-group-tools', '.sr2e-group-badge', '.sr2e-tracker-pools', ':disabled', '> .window-header']) assert.ok(BARE.includes(part), part);
    assert.match(BARE, /body\.sr2e-look-tracker\.sr2e-theme-contrast/);
    assert.match(BARE, /body\.sr2e-look-tracker\.sr2e-reduced-motion/);
    // Unavailable buttons: solid edge, never dashed.
    assert.ok(!/dashed/.test(BARE));
  });
});

describe('v0.99.5 C: contrast in every theme', () => {
  const chips: Array<[string, (p: ReturnType<typeof palette>) => [string, string]]> = [
    ['L street ink on tint', (p) => [p.areas.street.ink, p.areas.street.tint]],
    ['M rigging ink on tint', (p) => [p.areas.rigging.ink, p.areas.rigging.tint]],
    ['S combat ink on tint', (p) => [p.areas.combat.ink, p.areas.combat.tint]],
    ['D window on danger', (p) => [p.window, p.danger]],
    ['acting row: combat ink on tint', (p) => [p.areas.combat.ink, p.areas.combat.tint]],
    ['delaying head: street text on window', (p) => [p.areas.street.text, p.window]],
    ['muted on window', (p) => [p.muted, p.window]],
    ['muted on raised', (p) => [p.muted, p.raised]],
    ['muted on sunk', (p) => [p.muted, p.sunk]],
    ['muted on chip (hovered row)', (p) => [p.muted, p.chip]],
    ['ink on chip', (p) => [p.text, p.chip]],
    ['accent ink on accent tint', (p) => [p.accentInk, p.accentTint]],
    ['danger on window (broken group)', (p) => [p.danger, p.window]],
    ['danger on raised (broken group in the tools)', (p) => [p.danger, p.raised]],
  ];
  for (const t of THEMES) for (const pr of PRESETS) test(`${t} / ${pr}`, () => {
    const p = palette(t, pr);
    const min = Math.max(4.5, p.textMin);
    for (const [what, pick] of chips) { const [a, b] = pick(p); assert.ok(contrast(a, b) >= min, `${what}: ${contrast(a, b).toFixed(2)} < ${min}`); }
    // The chip edges and the acting edge are visible (non-text, 3:1) against the row.
    assert.ok(contrast(p.areas.combat.base, p.window) >= 3, 'combat edge on window');
  });
});

describe('v0.99.5 C: the switch and the palette on the tracker', () => {
  test('applyLook sets the body class; a popped-out page copies it', () => {
    const src = read('src', 'module', 'applications', 'look.ts');
    assert.equal(TRACKER_LOOK_CLASS, 'sr2e-look-tracker');
    assert.match(src, /body\.classList\.add\(TRACKER_LOOK_CLASS\);/);
    assert.match(src, /body\.classList\.toggle\(TRACKER_LOOK_CLASS, main\.classList\.contains\(TRACKER_LOOK_CLASS\)\)/);
    assert.match(src, /style\.textContent = `\$\{paletteCss\(\)\}\\n\$\{trackerPaletteCss\(\)\}`;/);
  });

  test('the tracker gets the player\'s theme and preset, in the system layer', () => {
    const css = trackerPaletteCss();
    assert.match(css, /^@layer system \{/);
    assert.equal(TRACKER_SCOPE, ':is(#combat, #combat-popout, .combat-sidebar)');
    for (const t of THEMES) for (const pr of PRESETS) {
      const head = `body.sr2e-look-tracker.sr2e-theme-${t}.sr2e-preset-${pr} ${TRACKER_SCOPE} {`;
      const i = css.indexOf(head);
      assert.ok(i >= 0, head);
      const body = css.slice(i, css.indexOf('}', i));
      assert.ok(body.includes(`--sr2e-window: ${palette(t, pr).window};`), `${t}/${pr} window`);
      assert.ok(body.includes(`--sr2e-combat-tint: ${palette(t, pr).areas.combat.tint};`), `${t}/${pr} combat tint`);
    }
  });
});

describe('v0.99.5 review fixes', () => {
  test('rich text in the codex keeps its own headings (block A skips .sr2e-codex-desc)', () => {
    const css = readFileSync(join(process.cwd(), 'public', 'style', 'sr2e.css'), 'utf8');
    const a = css.slice(css.indexOf('/* ==== v0.99.5 A:'), css.indexOf('/* ==== end v0.99.5 A ===='));
    for (const m of a.matchAll(/\.sr2e-rich \*/g)) assert.equal(a.slice(m.index!, m.index! + 32), '.sr2e-rich *, .sr2e-codex-desc *');
  });
});

describe('v0.99.5 live check fixes', () => {
  test('the tracker\'s added parts never go into a popped-out window\'s title bar', () => {
    for (const f of ['chat.ts', 'initmode.ts', 'tokens.ts']) {
      const src = readFileSync(join(process.cwd(), 'src', 'module', 'applications', f), 'utf8');
      assert.ok(src.includes('header:not(.window-header)'), f);
      assert.ok(!/querySelector\('\.combat-tracker-header, header[,')]/.test(src), f);
    }
  });
  test('a wrapping tracker button grows; a greyed button is hatched; a bar click puts its tooltip away', () => {
    const css = readFileSync(join(process.cwd(), 'public', 'style', 'sr2e.css'), 'utf8');
    assert.match(css, /:is\(#combat, #combat-popout, \.combat-sidebar\) :is\(button, a\.button\):not\([^)]*\) \{ height: auto;/);
    assert.match(css, /background-image: repeating-linear-gradient\(135deg/);
    assert.ok(readFileSync(join(process.cwd(), 'src', 'module', 'applications', 'sheets935.ts'), 'utf8').includes('game?.tooltip?.deactivate?.()'));
  });
});
