/**
 * Audit 0.99.7 (PRAC-7, PRAC-8): one wound-modifier function that gives the same answer whatever order the table is
 * listed in (the checker's lowest-first table [[1,1],[3,2],[6,3]] gave +1 for 8 boxes), used by every copy; one table
 * for the wound level of a number of boxes (RULES.BOXES_PER_LEVEL), read by the healing spell's drain, the tokens'
 * wound statuses and the monitor's dividers alike.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULES } from '../config.ts';
import { woundModFor, woundLevelOf, woundLevelRows } from '../wounds.ts';
import { woundModifier } from '../damage.ts';
import { stunTrackTn } from '../health923.ts';
import { matrixWoundModifiers } from '../datawar.ts';
import { woundGroupRanges } from '../look.ts';
import { woundLevel } from '../core.ts';
import { woundLevelForBoxes } from '../arcanum.ts';

const R = RULES as any;
function withTable<T>(key: string, value: unknown, fn: () => T): T {
  const prev = R[key];
  R[key] = value;
  try { return fn(); } finally { R[key] = prev; }
}

describe('PRAC-7: the wound modifier in any order of the table', () => {
  test('default table: +1 at 1, +2 at 3, +3 at 6', () => {
    assert.deepEqual([0, 1, 2, 3, 5, 6, 8, 10].map(woundModFor), [0, 1, 1, 2, 2, 3, 3, 3]);
  });

  test('the checker\'s lowest-first table gives the same answers everywhere', () => {
    const def = [0, 1, 2, 3, 5, 6, 8, 10].map(woundModFor);
    withTable('WOUND_MODIFIERS', [[1, 1], [3, 2], [6, 3]], () => {
      assert.deepEqual([0, 1, 2, 3, 5, 6, 8, 10].map(woundModFor), def);
      assert.equal(woundModifier({ physical: 8, stun: 0 } as any), 3); // was 1
      assert.equal(stunTrackTn(4), 2);
      assert.equal(matrixWoundModifiers(7)[0]?.value, 3);
      assert.deepEqual(woundGroupRanges('physical').map((g) => g.label).slice(0, 3), ['+1', '+2', '+3']);
    });
    // A table listed in a jumbled order.
    withTable('WOUND_MODIFIERS', [[3, 2], [1, 1], [6, 3]], () => assert.equal(woundModifier({ physical: 7, stun: 3 } as any), 5));
  });

  test('no hand-copied loop over the table is left', () => {
    for (const f of ['damage.ts', 'health923.ts', 'look.ts', 'datawar.ts', 'hazards.ts']) {
      const src = readFileSync(`src/module/rules/${f}`, 'utf8');
      assert.doesNotMatch(src, /of RULES\.WOUND_MODIFIERS\)|RULES\.WOUND_MODIFIERS\.find/, f);
    }
  });
});

describe('PRAC-8: one table for the wound level of a number of boxes', () => {
  test('woundLevel and woundLevelForBoxes agree, by default and under a house rule', () => {
    const check = () => { for (let b = 0; b <= 12; b++) assert.equal(woundLevelForBoxes(b), woundLevel(b), `boxes ${b}`); };
    check();
    assert.deepEqual([0, 1, 3, 6, 10].map(woundLevelOf), [null, 'L', 'M', 'S', 'D']);
    withTable('BOXES_PER_LEVEL', { L: 1, M: 4, S: 7, D: 10 }, () => {
      check();
      assert.equal(woundLevelForBoxes(3), 'L');
      assert.deepEqual(woundLevelRows(), [[1, 'L'], [4, 'M'], [7, 'S'], [10, 'D']]);
      // The monitor's dividers move with it.
      assert.deepEqual(woundGroupRanges('physical').map((g) => [g.from, g.to]), [[1, 3], [4, 6], [7, 9], [10, 10]]);
    });
  });
});
