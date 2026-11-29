/**
 * v0.99.5 B (the owner, 29 Nov 2026): one colour per area (combat, magic, Matrix, rigging, Street and social, health),
 * used the same way on sheets (tabs, section headings, sheets of an area's actor or item type), chat cards, the GM
 * panel, the Tools window and test windows, in all three themes. Social is the Street area (one gold, no seventh colour).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  AREAS, THEMES, PRESETS, palette, contrast, contrastPairs, contrastProblems, cardArea, dialogArea, isArea,
  FLAG_AREA, TAB_AREA, GM_TAB_AREA, ACTOR_AREA, ITEM_AREA, TOOL_AREA, ACTION_AREA, FIELD_AREA,
} from '../rules/look.ts';

const read = (...p: string[]) => readFileSync(join(process.cwd(), ...p), 'utf8');
const CSS_ALL = read('public', 'style', 'sr2e.css');
const BLOCK = (() => {
  const a = CSS_ALL.indexOf('/* ==== v0.99.5 B: one colour per area ==== */');
  const b = CSS_ALL.indexOf('/* ==== end v0.99.5 B ==== */');
  assert.ok(a >= 0 && b > a, 'the block markers');
  return CSS_ALL.slice(a, b);
})();
const TEMPLATES = readdirSync(join(process.cwd(), 'public', 'templates')).filter((f) => f.endsWith('.hbs'))
  .map((f) => ({ f, src: read('public', 'templates', f) }));
const srcFiles = (dir: string): string[] => readdirSync(join(process.cwd(), dir), { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === '__tests__' ? [] : srcFiles(join(dir, e.name))) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []);
const SOURCES = srcFiles(join('src', 'module')).map((f) => ({ f, src: read(f) }));
const ALL_SRC = SOURCES.map((x) => x.src).join('\n');
const ALL_TPL = TEMPLATES.map((x) => x.src).join('\n');

/** The CSS rules (selector list → body) of the block. */
const RULES = [...BLOCK.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), body: m[2]! }));
const ruleFor = (a: string) => RULES.find((r) => r.body.includes(`--sr2e-area: var(--sr2e-${a});`));

describe('every card kind has an area', () => {
  test('every test kind of the snapshot type', () => {
    const src = read('src', 'module', 'documents', 'index.ts');
    const at = src.indexOf('export interface TestSnapshot');
    const block = src.slice(at, src.indexOf('baseTargetNumber: number;', at));
    const kinds = [...block.matchAll(/'([a-zA-Z]+)'/g)].map((m) => m[1]!);
    assert.ok(kinds.length > 40, `${kinds.length} kinds`);
    for (const k of kinds) assert.ok(isArea(cardArea({ kind: k })), `${k} has no area`);
  });

  test('the calls: drain is magic, a vehicle\'s damage rigging, other damage health; a plain test by its context', () => {
    assert.equal(cardArea({ kind: 'soak', soak: { noun: 'drain' } }), 'magic');
    assert.equal(cardArea({ kind: 'soak', soak: { track: 'vehicle' } }), 'rigging');
    assert.equal(cardArea({ kind: 'soak', soak: { noun: 'damage' } }), 'health');
    assert.equal(cardArea({ kind: 'plain' }), 'street');
    assert.equal(cardArea({ kind: 'plain', selfRecovery: { boxes: 3, t: 0 } } as any), 'health');
    assert.equal(cardArea({ kind: 'plain', whipCheck: { power: 10 } } as any), 'combat');
    assert.equal(cardArea({ kind: 'plain', teach: { spell: 'x' } } as any), 'magic');
    assert.equal(cardArea({ kind: 'notice' }), 'street');
    assert.equal(cardArea({ kind: 'bypass' }), 'street');
    assert.equal(cardArea({ kind: 'medic' }), 'health');
  });

  test('cards that are not tests take the area of the flag that marks them', () => {
    assert.equal(cardArea(null, { contest: { kind: 'social' } }), 'street');
    assert.equal(cardArea(null, { damages: [] }), 'combat');
    assert.equal(cardArea(null, { dumpShockFor: 'x' }), 'matrix');
    assert.equal(cardArea(null, { riggerShock: {} }), 'rigging');
    assert.equal(cardArea(null, { healApply: {} }), 'health');
    assert.equal(cardArea(null, { wardPlace: {} }), 'magic');
    assert.equal(cardArea(null, { somethingElse: 1 }), 'neutral');
    assert.equal(cardArea(null, { constructor: 1 } as any), 'neutral', 'only own keys of the map');
    assert.equal(cardArea(null, null), 'neutral');
    // A test card goes by its kind, not by another flag beside it.
    assert.equal(cardArea({ kind: 'spell' }, { damages: [] }), 'magic');
  });

  test('every flag in the map is a flag the system puts on a card', () => {
    for (const k of Object.keys(FLAG_AREA)) {
      const re = new RegExp(`(\\[SYSTEM_ID\\]|\\[ID\\]|sr2e):\\s*\\{\\s*${k}\\b`);
      assert.ok(re.test(ALL_SRC), `no card is flagged ${k}`);
    }
  });

  test('the chat card takes its area from the test and from its flags', () => {
    const src = read('src', 'module', 'applications', 'look.ts');
    assert.match(src, /cardArea\(snap, message\?\.flags\?\.\[ID\] \?\? null\)/);
  });
});

