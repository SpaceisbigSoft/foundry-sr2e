/**
 * v0.99.7 audit PRAC-13: the creation wizard's cash follows the build from an explicit step (the first open, a change
 * this client made), never from inside `_onRender`.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const g = globalThis as any;
g.Hooks ??= { on() {}, once() {} };
g.foundry = { ...(g.foundry ?? {}), abstract: { TypeDataModel: class {}, DataModel: class {} }, data: { fields: new Proxy({}, { get: () => class { constructor(..._a: any[]) {} } }) }, documents: {},
  utils: { randomID: () => 'r', deepClone: (v: any) => structuredClone(v) },
  applications: { api: { ApplicationV2: class { constructor(_o: any) {} async _onRender() {} }, HandlebarsApplicationMixin: (c: any) => c, DialogV2: {} }, sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} } } };
g.CONFIG = { Actor: {}, Item: {}, Combat: {}, ui: {}, TextEditor: {} };
g.Actor = class {}; g.Item = class {}; g.Combat = class {}; g.Combatant = class {}; g.Application = class {};
g.game = { user: { id: 'p1', isGM: false }, users: Object.assign([], {}), settings: { get: () => undefined }, i18n: { localize: (k: string) => k, format: (k: string) => k, has: () => false } };

const SYS = 'shadowrun2e_unified';
function actor(): any {
  const a: any = { uuid: 'Actor.a', type: 'character', name: 'A', isOwner: true, items: [], updates: [] as any[], system: { nuyen: 0, attributes: {}, skills: [] },
    flags: { [SYS]: { creationDraft: { step: 'priorities', months: 1 }, build: { resources: 'A' } } } };
  a.getFlag = (s: string, k: string) => a.flags[s]?.[k];
  a.update = async (u: any) => { a.updates.push(u); if ('system.nuyen' in u) a.system.nuyen = u['system.nuyen']; };
  return a;
}

describe('v0.99.7 audit PRAC-13: the wizard\'s cash', () => {
  test('syncCash writes the build\'s cash once; rendering writes nothing', async () => {
    const C = await import('../applications/creation.ts');
    const a = actor();
    g.fromUuidSync = () => a;
    const cash = C.wizardChecks(a).cash;
    assert.ok(typeof cash === 'number' && cash > 0, 'Resources A gives cash');
    const w: any = new C.SR2CreationWizard({ actorUuid: 'Actor.a' } as any);
    // Render with a cash difference in its context: no write.
    w.element = { querySelectorAll: () => [] };
    await w._onRender({ cashDiff: true, cashValue: 123 }, {});
    assert.deepEqual(a.updates, []);
    assert.equal(await w.syncCash(), true);
    assert.deepEqual(a.updates, [{ 'system.nuyen': cash }]);
    assert.equal(await w.syncCash(), false, 'in line already: no second write');
  });

  test('no write for a character not in creation, or one this user doesn\'t own', async () => {
    const C = await import('../applications/creation.ts');
    const a = actor();
    g.fromUuidSync = () => a;
    const w: any = new C.SR2CreationWizard({ actorUuid: 'Actor.a' } as any);
    a.isOwner = false;
    assert.equal(await w.syncCash(), false);
    a.isOwner = true; delete a.flags[SYS].creationDraft;
    assert.equal(await w.syncCash(), false);
    assert.deepEqual(a.updates, []);
  });

  test('review L2: one client follows another client\'s change: the active owning player, else the lead GM', async () => {
    const C = await import('../applications/creation.ts');
    const owners = new Set(['p1', 'p2']);
    const a = { testUserPermission: (u: any) => owners.has(u.id) };
    const was = { user: g.game.user, users: g.game.users };
    try {
      g.game.users = Object.assign([{ id: 'gm', isGM: true, active: true }, { id: 'p2', active: true }, { id: 'p1', active: true }, { id: 'p3', active: true }], { activeGM: { id: 'gm', isSelf: true } });
      g.game.user = { id: 'p1' }; assert.equal(C.cashSyncerHere(a), true, 'the first active owner');
      g.game.user = { id: 'p2' }; assert.equal(C.cashSyncerHere(a), false);
      g.game.user = { id: 'p3' }; assert.equal(C.cashSyncerHere(a), false, 'not an owner');
      g.game.user = { id: 'gm', isGM: true }; assert.equal(C.cashSyncerHere(a), false, 'a player owner is on');
      g.game.users = Object.assign([{ id: 'gm', isGM: true, active: true }, { id: 'p1', active: false }], { activeGM: { id: 'gm', isSelf: true } });
      assert.equal(C.cashSyncerHere(a), true, 'no owner on: the lead GM');
    } finally { g.game.user = was.user; g.game.users = was.users; }
  });
});

describe('v0.99.7 review 2 L4: the cash is followed without the wizard open', () => {
  test('the changer\'s client and the designated follower sync from the actor\'s data; others do nothing', async () => {
    const C = await import('../applications/creation.ts');
    const was = { user: g.game.user, users: g.game.users };
    const a = actor();
    a.testUserPermission = (u: any) => u.id === 'p1';
    const cash = C.wizardChecks(a).cash;
    try {
      g.game.users = Object.assign([{ id: 'gm', isGM: true, active: true }, { id: 'p1', active: true }], { activeGM: { id: 'gm', isSelf: false } });
      // The player (owner, the follower) with only the sheet open; the GM dropped gear (userId 'gm').
      g.game.user = { id: 'p1', isGM: false };
      C.followCash(a, {}, 'gm', null);
      assert.deepEqual(a.updates, [], 'a moment later, not at once');
      await new Promise((r) => setTimeout(r, C.CASH_FOLLOW_MS + 50));
      assert.deepEqual(a.updates, [{ 'system.nuyen': cash }]);
      // The changer's own client, no wizard: at once.
      a.system.nuyen = 5; a.updates.length = 0;
      g.game.user = { id: 'gm', isGM: true };
      C.followCash(a, {}, 'gm', null);
      await new Promise((r) => setTimeout(r, 5));
      assert.deepEqual(a.updates, [{ 'system.nuyen': cash }]);
      // Another client that is neither: nothing.
      a.system.nuyen = 5; a.updates.length = 0;
      g.game.user = { id: 'p3', isGM: false };
      C.followCash(a, {}, 'gm', null);
      await new Promise((r) => setTimeout(r, C.CASH_FOLLOW_MS + 50));
      assert.deepEqual(a.updates, []);
      // Not in creation: nothing.
      delete a.flags[SYS].creationDraft;
      g.game.user = { id: 'gm', isGM: true };
      C.followCash(a, {}, 'gm', null);
      await new Promise((r) => setTimeout(r, 5));
      assert.deepEqual(a.updates, []);
      // An open wizard re-renders and syncs through itself.
      a.flags[SYS].creationDraft = { step: 'priorities', months: 1 };
      let soon = 0, synced = 0;
      C.followCash(a, {}, 'gm', { syncCash: async () => { synced++; return true; }, soon: () => { soon++; } });
      assert.deepEqual([synced, soon], [1, 1]);
    } finally { g.game.user = was.user; g.game.users = was.users; }
  });

  test('the follow hooks are registered at start on every client (sr2e-system.ts), not only when a wizard opens', async () => {
    const { readFileSync } = await import('node:fs');
    assert.match(readFileSync('src/module/sr2e-system.ts', 'utf8'), /SR2CreationWizard\.registerCashFollow\(\);/);
  });
});
