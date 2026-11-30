/**
 * 0.99.7 (tours): the tours point at real things. Every step's target selector names a class or attribute that a
 * template or the code's own class strings has; every sheet `tab` and GM `gmTab` id is a real tab or view; the texts
 * use the real labels (Armory, History). The campaign tour's steps (applications/campaign.ts) are checked the same way
 * (the loop copes with none). Also the new world's welcome (migrations.ts), the Setup view's Getting started and
 * house-rules/initiative row, the guide's Tours button and the tooltip directions.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tooltipDirectionFor } from '../applications/tourtypes.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8');
const src = (f: string) => read('src', 'module', 'applications', f);
const lang = JSON.parse(read('public', 'lang', 'en.json'));
const flat: Record<string, string> = {};
(function walk(o: any, p: string) { for (const [k, v] of Object.entries(o)) { const q = p ? `${p}.${k}` : k; if (v && typeof v === 'object') walk(v, q); else flat[q] = String(v); } })(lang, '');

const TPL_DIR = join(ROOT, 'public', 'templates');
const templates = readdirSync(TPL_DIR).filter((f) => f.endsWith('.hbs')).map((f) => readFileSync(join(TPL_DIR, f), 'utf8')).join('\n');
const tsFiles = (d: string, out: string[] = []): string[] => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) { if (f !== '__tests__') tsFiles(p, out); } else if (/\.(ts|js|mjs)$/.test(f)) out.push(p);
  }
  return out;
};
/** The code's class strings: every line that sets className / classList / class="…". */
const classLines = tsFiles(join(ROOT, 'src')).flatMap((f) => readFileSync(f, 'utf8').split('\n')).filter((l) => /className|classList|class=/.test(l)).join('\n');

