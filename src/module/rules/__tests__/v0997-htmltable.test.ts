// v0.99.7: the HTML table reader of "Import a file…" (rules/htmltable.ts): Google Sheets' "Web page" export, plain
// web pages, Excel's "Save as Web page", nested and empty tables, and garbage. Fixtures are invented by hand.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { htmlTables, decodeEntities, MAX_HTML_TAGS, MAX_HTML_TABLES } from '../htmltable.ts';
import { MAX_TABLE_ROWS, MAX_TABLE_COLUMNS } from '../importtable.ts';

const cells = (t: { rows: { cells: string[] }[] }) => t.rows.map((r) => r.cells);
const nums = (t: { rows: { row: number }[] }) => t.rows.map((r) => r.row);

/** A Google Sheets export in the shape Google writes it (ids, classes, styles, freezebar spacer). */
function googleSheet(): string {
  const id = '1004686845';
  const head = `<thead><tr><th class="row-header freezebar-origin-ltr"></th>`
    + ['A', 'B', 'C', 'D'].map((l, i) => `<th id="${id}C${i}" style="width:100px;" class="column-headers-background">${l}</th>`).join('')
    + `</tr></thead>`;
  const rn = (r: number) => `<th id="${id}R${r - 1}" style="height: 20px;" class="row-headers-background"><div class="row-header-wrapper" style="line-height: 20px">${r}</div></th>`;
  return `<meta http-equiv="Content-Type" content="text/html; charset=utf-8"><link type="text/css" rel="stylesheet" href="resources/sheet.css" >
<style type="text/css">.ritz .waffle td { color: #000 } </style><script>var x = "<table><tr><td>no</td></tr></table>";</script>
<div class="ritz grid-container" dir="ltr"><table class="waffle" cellspacing="0" cellpadding="0">${head}<tbody>
<tr style="height: 20px">${rn(1)}<td class="s0">Name</td><td class="s0">Damage</td><td class="s0">Cost</td><td class="s0">Notes</td></tr>
<tr><th style="height:3px" class="freezebar-cell freezebar-horizontal-handle"></th><td class="freezebar-cell freezebar-horizontal"></td><td class="freezebar-cell freezebar-horizontal"></td><td class="freezebar-cell freezebar-horizontal"></td><td class="freezebar-cell freezebar-horizontal"></td></tr>
<tr style="height: 20px">${rn(2)}<td class="s1">Kestrel Sidearm</td><td class="s1">9M</td><td class="s2">450&yen;</td><td class="s0 softmerge"><div class="softmerge-inner" style="width:97px;left:-1px">Heavy&nbsp;pistol &amp; <a href="https://example.com/x?a=1&amp;b=2">popular</a></div></td></tr>
<tr style="height: 20px">${rn(3)}<td class="s1" colspan="2">Combat knife (Str+2)L</td><td class="s2">30</td><td class="s0" rowspan="2">Line one<br>Line   two<br/>&lt;tag&gt; &quot;q&quot; &#39;s&#39; caf&eacute; &#x2014; &#8364;</td></tr>
<tr style="height: 20px">${rn(4)}<td class="s1">Stun baton</td><td class="s1">6S</td><td class="s2"></td></tr>
<tr style="height: 20px">${rn(6)}<td class="s1"><span style="font-weight:bold">Narcoject</span> pistol</td><td class="s1">Special</td><td class="s2">600</td><td class="s0"></td></tr>
</tbody></table></div>`;
}

