/**
 * v0.99.4 (the UI review of 29 Nov 2026, section A): cut-off text, overflow, wrong text on screen and readability.
 * Mostly source checks (the rule or the template text is there); the house rules' value labels, the readable card
 * title in the undo line and the dialogs' long lists are run.
 */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (...p: string[]) => readFileSync(join(here, '..', '..', '..', ...p), 'utf8');
const SRC = (p: string) => read('src', 'module', p);
const TPL = (f: string) => read('public', 'templates', f);
const CSS = read('public', 'style', 'sr2e.css');
const EN = JSON.parse(read('public', 'lang', 'en.json'));
const en = (key: string): any => key.split('.').reduce((o: any, k) => o?.[k], EN);

const g = globalThis as any;

describe('v0.99.4 cut-off text', () => {
  test('a dialog list with a long choice takes the row under its label, with the choice as its tooltip', async () => {
    const { markWideSelects, WIDE_SELECT_CHARS } = await import('../applications/interface.ts');
    const mk = (texts: string[]) => {
      const classes = new Set<string>();
      const group = { classList: { add: (c: string) => classes.add(c) } };
      const options = texts.map((t) => ({ textContent: t }));
      const sel: any = { options, selectedOptions: [options[0]], title: '', closest: () => group, addEventListener: () => undefined };
      return { sel, classes };
    };
    const short = mk(['FA', 'SA']);
    const long = mk(['Sight (light, smoke and weather count)', 'Hearing']);
    markWideSelects({ querySelectorAll: () => [short.sel, long.sel] } as any);
    assert.equal(short.classes.has('sr2e-wide-select'), false);
    assert.equal(long.classes.has('sr2e-wide-select'), true);
    assert.equal(long.sel.title, 'Sight (light, smoke and weather count)');
    assert.ok(WIDE_SELECT_CHARS < "Foundry's chat mode".length);
    assert.ok(SRC('applications/interface.ts').includes('markWideSelects(content);'));
    assert.ok(CSS.includes('.application.dialog.sr2e-dialog.sr2e-look .form-group.sr2e-wide-select > :is(select, .form-fields) { flex: 1 1 100%; width: 100%; }'));
  });

  test('roll privacy: three columns with headings, each list as wide as its longest choice', () => {
    const s = SRC('settings.ts');
    assert.ok(s.includes('<div class="sr2e-privacy">${head}${rows}</div>'));
    assert.ok(s.includes("tx('SR2E.App.Settings.privacyColMine')") && s.includes("tx('SR2E.App.Settings.privacyColTable')"));
    assert.equal(en('SR2E.App.Settings.privacyColMine'), 'Your default');
    assert.ok(CSS.includes('grid-template-columns: minmax(6rem, 1fr) auto auto;'));
    assert.ok(CSS.includes('.application.sr2e-look#sr2e-roll-privacy .sr2e-privacy .form-group.sr2e-privacy-row > .form-fields { display: contents; }'));
    assert.ok(CSS.includes('.application.sr2e-look .sr2e-house-rules .form-group > label, .application.sr2e-look#sr2e-roll-privacy .form-group > label { line-height: 1.25;'));
  });

  test('the sheet header name steps its font down with its length, ends in "…" and has its full name as tooltip', () => {
    for (const f of ['actor-character-sheet.hbs', 'actor-npc-sheet.hbs', 'actor-vehicle-sheet.hbs', 'actor-site-sheet.hbs', 'actor-spirit-sheet.hbs', 'actor-ic-sheet.hbs', 'actor-host-sheet.hbs', 'actor-barrier-sheet.hbs', 'actor-safehouse-sheet.hbs']) {
      assert.ok(TPL(f).includes('<input type="text" name="name" value="{{actor.name}}" title="{{actor.name}}" style="--sr2e-name-len: {{actor.name.length}}"'), f);
    }
    assert.ok(TPL('item-sheet.hbs').includes('title="{{item.name}}" style="--sr2e-name-len: {{item.name.length}}"'));
    assert.ok(CSS.includes('.application.sr2e-look.sr2e.sheet .sr2e-header input[name="name"] { --sr2e-name-len: 20; min-width: 0; text-overflow: ellipsis; font-size: clamp(0.85rem,'));
    assert.ok(CSS.includes('font-size: 1.1rem; --sr2e-name-max: 1.1rem; }'));
  });

  test('NPC stat boxes hold the value and both − / +; item lists, the site\'s response and the weapon\'s Armor fit', () => {
    assert.ok(CSS.includes('.application.sr2e-look .sr2e-statgrid .sr2e-stat:has(> .sr2e-stepper) { width: auto;'));
    assert.ok(CSS.includes('.sr2e.sheet.item .sr2e-row { grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); }'));
    assert.ok(TPL('actor-site-sheet.hbs').includes('<label class="sr2e-wide">{{sr2eT "SR2E.UI.whoResponds"}}'));
    assert.equal(en('SR2E.App.Sheets.autoArmorKind'), 'Auto');
    assert.match(en('SR2E.UI.whichArmorStopsIt'), /Auto: impact for melee/);
    assert.equal(en('SR2E.App.Sheets.noneFromName'), '(from name)');
    assert.ok(TPL('actor-vehicle-sheet.hbs').includes('<div class="sr2e-row sr2e-vsensors">'));
    assert.ok(CSS.includes('.sr2e.sheet .sr2e-vehicle .sr2e-row.sr2e-vsensors { align-items: flex-end;'));
    assert.ok(CSS.includes('.application.sr2e-look.sr2e-codex .sr2e-codex-row { scroll-snap-align: start;'));
  });
});

