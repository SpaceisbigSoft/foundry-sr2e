import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { routeFiles, delimitedTable, combineCatalogues, type InputFile } from '../importfile.ts';
import { readXlsx, readOds } from '../sheetread.ts';
import {
  planTable, tablesToCatalogue, tableNotes, mappingKey, rememberPlan, pruneMappings, setColumnRole, htmlToText, foreignHeader, isWeaponClass, kindOfCell, defaultKindFor, fieldChoices, headerTarget, dateAsFraction, AUTO, SKIP,
} from '../importmap.ts';
import { catalogueToJson } from '../catalogcsv.ts';
import type { ImportTable } from '../importtable.ts';

const enc = new TextEncoder();
const file = (path: string, text: string): InputFile => ({ path, bytes: enc.encode(text) });
let n = 0;
const makeId = () => `id${n++}`;
const csvTable = (text: string, source = 'data.csv'): ImportTable => delimitedTable(source, text, false, [])!;

// A tiny ZIP writer (stored and deflated entries), as the zip reader's tests have.
const CRC = (() => { const t: number[] = []; for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files: Array<{ name: string; data: string }>): Uint8Array {
  const parts: Uint8Array[] = []; const central: Uint8Array[] = []; let off = 0;
  for (const f of files) {
    const raw = enc.encode(f.data); const comp = new Uint8Array(deflateRawSync(raw)); const name = enc.encode(f.name);
    const l = new DataView(new ArrayBuffer(30));
    l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint16(8, 8, true); l.setUint32(14, crc32(raw), true);
    l.setUint32(18, comp.length, true); l.setUint32(22, raw.length, true); l.setUint16(26, name.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(10, 8, true); c.setUint32(16, crc32(raw), true);
    c.setUint32(20, comp.length, true); c.setUint32(24, raw.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    parts.push(new Uint8Array(l.buffer), name, comp); central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + comp.length;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)];
  const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0)); let p = 0; for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}

describe('v0.99.7 Import a file: kinds and fields', () => {
  test('kind words, plurals and the table name', () => {
    assert.equal(kindOfCell('Weapons'), 'weapon');
    assert.equal(kindOfCell('Bioware'), 'cyberware');
    assert.equal(kindOfCell('Drones'), 'vehicle');
    assert.equal(kindOfCell('Critter'), 'critter');
    assert.equal(kindOfCell('Gizmo'), null);
    assert.equal(kindOfCell('Hold-out'), 'weapon');
    assert.equal(kindOfCell('Waffe'), 'weapon');
    assert.equal(defaultKindFor({ source: 'my stuff/cyberware.csv', sheet: '' }), 'cyberware');
    assert.equal(defaultKindFor({ source: 'book.xlsx', sheet: 'Spells' }), 'spell');
    assert.equal(defaultKindFor({ source: 'book.xlsx', sheet: 'Sheet1' }), null);
  });
  test('field choices and what a header fills by itself', () => {
    const w = fieldChoices('weapon').map((c) => c.value);
    assert.ok(w.includes('name') && w.includes('cost') && w.includes('damage'));
    assert.ok(fieldChoices('vehicle').some((c) => c.value === 'handling'));
    assert.equal(headerTarget('weapon', 'Conc.'), 'concealability');
    assert.equal(headerTarget('weapon', 'Dmg Code'), null);
    assert.match(headerTarget('weapon', 'Damage')!, /damageLevel/);
    assert.equal(headerTarget('spell', 'Type'), 'spell type');
    assert.equal(headerTarget('critter', 'Body'), 'body');
  });
});

