/**
 * v0.99.7 audit fixes: the GM lock's per-task limit and its stuck warning (SEC-A-6, PRAC-12), and relay replies
 * accepted only from the GM (SEC-A-7, BLD-6).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const g = globalThis as any;
g.Hooks ??= { on() {}, once() {} };
g.foundry ??= {};
g.foundry.utils = { ...(g.foundry.utils ?? {}), randomID: () => 'rq1' };
const warned: string[] = [];
g.ui = { notifications: { warn: (m: string) => { warned.push(m); }, info() {}, error() {} } };
g.game = { user: { id: 'p1', isGM: false }, users: Object.assign([], { activeGM: { id: 'gm', isSelf: false, active: true }, get: () => null }), i18n: { localize: (k: string) => k, format: (k: string) => k, has: () => false } };

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
// The lock's own timers are unref'd (they never keep Foundry's page or a test run alive), so a test waiting on them
// keeps the event loop busy itself.
const quietly = async <T>(fn: () => Promise<T>): Promise<T> => {
  const w = console.warn; console.warn = () => {};
  const keep = setInterval(() => undefined, 5);
  try { return await fn(); } finally { console.warn = w; clearInterval(keep); }
};

describe('v0.99.7 audit: the GM lock', () => {
  test('SEC-A-6 / review M1: a long task keeps the lock (no hand-over); the GM is told which, again while it runs', async () => {
    const L = await import('../applications/gmlock.ts');
    L.setGmLockTimesForTests({ taskMs: 20, warnMs: 10_000 });
    const was = g.game.user; g.game.user = { id: 'gm', isGM: true };
    warned.length = 0;
    try {
      let release!: (v: string) => void;
      const order: string[] = [];
      await quietly(async () => {
        const stuck = L.withGmLock(() => new Promise<string>((r) => { release = r; }), 'slowRerun');
        const later = L.withGmLock(async () => { order.push('later'); return 2; });
        await tick(70);
        assert.deepEqual(order, [], 'the later task still waits: never two tasks in the lock');
        assert.equal(L.gmLockHeld(), true);
        assert.ok(warned.length >= 2, 'told again while it still holds the lock');
        assert.ok(warned.every((m) => m.includes('slowRerun')), 'the warning names the task');
        release('late'); assert.equal(await stuck, 'late');
        assert.equal(await later, 2);
        const n = warned.length; await tick(50);
        assert.equal(warned.length, n, 'no more warnings once it finished');
      });
      assert.deepEqual(order, ['later']);
      const seen: number[] = [];
      await Promise.all([L.withGmLock(async () => { await tick(5); seen.push(1); }), L.withGmLock(async () => { seen.push(2); })]);
      assert.deepEqual(seen, [1, 2]);
    } finally { L.setGmLockTimesForTests(); g.game.user = was; }
  });

  test('SEC-A-6: a task that finishes in time is not cut off, and an error still reaches its caller', async () => {
    const L = await import('../applications/gmlock.ts');
    L.setGmLockTimesForTests({ taskMs: 1000 });
    try {
      const seen: string[] = [];
      const a = L.withGmLock(async () => { await tick(20); seen.push('a'); });
      const b = L.withGmLock(async () => { seen.push('b'); throw new Error('boom'); });
      const c = L.withGmLock(async () => { seen.push('c'); });
      await a; await assert.rejects(b, /boom/); await c;
      assert.deepEqual(seen, ['a', 'b', 'c']);
    } finally { L.setGmLockTimesForTests(); }
  });

  test('PRAC-12: the stuck warning comes again for a later stall once the queue drained', async () => {
    const L = await import('../applications/gmlock.ts');
    L.setGmLockTimesForTests({ warnMs: 10, taskMs: 10_000 });
    warned.length = 0;
    try {
      await quietly(async () => {
        for (let round = 0; round < 2; round++) {
          let release!: () => void;
          const held = L.withGmLock(() => new Promise<void>((r) => { release = r; }));
          const waiting = L.withGmLock(async () => undefined);
          await tick(30);
          release(); await held; await waiting;
          assert.equal(L.gmLockBusy(), false);
        }
      });
      assert.equal(warned.length, 2, 'one warning per stall, not one per session');
    } finally { L.setGmLockTimesForTests(); }
  });
});

describe('v0.99.7 audit: relay replies only from the GM', () => {
  const ask = async () => {
    const S = await import('../applications/socket.ts');
    g.game.socket = { emit() {} };
    g.game.user = { id: 'p1', isGM: false };
    g.game.users.activeGM = { id: 'gm', isSelf: false, active: true };
    return { S, p: S.requestGm('nextTurn', {}, 60) };
  };

  test('SEC-A-7 / BLD-6: a reply from another player (senderId p2) does not answer the request', async () => {
    const { S, p } = await ask();
    await S.handleSocket({ type: 'reply', id: 'rq1', to: 'p1', ok: true, note: 'forged' } as any, 'p2');
    const r = await p;
    assert.equal(r.timedOut, true);
    assert.equal(r.ok, false);
  });

  test('a reply with no sender is refused too', async () => {
    const { S, p } = await ask();
    await S.handleSocket({ type: 'reply', id: 'rq1', to: 'p1', ok: true } as any);
    assert.equal((await p).timedOut, true);
  });

  test('the active GM\'s reply answers it', async () => {
    const { S, p } = await ask();
    await S.handleSocket({ type: 'reply', id: 'rq1', to: 'p1', ok: true, note: 'done' } as any, 'gm');
    assert.deepEqual(await p, { ok: true, note: 'done' });
  });

  test('while no GM is active, only the GM the request went to may answer', async () => {
    const { S, p } = await ask();
    g.game.users.activeGM = null;
    await S.handleSocket({ type: 'reply', id: 'rq1', to: 'p1', ok: true } as any, 'p2');
    await S.handleSocket({ type: 'reply', id: 'rq1', to: 'p1', ok: true, note: 'gm' } as any, 'gm');
    assert.deepEqual(await p, { ok: true, note: 'gm' });
    assert.equal(S.replyFromGm('p2', 'gm'), false);
    assert.equal(S.replyFromGm('p2', ''), false);
    assert.equal(S.replyFromGm(undefined, 'gm'), false);
  });
});