describe('v0.99.4 overflow', () => {
  test('dialog footer buttons grow; the scene builder footer and the bug window\'s address wrap; the strip\'s weapon ends in "…"', () => {
    assert.ok(CSS.includes('.application.dialog.sr2e-dialog.sr2e-look .form-footer > button { height: auto;'));
    assert.ok(CSS.includes('.sr2e-sb .sr2e-wiz-foot { flex-wrap: wrap;'));
    assert.ok(CSS.includes('.application.sr2e-look .sr2e-bug-body p.hint > code { overflow-wrap: anywhere;'));
    assert.ok(CSS.includes('.application.sr2e-look .sr2e-strip-weapon > a { flex: 0 1 auto; min-width: 0; white-space: nowrap; }'));
    assert.ok(TPL('status-strip.hbs').includes('data-item-id="{{strip.weapon.id}}" title="{{strip.weapon.name}}"'));
  });
});

describe('v0.99.4 wrong text on screen', () => {
  before(() => { g.foundry ??= { applications: { api: { ApplicationV2: class {} } } }; });

  test('house rules: no source path, the defaults as words', async () => {
    const s = SRC('settings.ts');
    assert.ok(!s.includes('src/module/rules/config.ts</code>'));
    assert.ok(!/Every value comes from/.test(en('SR2E.App.Settings.changesApplyForEveryoneStraightAway')));
    assert.equal(en('SR2E.App.Settings.default'), 'Default: {def}{srcNote}{part}');
    const mod = await import('../settings.ts');
    assert.equal(mod.houseRuleValueLabel({ type: 'boolean' }, true), 'on');
    assert.equal(mod.houseRuleValueLabel({ type: 'boolean' }, false), 'off');
    assert.equal(mod.houseRuleValueLabel({ type: 'select' }, 'combat'), 'Combat');
    assert.equal(mod.houseRuleValueLabel({ type: 'number' }, 2), '2');
    assert.equal(mod.houseRuleChoiceLabel('rcdOrRadio'), 'RCD or radio');
    assert.equal(mod.houseRuleChoiceLabel('highestPlusHalf'), 'Highest plus half');
    assert.equal(mod.houseRuleChoiceLabel('SA+SS'), 'SA+SS');
    assert.equal(mod.houseRuleChoiceLabel(''), '(none)');
  });

  test('the undo line: a readable card title, a capital first letter', async () => {
    const { readableCardTitle } = await import('../rules/gmtools.ts');
    assert.equal(readableCardTitle('Assault rifle [FA ×3] (Range: short, 11S)'), 'Assault rifle (FA ×3; Range: short, 11S)');
    assert.equal(readableCardTitle('Attack: Pistol'), 'Attack: Pistol');
    assert.ok(SRC('applications/ui.ts').includes('newest.label.charAt(0).toLocaleUpperCase()'));
  });

  test('sentences: a failed system test against the host, the spell\'s Drain Level, the attack summary\'s dot', () => {
    assert.equal(en('SR2E.Card.Actor.failsVersusHost'), "{name} fails: no more successes than the host's {host}.");
    assert.ok(SRC('documents/index.ts').includes("<p><strong>${failLine}</strong>${extra}</p>"));
    assert.match(en('SR2E.Dialog.Sheet.drainWillpowerVsFloorForce2'), /; Drain Level \{spDrainLevel\}\./);
    for (const k of ['previewDice', 'previewDicePool', 'previewDiceTwice', 'previewDicePoolTwice']) assert.ok(!en(`SR2E.App.Sheets.${k}`).startsWith(' · '), k);
    assert.ok(SRC('applications/sheets.ts').includes('<span class="sr2e-pv-sep" aria-hidden="true"> · </span>'));
    assert.ok(CSS.includes('.application.sr2e-look .sr2e-roll-side > .sr2e-preview .sr2e-pv-sep { display: none; }'));
  });

  test('the deck line, one "Jacked in" tag, title-case status tags, 1D6', () => {
    const sh = SRC('applications/sheets.ts');
    assert.ok(TPL('matrix-section.hbs').includes('{{sr2eT "SR2E.UI.mpcp2" deckName=matrix.deckLabel}}'));
    assert.ok(sh.includes('deckLabel: String(actor.system.derived.matrix?.deckName ?? "").replace(/\\s*\\(\\s*MPCP\\s*\\d+\\s*\\)\\s*/i, " ").trim() || String(actor.system.derived.matrix?.deckName ?? ""),'));
    assert.ok(sh.includes('return { pools, chips: tags, showRow: tags.length > 0 };'));
    assert.ok(sh.includes('status: statusTitle(d.system.derived?.status ?? "ok")'));
    assert.ok(SRC('applications/charinfo.ts').includes("status: status === 'ok' ? tx('SR2E.Card.Status.ok') : cap(status)"));
    for (const f of ['actor-character-sheet.hbs', 'actor-npc-sheet.hbs', 'actor-ic-sheet.hbs', 'matrix-section.hbs', 'rigging-section.hbs']) assert.ok(!TPL(f).includes('}}d6'), f);
    const flat: string[] = [];
    const walk = (o: any) => { for (const v of Object.values(o)) { if (typeof v === 'string') flat.push(v); else if (v && typeof v === 'object') walk(v); } };
    walk(EN);
    assert.ok(!flat.some((v) => /[0-9}]d6\b/.test(v)), 'visible dice in the book\'s 1D6 style');
  });

  test('the shop shows "—" for no Availability', () => {
    assert.ok(TPL('add-window.hbs').includes('{{#if avail}}{{avail}}{{else}}<span class="sr2e-none"'));
    assert.equal(en('SR2E.UI.noAvailability'), 'No Availability given');
  });
});