describe('v0.99.7 Import a file: planning and mapping a table', () => {
  const t = csvTable('Name,Type,Dmg Code,Conc.,Cost\nZZ Pistol,Gizmo,4L,8,"1,200"\nZZ Rifle,Weapon,8M,3,900\nZZ Van,Vehicle,,,30000\nZZ Odd,Gizmo,6L,6,100');
  test('finds the name and kind columns and the unknown kinds', () => {
    const p = planTable(t);
    assert.equal(p.nameColumn, 0);
    assert.equal(p.kindColumn, 1);
    assert.deepEqual(p.unknownKinds.map((u) => [u.value, u.rows]), [['Gizmo', 2]]);
    assert.equal(p.columns[2]!.auto, null);
    assert.equal(p.columns[3]!.auto, 'concealability');
  });
  test('unmapped: unknown kinds left out, unknown columns reported', () => {
    const r = tablesToCatalogue([{ table: t, plan: planTable(t) }], { makeId });
    assert.deepEqual(r.parsed.templates.map((x) => x.name), ['ZZ Rifle']);
    assert.equal(r.parsed.actors.length, 1);
    assert.equal(r.skipped.filter((s) => /Gizmo/.test(s.reason)).length, 2);
    assert.ok(r.skipped[0]!.path.startsWith('data.csv row 2'));
    assert.ok('Dmg Code' in r.unknownFields);
  });
  test('mapped: a column pointed at a field, a kind value at a kind, a column skipped', () => {
    const p = planTable(t);
    p.columns[2]!.choice = 'damage';
    p.columns[4]!.choice = SKIP;
    p.unknownKinds[0]!.choice = 'weapon';
    const r = tablesToCatalogue([{ table: t, plan: p }], { makeId });
    const pistol = r.parsed.templates.find((x) => x.name === 'ZZ Pistol')!;
    assert.equal(pistol.type, 'weapon');
    assert.equal((pistol.system as any).damagePower, 4);
    assert.equal((pistol.system as any).damageLevel, 'L');
    assert.equal((pistol.system as any).cost, undefined);
    assert.equal(r.parsed.templates.length, 3);
  });
  test('a kind value chosen to leave out', () => {
    const p = planTable(t);
    p.unknownKinds[0]!.choice = SKIP;
    const r = tablesToCatalogue([{ table: t, plan: p }], { makeId });
    assert.equal(r.skipped.filter((s) => /left out/.test(s.reason)).length, 2);
  });
  test('the choices are remembered by header set and come back', () => {
    const p = planTable(t);
    p.columns[2]!.choice = 'damage';
    p.unknownKinds[0]!.choice = 'weapon';
    const mem = rememberPlan(t, p, null, 5);
    const again = csvTable('cost,conc,dmg code,TYPE,name\n1,7,3L,Gizmo,ZZ Two', 'other.csv');
    assert.equal(mappingKey(again.headers), mappingKey(t.headers));
    const p2 = planTable(again, { remembered: mem });
    assert.equal(p2.columns.find((c) => c.header === 'dmg code')!.choice, 'damage');
    assert.equal(p2.unknownKinds[0]!.choice, 'weapon');
    assert.equal(rememberPlan(t, planTable(t)).columns.dmgcode, undefined);
  });
  test('pruning keeps the newest and only well-formed keys', () => {
    const all: any = { 'h00000001-3': { columns: {}, kinds: {}, used: 1 }, 'h00000002-3': { columns: {}, kinds: {}, used: 3 }, bad: { used: 9 } };
    assert.deepEqual(Object.keys(pruneMappings(all, 1)), ['h00000002-3']);
  });
  test('a default kind, a spell table whose Type is the spell type', () => {
    const s = csvTable('Name,Type,Drain\nZZ Bolt,M,(F/2)M\nZZ Ball,P,(F/2)+1S', 'spells.csv');
    const p = planTable(s);
    assert.equal(p.defaultKind, 'spell');
    assert.equal(p.kindColumn, -1);
    const r = tablesToCatalogue([{ table: s, plan: p }], { makeId });
    assert.equal(r.parsed.templates.length, 2);
    assert.equal((r.parsed.templates[0]!.system as any).spellType, 'mana');
  });
  test('no name column: nothing, until one is chosen', () => {
    const s = csvTable('Item Label,Cost\nZZ A,10', 'gear.csv');
    const p = planTable(s);
    assert.equal(p.nameColumn, -1);
    assert.equal(tablesToCatalogue([{ table: s, plan: p }], { makeId }).parsed.templates.length, 0);
    p.nameColumn = 0;
    assert.equal(tablesToCatalogue([{ table: s, plan: p }], { makeId }).parsed.templates[0]!.name, 'ZZ A');
  });
  test('values with quotes, colons and line breaks survive the trip through properties', () => {
    const s = csvTable('Name,Description,Cost\n"ZZ ""Q"": x","line one\nline: two #3",5', 'gear.csv');
    const notes = tableNotes(s, planTable(s));
    assert.equal(notes.notes.length, 1);
    const r = tablesToCatalogue([{ table: s, plan: planTable(s) }], { makeId });
    assert.equal(r.parsed.templates[0]!.name, 'ZZ "Q": x');
    assert.match(String((r.parsed.templates[0]!.system as any).description), /line: two #3/);
  });
  test('system.* columns are read from a table (as the paste and the CSV export do)', () => {
    const s = csvTable('Name,system.weight\nZZ A,2.5', 'gear.csv');
    const r = tablesToCatalogue([{ table: s, plan: planTable(s) }], { makeId });
    assert.equal((r.parsed.templates[0]!.system as any).weight, 2.5);
  });
  test('a Handling a spreadsheet turned into a date is read back as month/day', () => {
    const s = csvTable('Name,Handling,Speed\nZZ Van,2026-04-08,120', 'vehicles.csv');
    const r = tablesToCatalogue([{ table: s, plan: planTable(s) }], { makeId });
    assert.equal((r.parsed.actors[0]!.system as any).handling, 4);
    assert.equal((r.parsed.actors[0]!.system as any).handlingOffroad, 8);
    assert.match(r.warnings[0]!, /read back as 4\/8/);
    assert.equal(dateAsFraction('2026-12-01'), '12/1');
    assert.equal(dateAsFraction('4/8'), null);
  });
  test('critter rows become NPCs', () => {
    const s = csvTable('Name,Body,Quickness,Strength,Charisma,Intelligence,Willpower\nZZ Beast,6,4,7,1,2,3', 'critters.csv');
    const r = tablesToCatalogue([{ table: s, plan: planTable(s) }], { makeId });
    assert.equal(r.parsed.actors[0]!.critter, true);
    assert.match(r.parsed.actors[0]!.statBlock, /6 4 7 1 2 3/);
  });
});

describe('v0.99.7 Import a file: routing files', () => {
  test('CSV, TSV, JSON list, catalogue, Markdown table and Markdown notes', async () => {
    const cat = catalogueToJson({ templates: [{ id: 'x', type: 'gear', name: 'ZZ Cat', system: {} }], kits: [], exportedAt: '2026', systemVersion: '0.99.7' });
    const r = await routeFiles([
      file('a.csv', 'Name,Cost\nZZ A,1'),
      file('b.tsv', 'Name\tCost\nZZ B,1\t2'),
      file('c.json', JSON.stringify([{ name: 'ZZ C', cost: 3 }])),
      file('d.json', cat),
      file('e.md', '# ZZ E\n\n| Name | Cost |\n|---|---|\n| ZZ E1 | 4 |\n'),
      file('f.md', '---\ntype: gear\n---\n# ZZ F\n'),
      file('g.pdf', 'x'),
    ]);
    assert.deepEqual(r.tables.map((t) => t.source), ['a.csv', 'b.tsv', 'c.json', 'e.md']);
    assert.deepEqual(r.tables[1]!.rows[0]!.cells, ['ZZ B,1', '2']);
    assert.equal(r.catalogues.length, 1);
    assert.deepEqual(r.notes.map((x) => x.path), ['f.md']);
    assert.deepEqual(r.ignored, ['g.pdf']);
  });
  test('a zip of files, folders kept in the names; a zip in a zip is skipped; dot-folders ignored', async () => {
    const z = zip([{ name: 'gear/a.csv', data: 'Name\nZZ A' }, { name: 'notes/b.md', data: '---\ntype: gear\n---\n' }, { name: 'inner.zip', data: 'PK' }, { name: '.obsidian/x.json', data: '[]' }]);
    const r = await routeFiles([{ path: 'all.zip', bytes: z }]);
    assert.deepEqual(r.tables.map((t) => t.source), ['all.zip/gear/a.csv']);
    assert.deepEqual(r.notes.map((x) => x.path), ['all.zip/notes/b.md']);
    assert.deepEqual(r.ignored, ['all.zip/inner.zip']);
  });
  test('an old .xls is refused with a hint, even renamed', async () => {
    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
    const r = await routeFiles([{ path: 'old.xls', bytes: ole }, { path: 'renamed.xlsx', bytes: ole }]);
    assert.equal(r.errors.length, 2);
    assert.ok(r.errors.every((e) => /\.xlsx or \.csv/.test(e)));
  });
  test('bad files are errors, not throws', async () => {
    const r = await routeFiles([file('bad.json', '{nope'), file('bad.xlsx', 'not a zip'), file('empty.csv', '')]);
    assert.equal(r.tables.length, 0);
    assert.ok(r.errors.length >= 3);
  });
  test('CSV row numbers are the file\'s own (blank rows counted)', async () => {
    const r = await routeFiles([file('a.csv', 'Name,Cost\n\nZZ A,1\n')]);
    assert.equal(r.tables[0]!.rows[0]!.row, 3);
  });
});

describe('v0.99.7 Import a file: one catalogue from several', () => {
  test('a name twice: the later wins and keeps the earlier id', () => {
    const c = combineCatalogues([
      { templates: [{ id: 'a', type: 'gear', name: 'ZZ X', system: { cost: 1 } }], kits: [], actors: [], errors: ['e1'] },
      { templates: [{ id: 'b', type: 'gear', name: 'zz x ', system: { cost: 2 } }, { id: 'c', type: 'weapon', name: 'ZZ X', system: {} }], kits: [{ k: 1 }], actors: [], errors: [] },
    ]);
    assert.equal(c.templates.length, 2);
    assert.equal(c.templates[0]!.id, 'a');
    assert.equal((c.templates[0]!.system as any).cost, 2);
    assert.equal(c.kits.length, 1);
    assert.deepEqual(c.errors, ['e1']);
  });
  test('AUTO is the default choice', () => {
    const t = csvTable('Name,Cost\nZZ,1');
    assert.ok(planTable(t).columns.every((c) => c.choice === AUTO));
  });
});

describe('v0.99.7 Import a file: the blank spreadsheets in docs/import-templates', () => {
  test('every column of every kind\'s blank sheet is read by itself (regenerate with scripts/import-templates.mts)', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const dir = 'docs/import-templates';
    const csvs = readdirSync(dir).filter((f) => f.endsWith('.csv') && f !== 'mixed.csv');
    assert.ok(csvs.length >= 13);
    for (const f of csvs) {
      const kind = f.replace(/\.csv$/, '');
      const headers = readFileSync(`${dir}/${f}`, 'utf8').trim().split(',');
      const missing = headers.filter((h) => !headerTarget(kind, h));
      assert.deepEqual(missing, [], `${f}: ${missing.join(', ')}`);
    }
    // The mixed sheet's columns mean something once a row names its kind.
    const mixed = csvTable(`${readFileSync(`${dir}/mixed.csv`, 'utf8').trim()}\nZZ Thing,Gear,1,2,1,,1,x`, 'mixed.csv');
    const p = planTable(mixed);
    assert.equal(p.kindColumn, 1);
    assert.deepEqual(p.columns.filter((c) => !c.auto).map((c) => c.header), []);
  });
  test('the blank workbooks read back with one table per kind, named by their tabs', async () => {
    const { readFileSync } = await import('node:fs');
    for (const f of ['sr2e-blank.xlsx', 'sr2e-blank.ods']) {
      const bytes = new Uint8Array(readFileSync(`docs/import-templates/${f}`));
      const r = f.endsWith('.xlsx') ? await readXlsx(bytes, f) : await readOds(bytes, f);
      assert.deepEqual(r.errors, [], f);
      // Header-only sheets are left out of an import (counted, not shown).
      assert.equal((await routeFiles([{ path: f, bytes }])).emptyTables, 14);
      assert.equal(r.tables.length, 14, f);
      assert.equal(planTable(r.tables[1]!).defaultKind, 'weapon');
      assert.equal(planTable(r.tables[12]!).defaultKind, 'vehicle');
    }
  });
});

