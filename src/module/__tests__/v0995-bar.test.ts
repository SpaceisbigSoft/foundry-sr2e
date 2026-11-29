/**
 * v0.99.5 D (the design pass): the sheet's action bar grouped by area (look.ts AREAS; "social" is the street area),
 * the main row kept to one row at 1024 px, the rare actions behind More… at every width under a heading per area.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { actionBar, enabledActions, ACTION_AREA, areaOf, BAR_MAIN, BAR_REST, type ActionFacts, type BarAction } from '../rules/actions935.ts';
import { AREAS } from '../rules/look.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8');

const base: ActionFacts = {
  actorType: 'character', combat: false, combatStarted: false, acting: false, delaying: false, actingNow: false, fullDefenseUp: false,
  spells: 0, caster: false, conjuring: false, astral: false, ammoWeapons: 1, jammed: [], rigger: false, vehicle: false, jammer: false,
  droneLink: false, decks: 0, deckActive: false, jackedIn: false, riding: false, hitchAvailable: false, onFire: false, held: false,
  prone: false, bypass: false, rallySkill: false, morale: false,
};
const KINDS: Record<string, ActionFacts> = {
  samurai: base,
  mage: { ...base, caster: true, spells: 3, conjuring: true },
  decker: { ...base, decks: 1, deckActive: true },
  rigger: { ...base, rigger: true, jammer: true },
  adept: { ...base },
  npc: { ...base, actorType: 'npc', morale: true },
  spirit: { ...base, actorType: 'spirit', ammoWeapons: 0 },
};
const inCombat = (f: ActionFacts): ActionFacts => ({ ...f, combat: true, combatStarted: true, acting: true });
const main = (f: ActionFacts) => actionBar(f).filter((a) => a.group === 'main');
const areasIn = (list: BarAction[]) => list.map((a) => a.area);
/** Each area in one run, in AREAS order. */
const grouped = (list: BarAction[]) => {
  const runs = areasIn(list).filter((a, i, all) => i === 0 || all[i - 1] !== a);
  assert.equal(new Set(runs).size, runs.length, `one run per area: ${runs.join(',')}`);
  assert.deepEqual(runs, [...runs].sort((a, b) => AREAS.indexOf(a) - AREAS.indexOf(b)), `areas in AREAS order: ${runs.join(',')}`);
};

describe('v0.99.5 D: every bar action has an area', () => {
  test('every slot and every button an actor can get has one of look.ts AREAS', () => {
    for (const id of [...BAR_MAIN, ...BAR_REST]) assert.ok(ACTION_AREA[id], id);
    const everything: ActionFacts = { ...base, combat: true, combatStarted: true, acting: true, spells: 2, caster: true, conjuring: true, astral: true,
      jammed: [{ id: 'w', name: 'Gun' }], rigger: true, vehicle: true, jammer: true, droneLink: true, decks: 1, deckActive: true, onFire: true,
      held: true, prone: true, bypass: true, rallySkill: true, morale: true };
    const variants = [everything, { ...everything, jackedIn: true }, { ...everything, delaying: true }, { ...everything, actingNow: true },
      { ...everything, deckActive: false, hitchAvailable: true }, { ...everything, riding: true }];
    for (const f of variants) for (const a of actionBar(f)) {
      assert.ok(ACTION_AREA[a.action], a.action);
      assert.ok((AREAS as readonly string[]).includes(a.area), a.action);
      assert.equal(a.area, areaOf(a.action));
    }
    assert.equal(areaOf('socialTest'), 'street', 'social is the street area');
    assert.equal(areaOf('putOutFire'), 'combat');
    assert.equal(areaOf('clearJam'), 'combat');
  });
});

