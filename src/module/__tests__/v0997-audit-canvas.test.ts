/**
 * v0.99.7 audit fixes in canvas.ts: a player's area request is tied to their own recent blast card, counted and
 * bounded by the rules (SEC-A-3); the area sweep runs in the GM queue, one at a time, errors logged (PRAC-9).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const g = globalThis as any;
g.Hooks ??= { on() {}, once() {} };
g.foundry ??= {};
g.foundry.utils ??= { randomID: () => 'r' };
g.foundry.applications ??= { api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (c: any) => c } };
g.CONFIG ??= { Actor: {} };
const SYS = 'shadowrun2e_unified';
const msgs = new Map<string, any>();
const card = (id: string, author: string, ageMs: number, flags: any) => { const m = { id, author: { id: author }, timestamp: Date.now() - ageMs, flags: { [SYS]: flags } }; msgs.set(id, m); return m; };
g.game = { user: { id: 'gm', isGM: true }, users: Object.assign([], { activeGM: { id: 'gm', isSelf: true } }), messages: { get: (id: string) => msgs.get(id) ?? null, get contents() { return [...msgs.values()]; } }, i18n: { localize: (k: string) => k, format: (k: string) => k, has: () => false } };

const P1 = { id: 'p1', isGM: false };
const frag = { power: 10, perMetre: 1, kind: 'frag' };

describe('v0.99.7 audit SEC-A-3: drawArea requests', () => {
  test('the caps follow the rules: a cloud by the smoke rules, a blast by its Power', async () => {
    const C = await import('../applications/canvas.ts');
    const { RULES } = await import('../rules/index.ts');
    const smoke = C.areaRequestCaps(frag, true);
    assert.equal(smoke.turns, (RULES as any).COMBAT_V61.smoke.lingerTurns);
    assert.equal(smoke.radius, Math.max((RULES as any).COMBAT_V61.smoke.radiusMetres, (RULES as any).SECURITY_V61.gas.radiusMetres));
    assert.ok(C.areaRequestCaps({ power: 10, perMetre: 1 }, false).radius >= 9);
    assert.ok(C.areaRequestCaps({ power: 200, perMetre: 0.0001 }, false).radius <= 100, 'never past 100 m');
  });

  test('no card, someone else\'s card, an old card or a card with no blast: refused', async () => {
    const C = await import('../applications/canvas.ts');
    C.resetAreaCountsForTests();
    card('other', 'p2', 1000, { blast: frag });
    card('old', 'p1', C.AREA_SOURCE_MAX_AGE_MS + 5000, { blast: frag });
    card('plain', 'p1', 1000, {});
    for (const source of [undefined, 'nope', 'other', 'old', 'plain']) {
      const r = C.checkAreaRequest({ radius: 5, source }, P1);
      assert.equal(r.ok, false, String(source));
    }
  });

  test('the asker\'s own recent blast card: allowed within the caps, at most twice per card', async () => {
    const C = await import('../applications/canvas.ts');
    C.resetAreaCountsForTests();
    card('mine', 'p1', 1000, { blast: frag });
    assert.equal(C.checkAreaRequest({ radius: 100, source: 'mine' }, P1).ok, false, 'a 100 m cloud from a Power 10 grenade');
    const ok = C.checkAreaRequest({ radius: 9, source: 'mine', smoke: 'smoke', turns: 200 }, P1);
    assert.ok(ok.ok && ok.turns <= C.areaRequestCaps(frag, true).turns, 'turns cut to the rules\' linger time');
    assert.equal(C.checkAreaRequest({ radius: 9, source: 'mine' }, P1).ok, true);
    assert.equal(C.checkAreaRequest({ radius: 9, source: 'mine' }, P1).ok, false, 'a third area from one card');
  });

  test('a landed grenade\'s card counts; a user gets a few areas a minute at most', async () => {
    const C = await import('../applications/canvas.ts');
    C.resetAreaCountsForTests();
    let okCount = 0;
    for (let i = 0; i < 10; i++) {
      card(`land${i}`, 'p1', 1000, { pendingBlast: { ctx: frag } });
      if (C.checkAreaRequest({ radius: 3, source: `land${i}` }, P1).ok) okCount++;
    }
    assert.equal(okCount, C.AREA_PER_USER_PER_MIN);
    // A GM is not limited.
    assert.equal(C.checkAreaRequest({ radius: 50 }, { id: 'gm', isGM: true }).ok, true);
  });

  test('the client names its newest recent blast card', async () => {
    const C = await import('../applications/canvas.ts');
    msgs.clear();
    card('a', 'p1', 5000, { blast: frag });
    card('b', 'p2', 3000, { blast: frag });
    card('c', 'p1', 2000, {});
    assert.equal(C.recentBlastCard('p1'), 'a');
    card('d', 'p1', 1000, { pendingBlast: { ctx: frag } });
    assert.equal(C.recentBlastCard('p1'), 'd');
    assert.equal(C.recentBlastCard('p3'), '');
  });
});

describe('v0.99.7 audit PRAC-9: GM sweeps', () => {
  test('a sweep runs in the GM lock, never two at once; one asked for meanwhile runs once after; errors are logged', async () => {
    const C = await import('../applications/canvas.ts');
    const L = await import('../applications/gmlock.ts');
    const ran: string[] = [];
    let inLock = 0;
    const s = C.gmSweeper<string>(async (cause) => { if (L.gmLockHeld()) inLock++; ran.push(cause); await new Promise((r) => setTimeout(r, 10)); if (cause === 'bad') throw new Error('boom'); }, 'test sweep');
    const logged: unknown[] = [];
    const w = console.warn; console.warn = (...a: unknown[]) => { logged.push(a); };
    try {
      const first = s.run('one');
      void s.run('two'); void s.run('three');
      await first;
      assert.deepEqual(ran, ['one', 'three'], 'the queued ones fold into one run, with the newest cause');
      assert.equal(inLock, 2);
      await s.run('bad');
      assert.equal(logged.length, 1);
      assert.equal(s.busy(), false);
    } finally { console.warn = w; }
  });
});
