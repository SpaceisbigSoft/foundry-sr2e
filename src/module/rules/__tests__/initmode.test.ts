/** v0.99.5: the initiative mode (rules/initmode.ts): SR2 Combat Phases and SR3 Initiative Passes from the same totals. */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { initiativeOrder, passFloor, passEndScores, inPass, asInitiativeMode, setInitiativeMode, initiativeModeNow, phaseNow } from '../initmode.ts';

const order = (r: ReturnType<typeof initiativeOrder>) => r.map((a) => `${a.id}${a.score}`);

describe('v0.99.5 initiativeOrder', () => {
  const two = [{ id: 'a', initiative: 27 }, { id: 'b', initiative: 12 }];

  test('SR2 Combat Phases: 27 and 12 count down together (27, 17, 12, 7, 2)', () => {
    const r = initiativeOrder(two, 'sr2');
    assert.deepEqual(order(r), ['a27', 'a17', 'b12', 'a7', 'b2']);
    assert.deepEqual(r.map((x) => x.score), [27, 17, 12, 7, 2]);
  });

  test('SR3 Initiative Passes: everyone once a pass (27, 12 | 17, 2 | 7)', () => {
    const r = initiativeOrder(two, 'sr3');
    assert.deepEqual(order(r), ['a27', 'b12', 'a17', 'b2', 'a7']);
    assert.deepEqual(r.map((x) => x.pass), [0, 0, 1, 1, 2]);
  });

  test('the same totals and the same number of actions in both modes', () => {
    const many = [{ id: 'a', initiative: 31 }, { id: 'b', initiative: 9 }, { id: 'c', initiative: 20 }, { id: 'd', initiative: 15 }];
    const s2 = initiativeOrder(many, 'sr2'), s3 = initiativeOrder(many, 'sr3');
    assert.equal(s2.length, s3.length);
    assert.deepEqual(s2.map((x) => x.score), [...s2.map((x) => x.score)].sort((x, y) => y - x));   // SR2: one countdown
    assert.deepEqual([...s2].map((x) => `${x.id}${x.score}`).sort(), [...s3].map((x) => `${x.id}${x.score}`).sort());
    assert.deepEqual(order(s3), ['a31', 'c20', 'd15', 'b9', 'a21', 'c10', 'd5', 'a11', 'a1']);
  });

  test('ties: the tie values (RULES.INITIATIVE_TIES order) decide, then the id; in both modes', () => {
    const tied = [{ id: 'x', initiative: 14, ties: [4, 3] }, { id: 'y', initiative: 14, ties: [6, 1] }, { id: 'z', initiative: 14, ties: [4, 5] }];
    assert.deepEqual(order(initiativeOrder(tied, 'sr2')), ['y14', 'z14', 'x14', 'y4', 'z4', 'x4']);
    assert.deepEqual(order(initiativeOrder(tied, 'sr3')), ['y14', 'z14', 'x14', 'y4', 'z4', 'x4']);
    const same = [{ id: 'q', initiative: 8 }, { id: 'p', initiative: 8 }];
    assert.deepEqual(order(initiativeOrder(same, 'sr2')), ['p8', 'q8']);
    // A caller's own comparison (the system's _sortCombatants) is used as given.
    assert.deepEqual(order(initiativeOrder(same, 'sr3', { compare: (a, b) => b.id.localeCompare(a.id) })), ['q8', 'p8']);
  });

  test('reaching 0: a score of exactly 10 acts once; 0, negative or not rolled never act', () => {
    const r = [{ id: 'ten', initiative: 10 }, { id: 'zero', initiative: 0 }, { id: 'neg', initiative: -3 }, { id: 'none', initiative: null }];
    assert.deepEqual(order(initiativeOrder(r, 'sr2')), ['ten10']);
    assert.deepEqual(order(initiativeOrder(r, 'sr3')), ['ten10']);
    assert.deepEqual(initiativeOrder([], 'sr2'), []);
  });

  test('a combatant out of the fight (not eligible) takes no turns and does not hold the SR2 countdown up', () => {
    const r = [{ id: 'dead', initiative: 30, eligible: false }, { id: 'b', initiative: 12 }];
    assert.deepEqual(order(initiativeOrder(r, 'sr2')), ['b12', 'b2']);
    assert.deepEqual(order(initiativeOrder(r, 'sr3')), ['b12', 'b2']);
  });

  test('a big gap: SR2 gives the fast one every action before the slow one first acts', () => {
    assert.deepEqual(order(initiativeOrder([{ id: 'a', initiative: 35 }, { id: 'b', initiative: 4 }], 'sr2')), ['a35', 'a25', 'a15', 'a5', 'b4']);
    assert.deepEqual(order(initiativeOrder([{ id: 'a', initiative: 35 }, { id: 'b', initiative: 4 }], 'sr3')), ['a35', 'b4', 'a25', 'a15', 'a5']);
  });
});

describe('v0.99.5 the pass helpers the combat uses', () => {
  const e = [{ id: 'a', initiative: 27 }, { id: 'b', initiative: 12 }, { id: 'c', initiative: null }];

  test('passFloor: SR3 0; SR2 the highest eligible score − 10 (never below 0)', () => {
    assert.equal(passFloor(e, 'sr3'), 0);
    assert.equal(passFloor(e, 'sr2'), 17);
    assert.equal(passFloor([{ id: 'a', initiative: 7 }], 'sr2'), 0);
    assert.equal(passFloor([{ id: 'a', initiative: 27, eligible: false }, { id: 'b', initiative: 12 }], 'sr2'), 2);
    assert.equal(passFloor([], 'sr2'), 0);
  });

  test('inPass: above the floor, and not rolled yet counts as in', () => {
    assert.ok(inPass(27, 17) && !inPass(17, 17) && !inPass(12, 17) && inPass(null, 17) && inPass(undefined, 17));
  });

  test('passEndScores: SR3 everyone − 10; SR2 only the band; not rolled stays not rolled', () => {
    assert.deepEqual(passEndScores(e, 'sr3'), { a: 17, b: 2, c: null });
    assert.deepEqual(passEndScores(e, 'sr2'), { a: 17, b: 12, c: null });
    assert.deepEqual(passEndScores([{ id: 'a', initiative: 17 }, { id: 'b', initiative: 12 }], 'sr2'), { a: 7, b: 2 });
  });

  test('the mode: anything but sr3 is sr2; the module value follows the setting', () => {
    assert.equal(asInitiativeMode('sr3'), 'sr3');
    for (const v of ['sr2', '', null, undefined, 'SR3', 3, { mode: 'sr3' }]) assert.equal(asInitiativeMode(v), 'sr2');
    try {
      assert.equal(setInitiativeMode('sr3'), 'sr3'); assert.equal(initiativeModeNow(), 'sr3');
      assert.equal(setInitiativeMode('nonsense'), 'sr2'); assert.equal(initiativeModeNow(), 'sr2');
    } finally { setInitiativeMode('sr2'); }
    assert.equal(phaseNow(17), 17); assert.equal(phaseNow(null), null);
  });
});