describe('every area tab, actor-type sheet, item sheet, tool and tagged element sets the four variables', () => {
  test('one rule per area sets all four from that area', () => {
    for (const a of AREAS) {
      const r = ruleFor(a);
      assert.ok(r, `no rule for ${a}`);
      for (const s of ['', '-text', '-tint', '-ink']) assert.ok(r!.body.includes(`--sr2e-area${s}: var(--sr2e-${a}${s});`), `${a}${s}`);
      assert.ok(r!.sel.includes(`.application.sr2e-look [data-sr2e-area="${a}"]`), `${a}: tagged elements`);
      assert.ok(r!.sel.includes(`.application.sr2e-look[data-sr2e-area="${a}"]`), `${a}: tagged windows`);
      assert.ok(r!.sel.includes(`li.chat-message.sr2e-card [data-sr2e-area="${a}"]`), `${a}: tagged parts of a card`);
    }
  });

  test('the sheet tabs (the section and its tab in the bar)', () => {
    for (const [tab, a] of Object.entries(TAB_AREA)) {
      const r = ruleFor(a)!;
      assert.ok(r.sel.includes(`.sr2e-tab[data-tab="${tab}"]`), `${tab} section`);
      assert.ok(r.sel.includes(`.sr2e-tabs .item[data-tab="${tab}"]`), `${tab} in the tab bar`);
      assert.ok(ALL_TPL.includes(`data-tab="${tab}"`) || ALL_SRC.includes(`id: "${tab}"`), `${tab} is a real tab`);
    }
    assert.equal(TAB_AREA['upkeep'], 'street', 'Upkeep (money, contacts) is Street and social');
    assert.equal(TAB_AREA['effects'], 'health', 'the Effects tab is the health area');
  });

  test('the GM panel\'s tabs', () => {
    for (const [tab, a] of Object.entries(GM_TAB_AREA)) assert.ok(ruleFor(a)!.sel.includes(`.sr2e-gm-tabs a[data-tab="${tab}"]`), tab);
  });

  test('actor-type sheets: the window (for its strip) and the sheet', () => {
    const types = Object.keys(JSON.parse(read('public', 'system.json')).documentTypes.Actor);
    for (const [t, a] of Object.entries(ACTOR_AREA)) {
      assert.ok(types.includes(t), `${t} is an actor type`);
      const r = ruleFor(a)!;
      assert.ok(r.sel.includes(`.application.sr2e-look.sheet.${t}`) && r.sel.includes(`.application.sr2e-look.${t} .sr2e-sheet`), t);
      assert.ok(BLOCK.includes(`.${t}`) && new RegExp(`\\.sheet:is\\([^)]*\\.${t}\\b`).test(BLOCK), `${t}: the window strip`);
    }
  });

  test('item sheets: every mapped type is an item type, tagged on the window', () => {
    const types = Object.keys(JSON.parse(read('public', 'system.json')).documentTypes.Item);
    for (const t of Object.keys(ITEM_AREA)) assert.ok(types.includes(t), `${t} is an item type`);
    assert.equal(ITEM_AREA['skill'], undefined, 'skills have no area');
    const src = read('src', 'module', 'applications', 'look.ts');
    assert.match(src, /tagSheetArea\(app, root\)/);
  });

  test('the Tools window: every mapped tool exists and has its rule', () => {
    const tools = read('src', 'module', 'rules', 'tools.ts');
    for (const [id, a] of Object.entries(TOOL_AREA)) {
      assert.ok(tools.includes(`id: '${id}'`), `${id} is a tool`);
      assert.ok(ruleFor(a)!.sel.includes(`.sr2e-tools-tool[data-tool="${id}"]`), id);
    }
    assert.match(read('public', 'templates', 'tools.hbs'), /data-tool="\{\{id\}\}"/);
  });

  test('every data-sr2e-area in the templates and the code is an area', () => {
    const found: string[] = [];
    for (const { f, src } of [...TEMPLATES, ...SOURCES]) {
      for (const m of src.matchAll(/data-sr2e-area="([^"]*)"/g)) { found.push(m[1]!); assert.ok(isArea(m[1]), `${f}: ${m[1]}`); }
    }
    for (const a of AREAS) assert.ok(found.includes(a), `${a} is used in a template`);
    // The partials that NPC sheets show outside the tabs carry their area.
    assert.match(read('public', 'templates', 'matrix-section.hbs'), /class="sr2e-matrix" data-sr2e-area="matrix"/);
    assert.match(read('public', 'templates', 'rigging-section.hbs'), /class="sr2e-rigging" data-sr2e-area="rigging"/);
    assert.match(read('public', 'templates', 'effects-section.hbs'), /class="sr2e-effects" data-sr2e-area="health"/);
    assert.match(read('public', 'templates', 'combat-column.hbs'), /class="sr2e-combat-col" data-sr2e-area="combat"/);
    // The GM panel's sections of an area.
    const gm = read('public', 'templates', 'gm-panel.hbs');
    for (const [h, a] of [['Fires', 'combat'], ['Magical groups', 'magic'], ['Matrix', 'matrix'], ['Building security', 'street'], ['Safehouses', 'street']]) {
      assert.ok(new RegExp(`<section data-sr2e-area="${a}">\\s*<h2 [^>]*data-heading="${h}"`).test(gm), h);
    }
  });
});