describe('v0.99.5 D: the main row per kind of character', () => {
  const expect: Record<string, string[]> = {
    samurai: ['quickAttack', 'quickReload', 'fullDefense', 'delayAction', 'rollInit', 'firstAid'],
    mage: ['quickAttack', 'quickReload', 'fullDefense', 'delayAction', 'rollInit', 'quickCast', 'firstAid'],
    decker: ['quickAttack', 'quickReload', 'fullDefense', 'delayAction', 'rollInit', 'jackIn', 'firstAid'],
    rigger: ['quickAttack', 'quickReload', 'fullDefense', 'delayAction', 'rollInit', 'driveVehicle', 'firstAid'],
    adept: ['quickAttack', 'quickReload', 'fullDefense', 'delayAction', 'rollInit', 'firstAid'],
    npc: ['quickAttack', 'quickReload', 'fullDefense', 'delayAction', 'rollInit', 'firstAid'],
    spirit: ['quickAttack', 'firstAid'],
  };
  for (const [kind, f] of Object.entries(KINDS)) {
    test(`${kind}: the main row, by area; the rest by area too`, () => {
      assert.deepEqual(main(f).map((a) => a.action), expect[kind]);
      grouped(main(f));
      grouped(actionBar(f).filter((a) => a.group === 'rest'));
      assert.ok(main(f).length <= 9, 'one row at 1024 px');
    });
  }
  test('no magic group for a mundane or an adept, no Matrix group without a deck, no rigging group without a rig', () => {
    for (const k of ['samurai', 'adept', 'npc', 'decker', 'rigger']) assert.ok(!actionBar(KINDS[k]!).some((a) => a.area === 'magic'), k);
    for (const k of ['samurai', 'mage', 'rigger']) assert.ok(!actionBar(KINDS[k]!).some((a) => a.area === 'matrix'), k);
    for (const k of ['samurai', 'mage', 'decker']) assert.ok(!actionBar(KINDS[k]!).some((a) => a.area === 'rigging'), k);
  });
  test('greyed with the reason, as before: a rigger without a vehicle, a deck not in use, a mage with no spells', () => {
    assert.equal(main(KINDS['rigger']!).find((a) => a.action === 'driveVehicle')!.enabled, false);
    assert.equal(main({ ...base, decks: 1 }).find((a) => a.action === 'jackIn')!.enabled, false);
    assert.equal(main({ ...base, caster: true }).find((a) => a.action === 'quickCast')!.why, 'SR2E.App.Sheets.whyNoSpells');
    assert.ok(main(KINDS['samurai']!).filter((a) => a.area === 'combat' && a.action !== 'quickAttack' && a.action !== 'quickReload').every((a) => !a.enabled && a.why));
  });
  test('a full main row (mage-decker-rigger) is still one row: nine buttons', () => {
    const all = { ...base, caster: true, spells: 1, decks: 1, deckActive: true, rigger: true, vehicle: true };
    assert.equal(main(all).length, 9);
    grouped(main(all));
  });
});

describe('v0.99.5 D: the order is fixed, the urgent ones last', () => {
  for (const [kind, f] of Object.entries(KINDS)) {
    test(`${kind}: the same buttons in the same places in and out of combat`, () => {
      const out = actionBar(f).map((a) => `${a.group}:${a.action}`);
      const inc = actionBar(inCombat(f)).map((a) => `${a.group}:${a.action}`);
      if (f.actorType === 'spirit') {
        // A spirit shows only what it can do: out of combat is the in-combat bar less the buttons that wait for a fight.
        assert.deepEqual(inc.filter((x) => out.includes(x)), out);
      } else assert.deepEqual(out, inc);
    });
  }
  test('a jam, fire, a hold and prone come after everything else, in their own fixed order, and move nothing', () => {
    const f = { ...KINDS['mage']!, jammed: [{ id: 'w1', name: 'Gun' }], onFire: true, held: true, prone: true };
    const bar = actionBar(f);
    const firstUrgent = bar.findIndex((a) => a.group === 'urgent');
    assert.ok(bar.slice(firstUrgent).every((a) => a.group === 'urgent'));
    assert.deepEqual(bar.slice(firstUrgent).map((a) => a.action), ['clearJam', 'breakFree', 'standUp', 'putOutFire']);
    assert.deepEqual(bar.slice(firstUrgent).map((a) => a.area), ['combat', 'combat', 'combat', 'combat']);
    assert.deepEqual(bar.slice(0, firstUrgent), actionBar(KINDS['mage']!));
  });
  test('the Combat column keeps its order (enabledActions, as before v0.99.5)', () => {
    assert.deepEqual(enabledActions(base).map((a) => a.action),
      ['quickAttack', 'quickReload', 'perceive', 'notice', 'sneak', 'athletics', 'searchPerson', 'socialTest', 'negotiatePay', 'firstAid', 'naturalHeal']);
    assert.deepEqual(enabledActions(inCombat({ ...base, spells: 1, caster: true })).map((a) => a.action).slice(0, 7),
      ['quickAttack', 'quickCast', 'quickReload', 'fullDefense', 'delayAction', 'rollInit', 'holdTarget']);
  });
});

