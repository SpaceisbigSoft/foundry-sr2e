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