describe('v0.99.7 htmlTables: Google Sheets export', () => {
  const r = htmlTables(googleSheet(), 'Book.zip/Weapons.html', { sheet: 'Weapons' });
  test('one table, named by the router, no errors', () => {
    assert.deepEqual(r.errors, []);
    assert.equal(r.tables.length, 1);
    assert.equal(r.tables[0]!.sheet, 'Weapons');
    assert.equal(r.tables[0]!.source, 'Book.zip/Weapons.html');
  });
  test('the letters row, the row-number cells and the freezebar row are gone', () => {
    const t = r.tables[0]!;
    assert.deepEqual(t.headers, ['Name', 'Damage', 'Cost', 'Notes']);
    assert.equal(t.rows.length, 4);
    for (const row of t.rows) assert.equal(row.cells.length, 4);
  });
  test("Google's own row numbers are the rows' numbers (a hidden row 5 skipped)", () => {
    const t = r.tables[0]!;
    assert.equal(t.headRow, 1);
    assert.deepEqual(nums(t), [2, 3, 4, 6]);
  });
  test('softmerge div, links, entities, colspan, rowspan, <br>', () => {
    assert.deepEqual(cells(r.tables[0]!), [
      ['Kestrel Sidearm', '9M', '450¥', 'Heavy pistol & popular'],
      ['Combat knife (Str+2)L', '', '30', 'Line one\nLine two\n<tag> "q" \'s\' café — €'],
      ['Stun baton', '6S', '', ''],
      ['Narcoject pistol', 'Special', '600', ''],
    ]);
  });
  test("Google's ids alone mark the apparatus (letters and numbers not as written)", () => {
    const g = '<table class="waffle"><thead><tr><th class="row-header freezebar-origin-ltr"></th><th id="9C0">q</th><th id="9C1">q</th></tr></thead>'
      + '<tbody><tr><th id="9R0"><div>q</div></th><td>Name</td><td>Cost</td></tr><tr><th id="9R1"><div>q</div></th><td>Medkit</td><td>200</td></tr></tbody></table>';
    const t = htmlTables(g, 'q.html').tables[0]!;
    assert.deepEqual(t.headers, ['Name', 'Cost']);
    assert.deepEqual(cells(t), [['Medkit', '200']]);
    assert.deepEqual(nums(t), [2]);
  });
  test('without opts.sheet a lone unnamed table has an empty name', () => {
    assert.equal(htmlTables(googleSheet(), 'Weapons.html').tables[0]!.sheet, '');
  });
});

describe('v0.99.7 htmlTables: a plain web page', () => {
  const page = `<!DOCTYPE html><html><head><title>Gear</title></head><body>
<!-- <table><tr><td>commented</td></tr><tr><td>out</td></tr></table> -->
<h1>Street gear</h1><p>Prices in nuyen.</p>
<h2 id="armor">Armor <small>(worn)</small></h2>
<table class="wikitable"><thead><tr><th>Name</th><th>Ballistic</th><th>Impact</th></tr></thead>
<tbody><tr><td>Armor jacket</td><td>5</td><td>3</td></tr><tr><td>Lined coat</td><td>4</td><td>2</td></tr></tbody></table>
<h2>Drugs</h2>
<table><caption>Street drugs</caption><tr><th>Item</th><th>Cost</th></tr><tr><td>Novacoke</td><td>20</td></tr></table>
</body></html>`;
  const r = htmlTables(page, 'gear.html');
  test('two tables, named by their heading and their caption', () => {
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.tables.map((t) => t.sheet), ['Armor (worn)', 'Street drugs']);
  });
  test('a real <thead> is the header; rows counted from 1', () => {
    const [a, d] = r.tables;
    assert.deepEqual(a!.headers, ['Name', 'Ballistic', 'Impact']);
    assert.deepEqual(cells(a!), [['Armor jacket', '5', '3'], ['Lined coat', '4', '2']]);
    assert.equal(a!.headRow, 1);
    assert.deepEqual(nums(a!), [2, 3]);
    assert.deepEqual(d!.headers, ['Item', 'Cost']);
    assert.deepEqual(cells(d!), [['Novacoke', '20']]);
  });
  test('several unnamed tables become Table 1, Table 2; the same name twice gets (2)', () => {
    const t = '<table><tr><td>Name</td><td>Cost</td></tr><tr><td>A</td><td>1</td></tr></table>';
    assert.deepEqual(htmlTables(t + t, 'x.html').tables.map((x) => x.sheet), ['Table 1', 'Table 2']);
    assert.deepEqual(htmlTables(`<h3>Kit</h3>${t}${t}`, 'x.html').tables.map((x) => x.sheet), ['Kit', 'Kit (2)']);
  });
  test('a first column of row headings that are not 1, 2, 3 is kept', () => {
    const t = '<table><tr><th>Rank</th><th>Name</th></tr><tr><th>1</th><td>A</td></tr><tr><th>3</th><td>B</td></tr></table>';
    assert.deepEqual(cells(htmlTables(t, 'x.html').tables[0]!), [['1', 'A'], ['3', 'B']]);
  });
});

