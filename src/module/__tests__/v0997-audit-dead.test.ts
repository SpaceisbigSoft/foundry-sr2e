/**
 * v0.99.7 audit (DEAD): dead code taken out, and the one GM-panel action that had no button given one.
 * Source checks, as the template and wiring tests elsewhere do (the GM panel needs Foundry to render).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');
const EN = JSON.parse(read('public', 'lang', 'en.json'));
const key = (k: string): unknown => k.split('.').reduce<any>((o, p) => (o == null ? undefined : o[p]), EN);
const TEMPLATES = readdirSync(join(root, 'public', 'templates')).filter((f) => f.endsWith('.hbs')).map((f) => read('public', 'templates', f)).join('\n');

describe('v0.99.7 audit DEAD-4: the catalogue move button', () => {
  test('the Setup tab shows "Move it into the compendium now" while the catalogue is still in the old setting', () => {
    const hbs = read('public', 'templates', 'gm-panel.hbs');
    const m = hbs.match(/\{\{#unless catalogue942\.inPack\}\}([\s\S]*?)\{\{\/unless\}\}/);
    assert.ok(m, 'a block shown only while the catalogue is not in its compendium');
    assert.match(m![1]!, /data-action="exportTemplates"/);
    assert.match(m![1]!, /sr2eT "SR2E\.Catalogue942\.moveNow"/);
    assert.equal(typeof key('SR2E.Catalogue942.moveNow'), 'string');
  });
  test('the action moves it and redraws the panel', () => {
    const ui = read('src', 'module', 'applications', 'ui.ts');
    assert.match(ui, /exportTemplates: function \(this: SR2GmPanel\) \{ void exportTemplatesToCompendium\(\)\.then\(\(\) => this\.render\(\)\); \}/);
  });
});

describe('v0.99.7 audit DEAD-1: the old catalogue and Obsidian windows are gone (Import a file… does both)', () => {
  test('no action, function or emitter is left', () => {
    const cat = read('src', 'module', 'applications', 'catalogue.ts');
    for (const name of ['catImport:', 'catObsidian:', 'importCatalogueDialog', 'importObsidianDialog', 'readNoteFiles']) assert.ok(!cat.includes(name), name);
    assert.match(cat, /catImportFile: \(\) => once\('catImportFile', importFileDialog\)/);
    assert.ok(!/data-action="cat(Import|Obsidian)"/.test(TEMPLATES));
    assert.match(TEMPLATES, /data-action="catImportFile"/);
  });
  test('their lang keys went with them; the ones Import a file… shares stay', () => {
    for (const k of ['SR2E.Obsidian997.title', 'SR2E.Obsidian997.intro', 'SR2E.Dialog.Catalogue.loadACatalogueFile', 'SR2E.Notify.Catalogue.theFileHasNothingToLoad', 'SR2E.Card.Catalogue']) {
      assert.equal(key(k), undefined, k);
    }
    for (const k of ['SR2E.Obsidian997.critters', 'SR2E.Obsidian997.load', 'SR2E.Dialog.Catalogue.replaceIt', 'SR2E.Notify.Catalogue.loadingTheCatalogue']) {
      assert.equal(typeof key(k), 'string', k);
    }
  });
});

describe('v0.99.7 audit DEAD-6/12: CSS for classes nothing renders, one-off scripts', () => {
  test('no rule for .sr2e-pools, .sr2e-pool, .sr2e-pass, .sr2e-chip-meta or the .sr2e-muted class', () => {
    const css = read('public', 'style', 'sr2e.css');
    for (const c of ['sr2e-pools', 'sr2e-pool', 'sr2e-pass', 'sr2e-chip-meta', 'sr2e-muted']) {
      assert.ok(!new RegExp(`\\.${c}(?![\\w-])`).test(css), c);
    }
    assert.match(css, /var\(--sr2e-muted\)/, 'the colour variable stays');
    assert.match(css, /\.sr2e-tracker-pools/);
  });
  test('the three one-off scripts are gone', () => {
    for (const f of ['i18n-settings.py', 'skillweb-core69.py', 'preview-tokens.ts']) assert.equal(existsSync(join(root, 'scripts', f)), false, f);
  });
});

describe('v0.99.7 audit DEAD-13: old reviews and test plans live in docs/archive', () => {
  test('none left in docs/, all in docs/archive/ with a README; the comments point there', () => {
    assert.deepEqual(readdirSync(join(root, 'docs')).filter((f) => /^(REVIEW|TESTPLAN)-.*\.md$/.test(f)), []);
    const archived = readdirSync(join(root, 'docs', 'archive'));
    assert.ok(archived.includes('README.md') && archived.includes('REVIEW-v0.69.md') && archived.includes('TESTPLAN-v0.99.0.md'));
    assert.match(read('src', 'module', 'rules', 'config70.ts'), /docs\/archive\/REVIEW-v0\.69\.md/);
    assert.match(read('docs', 'AUTOMATION.md'), /docs\/archive\/REVIEW-v0\.92\.3\.md/);
  });
});
