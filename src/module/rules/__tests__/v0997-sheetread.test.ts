import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import {
  readXlsx, readOds, sniffSpreadsheet, sniffSpreadsheetKind, xmlEvents, looksLikeMangledFraction,
  numberText, serialToIso, isDateFormatCode,
} from '../sheetread.ts';
import type { ImportTable } from '../importtable.ts';

// ---------------------------------------------------------------- A tiny ZIP writer for the tests (as in v0997-zipread)

const CRC_TABLE = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = CRC_TABLE[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const enc = new TextEncoder();

function makeZip(files: { name: string; data: string; method?: 0 | 8 }[]): Uint8Array {
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const raw = enc.encode(f.data);
    const method = f.method ?? 8;
    const packed = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
    const name = enc.encode(f.name);
    const crc = crc32(raw);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x800, true);
    lh.setUint16(8, method, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, packed.length, true);
    lh.setUint32(22, raw.length, true);
    lh.setUint16(26, name.length, true);
    const local = concat([new Uint8Array(lh.buffer), name, packed]);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x800, true);
    ch.setUint16(10, method, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, packed.length, true);
    ch.setUint32(24, raw.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    centrals.push(concat([new Uint8Array(ch.buffer), name]));
    locals.push(local);
    offset += local.length;
  }
  const cd = concat(centrals);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(8, files.length, true);
  eocd.setUint16(10, files.length, true);
  eocd.setUint32(12, cd.length, true);
  eocd.setUint32(16, offset, true);
  return concat([...locals, cd, new Uint8Array(eocd.buffer)]);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// ---------------------------------------------------------------- Fixture builders

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

interface XlsxSpec {
  sheets: { name: string; xml: string; target?: string; state?: string }[];
  shared?: string | null;
  styles?: string;
  workbookPr?: string;
}