describe('v0.99.7 htmlTables: Excel and LibreOffice style', () => {
  const excel = `<HTML xmlns:x="urn:schemas-microsoft-com:office:excel"><HEAD><STYLE>td {mso-number-format:General}</STYLE>
<!--[if gte mso 9]><xml><x:ExcelWorkbook></x:ExcelWorkbook></xml><![endif]--></HEAD><BODY>
<TABLE border=0 cellpadding=0 cellspacing=0 width=192 style='border-collapse:collapse;table-layout:fixed;width:144pt'>
<COL width=64 span=3 style='width:48pt'>
<![if supportMisalignedColumns]><![endif]>
<TR height=20 style='height:15.0pt'>
 <TD height=20 class=xl65 width=64 style='height:15.0pt;width:48pt' title='a > b'>Name
 <TD class=xl65>Cost
 <TD class=xl65>Avail
<TR height=20>
 <TD height=20 class=xl66>Medkit</TD><TD align=right x:num>200</TD><TD x:str="'4/48hrs">4/48hrs</TD>
<TR>
 <TD>Fake SIN<TD align=right x:num="1000">1,000<TD>6/2wks
</TABLE></BODY></HTML>`;
  test('uppercase, unquoted attributes, x:num, <col>, unclosed cells and rows', () => {
    const r = htmlTables(excel, 'book.htm');
    assert.deepEqual(r.errors, []);
    assert.equal(r.tables.length, 1);
    const t = r.tables[0]!;
    assert.deepEqual(t.headers, ['Name', 'Cost', 'Avail']);
    assert.deepEqual(cells(t), [['Medkit', '200', '4/48hrs'], ['Fake SIN', '1,000', '6/2wks']]);
    assert.deepEqual(nums(t), [2, 3]);
  });
  test('unclosed <p> in cells and a table never closed', () => {
    const t = '<table><tr><td><p>Name<td>Notes<tr><td>Doc Wagon<td><p>first<p>second';
    const r = htmlTables(t, 'lo.html');
    assert.deepEqual(cells(r.tables[0]!), [['Doc Wagon', 'first\nsecond']]);
  });
});

describe('v0.99.7 htmlTables: nested, empty, garbage', () => {
  test('a nested table is text in its cell, not a table of its own', () => {
    const page = `<table><tr><td>Name</td><td>Stats</td></tr>
<tr><td>Troll</td><td><table><tr><td>B</td><td>9</td></tr><tr><td>S</td><td>8</td></tr></table></td></tr>
<tr><td>Ork</td><td>tough</td></tr></table>`;
    const r = htmlTables(page, 'm.html');
    assert.equal(r.tables.length, 1);
    assert.deepEqual(cells(r.tables[0]!), [['Troll', 'B 9\nS 8'], ['Ork', 'tough']]);
  });
  test('an empty table and a one-row table give nothing, with an error', () => {
    const r = htmlTables('<table></table><table><tr><td>Name</td></tr></table>', 'e.html');
    assert.deepEqual(r.tables, []);
    assert.equal(r.errors.length, 1);
    assert.match(r.errors[0]!, /^e\.html: /);
  });
  test('an empty table beside a real one does not take a number', () => {
    const r = htmlTables('<table></table><table><tr><td>Name</td></tr><tr><td>X</td></tr></table>', 'e.html');
    assert.deepEqual(r.tables.map((t) => t.sheet), ['']);
  });
  test('garbage never throws', () => {
    const inputs: unknown[] = ['', 'not html at all', '<<<>>><', '<table', '<td>orphan</td></tr>', '</table></table>',
      '<table><tr><td colspan="99999" rowspan="-3">a<td>b<tr><td rowspan=0>c', '<!--', '<script>', '<a b="unclosed',
      'a < b && c > d', '\u0000�<ÿ', null, undefined, 42];
    for (const x of inputs) {
      const r = htmlTables(x as string, 'g.html');
      assert.ok(Array.isArray(r.tables) && Array.isArray(r.errors), String(x));
      for (const e of r.errors) assert.ok(e.startsWith('g.html'), e);
    }
  });
  test('spans are capped', () => {
    const r = htmlTables('<table><tr><td>Name</td><td colspan="100000">x</td></tr><tr><td>A</td><td>b</td></tr></table>', 'c.html');
    assert.ok(r.tables[0]!.headers.length <= 51);
  });
  test('too many tags stops with an error, quickly', () => {
    const big = '<table><tr><td>Name</td></tr>' + '<b>'.repeat(MAX_HTML_TAGS + 10);
    const t0 = Date.now();
    const r = htmlTables(big, 'big.html');
    assert.ok(r.errors.some((e) => /^big\.html: .*tags/.test(e)));
    assert.ok(Date.now() - t0 < 20_000);
  });
  test('pathological attributes and entities stay linear', () => {
    const t0 = Date.now();
    htmlTables('<td ' + 'a='.repeat(200_000) + '&'.repeat(200_000) + '&#' + '9'.repeat(200_000), 'p.html');
    assert.ok(Date.now() - t0 < 5_000);
  });
});

