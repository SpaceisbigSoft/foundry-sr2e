// v0.99.7: Markdown pipe tables as ImportTables (rules/mdtable.ts). Every note here is invented.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { markdownTables, keyValueTable, noteHasTable, cleanCell } from '../mdtable.ts';
import { MAX_TABLE_ROWS, type ImportTable } from '../importtable.ts';

const md = (...lines: string[]) => lines.join('\n');
const one = (text: string, opts = {}) => {
  const r = markdownTables(text, 'Notes/Gear.md', opts);
  assert.equal(r.tables.length, 1, `one table expected, got ${r.tables.length}`);
  return r.tables[0]!;
};

describe('v0.99.7 mdtable: finding tables', () => {
  test('a plain table: headers, rows, line numbers, source', () => {
    const t = one(md('| Name | Damage | Cost |', '|---|---|---|', '| Zap Gun | 6L | 100 |', '| Boom Stick | 9M | 750 |'));
    assert.deepEqual(t.headers, ['Name', 'Damage', 'Cost']);
    assert.deepEqual(t.rows, [{ cells: ['Zap Gun', '6L', '100'], row: 3 }, { cells: ['Boom Stick', '9M', '750'], row: 4 }]);
    assert.equal(t.headRow, 1);
    assert.equal(t.source, 'Notes/Gear.md');
    assert.equal(t.sheet, '');
  });

  test('alignment delimiters and no outer pipes', () => {
    const t = one(md('Name | Cost | Avail', ':--- | :---: | ---:', 'Widget | 5 | 2/24h'));
    assert.deepEqual(t.headers, ['Name', 'Cost', 'Avail']);
    assert.deepEqual(t.rows[0]!.cells, ['Widget', '5', '2/24h']);
  });

  test('header without a leading pipe but with a trailing one', () => {
    const t = one(md('Name | Cost |', '|--|--|', 'A | 1 |'));
    assert.deepEqual(t.headers, ['Name', 'Cost']);
    assert.deepEqual(t.rows[0]!.cells, ['A', '1']);
  });

  test('a delimiter with a different column count is not a table', () => {
    assert.equal(markdownTables(md('| a | b |', '|---|', '| 1 | 2 |'), 'x.md').tables.length, 0);
  });

  test('a delimiter cell without a dash is not a table', () => {
    assert.equal(markdownTables(md('| a | b |', '| : | --- |', '| 1 | 2 |'), 'x.md').tables.length, 0);
  });

  test('escaped pipes stay pipes', () => {
    const t = one(md('| Name | Notes |', '|---|---|', '| Thing | a \\| b |'));
    assert.deepEqual(t.rows[0]!.cells, ['Thing', 'a | b']);
  });

  test('a pipe in a code span does not split', () => {
    const t = one(md('| Name | Formula |', '|---|---|', '| Thing | `a|b` |'));
    assert.deepEqual(t.rows[0]!.cells, ['Thing', 'a|b']);
  });

  test('wiki-link aliases, with | and with \\|', () => {
    const t = one(md('| Name | Skill |', '|---|---|', '| [[Ares Predator\\|Predator]] | [[Firearms|Guns]] |'));
    assert.deepEqual(t.rows[0]!.cells, ['Predator', 'Guns']);
  });

  test('tables in ``` and ~~~ fences are ignored; the one after is read', () => {
    const text = md(
      '```', '| a | b |', '|---|---|', '| 1 | 2 |', '```',
      '~~~markdown', '| c | d |', '|---|---|', '| 3 | 4 |', '~~~',
      '| Name | Cost |', '|---|---|', '| Real | 9 |',
    );
    const t = one(text);
    assert.deepEqual(t.headers, ['Name', 'Cost']);
    assert.equal(t.headRow, 11);
    assert.equal(t.rows[0]!.row, 13);
  });

  test('a ``` inside a ~~~ fence does not close it', () => {
    const text = md('~~~', '```', '~~~', '| a | b |', '|---|---|', '| 1 | 2 |');
    assert.equal(one(text).headRow, 4);
  });

  test('frontmatter is skipped and line numbers stay the note\'s own', () => {
    const text = md('---', 'name: Zephyr', 'notes: "| x | y |"', '---', '', '| Name | Cost |', '|---|---|', '| Zephyr | 10 |');
    const t = one(text);
    assert.equal(t.headRow, 6);
    assert.equal(t.rows[0]!.row, 8);
  });

  test('a table inside the frontmatter is not read', () => {
    const text = md('---', 'a: |', '  | x | y |', '  |---|---|', '  | 1 | 2 |', '---', 'body');
    assert.equal(markdownTables(text, 'x.md').tables.length, 0);
  });

  test('CRLF and a BOM do not change line numbers', () => {
    const t = one('﻿# Guns\r\n\r\n| Name | Cost |\r\n|---|---|\r\n| A | 1 |\r\n');
    assert.equal(t.headRow, 3);
    assert.equal(t.rows[0]!.row, 5);
    assert.equal(t.sheet, 'Guns');
  });

  test('the nearest heading names the sheet; two tables in one note', () => {
    const text = md(
      '# Catalogue', '', '## **Weapons**', 'Some text.', '', '| Name | Damage |', '|---|---|', '| A | 6L |', '',
      '### [[Armor]] ##', '| Name | Ballistic |', '|---|---|', '| B | 3 |',
    );
    const r = markdownTables(text, 'cat.md');
    assert.equal(r.tables.length, 2);
    assert.equal(r.tables[0]!.sheet, 'Weapons');
    assert.equal(r.tables[1]!.sheet, 'Armor');
    assert.equal(r.tables[1]!.headRow, 11);
    assert.deepEqual(r.tables[1]!.rows, [{ cells: ['B', '3'], row: 13 }]);
  });

  test('a heading inside a fence is not the sheet', () => {
    const t = one(md('# Real', '```', '# Fake', '```', '| Name | X |', '|---|---|', '| a | 1 |'));
    assert.equal(t.sheet, 'Real');
  });

  test('the table ends at a blank line or a line with no pipe', () => {
    const t = one(md('| Name | Cost |', '|---|---|', '| A | 1 |', 'Not a row', '| B | 2 |'));
    assert.deepEqual(t.rows.map((r) => r.cells[0]), ['A']);
    const t2 = one(md('| Name | Cost |', '|---|---|', '| A | 1 |', '', '| B | 2 |'));
    assert.deepEqual(t2.rows.map((r) => r.cells[0]), ['A']);
  });

  test('ragged rows: short ones padded, extra cells dropped, empty rows skipped', () => {
    const t = one(md('| Name | Damage | Cost |', '|---|---|---|', '| A |', '| B | 9M | 5 | extra | more |', '| | | |', '| C | 1L | 2 |'));
    assert.deepEqual(t.rows, [
      { cells: ['A', '', ''], row: 3 },
      { cells: ['B', '9M', '5'], row: 4 },
      { cells: ['C', '1L', '2'], row: 6 },
    ]);
  });

  test('a table with no body is still a table (headers only)', () => {
    const t = one(md('| Name | Cost |', '|---|---|'));
    assert.deepEqual(t.headers, ['Name', 'Cost']);
    assert.deepEqual(t.rows, []);
  });

  test('a header of blanks is not a table', () => {
    assert.equal(markdownTables(md('| | |', '|---|---|', '| a | b |'), 'x.md').tables.length, 0);
  });

  test('the row limit is applied, with an error', () => {
    const lines = ['| Name | N |', '|---|---|'];
    for (let i = 0; i < MAX_TABLE_ROWS + 5; i++) lines.push(`| r${i} | ${i} |`);
    const r = markdownTables(lines.join('\n'), 'big.md');
    assert.equal(r.tables[0]!.rows.length, MAX_TABLE_ROWS);
    assert.match(r.errors.join('\n'), /more than 20000 rows/);
  });

  test('bad input does not throw', () => {
    assert.deepEqual(markdownTables(undefined as unknown as string, 'x.md'), { tables: [], errors: [] });
    assert.deepEqual(markdownTables('|', 'x.md').tables, []);
    assert.deepEqual(markdownTables('| a `b | c |\n|---|---|\n| [[x | y', 'x.md').errors, []);
  });
});

