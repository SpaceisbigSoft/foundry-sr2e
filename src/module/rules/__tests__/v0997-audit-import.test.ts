// v0.99.7 (audit): the importers' limits and robustness. SEC-B-1 (a character budget, checked while a workbook is
// parsed), SEC-B-2 (linear clean-up of long lines), SEC-B-4/11 (names from data never read through Object.prototype),
// SEC-B-5 (a note's table writes no raw system fields), SEC-B-8/BLD-4 (one budget across zips and the workbooks in
// them; 0 means none left), SEC-B-9 (catalogue kits), BLD-5 (a test for every import cap). Big inputs are built here.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import {
  routeFiles, readNotesInOrder, IMPORT_LIMITS, IMPORT_MAX_BYTES, IMPORT_MAX_TEXT, IMPORT_MAX_CELLS, IMPORT_MAX_CHARS, MAX_NOTE, MAX_ZIP_ENTRIES,
  type InputFile,
} from '../importfile.ts';
import { readOds, readXlsx, SHEET_MAX_CHARS } from '../sheetread.ts';
import { readZip } from '../zipread.ts';
import { planTable, tablesToCatalogue, htmlToText, withoutBrackets, headerTarget, kindOfCell } from '../importmap.ts';
import { unlink, noteDescription, notesToCatalogue } from '../obsidian.ts';
import { cleanCell, markdownTables } from '../mdtable.ts';
import { parseNote, atxHeading } from '../frontmatter.ts';
import { decodeEntities, htmlTables } from '../htmltable.ts';
import { parseCatalogueJson, catalogueFolderPath, CATALOGUE_FORMAT, MAX_CATALOGUE_ENTRIES } from '../catalogcsv.ts';
import { mergeKits, normalizeKit, KITS_MAX, type StarterKit } from '../setup.ts';
import { tableChars, addCount, type ImportBudget } from '../importtable.ts';

// ---------------------------------------------------------------- a tiny ZIP writer (as in v0997-sheetread)

const CRC = (() => { const t: number[] = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const enc = new TextEncoder();
const concat = (parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

function makeZip(files: { name: string; data: string | Uint8Array; method?: 0 | 8 }[]): Uint8Array {
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const raw = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const method = f.method ?? 8;
    const packed = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
    const name = enc.encode(f.name);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x800, true); lh.setUint16(8, method, true);
    lh.setUint32(14, crc32(raw), true); lh.setUint32(18, packed.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, name.length, true);
    const local = concat([new Uint8Array(lh.buffer), name, packed]);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x800, true); ch.setUint16(10, method, true);
    ch.setUint32(16, crc32(raw), true); ch.setUint32(20, packed.length, true); ch.setUint32(24, raw.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    centrals.push(concat([new Uint8Array(ch.buffer), name]));
    locals.push(local);
    offset += local.length;
  }
  const cd = concat(centrals);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true); eocd.setUint16(8, files.length, true); eocd.setUint16(10, files.length, true);
  eocd.setUint32(12, cd.length, true); eocd.setUint32(16, offset, true);
  return concat([...locals, cd, new Uint8Array(eocd.buffer)]);
}