describe('v0.99.7 htmlTables: size limits (review H1)', () => {
  test('a wide first row over 200 000 one-cell rows stays fast and small', () => {
    const N = 200_000;
    const page = '<table><tr>' + '<td colspan=50>x</td>'.repeat(20) + '<tr><td>a'.repeat(N);
    globalThis.gc?.();
    const heap0 = process.memoryUsage().heapUsed;
    const t0 = Date.now();
    const r = htmlTables(page, 'wide.html');
    const ms = Date.now() - t0;
    const grown = process.memoryUsage().heapUsed - heap0;
    assert.ok(ms < 3_000, `${ms} ms`);
    assert.ok(grown < 300 * 1024 * 1024, `${Math.round(grown / 1048576)} MB`);
    assert.equal(r.tables.length, 1);
    const t = r.tables[0]!;
    assert.ok(t.headers.length <= MAX_TABLE_COLUMNS);
    assert.ok(t.rows.length <= MAX_TABLE_ROWS);
    for (const e of r.errors) assert.ok(e.startsWith('wide.html'), e);
    assert.equal(r.errors.filter((e) => /a table has more than \d+ rows/.test(e)).length, 1);
    assert.equal(r.errors.filter((e) => /wider than/.test(e)).length, 1);
  });
  test('cells past the widest grid are dropped, reported once', () => {
    const row = (v: string) => '<tr>' + `<td>${v}</td>`.repeat(300) + '</tr>';
    const r = htmlTables('<table>' + row('h') + row('v') + row('w') + '</table>', 'w.html');
    assert.equal(r.tables[0]!.headers.length, MAX_TABLE_COLUMNS);
    assert.equal(r.errors.filter((e) => /^w\.html: a table is wider/.test(e)).length, 1);
  });
  test('a rowspan past the last row kept is clamped', () => {
    const r = htmlTables('<table><tr><td rowspan=50>Name</td><td>Cost</td></tr><tr><td>1</td></tr></table>', 'rs.html');
    assert.deepEqual(r.tables[0]!.headers, ['Name', 'Cost']);
    assert.deepEqual(cells(r.tables[0]!), [['', '1']]);
  });
  test('200 000 tiny tables: only the first 200 read, reported once', () => {
    const page = '<table><tr><td>Name<tr><td>x</table>'.repeat(200_000);
    const t0 = Date.now();
    const r = htmlTables(page, 'many.html');
    assert.ok(Date.now() - t0 < 5_000);
    assert.equal(r.tables.length, MAX_HTML_TABLES);
    assert.equal(r.errors.filter((e) => /^many\.html: the page has more than \d+ tables/.test(e)).length, 1);
  });
});

describe('v0.99.7 htmlTables: tokenizer edge cases (review L2)', () => {
  const t2 = (a: string, b: string) => `<table><tr><td>Name</td></tr><tr><td>${a}</td></tr><tr><td>${b}</td></tr></table>`;
  const only = (page: string) => htmlTables(page, 'k.html');
  test('noscript, title, noframes and iframe content is skipped', () => {
    for (const tag of ['noscript', 'title', 'noframes', 'iframe']) {
      const r = only(`<${tag}><table><tr><td>Bad</td></tr><tr><td>no</td></tr></table></${tag}>` + t2('A', 'B'));
      assert.equal(r.tables.length, 1, tag);
      assert.deepEqual(r.tables[0]!.headers, ['Name'], tag);
    }
  });
  test('<!--> and <!---> are complete empty comments', () => {
    assert.deepEqual(cells(only('<!-->' + t2('A', 'B')).tables[0]!), [['A'], ['B']]);
    assert.deepEqual(cells(only('<!--->' + t2('A', 'B')).tables[0]!), [['A'], ['B']]);
  });
  test('CDATA is skipped whole, tags in it unread', () => {
    const r = only('<![CDATA[ <table><tr><td>Bad</td></tr><tr><td>no</td></tr></table> ]]>' + t2('A', 'B'));
    assert.equal(r.tables.length, 1);
    assert.deepEqual(r.tables[0]!.headers, ['Name']);
  });
  test('a template inside a template does not end the skip early', () => {
    const r = only('<template><template>x</template><table><tr><td>Bad</td></tr><tr><td>no</td></tr></table></template>' + t2('A', 'B'));
    assert.equal(r.tables.length, 1);
    assert.deepEqual(r.tables[0]!.headers, ['Name']);
  });
  test('an unclosed caption ends at the first row part', () => {
    for (const part of ['<tr><td>', '<td>', '<th>', '<thead><tr><td>', '<tbody><tr><td>', '<tfoot><tr><td>']) {
      const r = only(`<table><caption>Guns ${part}Name</td><td>Cost</td></tr><tr><td>Colt</td><td>5</td></tr></table>`);
      assert.equal(r.tables[0]?.sheet, 'Guns', part);
      assert.deepEqual(r.tables[0]!.headers, ['Name', 'Cost'], part);
    }
  });
});

