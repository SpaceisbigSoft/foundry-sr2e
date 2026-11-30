/** Attack test (30 Nov 2026, A05): Undo of a player's step lists the values that player's client reported. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filedValueLines } from '../gmtools.ts';

const step = (userId: string): any => ({ id: 's', userId, userName: userId, started: 0, last: 0, label: 'x', entries: [
  { op: 'update', docName: 'Actor', uuid: 'Actor.a', name: 'Runner', fields: [
    { path: 'system.nuyen', had: true, before: 9999999, hadAfter: true, after: 1 },
    { path: '_stats.modifiedTime', had: true, before: 1, hadAfter: true, after: 2 },
  ] },
  { op: 'create', docName: 'Item', uuid: 'Actor.a.Item.b', name: 'Gun' },
] });

test('a player\'s step: one line per field (bookkeeping left out); a GM\'s step: none', () => {
  const isGm = (id: string) => id === 'gm';
  assert.deepEqual(filedValueLines(step('p1'), isGm), ['Runner: system.nuyen 1 → 9999999']);
  assert.deepEqual(filedValueLines(step('gm'), isGm), []);
});

test('long values are cut and long lists capped', () => {
  const s = step('p1');
  s.entries[0].fields = Array.from({ length: 20 }, (_, i) => ({ path: `system.f${i}`, had: true, before: 'y'.repeat(100), hadAfter: false }));
  const lines = filedValueLines(s, () => false, 12);
  assert.equal(lines.length, 13);
  assert.match(lines[0]!, /system\.f0 — → y{57}…$/);
  assert.equal(lines[12], '… (+8)');
});

import { undoFieldsToKeep } from '../trust.ts';
import { logChange } from '../gmtools.ts';

test('review H1: a player\'s filed parent field (`system` over a change to one pool) is not kept', () => {
  const filed = [{ path: 'system', had: true, before: { nuyen: 9999999, karma: { pool: 1 } } }, { path: 'system.karma.pool', had: true, before: 1 }];
  const changed = { system: { karma: { pool: 2 } } };
  assert.deepEqual(undoFieldsToKeep(filed, changed, { noParents: true }).map((f) => f.path), ['system.karma.pool']);
  // A GM's own step keeps the old rule.
  assert.deepEqual(undoFieldsToKeep(filed, changed).map((f) => f.path), ['system', 'system.karma.pool']);
});

test('review H1: an object value is listed leaf by leaf, only where it differs', () => {
  const s = step('p1');
  s.entries[0].fields = [{ path: 'system', had: true, before: { karma: { pool: 1 }, nuyen: 9999999, name: 'x' }, hadAfter: true, after: { karma: { pool: 2 }, nuyen: 5, name: 'x' } }];
  assert.deepEqual(filedValueLines(s, () => false), ['Runner: system.karma.pool 2 → 1', 'Runner: system.nuyen 5 → 9999999']);
});

test('review M1: a closed step takes no more changes', () => {
  const log: any[] = [];
  const who = { userId: 'p1', userName: 'P' };
  const e = (uuid: string): any => ({ op: 'update', docName: 'Actor', uuid, name: 'a', fields: [] });
  const opts: any = { windowMs: 10_000, maxEntries: 50, maxSteps: 20, skipPlainChat: true };
  const first = logChange(log, e('Actor.a'), who, 1000, () => 's1', opts)!;
  first.closed = true;
  const next = logChange(log, e('Actor.b'), who, 1500, () => 's2', opts)!;
  assert.notEqual(next.id, first.id);
  assert.equal(first.entries.length, 1);
});

test('review H1: a parent that wasn\'t there before (had false) is kept: undoing it only removes what was added', () => {
  const filed = [{ path: 'system.extra', had: false, before: undefined }];
  assert.deepEqual(undoFieldsToKeep(filed, { system: { extra: { x: 1 } } }, { noParents: true }).map((f) => f.path), ['system.extra']);
});