describe('v0.99.7 Import a file: the review fixes', () => {
  test('H1: two tabs with the same headers keep their own kinds after remembering', () => {
    const w = { ...csvTable('Name,Cost\nZZ Gun,10', 'book.xlsx'), sheet: 'Weapons' };
    const a = { ...csvTable('Name,Cost\nZZ Vest,20', 'book.xlsx'), sheet: 'Armor' };
    let mem = rememberPlan(w, planTable(w), null);
    mem = rememberPlan(a, planTable(a), mem);
    assert.equal(planTable(w, { remembered: mem }).defaultKind, 'weapon');
    assert.equal(planTable(a, { remembered: mem }).defaultKind, 'armor');
    // A default kind chosen by hand for a tab is remembered for that tab only.
    const g = { ...csvTable('Name,Cost\nZZ Thing,5', 'book.xlsx'), sheet: 'Sheet3' };
    const pg = planTable(g); pg.defaultKind = 'gear';
    mem = rememberPlan(g, pg, mem);
    assert.equal(planTable(g, { remembered: mem }).defaultKind, 'gear');
    assert.equal(planTable(w, { remembered: mem }).defaultKind, 'weapon');
  });
  test('M1: a column made the name or kind column works now and is remembered', () => {
    const t = csvTable('Gegenstand,Art,Preis\nZZ Messer,Klinge,10\nZZ Weste,Schutz,20', 'de.csv');
    const p = planTable(t);
    assert.equal(p.nameColumn, 0); // "Gegenstand" is a name word by itself
    setColumnRole(t, p, 0, null);
    assert.equal(p.nameColumn, -1);
    setColumnRole(t, p, 0, 'name');
    setColumnRole(t, p, 1, 'kind');
    assert.deepEqual(p.unknownKinds.map((u) => u.value), ['Klinge', 'Schutz']);
    p.unknownKinds[0]!.choice = 'weapon'; p.unknownKinds[1]!.choice = 'armor';
    p.columns[2]!.choice = 'cost';
    const r = tablesToCatalogue([{ table: t, plan: p }], { makeId });
    assert.deepEqual(r.parsed.templates.map((x) => [x.type, x.name, (x.system as any).cost]), [['weapon', 'ZZ Messer', 10], ['armor', 'ZZ Weste', 20]]);
    const p2 = planTable(t, { remembered: rememberPlan(t, p) });
    assert.equal(p2.nameColumn, 0);
    assert.equal(p2.kindColumn, 1);
    assert.equal(tablesToCatalogue([{ table: t, plan: p2 }], { makeId }).parsed.templates.length, 2);
    // Back to an ordinary column.
    setColumnRole(t, p2, 1, null);
    assert.equal(p2.kindColumn, -1);
    assert.deepEqual(p2.unknownKinds, []);
  });
  test('M2: a kind column that is partly kinds falls back to the default kind for the rest', () => {
    const t = { ...csvTable('Name,Type,Damage\nZZ Club,Melee weapon,6M\nZZ Knife,Melee weapon,4L\nZZ Gun,Heavy Pistol,9M\nZZ Boom,Shotgun,10S', 'book.xlsx'), sheet: 'Weapons' };
    const p = planTable(t);
    const r = tablesToCatalogue([{ table: t, plan: p }], { makeId });
    assert.equal(r.parsed.templates.length, 4);
    assert.ok(r.parsed.templates.every((x) => x.type === 'weapon'));
  });
  test('M2: spells with a Type of M/P and no kind in the name: choosing Spell keeps the spell type', () => {
    const t = csvTable('Name,Type,Drain\nZZ Bolt,M,(F/2)M\nZZ Ball,P,(F/2)+1S', 'stuff.csv');
    const p = planTable(t);
    p.defaultKind = 'spell';
    const r = tablesToCatalogue([{ table: t, plan: p }], { makeId });
    assert.deepEqual(r.parsed.templates.map((x) => (x.system as any).spellType), ['mana', 'physical']);
  });
  test('M4: a row with more than 64 KB of text is still read', () => {
    const long = 'x'.repeat(17_000);
    const t = csvTable(`Name,Description,Notes,Text,More\nZZ Long,${long},${long},${long},${long}`, 'gear.csv');
    const r = tablesToCatalogue([{ table: t, plan: planTable(t) }], { makeId });
    assert.equal(r.parsed.templates.length, 1);
  });
  test('a vehicle row with only a name is left out; a name with a line break is one line', () => {
    const t = csvTable('Name,Speed\nZZ Notes about vans,\n"ZZ Van\nMk 2",100', 'vehicles.csv');
    const r = tablesToCatalogue([{ table: t, plan: planTable(t) }], { makeId });
    assert.deepEqual(r.parsed.actors.map((a) => a.name), ['ZZ Van Mk 2']);
    assert.ok(r.skipped.some((x) => x.reason === 'only a name'));
  });
  test('the kinds chosen in the first step apply to tables too', () => {
    const t = csvTable('Name,Type,Cost\nZZ A,Gear,1\nZZ B,Weapon,2', 'mixed.csv');
    const r = tablesToCatalogue([{ table: t, plan: planTable(t) }], { makeId, only: ['gear'] });
    assert.deepEqual(r.parsed.templates.map((x) => x.name), ['ZZ A']);
  });
});

