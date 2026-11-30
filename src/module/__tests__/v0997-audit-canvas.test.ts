/**
 * v0.99.7 audit fixes in canvas.ts: a player's area request is tied to their own recent blast card, counted and
 * bounded by the rules (SEC-A-3); the area sweep runs in the GM queue, one at a time, errors logged (PRAC-9).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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

describe('v0.99.7 audit SEC-A-3: a gas device\'s cloud (the second proof)', () => {
  const uuids = new Map<string, any>();
  const scene = { id: 'sc1', grid: { size: 100 } };
  const site = (o: any = {}) => ({ uuid: 'Actor.site', type: 'site', system: { alert: 'lockdown', devices: [{ id: 'gas1', kind: 'gas', active: true, bypassed: false, radius: 6, tokenUuid: 'Scene.sc1.Token.dev' }], ...o },
    testUserPermission: (u: any, lvl: string) => lvl === 'OWNER' && u?.id === 'p1' });
  const setup = (s: any) => {
    uuids.clear(); uuids.set('Actor.site', s); uuids.set('Scene.sc1.Token.dev', { x: 1000, y: 500, width: 1, height: 1, parent: scene });
    g.fromUuidSync = (u: string) => uuids.get(u) ?? null;
    g.game.scenes = { get: (id: string) => (id === 'sc1' ? scene : null) };
    g.game.actors = [s];
  };
  const req = (o: any = {}) => ({ sceneId: 'sc1', x: 1050, y: 550, radius: 6, smoke: 'smoke', turns: 999, gas: { siteUuid: 'Actor.site', deviceId: 'gas1' }, ...o });

  test('the owner\'s site in lockdown, its gas device at the spot: allowed, the device\'s radius, the rules\' linger time', async () => {
    const C = await import('../applications/canvas.ts');
    const { RULES } = await import('../rules/index.ts');
    C.resetAreaCountsForTests(); setup(site());
    assert.deepEqual(C.recentGasDevice(P1, { x: 1050, y: 550 }, 'sc1'), { siteUuid: 'Actor.site', deviceId: 'gas1' }, 'the client finds its proof');
    const r = C.checkAreaRequest(req(), P1);
    assert.ok(r.ok);
    assert.equal(r.ok && r.turns, (RULES as any).COMBAT_V61.smoke.lingerTurns);
    assert.equal(C.checkAreaRequest(req({ radius: 7 }), P1).ok, false, 'past the device\'s radius');
    assert.equal(C.checkAreaRequest(req(), P1).ok, true);
    assert.equal(C.checkAreaRequest(req(), P1).ok, false, 'at most twice per device');
  });

  test('refused: another player, no lockdown, a bypassed device, the wrong spot, no smoke', async () => {
    const C = await import('../applications/canvas.ts');
    C.resetAreaCountsForTests();
    setup(site());
    assert.equal(C.checkAreaRequest(req(), { id: 'p2', isGM: false }).ok, false);
    assert.equal(C.checkAreaRequest(req({ x: 3000 }), P1).ok, false);
    assert.equal(C.checkAreaRequest(req({ smoke: '' }), P1).ok, false);
    assert.equal(C.checkAreaRequest(req({ gas: { siteUuid: 'Actor.site', deviceId: 'nope' } }), P1).ok, false);
    setup(site({ alert: 'active' }));
    assert.equal(C.checkAreaRequest(req(), P1).ok, false);
    assert.equal(C.recentGasDevice(P1, { x: 1050, y: 550 }, 'sc1'), null);
    setup(site({ devices: [{ id: 'gas1', kind: 'gas', active: true, bypassed: true, tokenUuid: 'Scene.sc1.Token.dev' }] }));
    assert.equal(C.checkAreaRequest(req(), P1).ok, false);
    delete g.fromUuidSync; delete g.game.actors;
  });
});

describe('v0.99.7 review L4: the detonated card is named, and a refusal is shown', () => {
  test('the card named by the caller goes in the request; the GM\'s refusal reaches the player; a timeout says nothing', async () => {
    const C = await import('../applications/canvas.ts');
    const S = await import('../applications/socket.ts');
    msgs.clear();
    card('older', 'p1', 5000, { blast: frag });
    card('newer', 'p1', 1000, { blast: frag });
    const sent: any[] = [];
    const warns: string[] = [];
    const saved = { user: g.game.user, users: g.game.users, ui: g.ui, scenes: g.game.scenes };
    let n = 0;
    g.foundry.utils.randomID = () => `rqL4-${++n}`;
    g.game.socket = { emit: (_s: string, m: any) => { sent.push(m); } };
    g.game.user = { id: 'p1', isGM: false, hasPermission: () => false };
    g.game.users = Object.assign([], { activeGM: { id: 'gm', isSelf: false, active: true } });
    g.game.scenes = { get: (id: string) => (id === 'sc1' ? { id: 'sc1' } : null) };
    g.ui = { notifications: { warn: (m: string) => { warns.push(m); }, info() {}, error() {} } };
    try {
      await C.drawArea({ x: 1, y: 2 }, 5, 'Grenade', 20, 'sc1', { cardId: 'older' });
      assert.equal(sent[0]?.data?.source, 'older', 'the card that went off, not the newest');
      // Review 2 L1: two card actions at once, interleaved over awaits, each name their own card, and nothing is left
      // behind for a later request outside a card action.
      const action = async (cardId: string, wait: number) => { await new Promise((r) => setTimeout(r, wait)); await C.drawArea({ x: 1, y: 2 }, 5, 'Grenade', 20, 'sc1', { cardId }); };
      await Promise.all([action('older', 10), action('newer', 1)]);
      assert.deepEqual([sent[1]?.data?.source, sent[2]?.data?.source], ['newer', 'older']);
      await C.drawArea({ x: 1, y: 2 }, 5, 'Grenade', 20, 'sc1');
      assert.equal(sent[3]?.data?.source, 'newer', 'no card named: the newest');
      await S.handleSocket({ type: 'reply', id: sent[0].id, to: 'p1', ok: false, note: 'Too many areas asked for just now.' } as any, 'gm');
      await new Promise((r) => setTimeout(r, 5));
      assert.deepEqual(warns, ['Too many areas asked for just now.']);
      for (const m of sent.slice(1)) await S.handleSocket({ type: 'reply', id: m.id, to: 'p1', ok: true } as any, 'gm');
      await new Promise((r) => setTimeout(r, 5));
      assert.equal(warns.length, 1, 'an accepted area shows nothing');
      assert.equal(C.areaRefused({ ok: false, note: 'x', timedOut: true }), false);
      assert.equal(C.areaRefused({ ok: true }), false);
    } finally { Object.assign(g.game, { user: saved.user, users: saved.users, scenes: saved.scenes }); g.ui = saved.ui; delete g.game.socket; }
  });
});

describe('v0.99.7 review 2 L1: no module-wide area card', () => {
  test('canvas.ts keeps no area-card state; every detonation from a card names that card for the blast and its cloud', () => {
    const canvas = readFileSync('src/module/applications/canvas.ts', 'utf8');
    assert.ok(!/withAreaCard|let areaCard/.test(canvas));
    const chat = readFileSync('src/module/applications/chat.ts', 'utf8');
    assert.ok(!/withAreaCard/.test(chat));
    const calls = chat.split('() => detonateAt(').slice(1);
    assert.equal(calls.length, 6);
    for (const c of calls) assert.match(c.split('\n')[0]!, /\{ cardId: message\?\.id \}\)\)/);
    assert.match(chat, /void drawArea\(point, radius, [^\n]*cardId \? \{ cardId \} : \{\}\);/);
    assert.match(chat, /conf\.bonus, point, cardId \? \{ cardId \} : \{\}\);/);
    const doc = readFileSync('src/module/documents/index.ts', 'utf8');
    assert.match(doc, /smoke: cloud\.smoke, \.\.\.\(more\.cardId \? \{ cardId: more\.cardId \} : \{\}\) \}\)/);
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
