/**
 * Audit 0.99.7 (PRAC-4): a GM's Karma award and a player's purchase written at the same moment both count. The two
 * clients' updates are simulated as the server applies them (one after the other, each replacing the fields it sets);
 * the client whose write was overwritten finds it (`lostWrite`) and makes it again (`reapplyUpdate`).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { moneyWrite, lostWrite, reapplyUpdate, type MoneyWrite } from '../ledger.ts';

type Actor = Record<string, any>;
const get = (a: Actor) => (p: string) => p.split('.').reduce((o: any, k) => (o == null ? undefined : o[k]), a);
const set = (a: Actor, upd: Record<string, unknown>) => {
  for (const [p, v] of Object.entries(upd)) { const ks = p.split('.'); let o = a; for (const k of ks.slice(0, -1)) o = (o[k] ??= {}); o[ks.at(-1)!] = structuredClone(v); }
};
const start = (): Actor => ({ system: { nuyen: 1000, karma: { good: 10, pool: 1, career: 20 }, ledger: [{ t: 0, kind: 'karma', amount: 20, reason: 'old', id: '' }] } });

/** A client's write as #ledgerWith and _preUpdate build it, from the copy of the actor that client has. */
function write(local: Actor, upd: Record<string, unknown>, line: { kind: string; amount: number; reason: string; id: string }): { upd: Record<string, unknown>; w: MoneyWrite } {
  const full = { ...upd, 'system.ledger': [...local.system.ledger, { t: 1, ...line }] };
  const w = moneyWrite((p) => (full as any)[p], get(local), local.system.ledger, full['system.ledger'], Date.now() + 20_000)!;
  return { upd: full, w };
}

describe('PRAC-4: concurrent money writes', () => {
  test('a GM award and a player purchase made from the same state: the loser mends, both count', () => {
    for (const order of ['gm-last', 'player-last'] as const) {
      const server = start();
      const gmCopy = structuredClone(server), playerCopy = structuredClone(server);
      const award = write(gmCopy, { 'system.karma.good': gmCopy.system.karma.good + 5, 'system.karma.career': gmCopy.system.karma.career + 5 }, { kind: 'karma', amount: 5, reason: 'award', id: 'A' });
      const spend = write(playerCopy, { 'system.karma.good': playerCopy.system.karma.good - 3 }, { kind: 'karma', amount: -3, reason: 'skill', id: 'B' });
      const [first, last] = order === 'gm-last' ? [spend, award] : [award, spend];
      set(server, first.upd); set(server, last.upd);
      // The lost one: the earlier write's lines are gone, the later's are there.
      assert.equal(lostWrite(last.w, get(server), server.system.ledger), null);
      const lost = lostWrite(first.w, get(server), server.system.ledger);
      assert.ok(lost, order);
      set(server, reapplyUpdate(lost!, get(server), server.system.ledger, 100));
      assert.equal(server.system.karma.good, 12, order);                  // 10 + 5 − 3
      assert.equal(server.system.karma.career, 25, order);
      assert.deepEqual(server.system.ledger.map((e: any) => e.id).filter(Boolean).sort(), ['A', 'B'], order);
      // Mended once: nothing more to do for either.
      assert.equal(lostWrite(first.w, get(server), server.system.ledger), null);
      assert.equal(lostWrite(last.w, get(server), server.system.ledger), null);
    }
  });

  test('different fields: only the lost ledger line comes back (the field was not overwritten)', () => {
    const server = start();
    const a = structuredClone(server), b = structuredClone(server);
    const pay = write(a, { 'system.nuyen': a.system.nuyen + 500 }, { kind: 'nuyen', amount: 500, reason: 'run', id: 'N' });
    const spend = write(b, { 'system.karma.good': b.system.karma.good - 2 }, { kind: 'karma', amount: -2, reason: 'x', id: 'K' });
    set(server, pay.upd); set(server, spend.upd);
    const lost = lostWrite(pay.w, get(server), server.system.ledger)!;
    assert.deepEqual(lost.deltas, {});
    set(server, reapplyUpdate(lost, get(server), server.system.ledger, 100));
    assert.equal(server.system.nuyen, 1500);
    assert.equal(server.system.karma.good, 8);
    assert.deepEqual(server.system.ledger.map((e: any) => e.id).filter(Boolean), ['K', 'N']);
  });

  test('a cleared or hand-edited ledger is not a lost write', () => {
    const server = start();
    const w = write(structuredClone(server), { 'system.nuyen': 1100 }, { kind: 'nuyen', amount: 100, reason: 'x', id: 'N' });
    set(server, w.upd);
    set(server, { 'system.ledger': [] });
    assert.equal(lostWrite(w.w, get(server), server.system.ledger), null);
    set(server, { 'system.ledger': [{ t: 2, kind: 'nuyen', amount: 1, reason: 'typed in' }] });
    assert.equal(lostWrite(w.w, get(server), server.system.ledger), null);
  });

  test('no write is remembered without a new ledger line or a money change', () => {
    assert.equal(moneyWrite(() => undefined, () => 0, [], [{ id: '' }], 0), null);
    const w = moneyWrite((p) => (p === 'system.nuyen' ? 5 : undefined), () => 5, [], [{ id: 'x' }], 0)!;
    assert.deepEqual(w.deltas, {});
  });

  test('wired: ledger lines carry an id, _preUpdate remembers, _onUpdate mends', () => {
    const src = readFileSync('src/module/documents/index.ts', 'utf8');
    assert.match(src, /\.\.\.entries\.map\(\(e\) => \(\{ t, \.\.\.e, id: SR2Actor\.#ledgerId\(\) \}\)\)/);
    assert.match(src, /options\.sr2eMoneyWrite = w;/);
    assert.match(src, /after\('money writes', this\.#mendMoneyWrites\(\)\)/);
    const models = readFileSync('src/module/models/index.ts', 'utf8');
    assert.match(models, /id: new fields\.StringField\(\{ required: false, blank: true, initial: '' \}\)/);
  });
});