describe('v0.99.7 Import a file: what the corpus taught', () => {
  test('title rows above the header; a one-column header over wider rows is kept', async () => {
    const { headerRowIndex } = await import('../importtable.ts');
    assert.equal(headerRowIndex([['Gear list, May'], [], ['Item', 'Cost'], ['A', '1']], 0), 2);
    assert.equal(headerRowIndex([['Cyberware (10% off)'], ['Name', 'Essence'], ['A', '1']], 0), 1);
    // A one-column row over wider rows is a title (a one-column header would lose every other column anyway).
    assert.equal(headerRowIndex([['H'], ['1', '2']], 0), 1);
    assert.equal(headerRowIndex([['Name'], [], ['Firearms'], ['Stealth']], 0), 0);
    assert.equal(headerRowIndex([['Field', 'Value'], ['Name', 'X'], ['Cost', '1']], 0), 0);
  });
  test('Excel\'s date text, HTML descriptions, other systems\' columns, weapon classes', () => {
    assert.equal(dateAsFraction('8-Apr'), '4/8');
    assert.equal(dateAsFraction('Mar-6'), '3/6');
    assert.equal(dateAsFraction('10-Apr-26'), '4/10');
    assert.equal(dateAsFraction('8-Foo'), null);
    assert.equal(htmlToText('<p>A <b>big</b> gun.</p><p>Loud &amp; heavy</p><script>x()</script>'), 'A big gun.\nLoud & heavy');
    assert.equal(foreignHeader('system.damage.value'), 'damage');
    assert.equal(foreignHeader('system.price'), 'price');
    assert.ok(isWeaponClass('Heavy Pistol') && isWeaponClass('SMG') && isWeaponClass('Pistols'));
    assert.ok(!isWeaponClass('Pistol holster') && !isWeaponClass('Laser sight'));
  });
  test('Windows-1252 text and approximate numbers', async () => {
    const { decodeText } = await import('../zipread.ts');
    const { parseNumberCell } = await import('../catalogcsv.ts');
    assert.equal(decodeText(new Uint8Array([0x46, 0x6c, 0xe9, 0x63, 0x68, 0x65, 0x20, 0xa5])), 'Fléche ¥');
    assert.equal(decodeText(new TextEncoder().encode('Fléche ¥')), 'Fléche ¥');
    assert.equal(parseNumberCell('~900'), 900);
    assert.equal(parseNumberCell('ca. 30'), 30);
    assert.equal(parseNumberCell('approx 2'), 2);
  });
  test('a later file wins a duplicate, whatever its format', async () => {
    const cat = catalogueToJson({ templates: [{ id: 'x', type: 'gear', name: 'ZZ Same', system: { cost: 1 } }], kits: [], exportedAt: '2026', systemVersion: '0.99.7' });
    const r = await routeFiles([file('a.json', cat), file('b.csv', 'Name,Type,Cost\nZZ Same,Gear,2')]);
    const { combineInOrder } = await import('../importfile.ts');
    const t = tablesToCatalogue([{ table: r.tables[0]!, plan: planTable(r.tables[0]!) }], { makeId });
    const all = combineInOrder([{ seq: r.catalogues[0]!.seq, parsed: r.catalogues[0]!.parsed }, { seq: r.tables[0]!.seq ?? 0, parsed: t.parsed }]);
    assert.equal((all.templates[0]!.system as any).cost, 2);
  });
});

