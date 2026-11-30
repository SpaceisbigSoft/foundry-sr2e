/**
 * Audit 0.99.7 (PRAC-3, the part the checker kept): a timed psychotropic effect ends on world time, as a surgery
 * recovery does: the lead GM's health tick drops the expired entries of `system.matrix.psyche`, and the update
 * prepares the actor again on every client. A frenzy (until −1) lasts until jacking out. Also the line-860 nit: the
 * recovering items are worked out once per preparation, not once per ware item.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { activePsyche } from '../matrix.ts';

describe('PRAC-3: timed psyche on world time', () => {
  test('expired timed effects are dropped; frenzy and live ones stay', () => {
    const list = [{ kind: 'cyberphobia', icName: 'a', rating: 3, until: 100 }, { kind: 'frenzy', icName: 'b', rating: 4, until: -1 }, { kind: 'judas', icName: 'c', rating: 2, until: 500 }];
    assert.deepEqual(activePsyche(list as any, 200).map((e) => e.icName), ['b', 'c']);
    assert.deepEqual(activePsyche(list as any, 50).length, 3);
  });

  test('the health tick prunes them; prepareDerivedData computes the recovering items once', () => {
    const doc = readFileSync('src/module/documents/index.ts', 'utf8');
    const tick = doc.slice(doc.indexOf('static async #healthTicks('), doc.indexOf('static async #healthTicks(') + 6000);
    assert.match(tick, /const live = activePsyche\(psy, time\);\n\s+if \(live\.length !== psy\.length\) await a\.update\(\{ 'system\.matrix\.psyche': live \}\);/);
    const models = readFileSync('src/module/models/index.ts', 'utf8');
    assert.equal((models.match(/recoveringItemIds\(sys\.recovering/g) ?? []).length, 1);
    assert.match(models, /!healing\.has\(i\.id\)\);/);
  });
});