interface StepSrc { file: string; id: string; target: string; tab: string; gmTab: string; window: string }
/** The steps written in a file: each `{ id: '…', …}` object up to the next one (targets, tabs and windows as literals). */
function stepsIn(file: string, from: string): StepSrc[] {
  const s = src(file);
  const start = s.indexOf(from);
  if (start < 0) return [];
  const end = s.indexOf('\n];', start);
  const body = s.slice(start, end < 0 ? undefined : end);
  const chunks = body.split(/\n\s*\{\s*id:\s*/).slice(1);
  const lit = (c: string, name: string) => new RegExp(`\\b${name}:\\s*(['"\`])((?:(?!\\1).)*)\\1`).exec(c)?.[2] ?? '';
  return chunks.map((c) => ({ file, id: /^['"`]([^'"`]+)/.exec(c)?.[1] ?? '?', target: lit(c, 'target'), tab: lit(c, 'tab'), gmTab: lit(c, 'gmTab'), window: lit(c, 'window') }));
}

const SHEET = stepsIn('tours.ts', 'const SHEET_STEPS');
const GM = stepsIn('tours.ts', 'const GM_STEPS');
const ADD = stepsIn('tours.ts', 'const ADD_STEPS');
const CAMPAIGN = stepsIn('campaign.ts', 'CAMPAIGN_STEPS');
const tourWindow = (st: StepSrc) => st.window || (SHEET.includes(st) ? 'sheet' : ADD.includes(st) ? 'add' : 'gm');

describe('0.99.7 the tours aim at real things (M8)', () => {
  test('the step lists are found (the campaign tour may still be empty)', () => {
    assert.ok(SHEET.length >= 8 && GM.length >= 12 && ADD.length >= 6, `${SHEET.length} ${GM.length} ${ADD.length}`);
    assert.ok(Array.isArray(CAMPAIGN));
  });

  test('every target names a class or attribute a template or the code has', () => {
    const missing: string[] = [];
    for (const st of [...SHEET, ...GM, ...ADD, ...CAMPAIGN]) {
      const sidebar = tourWindow(st) === 'sidebar';
      for (const part of st.target.split(',').map((x) => x.trim()).filter(Boolean)) {
        for (const m of part.matchAll(/\.([\w-]+)/g)) {
          const c = m[1]!;
          // A sidebar step may aim at Foundry's own parts; only the system's classes are checked there.
          if (sidebar && !c.startsWith('sr2e-')) continue;
          const re = new RegExp(`(class=["'][^"']*|class(Name|List)[^\\n]*)(?<![\\w-])${c.replace(/-/g, '\\-')}(?![\\w-])`);
          if (!re.test(templates) && !re.test(classLines)) missing.push(`${st.file} ${st.id}: .${c}`);
        }
        for (const m of part.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) {
          const [, attr, value] = m;
          if (!templates.includes(`${attr}=`) && !classLines.includes(attr!)) missing.push(`${st.file} ${st.id}: [${attr}]`);
          // A fixed value (not a tab id, checked below) must be written somewhere as it is.
          if (value && attr !== 'data-tab' && attr !== 'data-type' && !templates.includes(`${attr}="${value}"`)) missing.push(`${st.file} ${st.id}: [${attr}="${value}"]`);
        }
      }
    }
    assert.deepEqual(missing, []);
  });

  test('every sheet tab and GM tab id is real; a data-tab in a target is a real tab', () => {
    const sheets = read('src', 'module', 'applications', 'sheets.ts');
    const layout = sheets.slice(sheets.indexOf('function sheetLayout('), sheets.indexOf('const activeTab', sheets.indexOf('function sheetLayout(')));
    const sheetTabs = new Set([...layout.matchAll(/id: "(\w+)", label: tx\('SR2E\.App\.Sheets\.(\w+)'\)/g)].map((m) => m[1]!));
    assert.ok(sheetTabs.has('combat') && sheetTabs.has('creation') && sheetTabs.size >= 10, [...sheetTabs].join());
    const ui = src('ui.ts');
    const block = (name: string) => ui.slice(ui.indexOf(`static ${name} = [`), ui.indexOf('];', ui.indexOf(`static ${name} = [`)));
    const gmIds = new Set([...`${block('GM_TABS')}${block('GM_VIEWS')}`.matchAll(/id: '(\w+)'/g)].map((m) => m[1]!));
    assert.equal(gmIds.size, 9);
    const bad: string[] = [];
    for (const st of [...SHEET, ...GM, ...ADD, ...CAMPAIGN]) {
      if (st.tab && !sheetTabs.has(st.tab)) bad.push(`${st.file} ${st.id}: tab ${st.tab}`);
      if (st.gmTab && !gmIds.has(st.gmTab)) bad.push(`${st.file} ${st.id}: gmTab ${st.gmTab}`);
      const w = tourWindow(st);
      for (const m of st.target.matchAll(/data-tab="(\w+)"/g)) {
        const ok = w === 'sheet' ? sheetTabs.has(m[1]!) : w === 'gm' ? gmIds.has(m[1]!) : true;
        if (!ok) bad.push(`${st.file} ${st.id}: data-tab ${m[1]}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  test('the texts use the real labels: Armory (not Combat) on the sheet, History (not Log), every label key exists', () => {
    const tours = src('tours.ts');
    const T = (k: string) => flat[`SR2E.App.Tours.${k}`] ?? '';
    assert.equal(flat['SR2E.App.Sheets.armory'], 'Armory');
    assert.equal(flat['SR2E.App.Ui.tabLog'], 'History');
    assert.match(tours, /armory: L\('SR2E\.App\.Sheets\.armory'\)/);
    assert.match(tours, /history: L\('SR2E\.App\.Ui\.tabLog'\)/);
    assert.doesNotMatch(T('tabsBody'), /Combat/);
    for (const [k, v] of Object.entries(flat).filter(([k]) => k.startsWith('SR2E.App.Tours.'))) {
      assert.doesNotMatch(v, /\bLog\b|the log tab/, k);
      assert.doesNotMatch(v, /<strong>/, `${k}: labels are placeholders, not fragments around tags`);
    }
    assert.ok(!('SR2E.App.Tours.theLogTabSays' in flat));
    const labels = [...tours.matchAll(/\bL\('([\w.]+)'\)/g)].map((m) => m[1]!);
    assert.ok(labels.length > 20);
    assert.deepEqual(labels.filter((k) => !(k in flat)), []);
    // Step 1 lists the six tabs from GM_TABS and the top row's views by their labels.
    assert.match(tours, /SR2GmPanel\.GM_TABS\.map/);
    assert.match(T('gmTabsBody'), /six tabs: \{tabs\}.*\{history\}.*\{setup\}.*\{tools\}/);
    // L6
    assert.match(T('rollsBody'), /hover over the token and press \{t\}/);
  });
});

describe('0.99.7 the GM tour for a new GM (H2), the sheet tour (H3, H4), the Add window (M6)', () => {
  test('the GM tour opens on the tabs, then Getting started; Undo comes last; the checklist is "Every session"', () => {
    const ids = GM.map((s) => s.id);
    assert.equal(ids[0], 'tabs');
    assert.equal(ids[1], 'start');
    assert.equal(ids.at(-1), 'undo');
    for (const id of ['demo', 'rules', 'houseRules', 'initiative', 'players', 'tokens', 'catalogue', 'kits', 'scene', 'npcs', 'combat', 'world', 'requests', 'checklist']) assert.ok(ids.includes(id), id);
    assert.equal(flat['SR2E.App.Tours.checklistTitle'], 'Every session: the checklist');
    const t = (id: string) => GM.find((s) => s.id === id)!.target;
    assert.equal(t('demo'), '.sr2e-demo');
    assert.equal(t('rules'), '.sr2e-rules-source');
    assert.equal(t('players'), '.sr2e-assign');
    assert.equal(t('tokens'), '.sr2e-token-setup', 'L4: the token text has its own step on the token setup');
    assert.match(flat['SR2E.App.Tours.sceneBody']!, /Scene builder/);
    assert.match(flat['SR2E.App.Tours.catalogueBody']!, /only the system's generic templates and nothing to buy.*\{importFile\}/);
  });

  test('the sheet tour has a creation step on the wizard button; Add switches to Edit; hidden targets fall back', () => {
    const c = SHEET.find((s) => s.id === 'creation');
    assert.ok(c);
    assert.equal(c!.tab, 'creation');
    assert.match(c!.target, /^\.sr2e-create-wizard,/);
    assert.match(read('public', 'templates', 'actor-character-sheet.hbs'), /class="sr2e-create-wizard" data-action="openWizard"/);
    const tours = src('tours.ts');
    assert.match(tours, /setSheetMode\(actor, 'edit'\)/);
    assert.match(tours, /#restoreMode\(\)/);
    assert.match(tours, /checkVisibility/);
    assert.match(tours, /section\.sr2e-tab\[data-tab="\$\{def\.tab\}"\]/);
    assert.match(tours, /openCompactTab\(root, def\.tab\)/);
  });

  test('the setup banner offers Create character… first to a character with no creation record', () => {
    const s = read('public', 'templates', 'sheet-summary.hbs');
    const ul = s.slice(s.indexOf('<details class="sr2e-setup">'));
    assert.ok(ul.indexOf('data-action="openWizard"') > 0 && ul.indexOf('data-action="openWizard"') < ul.indexOf('{{#each tools.warnings}}'));
    assert.match(ul, /\{\{#unless creation\.record\}\}/);
  });

  test('the Add window tour covers finding, haggling, the approval queue and kits', () => {
    const ids = ADD.map((s) => s.id);
    for (const id of ['find', 'haggle', 'approval', 'kits']) assert.ok(ids.includes(id), id);
    const add = read('public', 'templates', 'add-window.hbs');
    for (const cls of ['sr2e-add-go', 'sr2e-add-note', 'sr2e-approval-note', 'sr2e-add-foot', 'sr2e-add-tabs']) assert.match(add, new RegExp(cls));
  });
});

describe('0.99.7 the ways in (M3, M4) and the welcome (H1)', () => {
  const gm = read('public', 'templates', 'gm-panel.hbs');
  const setup = gm.slice(gm.indexOf('{{#if tab.setup}}'));
  test('Getting started is the first section of Setup, with the campaign button and the three tours', () => {
    const first = setup.indexOf('<section');
    assert.equal(setup.indexOf('<section class="sr2e-getting-started">'), first);
    assert.match(setup, /class="sr2e-btn-primary sr2e-campaign-start" data-action="campaignStart"/);
    for (const t of ['gm-panel', 'character-sheet', 'add-window']) assert.match(setup, new RegExp(`data-action="startTour" data-tour="${t}"`));
    const modules = setup.slice(setup.indexOf('data-heading="Modules"'));
    assert.doesNotMatch(modules, /startTour/);
    assert.match(modules, /data-action="openHelp"/);
    assert.match(src('ui.ts'), /campaignStart: \(\) => \{ void startCampaignSetup\(\); \}/);
  });

  test('house rules and initiative sit beside the rules source; the players hint names Create New Actors', () => {
    const rules = setup.slice(setup.indexOf('<section class="sr2e-rules-source">'), setup.indexOf('</section>', setup.indexOf('<section class="sr2e-rules-source">')));
    assert.match(rules, /class="sr2e-house-rules-open" data-action="houseRules"/);
    assert.match(rules, /<select class="sr2e-initiative-mode"/);
    const ui = src('ui.ts');
    assert.match(ui, /houseRules: \(\) => \{ \(game as any\)\.sr2e\?\.api\?\.runTool\?\.\('houseRules'\); \}/);
    assert.match(ui, /switchInitiativeMode\(initSel\.value\)/);
    assert.match(flat['SR2E.UI.createNewActorsHint']!, /Create New Actors/);
  });

  test('the guide has a Tours button; the tools window has Set up your campaign (GM)', () => {
    assert.match(src('help.ts'), /sr2e-help-tours/);
    assert.match(src('help.ts'), /chooseTour\(\)/);
    assert.match(read('src', 'module', 'rules', 'tools.ts'), /\{ id: 'campaignStart', icon: '[^']+', who: 'gm', toolbar: false, group: 'gmPrep' \}/);
    assert.match(src('tools.ts'), /campaignStart: \(\) => \{ if \(isGm\(\)\) void startCampaignSetup\(\); \}/);
    assert.ok(flat['SR2E.Tools.campaignStart.label'] && flat['SR2E.Tools.campaignStart.hint']);
  });

  test('the campaign tour is registered from CAMPAIGN_STEPS; a tour with no steps is skipped', () => {
    const tours = src('tours.ts');
    assert.match(tours, /id: 'campaign-setup'[^\n]*gm: true, window: 'gm', steps: CAMPAIGN_STEPS/);
    assert.match(tours, /if \(!def\.steps\.length\) continue;/);
    assert.match(tours, /kind === 'sidebar'/);
  });

  test('a new world: the latest version stored, no steps, the welcome', async () => {
    const { isNewWorld } = await import('../migrations.ts');
    const none = { actors: 0, items: 0, scenes: 0, journal: 0 };
    assert.equal(isNewWorld('', none), true);
    assert.equal(isNewWorld('0.99.6', none), false);
    assert.equal(isNewWorld('', { ...none, actors: 1 }), false, 'an old world from before the version was stored still updates');
    const mig = read('src', 'module', 'migrations.ts');
    const at = mig.indexOf('if (isNewWorld(stored');
    assert.ok(at > 0 && at < mig.indexOf('if (needsBackupPrompt(todo, data)'), 'decided before the backup prompt and the steps');
    assert.match(read('src', 'module', 'sr2e-system.ts'), /runMigrations\(\)\.then\(\(isNew\) => \{ if \(isNew\) void showWelcome\(\); \}\)/);
    const w = src('welcome.ts');
    for (const a of ["action: 'setup'", "action: 'demo'", "action: 'tour'", "action: 'close'"]) assert.ok(w.includes(a), a);
    assert.match(w, /startCampaignSetup\(\)/);
    assert.match(w, /if \(!g\.user\?\.isGM\) return;/);
    assert.match(w, /scope: 'world', config: false, type: Boolean/);
  });
});

describe('0.99.7 tooltip directions (L2)', () => {
  const screen = { width: 1600, height: 900 };
  test('a tall target gets the tooltip on its wider side; a small one above, or below near the top', () => {
    assert.equal(tooltipDirectionFor({ top: 50, left: 1000, right: 1500, height: 800 }, screen), 'LEFT');
    assert.equal(tooltipDirectionFor({ top: 50, left: 100, right: 600, height: 800 }, screen), 'RIGHT');
    assert.equal(tooltipDirectionFor({ top: 400, left: 100, right: 200, height: 30 }, screen), 'UP');
    assert.equal(tooltipDirectionFor({ top: 60, left: 100, right: 200, height: 30 }, screen), 'DOWN');
  });
});
