/**
 * v0.99.7 audit fixes: the big clock jump asked before the GM lock (PRAC-2), the sheet buttons' busy guard (PRAC-5),
 * the Loot window's re-render filter (PRAC-11), the "this is an undo" options read only from a GM (SEC-A-4), the
 * ward sweep in the GM queue (PRAC-9), the codex text cleaned after its DOMParser round-trip (SEC-B-6).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const g = globalThis as any;
g.Hooks ??= { on() {}, once() {} };
g.foundry ??= {};
g.foundry.utils ??= { randomID: () => 'r' };
g.foundry.applications ??= { api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (c: any) => c }, sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} } };
g.CONFIG ??= { Actor: {} };
const settings = new Map<string, any>();
const dialogs: any[] = [];
let answerDialog: (v: string) => void = () => undefined;
g.foundry.applications.api.DialogV2 = { wait: (o: any) => { dialogs.push(o); return new Promise((r) => { answerDialog = r as any; }); } };
const chat: any[] = [];
g.ChatMessage = { create: async (d: any) => { chat.push(d); return d; } };
g.game = {
  user: { id: 'gm', isGM: true },
  users: Object.assign([{ id: 'gm', isGM: true }, { id: 'p1', isGM: false }], { activeGM: { id: 'gm', isSelf: true }, get: (id: string) => ({ gm: { id: 'gm', isGM: true }, p1: { id: 'p1', isGM: false } } as any)[id] }),
  settings: { get: (_s: string, k: string) => settings.get(k), set: async (_s: string, k: string, v: any) => { settings.set(k, v); return v; } },
  time: { worldTime: 0 },
  i18n: { localize: (k: string) => k, format: (k: string) => k, has: () => false },
};
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const DAY = 86400;

describe('v0.99.7 audit PRAC-2: the big clock jump is asked before the GM lock', () => {
  test('other GM work runs while the dialog is open; the ticks run with the answer, in order', async () => {
    const K = await import('../applications/clock.ts');
    const L = await import('../applications/gmlock.ts');
    dialogs.length = 0; chat.length = 0; settings.clear();
    const order: string[] = [];
    const ticks = (label: string) => (asked: any) => L.withGmLock(async () => { await K.settleClock(label === 'big' ? 14 * DAY : 14 * DAY + 60, label === 'big' ? 14 * DAY : 60, {}, asked); order.push(`${label}:${asked.answer ?? '-'}`); });
    const big = K.afterClockQuestion(14 * DAY, 14 * DAY, {}, ticks('big'));
    const small = K.afterClockQuestion(14 * DAY + 60, 60, {}, ticks('small'));
    await tick(5);
    assert.equal(dialogs.length, 1, 'the GM is asked');
    assert.equal(L.gmLockBusy(), false, 'nothing holds the lock while the dialog is open');
    let other = false;
    await L.withGmLock(async () => { other = true; });
    assert.ok(other, 'another GM task ran meanwhile');
    assert.deepEqual(order, [], 'the later small step waits behind the question');
    answerDialog('date');
    await big; await small;
    assert.deepEqual(order, ['big:date', 'small:-']);
    assert.equal(settings.get('clock')?.offset, 14 * DAY, 'only the date: the whole days are kept off the system clock');
    assert.equal(dialogs.length, 1, 'asked once');
  });

  test('settleClock with an answer never opens a dialog; an older caller without one still asks', async () => {
    const K = await import('../applications/clock.ts');
    dialogs.length = 0; settings.clear();
    await K.settleClock(8 * DAY, 8 * DAY, {}, { answer: 'count' });
    await K.settleClock(16 * DAY, 8 * DAY, {}, {});
    assert.equal(dialogs.length, 0);
    const p = K.settleClock(24 * DAY, 8 * DAY, {});
    await tick(1);
    assert.equal(dialogs.length, 1);
    answerDialog('count'); await p;
    assert.equal(K.needsClockQuestion(DAY, DAY, {}), false, 'a small step asks nothing');
  });
});

describe('v0.99.7 review 2 L2: the rewind of a jump still being asked about is an undo', () => {
  test('a +10 days jump and its exact rewind queued behind the open dialog: one question; the days come off again', async () => {
    const K = await import('../applications/clock.ts');
    const L = await import('../applications/gmlock.ts');
    dialogs.length = 0; chat.length = 0; settings.clear();
    const ticks = (wt: number, dt: number) => (asked: any) => L.withGmLock(() => K.settleClock(wt, dt, {}, asked));
    const fwd = K.afterClockQuestion(10 * DAY, 10 * DAY, {}, ticks(10 * DAY, 10 * DAY));
    const back = K.afterClockQuestion(0, -10 * DAY, {}, ticks(0, -10 * DAY));
    await tick(5);
    assert.equal(dialogs.length, 1);
    answerDialog('date');
    await fwd; await back;
    assert.equal(dialogs.length, 1, 'the rewind asks nothing');
    assert.equal(settings.get('clock')?.offset, 0, 'the date-only days are taken off again');
    // Nothing queued: a later big jump is asked about again.
    const again = K.afterClockQuestion(10 * DAY, 10 * DAY, {}, ticks(10 * DAY, 10 * DAY));
    await tick(5);
    assert.equal(dialogs.length, 2);
    answerDialog('count'); await again;
  });
});

describe('v0.99.7 audit PRAC-5: one click at a time per sheet button', () => {
  test('a second click on the same button while the first runs is ignored; other buttons and windows are not', async () => {
    const B = await import('../applications/busy.ts');
    let runs = 0;
    const releases: Array<() => void> = [];
    const slow = B.busyGuard('rollInit', async function () { runs++; await new Promise<void>((r) => { releases.push(r); }); return 'done'; });
    const btn = (data: Record<string, string>, row = '') => ({ dataset: { action: 'rollInit', ...data }, closest: () => (row ? { dataset: { itemId: row } } : null) });
    const sheetA = {}; const sheetB = {};
    const first = slow.call(sheetA, {} as any, btn({}) as any);
    assert.equal(slow.call(sheetA, {} as any, btn({}) as any), undefined, 'the double click is dropped');
    const onB = slow.call(sheetB, {} as any, btn({}) as any);
    assert.equal(runs, 2, 'another window runs its own');
    assert.ok(B.actionBusy(sheetA, B.busyKey('rollInit', btn({}))));
    for (const r of releases) r();
    await first; await onB;
    assert.equal(B.actionBusy(sheetA, B.busyKey('rollInit', btn({}))), false, 'free again once done');
    assert.notEqual(B.busyKey('heal', btn({}, 'i1')), B.busyKey('heal', btn({}, 'i2')), 'rows are separate buttons');
  });

  test('a quick action frees its button at once, an error frees it too, and the map is wrapped once', async () => {
    const B = await import('../applications/busy.ts');
    let n = 0;
    const map: any = { toggle: function () { n++; return n; }, boom: async () => { throw new Error('x'); }, obj: { handler: function () { return 'h'; }, buttons: [0] } };
    B.guardActions(map);
    const wrapped = map.toggle;
    B.guardActions(map);
    assert.equal(map.toggle, wrapped);
    const app = {};
    const t = { dataset: {}, closest: () => null } as any;
    assert.equal(map.toggle.call(app, {}, t), 1);
    assert.equal(map.toggle.call(app, {}, t), 2);
    await assert.rejects(map.boom.call(app, {}, t), /x/);
    await assert.rejects(map.boom.call(app, {}, t), /x/, 'not stuck after the error');
    assert.equal(map.obj.handler.call(app, {}, t), 'h');
    assert.deepEqual(map.obj.buttons, [0]);
  });

  test('every sheet class has its actions wrapped (source)', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../applications/sheets.ts', import.meta.url), 'utf8');
    const classes = [...src.matchAll(/^export class (SR2\w+Sheet) extends/gm)].map((m) => m[1]);
    const line = src.slice(src.lastIndexOf('guardActions(cls.DEFAULT_OPTIONS') - 400);
    for (const c of classes) assert.ok(line.includes(String(c)), String(c));
  });
});

describe('v0.99.7 audit PRAC-11: the Loot window re-renders only for what it shows', () => {
  test('token steps and other actors are ignored; its own source, listed actors and loot marks count', async () => {
    const T = await import('../applications/trade942.ts');
    const shown = { actors: new Set(['Actor.box', 'Actor.me']), source: 'Actor.box', sceneId: 's1' };
    const tok = { parent: { id: 's1' } };
    assert.equal(T.lootChangeMatters('updateToken', tok, { x: 100, y: 200 }, shown), false, 'a step');
    assert.equal(T.lootChangeMatters('updateToken', tok, { hidden: true }, shown), true);
    assert.equal(T.lootChangeMatters('updateToken', { parent: { id: 's2' } }, { hidden: true }, shown), false, 'another scene');
    assert.equal(T.lootChangeMatters('createToken', tok, undefined, shown), true);
    assert.equal(T.lootChangeMatters('updateActor', { uuid: 'Actor.guard' }, { system: { wounds: 1 } }, shown), false);
    assert.equal(T.lootChangeMatters('updateActor', { uuid: 'Actor.me' }, { system: { nuyen: 1 } }, shown), true);
    assert.equal(T.lootChangeMatters('updateActor', { uuid: 'Actor.guard' }, { flags: { shadowrun2e_unified: { loot: { on: true } } } }, shown), true, 'a new lootable');
    assert.equal(T.lootChangeMatters('createItem', { parent: { uuid: 'Actor.box' } }, undefined, shown), true);
    assert.equal(T.lootChangeMatters('updateItem', { parent: { uuid: 'Actor.guard' } }, {}, shown), false);
    assert.equal(T.lootChangeMatters('canvasReady', null, undefined, shown), true);
  });
});

describe('v0.99.7 audit SEC-A-4: "this is an undo" options only from a GM', () => {
  test('a player\'s sr2eUndoing or isUndo doesn\'t keep their change out of the GM\'s log', async () => {
    const U = await import('../applications/undo.ts');
    assert.equal(U.changeByGm('gm'), true);
    assert.equal(U.changeByGm('p1'), false);
    assert.equal(U.changeByGm(undefined), false);
    const doc = { uuid: 'Actor.a' };
    assert.equal(U.gmLogs({ sr2eUndoing: true }, doc, 'p1'), true);
    assert.equal(U.gmLogs({ isUndo: true }, doc, 'p1'), true);
    assert.equal(U.gmLogs({}, doc, 'p1'), true);
    assert.equal(U.gmLogs({ sr2eUndoing: true }, doc, 'gm'), false, 'the GM\'s own undo is still not a new step');
    assert.equal(U.gmLogs({ isUndo: true }, doc, 'gm'), false);
  });
});

describe('v0.99.7 audit PRAC-9: the ward sweep in the GM queue', () => {
  test('it runs inside the lock; a sweep for a later time asked meanwhile runs after it', async () => {
    const W = await import('../applications/sorcery96.ts');
    const L = await import('../applications/gmlock.ts');
    const seen: Array<[number, boolean]> = [];
    const ward = (ends: number) => { const w: any = { type: 'barrier', name: 'W', system: { rating: 4, wardDays96: 1, wardEnds96: ends } }; w.update = async (u: any) => { seen.push([ends, L.gmLockHeld()]); await tick(5); w.system.wardEnds96 = u['system.wardEnds96']; }; return w; };
    const a = ward(100); const b = ward(200);
    const first = W.wardSweep([a, b], 150);
    void W.wardSweep([a, b], 250);
    await first;
    await tick(30);
    assert.deepEqual(seen, [[100, true], [200, true]]);
  });
});

describe('v0.99.7 audit SEC-B-6: the codex text is cleaned after the secrets come out', () => {
  test('what the DOMParser round-trip gives back goes through the cleaner again', async () => {
    const C = await import('../applications/codex.ts');
    const cleaned: string[] = [];
    const before = g.foundry.utils.cleanHTML;
    g.foundry.utils.cleanHTML = (s: string) => { cleaned.push(s); return s.replace(/\son\w+=\S+/g, ''); };
    // A parser whose serialisation differs from the input (the parse-context mismatch the finding describes).
    g.DOMParser = class { parseFromString() { return { body: { querySelectorAll: () => [], innerHTML: '<img src=x onerror=alert(1)>' } }; } };
    try {
      const out = C.codexRawText('<noscript><p title="</noscript><img src=x onerror=alert(1)>"></p></noscript><section class="secret">gm</section>');
      assert.equal(cleaned.length, 2, 'cleaned before and after');
      assert.doesNotMatch(out, /onerror/);
    } finally { g.foundry.utils.cleanHTML = before; delete g.DOMParser; }
  });
});

// v0.99.7 (audit PRAC-2, review H2): the world-time hook asks the clock question before it takes the GM lock.
import { readFileSync as readSrc997 } from 'node:fs';
test('PRAC-2: chat.ts asks the clock question outside serialTicks and passes the answer in', () => {
  const src = readSrc997(new URL('../applications/chat.ts', import.meta.url), 'utf8');
  const hook = src.slice(src.indexOf("Hooks.on('updateWorldTime'"), src.indexOf("Hooks.on('updateWorldTime'") + 900);
  assert.match(hook, /afterClockQuestion\(worldTimeIn, dt, options, \(asked\) => serialTicks\(/);
  assert.match(hook, /settleClock\(worldTimeIn, dt, options, asked\)/);
});

describe('v0.99.7 review L5: the import window says "too large" only when it is', () => {
  test('a RangeError or out-of-memory error is "too large"; a bug is not', async () => {
    const I = await import('../applications/importfile.ts');
    assert.equal(I.failedForSize(new RangeError('Invalid array length')), true);
    assert.equal(I.failedForSize(new Error('Array buffer allocation failed')), true);
    assert.equal(I.failedForSize({ name: 'InternalError', message: 'out of memory' }), true);
    assert.equal(I.failedForSize(new TypeError("Cannot read properties of undefined (reading 'cells')")), false);
    assert.equal(I.failedForSize('nope'), false);
  });
});
