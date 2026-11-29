/** v0.99.4: the initiative mode (rules/initmode.ts): SR2 Combat Phases and SR3 Initiative Passes from the same totals. */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { initiativeOrder, passFloor, passEndScores, inPass, asInitiativeMode, setInitiativeMode, initiativeModeNow, phaseNow, sr3Compare, tieRoll, sr1Actions, sr1Compare } from '../initmode.ts';

const order = (r: ReturnType<typeof initiativeOrder>) => r.map((a) => `${a.id}${a.score}`);

describe('v0.99.4 initiativeOrder', () => {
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

  test('SR2 ties: the system\'s tie values (RULES.INITIATIVE_TIES order) decide, then the id', () => {
    const tied = [{ id: 'x', initiative: 14, ties: [4, 3] }, { id: 'y', initiative: 14, ties: [6, 1] }, { id: 'z', initiative: 14, ties: [4, 5] }];
    assert.deepEqual(order(initiativeOrder(tied, 'sr2')), ['y14', 'z14', 'x14', 'y4', 'z4', 'x4']);
    const same = [{ id: 'q', initiative: 8 }, { id: 'p', initiative: 8 }];
    assert.deepEqual(order(initiativeOrder(same, 'sr2')), ['p8', 'q8']);
    // A caller's own comparison (the system's _sortCombatants) is used as given.
    assert.deepEqual(order(initiativeOrder(same, 'sr3', { compare: (a, b) => b.id.localeCompare(a.id) })), ['q8', 'p8']);
  });

  test('SR3 ties (SR3 Core pp. 100–103): adjusted Reaction, then unaugmented Reaction, then the die roll', () => {
    const tied = [{ id: 'x', initiative: 14, reaction: 5, naturalReaction: 4, roll: 6 }, { id: 'y', initiative: 14, reaction: 6, naturalReaction: 3, roll: 1 },
      { id: 'z', initiative: 14, reaction: 5, naturalReaction: 5, roll: 1 }, { id: 'w', initiative: 14, reaction: 5, naturalReaction: 4, roll: 2 }];
    assert.deepEqual(order(initiativeOrder(tied, 'sr3')), ['y14', 'z14', 'x14', 'w14', 'y4', 'z4', 'x4', 'w4']);
    // The system's tie values are not SR3's: they don't decide under SR3.
    assert.equal(sr3Compare({ id: 'a', initiative: 9, ties: [9] }, { id: 'b', initiative: 9, ties: [1] }), 0);
  });

  test('SR3 tie: a wounded character who dropped to the same score keeps the place his first-pass score gave him', () => {
    // First pass: Ace 22, Bo 19 (Bo has the better Reaction). A wound takes 3 off Ace's score: both now on 9 in pass 2.
    const ace = { id: 'ace', initiative: 9, firstPass: 22, reaction: 4, naturalReaction: 4, roll: 1 };
    const bo = { id: 'bo', initiative: 9, firstPass: 19, reaction: 7, naturalReaction: 6, roll: 6 };
    assert.ok(sr3Compare(ace, bo) < 0);
    assert.deepEqual([bo, ace].sort(sr3Compare).map((e) => e.id), ['ace', 'bo']);
    // Without a first-pass score kept, the score now stands for it, and Reaction decides.
    assert.ok(sr3Compare({ ...ace, firstPass: null }, { ...bo, firstPass: null }) > 0);
    // A higher score still goes first whatever the first pass was.
    assert.ok(sr3Compare({ ...bo, initiative: 10 }, ace) < 0);
  });

  test('the SR3 die roll is a d6 the same on every call, and differs by combatant', () => {
    const r = tieRoll('cmb1', 2, 'c1');
    assert.equal(r, tieRoll('cmb1', 2, 'c1'));
    assert.ok(r >= 1 && r < 7);
    const faces = new Set(Array.from({ length: 30 }, (_x, i) => Math.floor(tieRoll('cmb1', 2, `c${i}`))));
    assert.ok(faces.size > 1);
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

describe('v0.99.4 the pass helpers the combat uses', () => {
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
    assert.equal(asInitiativeMode('sr1'), 'sr1');
    for (const v of ['sr2', '', null, undefined, 'SR3', 3, { mode: 'sr3' }]) assert.equal(asInitiativeMode(v), 'sr2');
    try {
      assert.equal(setInitiativeMode('sr3'), 'sr3'); assert.equal(initiativeModeNow(), 'sr3');
      assert.equal(setInitiativeMode('nonsense'), 'sr2'); assert.equal(initiativeModeNow(), 'sr2');
    } finally { setInitiativeMode('sr2'); }
    assert.equal(phaseNow(17), 17); assert.equal(phaseNow(null), null);
  });
});

describe('v0.99.4 SR1 (SR1 Core pp. 62–63): an action every 7 points, at most 4', () => {
  test('23 and 12 count down together: 23, 16, 12, 9, 5, 2', () => {
    const r = initiativeOrder([{ id: 'a', initiative: 23 }, { id: 'b', initiative: 12 }], 'sr1');
    assert.deepEqual(order(r), ['a23', 'a16', 'b12', 'a9', 'b5', 'a2']);
  });

  test('the actions a score gives: 1–10 one, 11–16 two, 17–22 three, 23 and more four (the cap)', () => {
    assert.deepEqual([0, 1, 10, 11, 16, 17, 22, 23, 40].map(sr1Actions), [0, 1, 1, 2, 2, 3, 3, 4, 4]);
    const solo = (n: number) => order(initiativeOrder([{ id: 'a', initiative: n }], 'sr1'));
    assert.deepEqual(solo(10), ['a10']);                                    // 3 would be left, but one action only
    assert.deepEqual(solo(11), ['a11', 'a4']);
    assert.deepEqual(solo(17), ['a17', 'a10', 'a3']);
    assert.deepEqual(solo(40), ['a40', 'a33', 'a26', 'a19']);              // four, though 12 and 5 are left
  });

  test('ties: an earlier action beats anyone\'s later one on the same number; then Reaction; then the die roll', () => {
    // a's third action (23 → 9) and b's first (9) meet at 9; c's second (16 → 9) too.
    const r = initiativeOrder([{ id: 'a', initiative: 23, reaction: 9 }, { id: 'b', initiative: 9, reaction: 1 }, { id: 'c', initiative: 16, reaction: 9 }], 'sr1');
    assert.deepEqual(order(r).filter((x) => x.endsWith('9') && !x.endsWith('19')), ['b9', 'c9', 'a9']);
    // Same action, same number: the higher Reaction, then the higher roll.
    assert.ok(sr1Compare({ id: 'x', initiative: 8, reaction: 6, roll: 1 }, { id: 'y', initiative: 8, reaction: 5, roll: 6 }) < 0);
    assert.ok(sr1Compare({ id: 'x', initiative: 8, reaction: 5, roll: 2 }, { id: 'y', initiative: 8, reaction: 5, roll: 6 }) > 0);
    // The action is counted from the rolled score (firstPass): 16 rolled, now 9 = its second action.
    assert.ok(sr1Compare({ id: 'p', initiative: 9, firstPass: 9 }, { id: 'q', initiative: 9, firstPass: 16, reaction: 9 }) < 0);
  });

  test('the band ends: only its members drop 7, and after the last action to 0 or below', () => {
    assert.deepEqual(passEndScores([{ id: 'a', initiative: 23 }, { id: 'b', initiative: 12 }], 'sr1'), { a: 16, b: 12 });
    assert.deepEqual(passEndScores([{ id: 'a', initiative: 10 }], 'sr1'), { a: 0 });
    assert.deepEqual(passEndScores([{ id: 'a', initiative: 4, firstPass: 11 }], 'sr1'), { a: -3 });
    assert.equal(passFloor([{ id: 'a', initiative: 23 }], 'sr1'), 16);
  });
});

describe('v0.99.4 review: band members, next actions, full defense', () => {
  test('passEndScores with the band\'s members: a dropped score still drops; one never in it does not', async () => {
    const { passEndScores: pe } = await import('../initmode.ts');
    const e = [{ id: 'a', initiative: 27 }, { id: 'b', initiative: 16 }, { id: 'c', initiative: 18 }];
    assert.deepEqual(pe(e, 'sr2', 10, new Set(['a', 'b', 'c'])), { a: 17, b: 6, c: 8 });
    assert.deepEqual(pe(e, 'sr2', 10), { a: 17, b: 16, c: 8 });                // by the scores: b would act again
    assert.deepEqual(pe([{ id: 'n', initiative: 30 }, { id: 'a', initiative: 17 }], 'sr2', 10, new Set(['a'])), { n: 30, a: 7 });
  });

  test('nextActionPhase and fullDefenseHolds', async () => {
    const { nextActionPhase, fullDefenseHolds, actionIndex } = await import('../initmode.ts');
    assert.equal(nextActionPhase({ initiative: 5 }, 'sr2', false), 5);
    assert.equal(nextActionPhase({ initiative: 17 }, 'sr2', true), 7);
    assert.equal(nextActionPhase({ initiative: 7 }, 'sr2', true), null);
    assert.equal(nextActionPhase({ initiative: 10, firstPass: 10 }, 'sr1', true), null);   // SR1: one action only
    assert.equal(nextActionPhase({ initiative: 16, firstPass: 23 }, 'sr1', true), 9);
    assert.equal(actionIndex({ initiative: 7, firstPass: 27 }, 'sr2'), 2);
    assert.equal(actionIndex({ initiative: 9, firstPass: 23 }, 'sr1'), 2);
    assert.equal(fullDefenseHolds({ next: 5, phase: 7, reached: false }), true);
    assert.equal(fullDefenseHolds({ next: 5, phase: 5, reached: false }), true);
    assert.equal(fullDefenseHolds({ next: 5, phase: 5, reached: true }), false);
    assert.equal(fullDefenseHolds({ next: 5, phase: 3, reached: false }), false);
    assert.equal(fullDefenseHolds({ next: null, phase: 3, reached: false }), true);
  });
});