describe('v0.99.7 mdtable: cleaning cells', () => {
  test('marks, links, <br>, entities', () => {
    const t = one(md(
      '| Name | Notes |', '|---|---|',
      '| **Bold** __Too__ | *em* _em2_ ~~gone~~ `co*de*` |',
      '| [Site](https://example.invalid/x) | line1<br>line2<br/>line3 |',
      '| Fish &amp; Chips | &lt;3 &gt; &nbsp;x&#65;&#x42; |',
    ));
    assert.deepEqual(t.rows[0]!.cells, ['Bold Too', 'em em2 gone co*de*']);
    assert.deepEqual(t.rows[1]!.cells, ['Site', 'line1\nline2\nline3']);
    assert.deepEqual(t.rows[2]!.cells, ['Fish & Chips', '<3 >  xAB']);
  });

  test('snake_case and lone asterisks are left alone', () => {
    assert.equal(cleanCell('street_index_value'), 'street_index_value');
    assert.equal(cleanCell('5 * 3 * 2'), '5 * 3 * 2');
  });

  test('wiki links, embeds, headings in links', () => {
    assert.equal(cleanCell('[[Note]]'), 'Note');
    assert.equal(cleanCell('[[Note#Part|Shown]]'), 'Shown');
    assert.equal(cleanCell('![[pic.png]] text'), 'text');
  });

  test('&amp;lt; decodes once', () => {
    assert.equal(cleanCell('&amp;lt;'), '&lt;');
  });

  test('bad numeric entities are kept', () => {
    assert.equal(cleanCell('&#0;&#99999999;'), '&#0;&#99999999;');
  });
});

