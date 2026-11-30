/**
 * v0.99.7 NPC generator: more roles, leaders in their own role, two new group kinds, a chosen Professional Rating and
 * street names that never repeat inside one batch.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng, generateNpc, npcActorData, generateGroup, generateOrg, generateNames, ARCHETYPES, GROUP_KINDS } from '../index.ts';
import { prChoice, rollStreetName, leaderRole } from '../npcgen.ts';
import { buildStreetName, STREET_PREFIXES, STREET_CORES } from '../npcdata.ts';
import { archetypeFor } from '../tokenart.ts';

const NEW = ['streetSam', 'mobSoldier', 'mobBoss', 'gangBoss', 'tacticalCop', 'secMage', 'combatMage', 'secDecker', 'bountyHunter',
  'assassin', 'paramedic', 'mechanic', 'wageSlave', 'reporter'];

describe('v0.99.7 roles', () => {
  test('33 roles with unique ids, the fourteen new ones among them', () => {
    assert.equal(ARCHETYPES.length, 33);
    assert.equal(new Set(ARCHETYPES.map((a) => a.id)).size, ARCHETYPES.length);
    for (const id of NEW) assert.ok(ARCHETYPES.some((a) => a.id === id), id);
  });
  test('every role at every Threat Level makes an actor without importer warnings, below 6 Essence of cyberware', () => {
    for (const a of ARCHETYPES) for (let t = 0; t <= 5; t++) {
      const d = npcActorData(generateNpc({ threat: t, archetype: a.id, magic: 'none' }, makeRng(t + 3)));
      assert.deepEqual(d.warnings, [], `${a.id} at ${t}`);
      const ess = d.items.filter((it) => it.type === 'cyberware').reduce((n, it) => n + Number(it.system['essenceCost'] ?? 0), 0);
      assert.ok(ess < 6, `${a.id} at ${t}: ${ess}`);
    }
  });
  test('every role has a token picture of its own kind', () => {
    for (const a of ARCHETYPES) assert.notEqual(archetypeFor({ type: 'npc', generated: a.id } as any), '', a.id);
  });
  test('magicians cast, the street samurai is wired, the security decker has a deck', () => {
    assert.ok(generateNpc({ threat: 3, archetype: 'combatMage' }, makeRng(2)).spells.length > 0);
    assert.ok(generateNpc({ threat: 4, archetype: 'streetSam' }, makeRng(2)).cyber.some((c) => /Wired Reflexes/.test(c)));
    assert.ok(generateNpc({ threat: 3, archetype: 'secDecker' }, makeRng(2)).deck);
  });
  test('a random role is never an office worker or a reporter', () => {
    for (let i = 0; i < 400; i++) assert.ok(!['wageSlave', 'reporter'].includes(generateNpc({ threat: 2 }, makeRng(i)).archetype));
  });
});

describe('v0.99.7 Professional Rating', () => {
  test('1–4 is a choice, anything else is by Threat Level', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, '', '2', 'x'].map(prChoice), [0, 1, 2, 3, 4, 0, 0, 2, 0]);
  });
  test('a chosen rating stands for the Threat Level\'s on a person', () => {
    assert.equal(generateNpc({ threat: 5, archetype: 'guard' }, makeRng(1)).professionalRating, 4);
    assert.equal(generateNpc({ threat: 5, archetype: 'guard', professionalRating: 1 }, makeRng(1)).professionalRating, 1);
    assert.equal(generateNpc({ threat: 1, archetype: 'guard', professionalRating: 4 }, makeRng(1)).professionalRating, 4);
  });
  test('a group: the ranks and specialists at the choice, the leader one more (at most 4)', () => {
    const g = generateGroup({ threat: 4, groupKind: 'security', professionalRating: 2 }, makeRng(3));
    assert.equal(g.grunts[0]!.professionalRating, 2);
    assert.equal(g.leader.professionalRating, 3);
    for (const e of g.extras) assert.equal(e.professionalRating, 2);
    // Review fixes: the choice also stands at Threat Level 0; the bodyguards' principal keeps their own rating.
    assert.equal(generateNpc({ threat: 0, archetype: 'guard', professionalRating: 3 }, makeRng(1)).professionalRating, 3);
    const bg = generateGroup({ threat: 4, groupKind: 'bodyguards', professionalRating: 4 }, makeRng(2));
    const principal = bg.extras.find((e) => /principal/i.test(e.role))!;
    assert.equal(principal.professionalRating, generateNpc({ threat: 2, archetype: 'suit' }, makeRng(9)).professionalRating);
    assert.equal(generateGroup({ threat: 4, groupKind: 'security', professionalRating: 4 }, makeRng(3)).leader.professionalRating, 4);
  });
});

describe('v0.99.7 groups', () => {
  test('leaders in their own role: a gang boss, a security chief from Threat 3, a tactical sergeant', () => {
    assert.equal(generateGroup({ threat: 2, groupKind: 'gang' }, makeRng(1)).leader.archetype, 'gangBoss');
    assert.equal(generateGroup({ threat: 2, groupKind: 'security' }, makeRng(1)).leader.archetype, 'guard');
    assert.equal(generateGroup({ threat: 3, groupKind: 'security' }, makeRng(1)).leader.archetype, 'elite');
    assert.equal(generateGroup({ threat: 4, groupKind: 'police' }, makeRng(1)).leader.archetype, 'tacticalCop');
    assert.equal(leaderRole({ leader: 'merc' }, 5), 'merc');
  });
  test('a syndicate crew and a corporate strike team', () => {
    assert.ok(GROUP_KINDS.some((g) => g.id === 'mob') && GROUP_KINDS.some((g) => g.id === 'strike'));
    const mob = generateGroup({ threat: 3, groupKind: 'mob' }, makeRng(5));
    assert.equal(mob.grunts[0]!.archetype, 'mobSoldier');
    assert.equal(mob.leader.archetype, 'mobBoss');
    const strike = generateGroup({ threat: 3, groupKind: 'strike' }, makeRng(5));
    assert.deepEqual(strike.extras.map((e) => e.archetype).sort(), ['combatMage', 'rigger', 'secDecker']);
  });
});

describe('v0.99.7 street names', () => {
  test('a built name is two parts, never the same word twice; thousands are possible', () => {
    const r = makeRng(9);
    for (let i = 0; i < 500; i++) { const n = buildStreetName(r); const w = n.split(' '); assert.equal(w.length, 2, n); assert.notEqual(w[0], w[1], n); }
    for (const p of [...STREET_PREFIXES, ...STREET_CORES]) assert.ok(!/\s/.test(p), p);
    assert.ok(STREET_PREFIXES.length * STREET_CORES.length > 4000);
  });
  test('no name twice in a batch: a used name is skipped, and after many tries numbered', () => {
    const used = new Set<string>();
    const r = makeRng(4);
    const names = Array.from({ length: 300 }, () => rollStreetName(r, used));
    assert.equal(new Set(names).size, names.length);
  });
  test('a group rolled one by one, an organisation and a name list never repeat a street name', () => {
    for (let i = 0; i < 30; i++) {
      const g = generateGroup({ threat: 5, groupKind: 'gang', oneSheet: false }, makeRng(i));
      const street = [g.leader, ...g.grunts, ...g.extras].map((p) => p.streetName).filter(Boolean);
      assert.equal(new Set(street).size, street.length, `seed ${i}`);
      const o = generateOrg({ threat: 3, corporation: false }, makeRng(i));
      const os = o.people.map((p) => p.streetName).filter(Boolean);
      assert.equal(new Set(os).size, os.length);
    }
    const list = generateNames(50, makeRng(2)).map((n) => n.streetName);
    assert.equal(new Set(list).size, list.length);
  });
});