function ods(body: string): Uint8Array {
  const content = `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:spreadsheet>${body}</office:spreadsheet></office:body></office:document-content>`;
  return makeZip([{ name: 'mimetype', data: 'application/vnd.oasis.opendocument.spreadsheet', method: 0 }, { name: 'content.xml', data: content }]);
}

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
function xlsx(sheetXml: string, shared: string): Uint8Array {
  return makeZip([
    { name: '_rels/.rels', data: `<Relationships><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `<workbook ${NS}><sheets><sheet name="Gear" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<Relationships><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rIdS" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>` },
    { name: 'xl/worksheets/sheet1.xml', data: `<worksheet ${NS}><sheetData>${sheetXml}</sheetData></worksheet>` },
    { name: 'xl/sharedStrings.xml', data: `<sst ${NS}>${shared}</sst>` },
  ]);
}

/** A ~1 KB .ods whose repeats name 20 000 rows of 200 cells of `width` characters (the audit's proof file). */
function bombOds(width: number): Uint8Array {
  const cell = 'x'.repeat(width);
  const head = `<table:table-row><table:table-cell office:value-type="string"><text:p>Name</text:p></table:table-cell><table:table-cell table:number-columns-repeated="199"><text:p>H</text:p></table:table-cell></table:table-row>`;
  const body = `<table:table-row table:number-rows-repeated="20000"><table:table-cell><text:p>Gun</text:p></table:table-cell><table:table-cell table:number-columns-repeated="199"><text:p>${cell}</text:p></table:table-cell></table:table-row>`;
  return ods(`<table:table table:name="S">${head}${body}</table:table>`);
}

const file = (path: string, text: string | Uint8Array): InputFile => ({ path, bytes: typeof text === 'string' ? enc.encode(text) : text });
const valueChars = (tables: { rows: { cells: string[] }[] }[]) => tables.reduce((n, t) => n + t.rows.reduce((m, r) => m + r.cells.reduce((k, c) => k + c.length, 0), 0), 0);

/** Run `f` and check it finished well under a second (the quadratic versions took seconds to hours). */
function fast<T>(label: string, f: () => T, ms = 1000): T {
  const t0 = performance.now();
  const r = f();
  const dt = performance.now() - t0;
  assert.ok(dt < ms, `${label}: ${Math.round(dt)} ms`);
  return r;
}

// ---------------------------------------------------------------- SEC-B-1

describe('v0.99.7 audit SEC-B-1: a character budget, checked while a workbook is read', () => {
  test('a 1 KB .ods that repeats a long cell stops at the workbook\'s character limit, with a "too large" error', async () => {
    const bytes = bombOds(1000);
    assert.ok(bytes.length < 3000, `${bytes.length} bytes`);
    const t0 = performance.now();
    const r = await readOds(bytes, 'bomb.ods');
    assert.ok(performance.now() - t0 < 10_000);
    assert.ok(r.errors.some((e) => /more text than one import may read/.test(e) && /too large/.test(e)), r.errors.join(' | '));
    assert.ok(valueChars(r.tables) <= SHEET_MAX_CHARS + 200 * 20_000, String(valueChars(r.tables)));
    assert.ok(r.tables[0]!.rows.length < 20_000);
  });

  test('the import\'s budget is shared: the workbook reads only what is left, and the rows become notes quickly', async () => {
    const routed = await routeFiles([file('bomb.ods', bombOds(100))], { limits: { chars: 200_000 } });
    assert.equal(routed.tooLarge, true);
    assert.ok(routed.errors.some((e) => /too large/.test(e)), routed.errors.join(' | '));
    const chars = routed.tables.reduce((n, t) => n + tableChars(t), 0);
    assert.ok(chars <= 200_000, String(chars));
    const t = routed.tables[0]!;
    const res = fast('tablesToCatalogue', () => tablesToCatalogue([{ table: t, plan: planTable(t) }], { makeId: () => 'x' }), 5000);
    assert.ok(res.notes <= t.rows.length);
  });

  test('many cells naming one long shared string (.xlsx) are counted as the text they give', async () => {
    const row = (r: number) => `<row r="${r}">${Array.from({ length: 100 }, (_, c) => `<c r="${String.fromCharCode(65 + (c % 26))}${r}" t="s"><v>${r === 1 ? 1 : 0}</v></c>`).join('')}</row>`;
    const bytes = xlsx(Array.from({ length: 60 }, (_, i) => row(i + 1)).join(''), `<si><t>${'y'.repeat(1000)}</t></si><si><t>Name</t></si>`);
    const budget: ImportBudget = { bytes: 10_000_000, entries: 100, cells: 1e9, chars: 300_000 };
    const r = await readXlsx(bytes, 'shared.xlsx', budget);
    assert.ok(r.errors.some((e) => /more text than one import may read/.test(e)), r.errors.join(' | '));
    assert.equal(budget.tooLarge, true);
    assert.ok(valueChars(r.tables) <= 300_000 + 1000);
  });

  test('a cell of repeated <text:s> spaces is gathered only as far as a cell keeps', async () => {
    const big = `<text:p>a${'<text:s text:c="1000"/>'.repeat(5000)}b</text:p>`;
    const r = await readOds(ods(`<table:table table:name="S"><table:table-row><table:table-cell><text:p>Name</text:p></table:table-cell><table:table-cell><text:p>Notes</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell><text:p>Gun</text:p></table:table-cell><table:table-cell>${big}</table:table-cell></table:table-row></table:table>`), 's.ods');
    assert.deepEqual(r.errors, []);
    assert.ok(r.tables[0]!.rows[0]!.cells[1]!.length <= 20_000);
  });
});

// ---------------------------------------------------------------- SEC-B-2

describe('v0.99.7 audit SEC-B-2: long pathological lines are cleaned up in linear time', () => {
  const N = 200_000;
  test('headings (a note\'s title, a table\'s sheet name)', () => {
    assert.equal(fast('title', () => parseNote(`# a${' '.repeat(N)}b`, 'f').title), `a${' '.repeat(N)}b`);
    fast('md heading', () => markdownTables(`## a${' '.repeat(N)}b\n| a | b |\n|---|---|\n| 1 | 2 |`, 'x.md'));
    assert.deepEqual(atxHeading('## Title ##'), { level: 2, text: 'Title' });
    assert.equal(atxHeading('####### seven'), null);
  });
  test('links in cells and notes', () => {
    for (const unit of ['[[', '[x](', '![[', '![x](', '[[#', '[[|', '[x', '[]('] as const) fast(`unlink ${unit}`, () => unlink(unit.repeat(N / unit.length)));
    assert.equal(unlink('[[Note#part|shown]] and [[Other]] ![[img.png]] [t](u) ![a](b)'), 'shown and Other  t ');
    fast('noteDescription <!--', () => noteDescription('<!--'.repeat(N / 4), 1e9));
    fast('noteDescription %%', () => noteDescription('%% '.repeat(N / 3) + '%', 1e9));
  });
  test('HTML descriptions', () => {
    for (const s of ['<script'.repeat(N / 7) + '>', '<'.repeat(N), '<li'.repeat(N / 3), `${' '.repeat(N)}x\n`, `<script>${'<script>'.repeat(N / 8)}`, `<style>${'<'.repeat(N)}`]) fast('htmlToText', () => htmlToText(s));
    assert.equal(htmlToText('<p>A <b>bold</b></p><script>x()</script><ul><li>One</li></ul>'), 'A bold\n• One');
  });
  test('Markdown table cells', () => {
    for (const unit of [' __a', '**a ', '~~a ', '`', '`a``', '*a ', ' _a']) fast(`cleanCell ${unit}`, () => cleanCell(unit.repeat(N / unit.length)));
    // Backtick runs of every length, each once (the slowest case for a span search).
    let runs = '';
    for (let k = 1; runs.length < N; k++) runs += `${'`'.repeat(k)}a`;
    fast('cleanCell runs', () => cleanCell(runs));
    fast('table line [[', () => markdownTables(`| a | b |\n|---|---|\n| ${'[['.repeat(N / 2)} | 2 |`, 'x.md'));
    fast('table line runs', () => markdownTables(`| a | b |\n|---|---|\n| ${runs} | 2 |`, 'x.md'));
    assert.equal(cleanCell('**bold** __under__ ~~gone~~ `co*de*` [[Link|shown]]'), 'bold under gone co*de* shown');
  });
  test('headers with brackets, and a critter\'s many-line values', () => {
    fast('withoutBrackets', () => withoutBrackets('('.repeat(N)));
    fast('headerTarget', () => headerTarget('weapon', '['.repeat(20_000)));
    assert.equal(withoutBrackets('Cost (¥) [book]'), 'Cost  ');
    const powers = `a${' '.repeat(60_000)}b`;
    const r = fast('critter', () => notesToCatalogue([{ path: 'c.md', text: `---\ntype: critter\nbody: 1\nquickness: 1\nstrength: 1\ncharisma: 1\nintelligence: 1\nwillpower: 1\nattacks: "${powers}"\n---\n` }], { makeId: () => 'x' }));
    assert.equal(r.parsed.actors.length, 1);
  });
});

// ---------------------------------------------------------------- SEC-B-4 / SEC-B-11

describe('v0.99.7 audit SEC-B-4/11: names from data are never read through Object.prototype', () => {
  const NAMES = ['Constructor', '__proto__', 'toString', 'hasOwnProperty'];
  test('a note with such properties imports, and they are listed as unknown', () => {
    for (const type of ['weapon', 'spell', 'adeptpower', 'program']) {
      const text = `---\ntype: ${type}\nname: ZZ Thing\n${NAMES.map((n) => `${n}: 5`).join('\n')}\nconstructor: 6\nvalueof: 1\n---\n`;
      const r = notesToCatalogue([{ path: 'a.md', text }], { makeId: () => 'id' });
      assert.equal(r.parsed.templates.length, 1, type);
      for (const n of [...NAMES, 'constructor']) assert.ok(Object.hasOwn(r.unknownFields, n), `${type}: ${n} ${JSON.stringify(Object.keys(r.unknownFields))}`);
      assert.equal(Object.getOwnPropertyDescriptor(r.unknownFields, '__proto__')?.value, 1);
      assert.equal(Object.getPrototypeOf(r.unknownFields), Object.prototype);
    }
  });

  test('a table with such columns imports through the whole file import; the counts add up as own keys', async () => {
    const csv = ['Name,Type,' + NAMES.join(','), 'ZZ Gun,weapon,1,2,3,4', 'ZZ Knife,weapon,1,2,3,4', 'ZZ Odd,constructor,1,1,1,1'].join('\n');
    const routed = await routeFiles([file('t.csv', csv), file('n.md', `---\ntype: gear\nname: ZZ Rope\n__proto__: 1\nConstructor: 2\n---\n`)]);
    const t = routed.tables[0]!;
    const plan = planTable(t);
    assert.ok(plan.unknownKinds.some((u) => u.value === 'constructor' && u.choice === ''));
    const r = tablesToCatalogue([{ table: t, plan }], { makeId: () => 'x' });
    assert.deepEqual(r.parsed.templates.map((x) => x.name), ['ZZ Gun', 'ZZ Knife']);
    for (const n of NAMES) assert.equal(Object.getOwnPropertyDescriptor(r.unknownFields, n)?.value, 2, n);
    const notes = readNotesInOrder(routed, { makeId: () => 'y' });
    assert.equal(Object.getOwnPropertyDescriptor(notes.unknown, '__proto__')?.value, 1);
    assert.equal(notes.unknown['Constructor'], 1);
    assert.equal(({} as Record<string, unknown>)['polluted'], undefined);
  });

  test('a JSON list with such keys imports (the reviver drops only the exact unsafe keys)', async () => {
    const routed = await routeFiles([file('g.json', JSON.stringify([{ name: 'ZZ Gun', type: 'weapon', Constructor: 1, toString: 2, hasOwnProperty: 3 }]))]);
    const t = routed.tables[0]!;
    const r = tablesToCatalogue([{ table: t, plan: planTable(t) }], { makeId: () => 'x' });
    assert.equal(r.parsed.templates.length, 1);
    assert.deepEqual(Object.keys(r.unknownFields).sort(), ['Constructor', 'hasOwnProperty', 'toString']);
  });

  test('lookup tables: entities, kinds, folders, attributes', () => {
    assert.equal(decodeEntities('&constructor; &toString; &amp;'), '&constructor; &toString; &');
    for (const w of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      assert.equal(kindOfCell(w), null, w);
      assert.equal(headerTarget(w, 'Damage'), null, w);
    }
    assert.deepEqual(catalogueFolderPath({ type: 'vehicle', system: { category: 'constructor' } }), ['vehicles', 'otherVehicles']);
    assert.deepEqual(catalogueFolderPath({ type: 'vehicle', system: { category: 'toString', drone: true } }), ['drones', 'otherDrones']);
    assert.deepEqual(catalogueFolderPath({ type: 'spirit', system: { spiritKind: 'constructor' } }), ['spirits', 'otherSpirits']);
    const r = htmlTables('<table><tr><th constructor="1" __proto__="2" colspan="1">Name</th><th>Cost</th></tr><tr><td>ZZ</td><td>5</td></tr></table>', 'p.html');
    assert.deepEqual(r.tables[0]!.headers, ['Name', 'Cost']);
    const counts: Record<string, number> = {};
    addCount(counts, '__proto__', 2); addCount(counts, '__proto__', 3); addCount(counts, 'constructor', 1);
    assert.deepEqual(Object.entries(counts), [['__proto__', 5], ['constructor', 1]]);
    assert.equal(Object.getPrototypeOf(counts), Object.prototype);
  });
});

// ---------------------------------------------------------------- SEC-B-5

describe('v0.99.7 audit SEC-B-5: a note\'s table writes no raw system fields', () => {
  const md = '| Name | Type | system.description | system.parentUuid | system.karmaBonded |\n|---|---|---|---|---|\n| ZZ Knife | weapon | <img src=x onerror=alert(1)> | Actor.abc | true |\n';
  test('a Markdown table in a vault: the system.… columns are left out, with a warning', async () => {
    const routed = await routeFiles([file('vault/gear.md', md)]);
    const t = routed.tables[0]!;
    assert.equal(t.fromMarkdown, true);
    const r = tablesToCatalogue([{ table: t, plan: planTable(t) }], { makeId: () => 'x' });
    const sys = r.parsed.templates[0]!.system as Record<string, unknown>;
    assert.equal(sys['description'], undefined);
    assert.equal(sys['parentUuid'], undefined);
    assert.equal(sys['karmaBonded'], undefined);
    assert.ok(r.warnings.some((w) => /columns named "system\.…" aren't read from a note's table: system\.description/.test(w)), r.warnings.join(' | '));
  });
  test('a spreadsheet\'s system.… columns still write their fields (as the docs say)', async () => {
    const csv = 'Name,Type,system.parentUuid\nZZ Knife,weapon,Actor.abc\n';
    const routed = await routeFiles([file('gear.csv', csv)]);
    const t = routed.tables[0]!;
    const r = tablesToCatalogue([{ table: t, plan: planTable(t) }], { makeId: () => 'x' });
    assert.equal((r.parsed.templates[0]!.system as Record<string, unknown>)['parentUuid'], 'Actor.abc');
  });
});

// ---------------------------------------------------------------- SEC-B-8 / BLD-4 / BLD-5

describe('v0.99.7 audit SEC-B-8, BLD-4, BLD-5: every import cap, across files, zips and workbooks', () => {
  const csv = (n: number, tag = 'A') => ['Name,Cost', ...Array.from({ length: n }, (_, i) => `ZZ ${tag}${i},${i}`)].join('\n');

  test('the defaults are the documented limits', () => {
    assert.deepEqual({ ...IMPORT_LIMITS }, { bytes: IMPORT_MAX_BYTES, text: IMPORT_MAX_TEXT, note: MAX_NOTE, cells: IMPORT_MAX_CELLS, chars: IMPORT_MAX_CHARS, zipEntries: MAX_ZIP_ENTRIES });
    assert.equal(IMPORT_MAX_BYTES, 200 * 1024 * 1024);
    assert.equal(MAX_ZIP_ENTRIES, 40_000);
  });

  test('readZip: a limit of 0 means none left, not the default', async () => {
    const z = makeZip([{ name: 'a.md', data: 'A' }, { name: 'b.md', data: 'B' }]);
    const r0 = await readZip(z, { maxEntries: 0 });
    assert.equal(r0.entries.length, 0);
    assert.match(r0.errors[0]!, /more than 0 entries/);
    const b0 = await readZip(z, { maxTotalBytes: 0 });
    assert.equal(b0.entries.length, 0);
    assert.match(b0.errors[0]!, /reading stopped/);
    assert.equal((await readZip(z, {})).entries.length, 2);
  });

  test('zip entries across zips: a zip after the budget is used up is not opened', async () => {
    const z1 = makeZip([{ name: 'a.csv', data: csv(2, 'A') }, { name: 'b.csv', data: csv(2, 'B') }]);
    const z2 = makeZip([{ name: 'c.csv', data: csv(2, 'C') }]);
    const r = await routeFiles([file('one.zip', z1), file('two.zip', z2)], { limits: { zipEntries: 2 } });
    assert.equal(r.tables.length, 2);
    assert.ok(r.errors.some((e) => /^two\.zip: not opened; .*2 files from zips/.test(e)), r.errors.join(' | '));
    assert.equal(r.tooLarge, true);
    const r3 = await routeFiles([file('one.zip', z1), file('two.zip', z2)], { limits: { zipEntries: 3 } });
    assert.equal(r3.tables.length, 3);
    assert.equal(r3.tooLarge, false);
  });

  test('bytes across a zip and the workbook inside it: the workbook inflates only what is left', async () => {
    const book = xlsx('<row r="1"><c r="A1" t="inlineStr"><is><t>Name</t></is></c><c r="B1" t="inlineStr"><is><t>Cost</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>ZZ Rope</t></is></c><c r="B2"><v>5</v></c></row>', `<si><t>${'z'.repeat(5000)}</t></si>`);
    const outer = makeZip([{ name: 'book.xlsx', data: book, method: 0 }]);
    const ok = await routeFiles([file('pack.zip', outer)]);
    assert.equal(ok.tables.length, 1);
    const short = await routeFiles([file('pack.zip', outer)], { limits: { bytes: book.length + 500 } });
    assert.equal(short.tables.length, 0);
    assert.ok(short.errors.some((e) => /pack\.zip\/book\.xlsx: .*reading stopped/.test(e)), short.errors.join(' | '));
    assert.equal(short.tooLarge, true);
    // The workbook's budget is the import's: what it unpacks is taken from it.
    const budget: ImportBudget = { bytes: 1_000_000, entries: 100, cells: 1e9, chars: 1e9 };
    await readXlsx(book, 'book.xlsx', budget);
    assert.ok(budget.bytes < 1_000_000 - 5000 && budget.entries < 100, JSON.stringify(budget));
    const none: ImportBudget = { bytes: 0, entries: 100, cells: 1e9, chars: 1e9 };
    const r0 = await readXlsx(book, 'book.xlsx', none);
    assert.match(r0.errors[0]!, /not read; the files before it used up/);
    assert.equal(none.tooLarge, true);
  });

  test('bytes across files: a file past the budget and the ones after it are not read', async () => {
    const a = csv(3, 'A');
    const r = await routeFiles([file('a.csv', a), file('b.csv', csv(3, 'B'))], { limits: { bytes: a.length + 10 } });
    assert.equal(r.tables.length, 1);
    assert.ok(r.errors.includes(`Only the first ${(a.length + 10).toLocaleString('en')} bytes of files were read.`), r.errors.join(' | '));
    assert.equal(r.tooLarge, true);
  });

  test('text: only the first part of a long text file is read', async () => {
    const r = await routeFiles([file('a.csv', csv(20))], { limits: { text: 60 } });
    assert.ok(r.errors.some((e) => /^a\.csv: only the first 60 bytes were read\./.test(e)));
    assert.ok(r.tables[0]!.rows.length < 20);
  });

  test('a note: only the first part of a long note is read', async () => {
    const r = await routeFiles([file('n.md', `---\ntype: gear\nname: ZZ Rope\n---\n${'long text '.repeat(50)}`)], { limits: { note: 100 } });
    assert.ok(r.errors.some((e) => /^n\.md: only the first 100 bytes of the note were read\./.test(e)));
    assert.ok(r.notes[0]!.text.length <= 100);
  });

  test('cells across tables: the table past the budget and the ones after it are not read', async () => {
    const r = await routeFiles([file('a.csv', csv(4, 'A')), file('b.csv', csv(4, 'B')), file('c.csv', csv(1, 'C'))], { limits: { cells: 10 } });
    assert.equal(r.tables.length, 1);
    assert.equal(r.errors.filter((e) => /^More than 10 cells in all; b\.csv and the tables after it were not read\./.test(e)).length, 1);
    assert.equal(r.tooLarge, true);
  });

  test('characters across tables: the rows that fit are read, then nothing more', async () => {
    const a = (await routeFiles([file('a.csv', csv(5, 'A'))])).tables[0]!;
    const limit = tableChars(a) + 120;
    const r = await routeFiles([file('a.csv', csv(5, 'A')), file('b.csv', csv(50, 'B')), file('c.csv', csv(2, 'C'))], { limits: { chars: limit } });
    assert.deepEqual(r.tables.map((t) => t.source), ['a.csv', 'b.csv']);
    assert.ok(r.tables[1]!.rows.length >= 1 && r.tables[1]!.rows.length < 50);
    assert.ok(r.tables.reduce((n, t) => n + tableChars(t), 0) <= limit);
    assert.equal(r.errors.filter((e) => /^More than [\d,]+ characters of text in all; only the first \d+ rows of b\.csv were read, and the tables after it were not read\./.test(e)).length, 1);
  });

  test('notes: only the first notes are read', async () => {
    const routed = await routeFiles([1, 2, 3].map((i) => file(`n${i}.md`, `---\ntype: gear\nname: ZZ ${i}\n---\n`)));
    const r = readNotesInOrder(routed, { makeId: () => 'x' }, 2);
    assert.equal(r.parts.length, 2);
    assert.ok(r.warnings.includes('Only the first 2 notes are read.'));
  });

  test('a workbook is read by what it is, whatever its name says (an .ods saved as .xlsx)', async () => {
    const book = ods('<table:table table:name="Gear"><table:table-row><table:table-cell><text:p>Name</text:p></table:table-cell><table:table-cell><text:p>Cost</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell><text:p>ZZ Rope</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="5"/></table:table-row></table:table>');
    const r = await routeFiles([file('misnamed.xlsx', book)]);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.tables[0]!.rows[0]!.cells, ['ZZ Rope', '5']);
  });
});