describe('the tab bar, the windows and the Tools window read only the four variables', () => {
  test('the active tab\'s underline is its area colour (the accent on other tabs)', () => {
    assert.match(BLOCK, /:is\(\.sr2e-tabs \.item\.active, \.sr2e-gm-tabs a\.active\) \{ border-bottom-color: var\(--sr2e-area, var\(--sr2e-accent\)\); \}/);
    assert.match(BLOCK, /body\.sr2e-theme-contrast [^{]*\[data-tab\] \{ border-bottom: 3px solid var\(--sr2e-area, var\(--sr2e-ink\)\); \}/);
  });
  test('the old area rules are gone from the "Area colours" section (one place now)', () => {
    const before = CSS_ALL.slice(0, CSS_ALL.indexOf('/* ==== v0.99.5 B'));
    assert.ok(!/\.sr2e-tab\[data-tab="combat"\] \{ --sr2e-area:/.test(before));
  });
  test('the block uses only palette variables, is scoped, has no fades', () => {
    const body = BLOCK.replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(!/#[0-9a-f]{3,8}\b/i.test(body), 'no hard-coded colour');
    assert.ok(!/rgba?\(|hsla?\(/.test(body), 'no colour function');
    assert.ok(!/opacity|grayscale/.test(body), 'no fades');
    for (const v of body.matchAll(/var\((--[a-z0-9-]+)/g)) assert.ok(v[1]!.startsWith('--sr2e-'), v[1]);
    const topLevel = (list: string) => { const out: string[] = []; let depth = 0; let cur = '';
      for (const ch of list) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch; }
      return [...out, cur.trim()]; };
    for (const r of RULES) for (const sel of topLevel(r.sel)) {
      assert.ok(/^(body\.sr2e-theme-contrast )?(\.application\.sr2e-look|li\.chat-message\.sr2e-card)/.test(sel), `unscoped: ${sel}`);
    }
  });
});

describe('test windows take their area', () => {
  test('the button that opened it, then its pool fields, then where the button sat', () => {
    assert.equal(dialogArea({ action: 'attackWeapon' }), 'combat');
    assert.equal(dialogArea({ action: 'castSpell', fields: ['pool'] }), 'magic');
    assert.equal(dialogArea({ action: 'summonSpirit' }), 'magic');
    assert.equal(dialogArea({ action: 'matrixAttack' }), 'matrix');
    assert.equal(dialogArea({ action: 'driveVehicle' }), 'rigging');
    assert.equal(dialogArea({ action: 'firstAid' }), 'health');
    assert.equal(dialogArea({ action: 'naturalHeal' }), 'health');
    assert.equal(dialogArea({ action: 'legwork' }), 'street');
    assert.equal(dialogArea({ action: 'haggle' }), 'street');
    assert.equal(dialogArea({ action: 'rollSkill', fields: ['drainPool'] }), 'magic');
    assert.equal(dialogArea({ action: 'rollSkill', fields: ['pool'], origin: 'rigging' }), 'rigging');
    assert.equal(dialogArea({ action: 'rollSkill', fields: ['pool'] }), null);
    assert.equal(dialogArea({ action: 'constructor' }), null);
    assert.equal(dialogArea({ origin: 'bogus' }), null);
  });
  test('every mapped button and field is real', () => {
    const actions = new Set([...`${ALL_SRC}\n${ALL_TPL}`.matchAll(/data-(?:sr2e-)?action=\\?"([a-zA-Z0-9]+)/g)].map((m) => m[1]!));
    const barSlots = new Set(['delay', 'jack', 'hitchRide', 'quickAttack', 'quickCast', 'quickReload', 'rollInit', 'holdTarget', 'perceive', 'notice', 'sneak', 'athletics', 'searchPerson', 'socialTest', 'negotiatePay', 'rally', 'quickBypass', 'droneLink', 'delayAction', 'actNow', 'endDelayed', 'clearJam', 'breakFree', 'standUp', 'putOutFire']); // the bar's actions (rules/actions935.ts) come from a context, not a literal attribute
    for (const k of Object.keys(ACTION_AREA).filter((x) => !barSlots.has(x))) assert.ok(actions.has(k), `no button ${k}`);
    for (const k of Object.keys(FIELD_AREA).filter((f) => f === 'drainPool')) assert.ok(ALL_SRC.includes(`name="${k}"`), k);
  });
  test('the window is tagged when it renders, from the last click', () => {
    const src = read('src', 'module', 'applications', 'look.ts');
    assert.match(src, /Hooks\.on\('renderDialogV2'[\s\S]{0,200}tagDialogArea/);
    assert.match(src, /document\.addEventListener\('click', noteClick, true\)/);
  });
});

describe('the new contrast pairs pass in every theme and preset', () => {
  for (const t of THEMES) for (const pr of PRESETS) {
    test(`${t} / ${pr}`, () => {
      const p = palette(t, pr);
      const pairs = contrastPairs(p);
      for (const a of AREAS) {
        for (const w of ['active tab underline and window strip', 'tab and tool icons on a chip', 'chips and tab badges', 'headings', 'headings in a panel']) {
          assert.ok(pairs.some((x) => x.what === `${a} ${w}`), `${a} ${w}`);
        }
        const c = p.areas[a];
        assert.ok(contrast(c.base, p.window) >= 3, `${a} underline`);
        assert.ok(contrast(c.text, p.window) >= p.textMin && contrast(c.text, p.raised) >= p.textMin, `${a} text`);
        assert.ok(contrast(c.ink, c.tint) >= p.textMin, `${a} ink on tint`);
        assert.ok(contrast(c.text, p.chip) >= p.textMin, `${a} icon on a chip`);
      }
      assert.deepEqual(contrastProblems(p).map((x) => `${x.what} ${x.ratio.toFixed(2)}`), []);
    });
  }
  test('the Matrix area turns cyan on the green preset in every theme (not the accent)', () => {
    for (const t of THEMES) assert.notEqual(palette(t, 'green').areas.matrix.base, palette(t, 'cyan').areas.matrix.base, t);
  });
});

describe('v0.99.5 review: one action-to-area map', () => {
  test('the bar\'s actions colour their windows; the bar and the windows agree', async () => {
    const bar = await import('../rules/actions935.ts');
    for (const [k, v] of Object.entries(bar.ACTION_AREA)) assert.equal(ACTION_AREA[k], v, k);
    assert.equal(dialogArea({ action: 'quickAttack' }), 'combat');
    assert.equal(dialogArea({ action: 'quickCast' }), 'magic');
    assert.equal(dialogArea({ action: 'socialTest' }), 'street');
    assert.equal(bar.areaOf('putOutFire'), 'combat');
    assert.equal(bar.areaOf('moraleTest'), 'combat');
  });
  test('the window\'s own pool fields win over the click; a click tags one window only', () => {
    assert.equal(dialogArea({ action: 'attackWeapon', fields: ['drainPool'] }), 'magic');
    const src = read('src', 'module', 'applications', 'look.ts');
    assert.ok(src.includes('if (click) lastClick = null;'));
    assert.ok(src.includes("doc.addEventListener('click', noteClick, true);"));
  });
});

describe('v0.99.5: plain tests that belong to an area', () => {
  test('the knockdown test is combat, a spirit resisting banishing is magic; a bogus area is ignored', () => {
    assert.equal(cardArea({ kind: 'plain', area: 'combat' }), 'combat');
    assert.equal(cardArea({ kind: 'plain', area: 'magic' }), 'magic');
    assert.equal(cardArea({ kind: 'plain', area: '<b>x' }), 'street');
    const src = read('src', 'module', 'documents', 'index.ts');
    assert.ok(src.includes("tx('SR2E.Card.Actor.knockdownTest'), result, { kind: 'plain', area: 'combat' }"));
    assert.match(src, /resistForceVsSMagic[\s\S]{0,600}\{ kind: 'plain', area: 'magic' \}/);
  });
});