describe('v0.99.7 mdtable: key/value tables', () => {
  const kv = md('# Boom Stick', '', '| Stat | Value |', '|---|---|', '| Damage | 9M |', '| Cost | 750 |', '| Type | Weapons |');

  test('Stat | Value becomes one row named after the heading', () => {
    const t = one(kv);
    assert.deepEqual(t.headers, ['Name', 'Damage', 'Cost', 'Type']);
    assert.deepEqual(t.rows, [{ cells: ['Boom Stick', '9M', '750', 'Weapons'], row: 5 }]);
    assert.equal(t.headRow, 3);
    assert.equal(t.sheet, 'Boom Stick');
  });

  test('the frontmatter name wins over the heading', () => {
    const t = one(md('---', 'name: "[[Real Name]]"', '---', kv));
    assert.equal(t.rows[0]!.cells[0], 'Real Name');
    assert.equal(t.rows[0]!.row, 8);
  });

  test('no heading: the noteName option, else the file name', () => {
    const body = md('| Property | Value |', '|---|---|', '| Cost | 5 |');
    assert.equal(one(body, { noteName: 'Gadget' }).rows[0]!.cells[0], 'Gadget');
    assert.equal(one(body).rows[0]!.cells[0], 'Gear');
  });

  test('a Name key is kept (and filled when blank)', () => {
    const t = one(md('| Field | Value |', '|---|---|', '| Name | Custom |', '| Cost | 1 |'));
    assert.deepEqual(t.headers, ['Name', 'Cost']);
    assert.deepEqual(t.rows[0]!.cells, ['Custom', '1']);
    const t2 = one(md('| Field | Value |', '|---|---|', '| name |  |', '| Cost | 1 |'), { noteName: 'Filled' });
    assert.deepEqual(t2.rows[0]!.cells, ['Filled', '1']);
  });

  test('a header that is itself a pair, with 3+ pairs', () => {
    const t = one(md('| Damage | 9M |', '|---|---|', '| Cost | 750 |', '| Conceal | 5 |'), { noteName: 'Gun' });
    assert.deepEqual(t.headers, ['Name', 'Damage', 'Cost', 'Conceal']);
    assert.deepEqual(t.rows[0]!.cells, ['Gun', '9M', '750', '5']);
    assert.equal(t.rows[0]!.row, 1);
  });

  test('ordinary two-column tables are left alone', () => {
    const t = one(md('| Name | Cost |', '|---|---|', '| A | 1 |', '| B | 2 |', '| C | 3 |'));
    assert.deepEqual(t.headers, ['Name', 'Cost']);
    assert.equal(t.rows.length, 3);
    // A pair header with only 2 pairs is not converted.
    const t2 = one(md('| Damage | 9M |', '|---|---|', '| Cost | 750 |'));
    assert.deepEqual(t2.headers, ['Damage', '9M']);
  });

  test('keyValue: false keeps the table as it is', () => {
    assert.deepEqual(one(kv, { keyValue: false }).headers, ['Stat', 'Value']);
  });

  test('repeated keys keep the first value; blank keys are skipped', () => {
    const t = one(md('| Stat | Value |', '|---|---|', '| Cost | 1 |', '| cost | 2 |', '|  | 3 |', '| Avail | 4 |'), { noteName: 'N' });
    assert.deepEqual(t.headers, ['Name', 'Cost', 'Avail']);
    assert.deepEqual(t.rows[0]!.cells, ['N', '1', '4']);
  });

  test('keyValueTable on its own', () => {
    const base: ImportTable = { source: 's', sheet: 'x', headers: ['Stat', 'Value'], rows: [{ cells: ['Cost', '5'], row: 3 }], headRow: 1 };
    assert.deepEqual(keyValueTable(base, 'Thing'), { source: 's', sheet: 'x', headers: ['Name', 'Cost'], rows: [{ cells: ['Thing', '5'], row: 3 }], headRow: 1 });
    assert.equal(keyValueTable({ ...base, headers: ['A', 'B', 'C'] }, 'n'), null);
    assert.equal(keyValueTable({ ...base, rows: [] }, 'n'), null);
  });
});

describe('v0.99.7 mdtable: noteHasTable', () => {
  test('yes for a table, no for none', () => {
    assert.equal(noteHasTable(md('# x', '| a | b |', '|---|---|')), true);
    assert.equal(noteHasTable(md('a | b', '--|--')), true);
    assert.equal(noteHasTable('just | a pipe\n---'), false);
    assert.equal(noteHasTable('no tables here'), false);
    assert.equal(noteHasTable(''), false);
  });
  test('tables in fences or the frontmatter do not count', () => {
    assert.equal(noteHasTable(md('```', '| a | b |', '|---|---|', '```')), false);
    assert.equal(noteHasTable(md('---', 'x: |', '  | a | b |', '  |---|---|', '---', 'body')), false);
  });
});