describe('v0.99.4 readability', () => {
  test('the Edit/Play switch and the mode chips: text on the accent fill in the checked control-mark colour', () => {
    assert.ok(CSS.includes('.sr2e-look.sr2e.sheet .sr2e-mode-switch > button.sr2e-mode-btn.active { color: var(--sr2e-control-mark);'));
    assert.ok(CSS.includes(':is(button.sr2e-mode.active, button.sr2e-mode[aria-pressed="true"]) { --button-text-color: var(--sr2e-control-mark); color: var(--sr2e-control-mark); }'));
  });

  test('secondary text one step brighter (Corp: darker), still at least 4.5:1', async () => {
    const look = await import('../rules/look.ts');
    for (const theme of look.THEMES) {
      const p = look.palette(theme as any, 'cyan');
      for (const pair of look.contrastPairs(p).filter((x: any) => /muted/.test(x.what))) assert.ok(look.contrast(pair.fg, pair.bg) >= pair.min, `${theme}: ${pair.what}`);
    }
    assert.equal(look.palette('street' as any, 'cyan').muted, '#b2bbc6');
    assert.equal(look.palette('corp' as any, 'cyan').muted, '#2b343e');
  });

  test('Corp\'s formula bar, the scene builder\'s descriptions, the Attached heading', () => {
    assert.ok(CSS.includes('li.chat-message.sr2e-card-other .message-content :is(.dice-roll .dice-formula, .dice-roll .dice-total) { border: 1px solid var(--sr2e-box-line);'));
    assert.ok(CSS.includes('.sr2e-look .sr2e-sb .sr2e-sb-card > .hint, .sr2e-look .sr2e-sb .sr2e-sb-backdrop > .hint { text-transform: none;'));
    assert.ok(CSS.includes('.application.sr2e-look fieldset.sr2e-nest942-box > h4 { font-size: 0.75rem;'));
  });

  test('the new rules use the palette only', () => {
    const part = CSS.split('v0.99.4 (UI review)').slice(1).map((p) => p.slice(0, 1200).replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');
    assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(|hsl\(/i.test(part));
  });
});