describe('v0.99.7 htmlTables: no false Google apparatus (review L4)', () => {
  test('an ordinary first row "A, B" is the header, not column letters', () => {
    const r = htmlTables('<table><tr><td>A</td><td>B</td></tr><tr><td>1</td><td>2</td></tr></table>', 'g.html');
    assert.deepEqual(r.tables[0]!.headers, ['A', 'B']);
    assert.deepEqual(cells(r.tables[0]!), [['1', '2']]);
  });
  test('a <th> rank column numbered 1, 2, 3 including the header row is kept', () => {
    const t = '<table><tr><th>1</th><td>Grade</td><td>Name</td></tr><tr><th>2</th><td>A</td><td>Ann</td></tr><tr><th>3</th><td>B</td><td>Bo</td></tr></table>';
    const r = htmlTables(t, 'g.html');
    assert.deepEqual(r.tables[0]!.headers, ['1', 'Grade', 'Name']);
    assert.deepEqual(cells(r.tables[0]!), [['2', 'A', 'Ann'], ['3', 'B', 'Bo']]);
  });
  test('a <th> rank column under a "Rank" heading is kept', () => {
    const t = '<table><tr><th>Rank</th><th>Name</th></tr><tr><th>1</th><td>A</td></tr><tr><th>2</th><td>B</td></tr></table>';
    assert.deepEqual(cells(htmlTables(t, 'g.html').tables[0]!), [['1', 'A'], ['2', 'B']]);
  });
  test('an unmarked letters row across the full width under an empty corner, and numbers under it, are dropped', () => {
    const t = '<table><tr><td></td><td>A</td><td>B</td></tr><tr><th>1</th><td>Name</td><td>Cost</td></tr>'
      + '<tr><th>2</th><td>Medkit</td><td>200</td></tr></table>';
    const r = htmlTables(t, 'g.html');
    assert.deepEqual(r.tables[0]!.headers, ['Name', 'Cost']);
    assert.deepEqual(cells(r.tables[0]!), [['Medkit', '200']]);
  });
  test('letters not running the full width are kept', () => {
    const t = '<table><tr><td></td><td>A</td></tr><tr><td>x</td><td>Name</td><td>Cost</td></tr><tr><td>y</td><td>Medkit</td><td>200</td></tr></table>';
    // Kept: the header is then found on the grid's second row (with the letters row gone it would be the first).
    assert.equal(htmlTables(t, 'g.html').tables[0]!.headRow, 2);
  });
  test('row numbers from the first body row under an empty corner are dropped', () => {
    const t = '<table><tr><td></td><td>Name</td><td>Cost</td></tr><tr><th>1</th><td>Medkit</td><td>200</td></tr><tr><th>2</th><td>SIN</td><td>1000</td></tr></table>';
    const r = htmlTables(t, 'g.html');
    assert.deepEqual(r.tables[0]!.headers, ['Name', 'Cost']);
    assert.deepEqual(cells(r.tables[0]!), [['Medkit', '200'], ['SIN', '1000']]);
  });
});

describe('v0.99.7 decodeEntities', () => {
  test('named, numeric, Windows-1252 numbers, unknown left alone', () => {
    assert.equal(decodeEntities('&amp;&lt;&gt;&quot;&#39;&apos;&nbsp;'), '&<>"\'\' ');
    assert.equal(decodeEntities('&eacute;&Eacute;&ouml;&Agrave;&ntilde;&szlig;&yen;'), 'éÉöÀñß¥');
    assert.equal(decodeEntities('&#65;&#x42;&#150;&#0;'), 'AB–�');
    assert.equal(decodeEntities('&bogus; & AT&T'), '&bogus; & AT&T');
  });
});
