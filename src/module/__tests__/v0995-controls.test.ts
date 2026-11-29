/**
 * v0.99.5 A (the owner, 29 Nov 2026, UI review part B): buttons in four kinds, one checkbox style, three heading levels.
 * Source scans of sr2e.css (block "v0.99.5 A: controls"), the templates and the HTML built in applications/.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (...p: string[]) => readFileSync(join(process.cwd(), ...p), 'utf8');
const ALL = read('public', 'style', 'sr2e.css');
const BLOCK = (() => { const i = ALL.indexOf('/* ==== v0.99.5 A: controls'); const j = ALL.indexOf('/* ==== end v0.99.5 A ==== */'); assert.ok(i > 0 && j > i); return ALL.slice(i, j); })();
const bare = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
/** The rules ({selector, body}) of a stylesheet piece, comments removed. */
const rules = (css: string) => [...bare(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), body: m[2]! }));

describe('buttons: four kinds', () => {
  test('primary: the accent tint and edge, for the marked class and the main actions', () => {
    const r = rules(BLOCK).find((x) => x.sel.includes('.sr2e-btn-primary') && /--button-border-color: var\(--sr2e-accent\)/.test(x.body) && x.sel.includes('.application.sr2e-look'));
    assert.ok(r, 'a primary rule in our windows');
    for (const s of ['.sr2e-roll-go', '.sr2e-add-go', '[data-action="wizNext"]', '[data-action="wizFinish"]', '[data-action="sbBuild"]']) assert.ok(r!.sel.includes(s), s);
    assert.match(r!.body, /--button-background-color: var\(--sr2e-accent-tint\)/);
    assert.match(r!.body, /--button-text-color: var\(--sr2e-accent-ink\)/);
  });

  test('quiet: no fill, no edge, text in the accent; Cancel and Later in a footer', () => {
    const r = rules(BLOCK).find((x) => x.sel.includes('.sr2e-btn-quiet') && /--button-border-color: transparent/.test(x.body) && x.sel.includes('.application.sr2e-look'));
    assert.ok(r);
    assert.ok(r!.sel.includes('.form-footer [data-action="cancel"]') && r!.sel.includes('.form-footer [data-action="later"]'));
    assert.match(r!.body, /text-transform: none/);
  });

  test('unavailable: window fill, muted text, a solid edge; no button rule anywhere is dashed', () => {
    const r = rules(BLOCK).find((x) => x.sel.includes('.sr2e-cant') && x.sel.includes('[aria-disabled="true"]') && x.sel.includes(':disabled') && x.sel.includes('.sr2e-disabled') && /border: 1px solid/.test(x.body));
    assert.ok(r, 'the one unavailable rule');
    assert.match(r!.body, /background: var\(--sr2e-window\); color: var\(--sr2e-muted\)/);
    for (const x of rules(ALL)) {
      if (!/dashed/.test(x.body)) continue;
      assert.ok(!/(^|[\s,(>])(button|a\.button)\b|\.sr2e-cant|\.sr2e-used/.test(x.sel), `a dashed button: ${x.sel}`);
    }
    // The checkbox's disabled edge too; the Overflow box keeps its dashed edge (it means something else).
    assert.match(ALL, /input:is\(\[type="checkbox"\], \[type="radio"\]\):disabled \{ border-style: solid;/);
    assert.match(ALL, /\.sr2e-cm-track\.sr2e-cm-overflow\.idle \{[^}]*border-style: dashed/);
    assert.match(ALL, /li\.chat-message\.sr2e-card\.whisper \{ border-style: dashed;/);
  });

  test('chat cards get the same unavailable look, and High contrast tells available from unavailable by the edge', () => {
    assert.ok(rules(BLOCK).some((x) => x.sel.includes('li.chat-message.sr2e-card') && x.sel.includes('.sr2e-cant') && /border: 1px solid var\(--sr2e-rule-strong\)/.test(x.body)));
    assert.ok(rules(BLOCK).some((x) => x.sel.startsWith('body.sr2e-theme-contrast') && /border-width: 2px/.test(x.body) && x.sel.includes('button')));
    assert.ok(rules(BLOCK).some((x) => x.sel.startsWith('body.sr2e-theme-contrast') && x.sel.includes('.sr2e-cant') && /border-color: var\(--sr2e-rule\)/.test(x.body)));
  });

  test('templates mark the main action and the minor one', () => {
    const t = (f: string) => read('public', 'templates', f);
    assert.match(t('creation-wizard.hbs'), /class="sr2e-btn-primary" data-action="wizNext"/);
    assert.match(t('creation-wizard.hbs'), /class="sr2e-btn-primary" data-action="wizFinish"/);
    assert.match(t('scene-builder.hbs'), /class="sr2e-primary sr2e-btn-primary" data-action="sbBuild"/);
    assert.match(t('add-window.hbs'), /class="sr2e-add-go sr2e-btn-primary"/);
    assert.match(t('new-entry.hbs'), /class="sr2e-btn-quiet" data-action="cancelEntry"/);
    assert.ok(read('src', 'module', 'applications', 'interface.ts').includes("ok.classList.add('sr2e-roll-go', 'sr2e-btn-primary');"));
  });
});

describe('one checkbox style', () => {
  test('the v0.93.4 rule stays the one look; this block adds none of its own', () => {
    assert.ok(!/appearance:\s*none/.test(bare(BLOCK)));
    for (const x of rules(BLOCK).filter((r) => /input:is\(\[type="checkbox"\]/.test(r.sel))) assert.ok(!/border|background/.test(x.body), x.sel);
  });

  test('a box in a label sits on the first line, the label at normal line height', () => {
    const r = rules(BLOCK).find((x) => x.sel.startsWith('.application.sr2e-look') && x.sel.includes('label:has(> input') && /align-items: flex-start/.test(x.body));
    assert.ok(r);
    assert.match(r!.body, /line-height: 1\.3/);
    assert.ok(rules(BLOCK).some((x) => x.sel.includes('label:has(> input') && /\) > input:is\(\[type="checkbox"\], \[type="radio"\]\)$/.test(x.sel) && /margin: max\(0px, calc\(\(1\.3em - 16px\) \/ 2\)\) 0 0/.test(x.body)));
  });

  test('the category chips are plain ticked labels; the crew Ready mark draws the same box', () => {
    assert.ok(rules(BLOCK).some((x) => x.sel.includes('.sr2e-add-groupchip') && /border: 0/.test(x.body) && /background: none/.test(x.body)));
    const crew = read('src', 'module', 'applications', 'crew942.ts');
    assert.ok(crew.includes('<span class="sr2e-fauxcheck" aria-hidden="true"></span>'));
    assert.ok(!crew.includes('fa-square-check'));
    const box = rules(BLOCK).find((x) => /\.sr2e-fauxcheck$/.test(x.sel));
    assert.ok(box);
    assert.match(box!.body, /border: var\(--sr2e-control-edge-width, 2px\) solid var\(--sr2e-control-edge/);
    assert.match(box!.body, /width: 16px; height: 16px/);
    assert.ok(rules(BLOCK).some((x) => x.sel.includes('[aria-pressed="true"] > .sr2e-fauxcheck') && /background: var\(--sr2e-accent\)/.test(x.body)));
  });
});

describe('three heading levels', () => {
  test('classes sr2e-h-section and sr2e-h-sub, mapped from the existing headings', () => {
    const sec = rules(BLOCK).find((x) => x.sel.includes('.sr2e-h-section') && /border-bottom: 1px solid color-mix\(in srgb, var\(--sr2e-area/.test(x.body));
    assert.ok(sec, 'the section: a rule in the area colour');
    for (const s of ['h2:not(.sr2e-rich *', '.sr2e-sheet:not(:has(.sr2e-tab)) > h3', '.sr2e-interp-list > h3']) assert.ok(sec!.sel.includes(s), s);
    assert.match(sec!.body, /color: var\(--sr2e-area-text, var\(--sr2e-ink\)\)/);
    const sub = rules(BLOCK).find((x) => x.sel.includes('.sr2e-h-sub') && /color: var\(--sr2e-muted\)/.test(x.body) && /font-size: 0\.75rem/.test(x.body));
    assert.ok(sub, 'the subsection: small muted capitals');
    for (const s of ['h3:not(.sr2e-rich *', 'h4:not(.sr2e-rich *', '.sr2e.sheet.item fieldset > legend']) assert.ok(sub!.sel.includes(s), s);
    assert.match(sub!.body, /border: 0/);
    // The subsection never takes the section's h3s (a sheet without tabs).
    assert.ok(sub!.sel.includes(':not(:where(.sr2e-h-section'));
  });

  test('one size for each level, whatever the window; nothing in a window is larger than the section', () => {
    const sizes = rules(BLOCK).filter((x) => x.sel.includes('.sr2e-h-section')).map((x) => x.body.match(/font-size: ([\d.]+)rem/)?.[1]).filter(Boolean).map(Number);
    assert.ok(sizes.length >= 1 && sizes.every((s) => s <= 0.95), String(sizes));
    // The item sheet's Attached box head and the old subhead keep no rule under them.
    assert.ok(ALL.includes('.application.sr2e-look fieldset.sr2e-nest942-box > h4 { font-size: 0.75rem;'));
    assert.ok(!/h3\.sr2e-subhead \{[^}]*dashed/.test(ALL));
  });
});
