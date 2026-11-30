// v0.99.7: generic JSON as ImportTables (rules/jsonrecords.ts). Every record here is invented.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { jsonToTables, safeJsonParse, MAX_JSON_CHARS } from '../jsonrecords.ts';
import { MAX_TABLE_ROWS, MAX_TABLE_COLUMNS } from '../importtable.ts';

const read = (v: unknown) => jsonToTables(typeof v === 'string' ? v : JSON.stringify(v), 'db.json');

describe('v0.99.7 jsonrecords: shapes', () => {
  test('(a) a list of objects: union of headers in first-seen order, row numbers', () => {
    const r = read([{ name: 'A', cost: 5 }, { name: 'B', damage: '9M' }, { cost: 7, name: 'C' }]);
    assert.deepEqual(r.errors, []);
    assert.equal(r.tables.length, 1);
    const t = r.tables[0]!;
    assert.equal(t.sheet, '');
    assert.equal(t.source, 'db.json');
    assert.equal(t.headRow, 1);
    assert.deepEqual(t.headers, ['name', 'cost', 'damage']);
    assert.deepEqual(t.rows, [
      { cells: ['A', '5', ''], row: 2 },
      { cells: ['B', '', '9M'], row: 3 },
      { cells: ['C', '7', ''], row: 4 },
    ]);
  });

  test('(a) non-object entries are skipped; a list of no objects is an error', () => {
    assert.deepEqual(read([1, { name: 'A' }, 'x']).tables[0]!.rows.map((r) => r.cells), [['A']]);
    const r = read([1, 2, 3]);
    assert.equal(r.tables.length, 0);
    assert.match(r.errors[0]!, /no records/);
  });

  test('(b) an object of lists: one table per key, sheet = key', () => {
    const r = read({ Weapons: [{ Name: 'Gun' }], Armor: [{ Name: 'Vest', Ballistic: 2 }], version: 3, tags: ['a'] });
    assert.deepEqual(r.tables.map((t) => t.sheet), ['Weapons', 'Armor']);
    assert.deepEqual(r.tables[1]!.headers, ['Name', 'Ballistic']);
    assert.deepEqual(r.tables[1]!.rows[0], { cells: ['Vest', '2'], row: 2 });
  });

  test('(c) a single list under a wrapper key', () => {
    for (const w of ['items', 'data', 'rows', 'records', 'entries', 'results', 'templates', 'Items']) {
      const r = read({ [w]: [{ name: 'X' }], count: 1, meta: { v: 2 } });
      assert.equal(r.tables.length, 1, w);
      assert.equal(r.tables[0]!.sheet, '', w);
      assert.deepEqual(r.tables[0]!.rows[0]!.cells, ['X']);
    }
  });

  test('(c) a wrapper holding an object of lists', () => {
    const r = read({ version: 1, data: { weapons: [{ name: 'G' }], spells: [{ name: 'S', drain: '+1' }] } });
    assert.deepEqual(r.tables.map((t) => t.sheet), ['weapons', 'spells']);
    assert.deepEqual(r.tables[1]!.rows[0]!.cells, ['S', '+1']);
  });

  test('(c) a wrapper next to another list is read as (b)', () => {
    const r = read({ items: [{ name: 'I' }], weapons: [{ name: 'W' }] });
    assert.deepEqual(r.tables.map((t) => t.sheet), ['items', 'weapons']);
  });

  test('(d) a single object with a name', () => {
    for (const k of ['name', 'Name']) {
      const r = read({ [k]: 'Solo', cost: 9 });
      assert.equal(r.tables.length, 1);
      assert.deepEqual(r.tables[0]!.headers, [k, 'cost']);
      assert.deepEqual(r.tables[0]!.rows, [{ cells: ['Solo', '9'], row: 2 }]);
    }
    const w = read({ data: { name: 'Wrapped', cost: 1 } });
    assert.deepEqual(w.tables[0]!.rows[0]!.cells, ['Wrapped', '1']);
  });

  test('an object with no lists and no name is an error', () => {
    const r = read({ a: 1, b: { c: 2 } });
    assert.equal(r.tables.length, 0);
    assert.match(r.errors[0]!, /no list of records/);
    assert.match(read('42').errors[0]!, /single value/);
    assert.match(read('   ').errors[0]!, /empty/);
  });

  test('(e) JSON Lines: line numbers as rows, headRow 0, blank lines skipped', () => {
    const r = read('{"name":"A","cost":1}\n\n{"name":"B","avail":"4/48h"}\r\n{"name":"C"}\n');
    assert.deepEqual(r.errors, []);
    const t = r.tables[0]!;
    assert.equal(t.headRow, 0);
    assert.deepEqual(t.headers, ['name', 'cost', 'avail']);
    assert.deepEqual(t.rows, [
      { cells: ['A', '1', ''], row: 1 },
      { cells: ['B', '', '4/48h'], row: 3 },
      { cells: ['C', '', ''], row: 4 },
    ]);
  });

  test('JSON Lines with a bad line is a parse error', () => {
    const r = read('{"name":"A"}\n[1,2]\n');
    assert.equal(r.tables.length, 0);
    assert.match(r.errors[0]!, /not valid JSON/);
  });

  test('a BOM is ignored', () => {
    assert.equal(read('﻿[{"name":"A"}]').tables[0]!.rows[0]!.cells[0], 'A');
  });
});

