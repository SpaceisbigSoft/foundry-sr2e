/**
 * v0.99.7 audit fixes in settings.ts: an object-valued house rule survives a second apply and the stored setting is
 * never written (PRAC-1); the refresh after a rules change is merged and prepares the viewed scene first (PRAC-15).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const g = globalThis as any;
g.foundry ??= {};
g.foundry.applications ??= { api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (c: any) => c } };
g.foundry.applications.api ??= { ApplicationV2: class {} };
g.Hooks ??= { on() {}, once() {} };

describe('v0.99.7 audit: house rules', () => {
  test('PRAC-1: an object-valued advanced rule is kept over two applies, and the stored object is untouched', async () => {
    const S = await import('../settings.ts');
    const { RULES } = await import('../rules/index.ts');
    const book = structuredClone((RULES as any).COMBAT.prone);
    const changed = { ...book, targetMelee: 5 };
    const stored = { values: {}, advanced: { 'COMBAT.prone': changed } };
    const copy = structuredClone(stored);
    try {
      assert.deepEqual(S.applyHouseRules(stored), []);
      assert.equal((RULES as any).COMBAT.prone.targetMelee, 5);
      assert.notEqual((RULES as any).COMBAT.prone, changed, 'RULES holds a copy, not the stored object');
      assert.deepEqual(S.applyHouseRules(stored), []);
      assert.equal((RULES as any).COMBAT.prone.targetMelee, 5, 'the second apply keeps the house rule');
      assert.deepEqual(stored, copy, 'the stored setting value is never written');
      // Changing RULES afterwards doesn't reach the stored value either.
      (RULES as any).COMBAT.prone.targetMelee = 9;
      assert.equal(changed.targetMelee, 5);
    } finally {
      S.applyHouseRules({ values: {}, advanced: {} });
    }
    assert.deepEqual((RULES as any).COMBAT.prone, book);
  });
});

describe('v0.99.7 audit: refresh after a rules change', () => {
  test('PRAC-15: the scenes viewed or fought in come first, the rest after', async () => {
    const S = await import('../settings.ts');
    const scenes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const r = S.scenesByUrgency(scenes, 'b', new Set(['c']));
    assert.deepEqual(r.now.map((s) => s.id), ['b', 'c']);
    assert.deepEqual(r.later.map((s) => s.id), ['a']);
  });

  test('PRAC-15: calls in one moment are merged into one pass; every actor is still prepared once', async () => {
    const S = await import('../settings.ts');
    const prepared: string[] = [];
    const actor = (id: string) => ({ name: id, reset() {}, prepareData() { prepared.push(id); } });
    const tok = (id: string, linked = false) => ({ actorLink: linked, actor: actor(id) });
    const rendered: string[] = [];
    const app = (id: string, doc = false) => ({ id, rendered: true, document: doc ? {} : undefined, render() { rendered.push(id); } });
    g.game = { actors: [actor('w1'), actor('w2')], scenes: [{ id: 'view', tokens: [tok('t-view'), tok('t-linked', true)] }, { id: 'fight', tokens: [tok('t-fight')] }, { id: 'far', tokens: [tok('t-far')] }],
      combats: [{ scene: { id: 'fight' } }] };
    g.canvas = { scene: { id: 'view' } };
    g.foundry.applications.instances = new Map([['s', app('sheet', true)], ['h', app('sr2e-house-rules')], ['x', app('other')]]);
    try {
      const p1 = S.refreshAfterRulesChange();
      const p2 = S.refreshAfterRulesChange({ houseWindow: true });
      assert.equal(prepared.length, 0, 'nothing runs inline');
      await Promise.all([p1, p2]);
      assert.deepEqual(prepared.slice(0, 4), ['w1', 'w2', 't-view', 't-fight']);
      assert.deepEqual(prepared.sort(), ['t-far', 't-fight', 't-view', 'w1', 'w2'], 'each prepared once, the far scene too');
      assert.deepEqual(rendered.sort(), ['sheet', 'sr2e-house-rules'], 'the merged call keeps the house-rules window option');
    } finally { delete g.canvas; g.foundry.applications.instances = undefined; }
  });
});