function xlsx(spec: XlsxSpec): Uint8Array {
  const files: { name: string; data: string }[] = [];
  files.push({ name: '[Content_Types].xml', data: '<?xml version="1.0"?><Types/>' });
  files.push({ name: '_rels/.rels', data: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>` });
  const sheetTags = spec.sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"${s.state ? ` state="${s.state}"` : ''}/>`).join('');
  files.push({ name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook ${NS}>${spec.workbookPr ?? ''}<sheets>${sheetTags}</sheets></workbook>` });
  const rels = spec.sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="${s.target ?? `worksheets/sheet${i + 1}.xml`}"/>`).join('')
    + `<Relationship Id="rIdS" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rIdT" Type="${REL}/styles" Target="styles.xml"/>`;
  files.push({ name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>` });
  spec.sheets.forEach((s, i) => {
    const path = s.target ? (s.target.startsWith('/') ? s.target.slice(1) : `xl/${s.target}`) : `xl/worksheets/sheet${i + 1}.xml`;
    files.push({ name: path, data: s.xml });
  });
  if (spec.shared !== null) files.push({ name: 'xl/sharedStrings.xml', data: spec.shared ?? `<sst ${NS}></sst>` });
  if (spec.styles) files.push({ name: 'xl/styles.xml', data: spec.styles });
  return makeZip(files);
}

const sheet = (rows: string): string => `<?xml version="1.0"?><worksheet ${NS}><dimension ref="A1"/><sheetData>${rows}</sheetData></worksheet>`;

function ods(body: string, mimetype = 'application/vnd.oasis.opendocument.spreadsheet'): Uint8Array {
  const content = `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.3"><office:body><office:spreadsheet>${body}</office:spreadsheet></office:body></office:document-content>`;
  return makeZip([{ name: 'mimetype', data: mimetype, method: 0 }, { name: 'content.xml', data: content }, { name: 'styles.xml', data: '<x/>' }]);
}

const grid = (t: ImportTable): string[][] => [t.headers, ...t.rows.map((r) => r.cells)];
const rowNums = (t: ImportTable): number[] => t.rows.map((r) => r.row);

// ---------------------------------------------------------------- Tests

describe('v0.99.7 sheetread: XML tokenizer', () => {
  test('tags, attributes, self-closing, prefixes, entities and CDATA', () => {
    const { events, error } = xmlEvents('<?xml version="1.0"?><!-- c --><!DOCTYPE x [<!ENTITY boom "BOOM">]><x:a b="1 &gt; 0" c=\'&#x41;&#66;\'><x:b/>t &amp; &lt;&quot;&apos; &boom; &#xD800;<![CDATA[<raw & >]]></x:a>');
    assert.equal(error, null);
    const open = events[0]!;
    assert.equal(open.kind, 'open');
    if (open.kind !== 'open') return;
    assert.equal(open.name, 'x:a');
    assert.equal(open.local, 'a');
    assert.equal(open.attrs.get('b'), '1 > 0');
    assert.equal(open.attrs.get('c'), 'AB');
    assert.deepEqual(events.slice(1, 3).map((e) => [e.kind, e.kind === 'text' ? e.text : e.local, e.kind === 'open' ? e.selfClosing : null]), [['open', 'b', true], ['close', 'b', null]]);
    const text = events.filter((e) => e.kind === 'text').map((e) => (e as { text: string }).text).join('');
    assert.equal(text, 't & <"\' &boom; �<raw & >');
    assert.deepEqual(events.at(-1), { kind: 'close', name: 'x:a', local: 'a' });
  });

  test('damage and the event cap are reported, not thrown', () => {
    assert.match(xmlEvents('<a><b attr="x').error ?? '', /unclosed/);
    assert.match(xmlEvents('<a><!-- forever').error ?? '', /unclosed comment/);
    const capped = xmlEvents('<a/><a/><a/><a/>', 3);
    assert.match(capped.error ?? '', /more than 3/);
    assert.equal(capped.events.length, 3);
    // A stray "<" that starts no tag is text.
    const stray = xmlEvents('<a>1 < 2</a>');
    assert.equal(stray.error, null);
    assert.equal(stray.events.filter((e) => e.kind === 'text').map((e) => (e as { text: string }).text).join(''), '1 < 2');
  });

  test('a long run of junk is read in linear time', () => {
    const junk = '<a ' + 'x'.repeat(200_000) + ' ' + '"'.repeat(1) + '<'.repeat(200_000);
    const t0 = Date.now();
    xmlEvents(junk);
    xmlEvents('<'.repeat(300_000));
    xmlEvents('<!DOCTYPE [' + '['.repeat(300_000));
    assert.ok(Date.now() - t0 < 2000);
  });
});

describe('v0.99.7 sheetread: helpers', () => {
  test('numbers as the shortest faithful text', () => {
    assert.equal(numberText('0.1000000000000001'), '0.1');
    assert.equal(numberText('3.0'), '3');
    assert.equal(numberText('-0'), '0');
    assert.equal(numberText('1.5E+2'), '150');
    assert.equal(numberText('12345.678'), '12345.678');
    assert.equal(numberText('0.30000000000000004'), '0.3');
    assert.equal(numberText('abc'), 'abc');
  });

  test('date serials, the 1900 leap-year bug and the 1904 system', () => {
    assert.equal(serialToIso(1), '1900-01-01');
    assert.equal(serialToIso(59), '1900-02-28');
    assert.equal(serialToIso(60), '1900-02-29');
    assert.equal(serialToIso(61), '1900-03-01');
    assert.equal(serialToIso(45000), '2023-03-15');
    assert.equal(serialToIso(45000.5), '2023-03-15 12:00');
    assert.equal(serialToIso(0.75), '18:00');
    assert.equal(serialToIso(0, true), '00:00');
    assert.equal(serialToIso(1, true), '1904-01-02');
    assert.equal(serialToIso(-1), null);
  });

  test('date format codes', () => {
    assert.equal(isDateFormatCode('d/m'), true);
    assert.equal(isDateFormatCode('yyyy-mm-dd'), true);
    assert.equal(isDateFormatCode('[$-409]h:mm AM/PM'), true);
    assert.equal(isDateFormatCode('General'), false);
    assert.equal(isDateFormatCode('0.00'), false);
    assert.equal(isDateFormatCode('#,##0 "days"'), false);
    assert.equal(isDateFormatCode('[Red]0.0'), false);
    assert.equal(isDateFormatCode('0\\d'), false);
  });

  test('looksLikeMangledFraction', () => {
    assert.equal(looksLikeMangledFraction('2024-04-08'), true);
    assert.equal(looksLikeMangledFraction('2024-04-08 10:00'), false);
    assert.equal(looksLikeMangledFraction('4/8'), false);
    assert.equal(looksLikeMangledFraction('2024-04-32'), false);
    assert.equal(looksLikeMangledFraction(''), false);
  });

  test('sniffing', () => {
    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);
    assert.equal(sniffSpreadsheet(ole), 'xls');
    assert.equal(sniffSpreadsheetKind(ole), 'xls');
    const book = xlsx({ sheets: [{ name: 'S', xml: sheet('') }] });
    assert.equal(sniffSpreadsheet(book), 'zip');
    assert.equal(sniffSpreadsheetKind(book), 'xlsx');
    assert.equal(sniffSpreadsheetKind(ods('')), 'ods');
    assert.equal(sniffSpreadsheetKind(makeZip([{ name: 'a.txt', data: 'x' }])), 'zip');
    assert.equal(sniffSpreadsheet(enc.encode('Name,Cost')), null);
    assert.equal(sniffSpreadsheet(new Uint8Array(0)), null);
  });
});

describe('v0.99.7 sheetread: .xlsx', () => {
  const SST = `<sst ${NS} count="4" uniqueCount="4"><si><t>Name</t></si><si><t xml:space="preserve">Cost </t></si>`
    + `<si><r><rPr><b/></rPr><t>Kestrel </t></r><r><t>Sidearm</t></r><rPh sb="0" eb="1"><t>PHONETIC</t></rPh></si>`
    + `<si><t>A &amp; B_x000D_C</t></si></sst>`;

  test('shared strings, rich text, inline strings, numbers, booleans and errors', async () => {
    const rows = '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Flag</t></is></c><c r="D1" t="inlineStr"><is><r><t>Er</t></r><r><t>r</t></r></is></c><c r="E1" t="str"><v>Formula</v></c></row>'
      + '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>0.1000000000000001</v></c><c r="C2" t="b"><v>1</v></c><c r="D2" t="e"><v>#DIV/0!</v></c><c r="E2" t="str"><f>A1&amp;"x"</f><v>Namex</v></c></row>'
      + '<row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3"><f>1+2</f><v>3</v></c><c r="C3" t="b"><v>0</v></c></row>';
    const r = await readXlsx(xlsx({ sheets: [{ name: 'Gear', xml: sheet(rows) }], shared: SST }), 'gear.xlsx');
    assert.deepEqual(r.errors, []);
    assert.equal(r.tables.length, 1);
    const t = r.tables[0]!;
    assert.equal(t.source, 'gear.xlsx');
    assert.equal(t.sheet, 'Gear');
    assert.deepEqual(grid(t), [
      ['Name', 'Cost', 'Flag', 'Err', 'Formula'],
      ['Kestrel Sidearm', '0.1', 'TRUE', '', 'Namex'],
      ['A & B\rC', '3', 'FALSE'],
    ]);
    assert.equal(t.headRow, 1);
    assert.deepEqual(rowNums(t), [2, 3]);
  });

  test('skipped columns, cells without refs, missing rows keep their numbers', async () => {
    const rows = '<row r="1"><c r="A1" t="inlineStr"><is><t>A</t></is></c><c r="C1" t="inlineStr"><is><t>C</t></is></c></row>'
      + '<row r="4"><c r="A4"><v>1</v></c><c r="C4"><v>3</v></c></row>'
      + '<row><c><v>7</v></c><c><v>8</v></c><c><v>9</v></c></row>'
      + '<row r="9"><c r="B9"><v>2</v></c></row>';
    const r = await readXlsx(xlsx({ sheets: [{ name: 'S', xml: sheet(rows) }] }), 'f.xlsx');
    assert.deepEqual(r.errors, []);
    const t = r.tables[0]!;
    assert.deepEqual(grid(t), [['A', '', 'C'], ['1', '', '3'], ['7', '8', '9'], ['', '2']]);
    assert.deepEqual(rowNums(t), [4, 5, 9]);
  });

  test('two sheets in workbook order, an absolute target, a hidden sheet, an empty sheet', async () => {
    const a = sheet('<row r="2"><c r="B2" t="inlineStr"><is><t>Second tab</t></is></c></row>');
    const b = sheet('<row r="1"><c r="A1" t="inlineStr"><is><t>First tab</t></is></c></row>');
    const book = xlsx({ sheets: [
      { name: 'Weapons', xml: b, target: '/xl/worksheets/sheet9.xml' },
      { name: 'Blank', xml: sheet('') },
      { name: 'Armor &amp; Co', xml: a, state: 'hidden' },
    ] });
    const r = await readXlsx(book.buffer.slice(book.byteOffset, book.byteOffset + book.byteLength) as ArrayBuffer, 'b.xlsx');
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.tables.map((t) => t.sheet), ['Weapons', 'Armor & Co']);
    assert.deepEqual(r.tables[1]!.headers, ['', 'Second tab']);
    assert.equal(r.tables[1]!.headRow, 2);
  });

  test('prefixed namespaces', async () => {
    const xml = '<x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:sheetData><x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t>Head</x:t></x:is></x:c></x:row><x:row r="2"><x:c r="A2"><x:v>42</x:v></x:c></x:row></x:sheetData></x:worksheet>';
    const files = [
      { name: 'xl/workbook.xml', data: '<main:workbook xmlns:main="m" xmlns:rel="r"><main:sheets><main:sheet name="P" sheetId="1" rel:id="rId1"/></main:sheets></main:workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: `<Relationships><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>` },
      { name: 'xl/worksheets/sheet1.xml', data: xml },
    ];
    const r = await readXlsx(makeZip(files), 'p.xlsx');
    assert.deepEqual(r.errors, []);
    assert.deepEqual(grid(r.tables[0]!), [['Head'], ['42']]);
  });

  const STYLES = `<styleSheet ${NS}><numFmts count="1"><numFmt numFmtId="164" formatCode="d/m"/><numFmt numFmtId="165" formatCode="0.0&quot;d&quot;"/></numFmts>`
    + '<cellStyleXfs count="1"><xf numFmtId="14"/></cellStyleXfs>'
    + '<cellXfs count="5"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="22"/><xf numFmtId="165"/></cellXfs></styleSheet>';

  test('date-styled cells become ISO dates (built-in 14, custom d/m, 22 with a time); others stay numbers', async () => {
    const rows = '<row r="1"><c r="A1" t="inlineStr"><is><t>H</t></is></c></row>'
      + '<row r="2"><c r="A2" s="1"><v>45000</v></c><c r="B2" s="2"><v>45390</v></c><c r="C2" s="3"><v>45000.25</v></c><c r="D2" s="4"><v>4.5</v></c><c r="E2" s="0"><v>45000</v></c></row>';
    const r = await readXlsx(xlsx({ sheets: [{ name: 'D', xml: sheet(rows) }], styles: STYLES }), 'd.xlsx');
    assert.deepEqual(r.errors, []);
    // v0.99.7 (review): a one-cell first row over a wider row is read as a title, so the dates row is the header here.
    assert.deepEqual(r.tables.length ? r.tables[0]!.headers : [], ['2023-03-15', '2024-04-08', '2023-03-15 06:00', '4.5', '45000']);
    // Read the full row through a wider header.
    const rows2 = '<row r="1">' + ['A', 'B', 'C', 'D', 'E'].map((c) => `<c r="${c}1" t="inlineStr"><is><t>${c}</t></is></c>`).join('') + '</row>'
      + '<row r="2"><c r="A2" s="1"><v>45000</v></c><c r="B2" s="2"><v>45390</v></c><c r="C2" s="3"><v>45000.25</v></c><c r="D2" s="4"><v>4.5</v></c><c r="E2" s="0"><v>45000</v></c></row>';
    const r2 = await readXlsx(xlsx({ sheets: [{ name: 'D', xml: sheet(rows2) }], styles: STYLES }), 'd.xlsx');
    assert.deepEqual(r2.tables[0]!.rows[0]!.cells, ['2023-03-15', '2024-04-08', '2023-03-15 06:00', '4.5', '45000']);
    assert.equal(looksLikeMangledFraction(r2.tables[0]!.rows[0]!.cells[1]!), true);
  });

  test('date1904', async () => {
    const rows = '<row r="1"><c r="A1" t="inlineStr"><is><t>H</t></is></c></row><row r="2"><c r="A2" s="1"><v>1</v></c></row>';
    const r = await readXlsx(xlsx({ sheets: [{ name: 'D', xml: sheet(rows) }], styles: STYLES, workbookPr: '<workbookPr date1904="1"/>' }), 'd.xlsx');
    assert.deepEqual(r.tables[0]!.rows[0]!.cells, ['1904-01-02']);
  });

  test('a missing shared strings part: an error, the other cells still read', async () => {
    const rows = '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>B</t></is></c></row><row r="2"><c r="A2"><v>5</v></c><c r="B2"><v>6</v></c></row>';
    const r = await readXlsx(xlsx({ sheets: [{ name: 'S', xml: sheet(rows) }], shared: null }), 'm.xlsx');
    assert.equal(r.errors.length, 1);
    assert.match(r.errors[0]!, /^m\.xlsx: the shared strings part .* is missing/);
    assert.deepEqual(grid(r.tables[0]!), [['', 'B'], ['5', '6']]);
  });

  test('a damaged sheet keeps the cells before the damage; a missing sheet part is reported', async () => {
    const files = [
      { name: 'xl/workbook.xml', data: `<workbook ${NS}><sheets><sheet name="Bad" r:id="rId1"/><sheet name="Gone" r:id="rId2"/></sheets></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>` },
      { name: 'xl/worksheets/sheet1.xml', data: sheet('<row r="1"><c r="A1"><v>1</v></c></row><row r="2"><c r="A2"><v>2</v></c></row>').replace('</sheetData></worksheet>', '<row r="3"><c r="A3" t="x') },
    ];
    const r = await readXlsx(makeZip(files), 'x.xlsx');
    assert.deepEqual(grid(r.tables[0]!), [['1'], ['2']]);
    assert.ok(r.errors.some((e) => e.startsWith('x.xlsx (Bad): the sheet is damaged')));
    assert.ok(r.errors.some((e) => e.startsWith('x.xlsx (Gone): the sheet\'s part is missing')));
  });

  test('corrupt input, an old .xls, a zip that is not a workbook: errors, never a throw', async () => {
    const junk = await readXlsx(enc.encode('PK\x03\x04 this is not really a zip'), 'junk.xlsx');
    assert.equal(junk.tables.length, 0);
    assert.ok(junk.errors.length >= 1 && junk.errors.every((e) => e.startsWith('junk.xlsx: ')));
    const book = xlsx({ sheets: [{ name: 'S', xml: sheet('<row r="1"><c r="A1"><v>1</v></c></row>') }] });
    const cut = await readXlsx(book.slice(0, book.length - 30), 'cut.xlsx');
    assert.ok(cut.errors.length >= 1 && cut.errors[0]!.startsWith('cut.xlsx: '));
    const old = await readXlsx(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), 'old.xls');
    assert.match(old.errors[0]!, /^old\.xls: this is an old Excel 97–2003 \(\.xls\) file/);
    const notBook = await readXlsx(makeZip([{ name: 'a.txt', data: 'hi' }]), 'a.zip');
    assert.match(notBook.errors[0]!, /^a\.zip: not an Excel workbook/);
    const nothing = await readXlsx(undefined as unknown as Uint8Array, 'n.xlsx');
    assert.equal(nothing.errors.length, 1);
  });

  test('entity decoding in strings and attributes, and no __proto__ trouble', async () => {
    const rows = '<row r="1"><c r="A1" t="inlineStr"><is><t>&#x41;&#66;&lt;&gt;&quot;&apos;&amp;</t></is></c><c r="B1" t="inlineStr"><is><t>__proto__</t></is></c></row>';
    const r = await readXlsx(xlsx({ sheets: [{ name: '&#x41;', xml: sheet(rows) }] }), 'e.xlsx');
    assert.equal(r.tables[0]!.sheet, 'A');
    assert.deepEqual(r.tables[0]!.headers, ['AB<>"\'&', '__proto__']);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
  });
});

describe('v0.99.7 sheetread: .ods', () => {
  test('types, text, spaces, repeats, covered cells, two sheets', async () => {
    const body = '<table:table table:name="Gear &amp; Co">'
      + '<table:table-column table:number-columns-repeated="16384"/>'
      + '<table:table-row><table:table-cell office:value-type="string"><text:p>Name</text:p></table:table-cell>'
      + '<table:table-cell table:number-columns-repeated="2"/>'
      + '<table:table-cell office:value-type="string"><text:p>Cost</text:p></table:table-cell>'
      + '<table:table-cell table:number-columns-repeated="16380"/></table:table-row>'
      + '<table:table-row table:number-rows-repeated="2"><table:table-cell table:number-columns-repeated="1024"/></table:table-row>'
      + '<table:table-row><table:table-cell office:value-type="string"><text:p>Kestrel<text:s text:c="3"/>Sidearm<text:s/>II</text:p><text:p>line <text:span>two</text:span><text:tab/>t<text:line-break/>x</text:p><office:annotation><text:p>a comment</text:p></office:annotation></table:table-cell>'
      + '<table:table-cell office:value-type="float" office:value="0.1000000000000001"><text:p>0.10</text:p></table:table-cell>'
      + '<table:covered-table-cell/>'
      + '<table:table-cell office:value-type="currency" office:currency="USD" office:value="1500"><text:p>$1,500</text:p></table:table-cell></table:table-row>'
      + '<table:table-row table:number-rows-repeated="3"><table:table-cell office:value-type="date" office:date-value="2024-04-08"><text:p>4/8</text:p></table:table-cell>'
      + '<table:table-cell office:value-type="boolean" office:boolean-value="true"><text:p>TRUE</text:p></table:table-cell>'
      + '<table:table-cell office:value-type="date" office:date-value="2024-04-08T13:45:00"/>'
      + '<table:table-cell table:number-columns-repeated="3" office:value-type="string"><text:p>rep</text:p></table:table-cell></table:table-row>'
      + '<table:table-row table:number-rows-repeated="1048563"><table:table-cell table:number-columns-repeated="16384"/></table:table-row>'
      + '</table:table>'
      + '<table:table table:name="Empty"><table:table-row table:number-rows-repeated="1048576"><table:table-cell table:number-columns-repeated="16384"/></table:table-row></table:table>'
      + '<table:table table:name="Second"><table:table-row><table:table-cell office:value-type="boolean" office:boolean-value="false"/><table:table-cell><text:p>&#x41;</text:p></table:table-cell></table:table-row></table:table>';
    const t0 = Date.now();
    const r = await readOds(ods(body), 'gear.ods');
    assert.ok(Date.now() - t0 < 1000, 'huge blank repeats are counted, not built');
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.tables.map((t) => t.sheet), ['Gear & Co', 'Second']);
    const t = r.tables[0]!;
    assert.deepEqual(t.headers, ['Name', '', '', 'Cost']);
    assert.deepEqual(t.rows[0]!.cells, ['Kestrel   Sidearm II\nline two\tt\nx', '0.1', '', '1500']);
    assert.deepEqual(t.rows[1]!.cells, ['2024-04-08', 'TRUE', '2024-04-08 13:45', 'rep']);
    assert.deepEqual(rowNums(t), [4, 5, 6, 7]);
    assert.deepEqual(r.tables[1]!.headers, ['FALSE', 'A']);
  });

  test('filled repeats stop at the table limit', async () => {
    // (Two header cells: a one-cell first row over wide rows reads as a title since the second review.)
    const body = '<table:table table:name="Big"><table:table-row><table:table-cell><text:p>H</text:p></table:table-cell><table:table-cell><text:p>I</text:p></table:table-cell></table:table-row>'
      + '<table:table-row table:number-rows-repeated="1000000000"><table:table-cell table:number-columns-repeated="1000000000"><text:p>x</text:p></table:table-cell></table:table-row></table:table>';
    const t0 = Date.now();
    const r = await readOds(ods(body), 'big.ods');
    assert.ok(Date.now() - t0 < 3000);
    // v0.99.7 review: the row limit or the workbook's cell budget, whichever comes first, stops it.
    assert.ok(r.tables[0]!.rows.length > 10_000 && r.tables[0]!.rows.length <= 20_000);
    assert.ok(r.errors.some((e) => /more than 20000 rows|more than 4,000,000 cells/.test(e)));
  });

  test('not a spreadsheet, a missing content.xml, damage, corrupt bytes', async () => {
    const text = await readOds(ods('', 'application/vnd.oasis.opendocument.text'), 'doc.odt');
    assert.match(text.errors[0]!, /^doc\.odt: not an OpenDocument spreadsheet \(it is application\/vnd\.oasis\.opendocument\.text\)/);
    const none = await readOds(makeZip([{ name: 'mimetype', data: 'application/vnd.oasis.opendocument.spreadsheet', method: 0 }]), 'n.ods');
    assert.match(none.errors[0]!, /no content\.xml/);
    const damaged = await readOds(makeZip([{ name: 'content.xml', data: '<office:spreadsheet><table:table table:name="T"><table:table-row><table:table-cell><text:p>kept</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell office:value="' }]), 'd.ods');
    assert.deepEqual(damaged.tables.map((t) => t.headers), [['kept']]);
    assert.match(damaged.errors[0]!, /^d\.ods: content\.xml is damaged/);
    const junk = await readOds(enc.encode('not a zip at all'), 'j.ods');
    assert.match(junk.errors[0]!, /^j\.ods: not an OpenDocument spreadsheet/);
  });
});