describe('v0.99.7 jsonrecords: values and headers', () => {
  test('nested objects flatten to dotted headers', () => {
    const t = read([{ name: 'G', damage: { power: 9, level: 'M' }, meta: {} }]).tables[0]!;
    assert.deepEqual(t.headers, ['name', 'damage.power', 'damage.level', 'meta']);
    assert.deepEqual(t.rows[0]!.cells, ['G', '9', 'M', '']);
  });

  test('system.* paths, and system does not count towards the depth', () => {
    const t = read([{ name: 'G', type: 'weapon', system: { damage: { power: 9 }, a: { b: { c: { d: 1 } } } } }]).tables[0]!;
    assert.deepEqual(t.headers, ['name', 'type', 'system.damage.power', 'system.a.b.c.d']);
    assert.deepEqual(t.rows[0]!.cells, ['G', 'weapon', '9', '1']);
  });

  test('deeper than 4 levels becomes JSON text', () => {
    const t = read([{ name: 'G', a: { b: { c: { d: { e: 1, f: [2] } } } } }]).tables[0]!;
    assert.deepEqual(t.headers, ['name', 'a.b.c.d']);
    assert.deepEqual(JSON.parse(t.rows[0]!.cells[1]!), { e: 1, f: [2] });
  });

  test('arrays, null, booleans, numbers', () => {
    const t = read([{ name: 'X', tags: ['a', 'b', 3, null], mods: [{ x: 1 }], empty: [], n: null, on: true, off: false, f: 1.5, z: 0 }]).tables[0]!;
    assert.deepEqual(t.headers, ['name', 'tags', 'mods', 'empty', 'n', 'on', 'off', 'f', 'z']);
    assert.deepEqual(t.rows[0]!.cells, ['X', 'a, b, 3', '[{"x":1}]', '', '', 'true', 'false', '1.5', '0']);
  });

  test('records with nothing in them are dropped but keep the numbering', () => {
    const t = read([{ name: 'A' }, { name: '' }, { name: 'C' }]).tables[0]!;
    assert.deepEqual(t.rows.map((r) => r.row), [2, 4]);
  });

  test('records with no fields at all are an error', () => {
    const r = read([{}, {}]);
    assert.equal(r.tables.length, 0);
    assert.match(r.errors[0]!, /no fields/);
  });
});

describe('v0.99.7 jsonrecords: safety and limits', () => {
  test('__proto__, prototype and constructor are dropped and nothing is polluted', () => {
    const text = '[{"name":"A","__proto__":{"polluted":1},"constructor":{"prototype":{"bad":1}},"prototype":2,"x":{"__proto__":{"p":1},"y":1}}]';
    const r = jsonToTables(text, 'evil.json');
    const t = r.tables[0]!;
    assert.deepEqual(t.headers, ['name', 'x.y']);
    assert.equal(({} as Record<string, unknown>)['polluted'], undefined);
    assert.equal(({} as Record<string, unknown>)['bad'], undefined);
    assert.equal(({} as Record<string, unknown>)['p'], undefined);
    assert.ok(!t.headers.some((h) => /__proto__|prototype|constructor/.test(h)));
    const o = safeJsonParse('{"__proto__":{"a":1}}') as Record<string, unknown>;
    assert.equal(Object.getPrototypeOf(o), Object.prototype);
    assert.equal(Object.hasOwn(o, '__proto__'), false);
  });

  test('JSON Lines go through the same reviver', () => {
    const r = read('{"name":"A","__proto__":{"q":1}}\n{"name":"B"}');
    assert.deepEqual(r.tables[0]!.headers, ['name']);
    assert.equal(({} as Record<string, unknown>)['q'], undefined);
  });

  test('a parse error says where', () => {
    const r = read('[\n  {"name": "A"},\n  {"name": B}\n]');
    assert.equal(r.tables.length, 0);
    assert.match(r.errors[0]!, /^db\.json: not valid JSON at line 3, column 12 /);
    assert.match(read('{"a":').errors[0]!, /at line 1, column 6 /);
    assert.match(read('[1, 2,]').errors[0]!, /at line 1, column 7 /);
    assert.match(read('{"a": "x\\q"}').errors[0]!, /at line 1, column 10 /);
    assert.match(read('[1] x').errors[0]!, /at line 1, column 5 /);
  });

  test('too large a file is refused', () => {
    const r = jsonToTables(' '.repeat(MAX_JSON_CHARS + 1), 'huge.json');
    assert.equal(r.tables.length, 0);
    assert.match(r.errors[0]!, /larger than 30 MB/);
  });

  test('the row limit', () => {
    const recs = Array.from({ length: MAX_TABLE_ROWS + 3 }, (_v, i) => ({ name: `r${i}` }));
    const r = read(recs);
    assert.equal(r.tables[0]!.rows.length, MAX_TABLE_ROWS);
    assert.match(r.errors.join('\n'), /more than 20000 rows/);
  });

  test('the column limit', () => {
    const rec: Record<string, number> = {};
    for (let i = 0; i < MAX_TABLE_COLUMNS + 50; i++) rec[`c${i}`] = i;
    const r = read([rec]);
    assert.equal(r.tables[0]!.headers.length, MAX_TABLE_COLUMNS);
    assert.equal(r.tables[0]!.rows[0]!.cells.length, MAX_TABLE_COLUMNS);
    assert.match(r.errors.join('\n'), /more than 200 columns/);
  });

  test('bad input does not throw', () => {
    assert.doesNotThrow(() => jsonToTables(undefined as unknown as string, 'x.json'));
    assert.doesNotThrow(() => jsonToTables('{"a":', 'x.json'));
    assert.doesNotThrow(() => jsonToTables('null', 'x.json'));
  });
});