describe('v0.99.7 Import a file: the second review', () => {
  test('H1: a title over a header with no name word', async () => {
    const r = await routeFiles([file('grimoire.csv', "Pell's spells\nSpell,Drain,Type\nZZ Fireball,+1,M\nZZ Heal,0,M")]);
    assert.equal(r.tables.length, 1);
    const t = r.tables[0]!;
    const c = tablesToCatalogue([{ table: t, plan: planTable(t) }], { makeId });
    assert.deepEqual(c.parsed.templates.map((x) => [x.type, x.name]), [['spell', 'ZZ Fireball'], ['spell', 'ZZ Heal']]);
  });
  test('H2: an Art column of pictures doesn\'t take the kind column from Type', () => {
    const t = csvTable('Name,Art,Type,Cost\nZZ Gun,img/a.png,Weapon,1\nZZ Kit,img/b.png,Gear,2', 'pells-stuff.csv');
    const p = planTable(t);
    assert.equal(p.kindColumn, 2);
    assert.equal(tablesToCatalogue([{ table: t, plan: p }], { makeId }).parsed.templates.length, 2);
  });
  test('M1–M3: text decoding: one bad byte, a cut file, a last byte, UTF-16', async () => {
    const { decodeText } = await import('../zipread.ts');
    const enc8 = new TextEncoder();
    const mixed = new Uint8Array([...enc8.encode('Müller Gun,1500¥\nOther,'), 0xe9, ...enc8.encode('\n')]);
    assert.match(decodeText(mixed), /^Müller Gun,1500¥/);
    assert.equal(decodeText(new Uint8Array([...enc8.encode('Name\nCaf'), 0xe9])), 'Name\nCafé');
    const cut = enc8.encode('Name\nCafé').subarray(0, 9); // the é cut in half
    assert.equal(decodeText(cut, { truncated: true }).replace(/\uFFFD$/, ''), 'Name\nCaf');
    const u16 = new Uint8Array([0xff, 0xfe, ...Array.from('Name\tCost').flatMap((ch) => [ch.charCodeAt(0), 0])]);
    assert.equal(decodeText(u16), 'Name\tCost');
  });
  test('M4: things that mention a weapon class aren\'t weapons; "Sort" isn\'t a header kind', () => {
    for (const x of ['Sentry drone', 'Laser microphone', 'Shotgun shells', 'Whip antenna', 'Survival knife', 'Sort']) assert.equal(isWeaponClass(x), false, x);
    for (const x of ['Knives', 'Heavy Pistol', 'Assault Rifles', 'SMG', 'Hold-out']) assert.equal(isWeaponClass(x), true, x);
    const t = csvTable('Sort,Weapon,Damage\n1,ZZ Gun,9M\n2,ZZ Rifle,8M', 'list.csv');
    const p = planTable(t);
    assert.equal(p.nameColumn, 1);
    assert.equal(p.defaultKind, 'weapon');
  });
  test('L2: a thing in two files is named in the duplicates', async () => {
    const { combineInOrder } = await import('../importfile.ts');
    const g = (cost: number) => ({ templates: [{ id: 'x', type: 'gear', name: 'ZZ Rover', system: { cost } }], kits: [], actors: [], errors: [] });
    const c = combineInOrder([{ seq: 2, parsed: g(2) }, { seq: 1, parsed: g(1) }]);
    assert.equal((c.templates[0]!.system as any).cost, 2);
    assert.deepEqual(c.duplicates, ['zz rover (gear)']);
  });
  test('L3: only a readme by name is skipped', async () => {
    const r = await routeFiles([file('readme.txt', 'hello there'), file('notes-gear.txt', 'Name\tCost\nZZ A\t1')]);
    assert.deepEqual(r.ignored, ['readme.txt']);
    assert.equal(r.tables.length, 1);
  });
});