describe('v0.99.5 D: the template, the context, the menu and the look', () => {
  const s = read('public', 'templates', 'sheet-summary.hbs');
  const bar = s.slice(s.indexOf('<div class="sr2e-quickbar sr2e-actionbar"'), s.indexOf('</div>', s.indexOf('<div class="sr2e-quickbar sr2e-actionbar"')));
  test('each part renders its groups with data-area and the area name; More… has a heading per area', () => {
    for (const part of ['main', 'rest', 'urgent']) {
      assert.match(bar, new RegExp(`\\{\\{#each actionBar\\.${part}\\}\\}<span class="sr2e-qa-group sr2e-qa-area" data-area="\\{\\{area\\}\\}" role="group" aria-label="\\{\\{label\\}\\}">`), part);
    }
    assert.equal((bar.match(/\{\{#each buttons\}\}/g) ?? []).length, 3);
    assert.ok(bar.includes('<span class="sr2e-qa-area-head" aria-hidden="true">{{label}}</span>{{#each buttons}}'));
    assert.match(bar, /<span class="sr2e-qa-rest" id="\{\{actor\.id\}\}-qa-rest">/);
    assert.match(bar, /aria-disabled="true" data-sr2e-unavailable data-tooltip="\{\{tip\}\}"/);
  });
  test('the context gives each group its area and its name in the user\'s language (keys that exist)', () => {
    const src = read('src', 'module', 'applications', 'sheets.ts');
    const fn = src.slice(src.indexOf('function actionBarContext('), src.indexOf('/** v0.58.0: a gear row'));
    assert.ok(fn.includes('return { main: runs("main"), rest: runs("rest"), urgent: runs("urgent") };'));
    const flat: Record<string, string> = {};
    const walk = (o: unknown, p: string) => { if (typeof o === 'string') flat[p] = o; else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, p ? `${p}.${k}` : k); };
    walk(JSON.parse(read('public', 'lang', 'en.json')), '');
    const keys = [...fn.matchAll(/tx\('(SR2E\.[^']+)'\)/g)].map((m) => m[1]!);
    assert.equal(keys.length, 6);
    for (const k of keys) assert.ok(flat[k], k);
    assert.equal(flat['SR2E.App.Sheets.areaStreetSocial'], 'Street and social');
  });
  test('More…: Escape gives the focus back, a click anywhere else closes it (only listened to while open)', () => {
    const g = read('src', 'module', 'applications', 'sheets935.ts');
    assert.ok(g.includes("ev.key === 'Escape'") && g.includes("set(false, 'button')"));
    assert.ok(g.includes("doc.addEventListener('pointerdown', outside, true)") && g.includes("doc.removeEventListener('pointerdown', outside, true)"));
    assert.ok(g.includes('const doc = body.ownerDocument ?? document;'), 'a popped-out sheet listens on its own page');
  });
  test('the CSS: one layout at every width, an area edge per group, headings in the area text colour, palette only', () => {
    const all = read('public', 'style', 'sr2e.css');
    const d = all.slice(all.indexOf('/* ==== v0.99.5 D:'), all.indexOf('/* ==== end v0.99.5 D ==== */'));
    for (const a of AREAS) assert.ok(d.includes(`[data-area="${a}"] { --sr2e-qa-edge: var(--sr2e-${a}); --sr2e-qa-head: var(--sr2e-${a}-text); }`), a);
    assert.ok(d.includes('border-left: 3px solid var(--sr2e-qa-edge'));
    assert.ok(d.includes('color: var(--sr2e-qa-head'));
    assert.ok(!/#[0-9a-f]{3,6}\b|rgba?\(|opacity|grayscale/i.test(d), 'palette variables only');
    for (const line of d.split('\n').filter((l) => /^\S.*\{/.test(l))) assert.ok(line.includes('.application.sr2e-look'), line);
    // The old wide/narrow rules are gone: no media or container rule for the bar anywhere.
    assert.ok(!/@(media|container)[^{]*\{\s*\.application\.sr2e-look \.sr2e-actionbar/.test(all));
    assert.ok(!all.includes('.sr2e-actionbar .sr2e-qa-more-wrap { display: contents; }'));
  });
});