// ---------------------------------------------------------------- SEC-B-9

describe('v0.99.7 audit SEC-B-9: catalogue kits are counted, sized and type-checked', () => {
  const cat = (kits: unknown[]) => JSON.stringify({ format: CATALOGUE_FORMAT, version: 2, templates: [], kits });
  const line = { type: 'gear', name: 'ZZ Rope', system: {}, amount: 1 };
  test('a file of too many kits keeps the first ones', () => {
    const r = parseCatalogueJson(cat(Array.from({ length: MAX_CATALOGUE_ENTRIES.kits + 20 }, (_, i) => ({ name: `ZZ Kit ${i}`, lines: [line] }))));
    assert.equal(r.kits.length, MAX_CATALOGUE_ENTRIES.kits);
    assert.ok(r.errors.includes(`Only the first ${MAX_CATALOGUE_ENTRIES.kits} kits are read.`));
  });
  test('a line of a type no item has is left out; a kit too large is left out', () => {
    const r = parseCatalogueJson(cat([
      { name: 'ZZ Mixed', lines: [line, { type: 'widget', name: 'X' }, 'nope', { ...line, type: 'constructor' }] },
      { name: 'ZZ Huge', lines: [{ ...line, system: { description: 'x'.repeat(200_000) } }] },
    ]));
    assert.equal(r.kits.length, 1);
    assert.deepEqual((r.kits[0] as { lines: unknown[] }).lines, [line]);
    assert.ok(r.errors.some((e) => /Kit 1 \("ZZ Mixed"\): 3 lines are not an item/.test(e)));
    assert.ok(r.errors.some((e) => /Kit 2 \("ZZ Huge"\): too large/.test(e)));
  });
  test('normalizeKit checks the types of name, id and notes', () => {
    assert.equal(normalizeKit({ name: { x: 1 }, lines: [] }, () => 'id'), null);
    const k = normalizeKit({ id: { bad: 1 }, name: 'ZZ Kit', notes: ['x'], lines: [line] }, () => 'fresh')!;
    assert.equal(k.id, 'fresh');
    assert.equal(k.notes, '');
  });
  test('mergeKits: thousands of kits merge quickly (no search of the list per kit), and the list stops at its cap', () => {
    const mk = (i: number, id = `k${i}`): StarterKit => ({ id, name: `ZZ Kit ${i}`, notes: '', lines: [] });
    const existing = Array.from({ length: 300 }, (_, i) => mk(i));
    const incoming = Array.from({ length: 5000 }, (_, i) => mk(i, i % 2 ? `k${i}` : ''));
    let n = 0;
    const r = fast('mergeKits', () => mergeKits(existing, incoming, 'replace', () => `new${n++}`));
    assert.equal(r.replaced, 300);
    assert.equal(r.list.length, KITS_MAX);
    assert.equal(r.added, KITS_MAX - 300);
    assert.equal(r.skipped, 5000 - 300 - (KITS_MAX - 300));
    assert.equal(new Set(r.list.map((k) => k.id)).size, r.list.length);
  });
});