describe('v0.99.7 Import a file: a real master workbook\'s patterns', () => {
  test('names under Subcategory beside a Category of section headings; the header repeated mid-sheet', () => {
    const t = { ...csvTable('Category,Subcategory,Damage,Cost\nMELEE WEAPONS,ZZ Club,(STR+1)M,50\nMELEE WEAPONS,ZZ Blade,(STR+2)L,90\nCategory,Subcategory,Damage,Cost\nSPECIAL WEAPONS,ZZ Net Gun,6S,300', 'book.xlsx'), sheet: 'Weapons' };
    assert.equal(t.rows.length, 3);
    const p = planTable(t);
    assert.equal(t.headers[p.nameColumn], 'Subcategory');
    const r = tablesToCatalogue([{ table: t, plan: p }], { makeId });
    assert.deepEqual(r.parsed.templates.map((x) => x.name), ['ZZ Club', 'ZZ Blade', 'ZZ Net Gun']);
    assert.ok(r.parsed.templates.every((x) => x.type === 'weapon'));
  });
  test('Vehicle Name, a D tick under Drone?, any whole-date cell, Biowear-Genetech, Base Price', () => {
    const v = { ...csvTable('Drone?,Template,Vehicle Name,Handling,Speed\nD,Rotor,ZZ Gnat,2025-04-08,60\n,Bike,ZZ Zip,3/4,150', 'book.xlsx'), sheet: 'Vehicle R2' };
    const pv = planTable(v);
    assert.equal(v.headers[pv.nameColumn], 'Vehicle Name');
    const rv = tablesToCatalogue([{ table: v, plan: pv }], { makeId });
    const gnat: any = rv.parsed.actors.find((a) => a.name === 'ZZ Gnat');
    assert.equal(gnat.system.drone, true);
    assert.equal(gnat.system.handling, 4);
    assert.ok(!(rv.parsed.actors.find((a) => a.name === 'ZZ Zip') as any).system.drone);
    const w = { ...csvTable('Name,Concealability\nZZ Cane,2025-02-09', 'book.xlsx'), sheet: 'Weapons' };
    const rw = tablesToCatalogue([{ table: w, plan: planTable(w) }], { makeId });
    assert.equal((rw.parsed.templates[0]!.system as any).concealability, 2);
    const b = { ...csvTable('Category,Subcategory,Body Index,Base Price\nBIOWARE,ZZ Pump,1.25,60000¥', 'book.xlsx'), sheet: 'Biowear-Genetech' };
    const rb = tablesToCatalogue([{ table: b, plan: planTable(b) }], { makeId });
    assert.deepEqual([(rb.parsed.templates[0]!.system as any).bioware, (rb.parsed.templates[0]!.system as any).cost], [true, 60000]);
    assert.equal(defaultKindFor({ source: 'x.xlsx', sheet: 'Cybertech' }), 'cyberware');
  });
});

describe('v0.99.7 Import a file: the live-test plan\'s findings', () => {
  test('switching the kind column off and on keeps the kind-value choices', () => {
    const t = csvTable('Name,Type,Cost\nZZ A,Gizmo,1\nZZ B,Gear,2', 'stuff.csv');
    const p = planTable(t);
    p.unknownKinds[0]!.choice = 'gear';
    setColumnRole(t, p, 1, null);
    assert.equal(p.unknownKinds.length, 0);
    setColumnRole(t, p, 1, 'kind');
    assert.equal(p.unknownKinds[0]!.choice, 'gear');
  });
});

describe('v0.99.7 Import a file: the third review', () => {
  const run = (src: string, csv: string, sheet = '') => { const t = { ...csvTable(csv, src), sheet }; return tablesToCatalogue([{ table: t, plan: planTable(t) }], { makeId }).parsed; };
  test('H2: a list headed by its kind keeps its rows when names repeat', () => {
    assert.deepEqual(run('ware.csv', 'Cyberware,Rating,Essence,Cost\nZZ Wires,1,2,100\nZZ Wires,2,3,200\nZZ Link,,0.5,50').templates.map((x) => x.name), ['ZZ Wires', 'ZZ Link']);
  });
  test('M1: a tab\'s kind from its last word; add-on lists name no kind', () => {
    const k = (s: string) => defaultKindFor({ source: 'x.xlsx', sheet: s });
    assert.deepEqual(['Vehicle Weapons', 'Spell Focus', 'Pistol Ammo', 'Drone Upgrades', 'Vehicle Mods', 'Melee Accessories', 'Bioware Supplies', 'Vehicle R2', 'Biowear-Genetech'].map(k),
      ['weapon', 'focus', 'gear', null, null, null, null, 'vehicle', 'cyberware']);
  });
  test('M3: a lone Y or N is yes or no, not an initial', () => {
    assert.deepEqual(run('skills.csv', 'Name,Type,Native\nZZ English,Language,Y\nZZ Japanese,Language,N').templates.map((x: any) => x.system.native), [true, false]);
  });
  test('M4: a two-field column gives each field its half', () => {
    assert.deepEqual(run('v.csv', 'Name,Speed/Accel,Body/Armor\nZZ Van,90/7,3/0', 'Vehicles').actors[0]!.system, { speed: 90, accel: 7, body: 3, armor: 0 });
  });
  test('M5: Reach/Ammo by the weapon: a baton\'s reach, a rifle\'s ammo despite a STR note', () => {
    const w = run('w.csv', 'Name,Type,Damage,Reach/Ammo\nZZ Stun Baton,Weapon,6S Stun,1\nZZ Rifle,Weapon,8M (min (STR 4)),30', 'Weapons').templates as any[];
    assert.deepEqual(w.map((x) => [x.system.reach, x.system.ammoMax]), [[1, undefined], [undefined, 30]]);
  });
  test('L1: a date in a text field stays a date', () => {
    const g = run('g.csv', 'Name,Availability,Cost\nZZ Thing,2025-04-08,2025-02-09', 'Gear').templates[0]!.system as any;
    assert.equal(g.availability, '2025-04-08');
    // A number field's date is read back (2/9), its leading number taken, the rest kept as a note.
    assert.equal(g.cost, 2);
    assert.match(String(g.description), /Cost: 2\/9/);
  });
});

describe('v0.99.7 Import a file: the live run', () => {
  test('a later file\'s row with only a price keeps the earlier stats', () => {
    const c = combineCatalogues([
      { templates: [{ id: 'a', type: 'weapon', name: 'ZZ Gun', system: { damagePower: 9, damageLevel: 'M', concealability: 5, cost: 550, range: { short: 5 } } }], kits: [], actors: [], errors: [] },
      { templates: [{ id: 'b', type: 'weapon', name: 'ZZ Gun', system: { cost: 600, range: { long: 40 } } }], kits: [], actors: [], errors: [] },
    ]);
    assert.deepEqual(c.templates[0], { id: 'a', type: 'weapon', name: 'ZZ Gun', system: { damagePower: 9, damageLevel: 'M', concealability: 5, cost: 600, range: { short: 5, long: 40 } } });
  });
});
