// v0.99.7: "Import from Obsidian notes" (rules/obsidian.ts). Every note here is invented.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import {
  notesToCatalogue, noteKindOf, weaponClassSkill, unlink, cellOf, leadingNumber, textToHtml, noteDescription, keyLabel,
  DEFAULT_SKIP_STATUS, OBSIDIAN_KINDS, type NoteFile,
} from '../obsidian.ts';
import { rowsToTemplates, parseCatalogueJson, catalogueToJson, recordsToTemplates } from '../catalogcsv.ts';
import { readZip, decodeText } from '../zipread.ts';
import { parseStatBlock } from '../statblock.ts';

let n = 0;
const makeId = () => `t${++n}`;
const note = (path: string, fm: string, body = ''): NoteFile => ({ path, text: `---\n${fm}\n---\n${body}` });
const read = (files: NoteFile[], o: Partial<Parameters<typeof notesToCatalogue>[1]> = {}) => notesToCatalogue(files, { makeId, ...o });
const tpl = (r: ReturnType<typeof read>, name: string) => r.parsed.templates.find((t) => t.name === name);

const EXAMPLE = join(import.meta.dirname, '../../../../docs/obsidian-example');
function exampleFiles(): NoteFile[] {
  const out: NoteFile[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else out.push({ path: relative(EXAMPLE, p).replace(/\\/g, '/'), text: readFileSync(p, 'utf8') }); } };
  walk(EXAMPLE);
  return out;
}

describe('the documented example folder', () => {
  const r = read(exampleFiles(), { skipStatus: [...DEFAULT_SKIP_STATUS] });
  test('every kind in it is read', () => {
    assert.deepEqual(r.counts, { weapon: 2, cyberware: 2, spell: 2, adeptpower: 1, vehicle: 2, critter: 1 });
    assert.deepEqual(r.warnings, []);
    assert.deepEqual(r.unknownFields, {});
  });
  test('the session note and the draft are left out, with why', () => {
    assert.deepEqual(r.skipped.map((s) => s.path).sort(), ['Notes/Session plan.md', 'Notes/Unfinished.md']);
    assert.match(r.skipped.find((s) => s.path.endsWith('Unfinished.md'))!.reason, /draft/);
  });
  test('a weapon: class to skill, ammo shorthand, damage, ¥ cost, legality code kept as text', () => {
    const w = tpl(r, 'Kestrel Sidearm')!.system as any;
    assert.equal(w.skill, 'Firearms'); assert.equal(w.specialization, 'Pistols');
    assert.equal(w.ammoMax, 12); assert.equal(w.feed, 'clip');
    assert.equal(w.damagePower, 9); assert.equal(w.damageLevel, 'M');
    assert.equal(w.cost, 550); assert.equal(w.streetIndex, 1); assert.equal(w.modes, 'SA');
    assert.equal(w.legality, undefined);
    assert.match(w.description, /Legality: 4-E/);
    assert.match(w.description, /item&#39;s description/, 'note text is escaped');
    assert.doesNotMatch(w.description, /# Kestrel/, 'the title heading is the name, not text');
  });
  test('a melee weapon from its class; Strength damage', () => {
    const b = tpl(r, 'Thornfield Blade')!.system as any;
    assert.equal(b.skill, 'Edged Weapons'); assert.equal(b.melee, true);
    assert.equal(b.strengthPower, true); assert.equal(b.damagePower, 3); assert.equal(b.reach, 1);
  });
  test('bioware: body_cost, the unit after the cost noted', () => {
    const c = tpl(r, 'Steady Heart')!.system as any;
    assert.equal(c.bioware, true); assert.equal(c.bodyIndex, 0.4); assert.equal(c.cost, 20000);
    assert.match(c.description, /Cost: 20,000¥\/level/);
  });
  test('spells: LOS (A), a resisting attribute, a fixed TN, drain', () => {
    const g = tpl(r, 'Glass Spike')!.system as any;
    assert.equal(g.resist, 'body'); assert.equal(g.range, 'los'); assert.equal(g.area, undefined);
    assert.equal(g.drainModifier, 1); assert.equal(g.drainLevel, 'M'); assert.equal(g.spellType, 'physical');
    const h = tpl(r, 'Hush Field')!.system as any;
    assert.equal(h.area, true); assert.equal(h.targetNumber, 4); assert.equal(h.spellType, 'mana'); assert.equal(h.duration, 'sustained');
  });
  test('vehicles and drones as actors', () => {
    const truck = r.parsed.actors.find((a) => a.name === 'Mule Hauler')!;
    assert.equal(truck.type, 'vehicle');
    assert.equal(truck.system.category, 'truck');
    assert.equal(truck.system.handling, 4); assert.equal(truck.system.handlingOffroad, 6);
    assert.equal(truck.system.signature, 2); assert.equal(truck.system.cost, 38000);
    assert.equal(truck.system.pilot, undefined, '"—" is none');
    assert.equal(r.parsed.actors.find((a) => a.name === 'Gnat')!.system.drone, true);
  });
  test('a critter becomes an NPC stat block the character import reads', () => {
    const c = r.parsed.actors.find((a) => a.name === 'Ditch Hound')!;
    assert.equal(c.type, 'npc'); assert.equal(c.critter, true);
    const p: any = parseStatBlock(c.statBlock);
    assert.equal(p.attributes.quickness.base, 5);
    assert.equal(p.attributes.intelligence.base, 3);
    // Live check 29 Nov: the character import reads "Powers" as adept powers, so the powers are the actor's items.
    assert.doesNotMatch(c.statBlock, /Powers|Weaknesses/);
    assert.deepEqual(c.items.map((i) => `${i.type}:${i.name}`), ['power:Enhanced Senses', 'power:Fear', 'power:Allergy']);
    assert.match(String(c.system.biography), /Attacks: 5M/);
  });
  test('the result is a valid catalogue file', () => {
    const json = catalogueToJson({ templates: r.parsed.templates, kits: [], actors: r.parsed.actors, exportedAt: 'x', systemVersion: '0.99.7' });
    const back = parseCatalogueJson(json);
    assert.deepEqual(back.errors, []);
    assert.equal(back.templates.length, r.parsed.templates.length);
    assert.equal(back.actors.length, r.parsed.actors.length);
  });
});

describe('reading notes', () => {
  test('kinds: the note words, the catalogue words, unknown', () => {
    assert.deepEqual(noteKindOf('Adept Power'), { kind: 'item', type: 'adeptpower' });
    assert.deepEqual(noteKindOf('gene-tech'), { kind: 'item', type: 'cyberware', preset: { bioware: true } });
    assert.deepEqual(noteKindOf('Gun'), { kind: 'item', type: 'weapon' });
    assert.deepEqual(noteKindOf('drone'), { kind: 'vehicle', drone: true });
    assert.equal(noteKindOf('totem'), null);
    assert.equal(noteKindOf(''), null);
    assert.ok(OBSIDIAN_KINDS.includes('vehicle') && OBSIDIAN_KINDS.includes('critter') && OBSIDIAN_KINDS.includes('weapon'));
  });
  test('sr2e_type wins over type', () => {
    const r = read([note('a.md', 'type: project\nsr2e_type: gear\ncost: 5')]);
    assert.equal(r.parsed.templates[0]!.type, 'gear');
  });
  test('the name: property, heading, file name', () => {
    const r = read([note('x/One.md', 'type: gear\nname: Alpha'), note('x/Two.md', 'type: gear', '# Beta\ntext'), note('x/Three.md', 'type: gear')]);
    assert.deepEqual(r.parsed.templates.map((t) => t.name).sort(), ['Alpha', 'Beta', 'Three']);
  });
  test('a bad value is left out with a warning; the note keeps its other fields', () => {
    const r = read([note('w.md', 'type: weapon\ndamage: lots\nconcealability: 4')]);
    const w = r.parsed.templates[0]!.system as any;
    assert.equal(w.concealability, 4); assert.equal(w.damagePower, undefined);
    assert.ok(r.warnings.some((x) => x.startsWith('w.md: damage:')), r.warnings.join('|'));
    assert.match(w.description, /Damage: lots/, 'the value is kept as text');
  });
  test('legality: a step word sets the field, any other text is kept as text', () => {
    const r = read([note('a.md', 'type: armor\nlegality: Restricted'), note('b.md', 'type: armor\nlegality: "Partial 4P-K / Full 2P-K"')]);
    assert.equal((r.parsed.templates.find((t) => t.name === 'a')!.system as any).legality, 'restricted');
    const b = r.parsed.templates.find((t) => t.name === 'b')!.system as any;
    assert.equal(b.legality, undefined); assert.match(b.description, /Legality: Partial 4P-K \/ Full 2P-K/);
    assert.deepEqual(r.warnings, []);
  });
  test('a program utility named with "Program" after it', () => {
    const r = read([note('p.md', 'type: matrix software\nutility: "[[Read-Write Program]]"\nrating: 4')]);
    assert.equal((r.parsed.templates[0]!.system as any).kind, 'read/write');
  });
  test('a critter attribute written "—" reads as 1, noted', () => {
    const r = read([note('c.md', 'type: critter\nbody: 3\nquickness: 4\nstrength: 3\ncharisma: "—"\nintelligence: 2\nwillpower: 2')]);
    const c = r.parsed.actors[0]!;
    assert.match(c.statBlock, /^B Q S C I W\n3 4 3 1 2 2$/m);
    assert.match(String(c.system.biography), /Charisma: — \(read as 1\)/);
  });
  test('unknown properties are counted, bookkeeping ones are not', () => {
    const r = read([note('a.md', 'type: gear\nflavour: x\nbooks: [b]\nsources: [s]\ntags: [t]'), note('b.md', 'type: gear\nflavour: y')]);
    assert.deepEqual(r.unknownFields, { flavour: 2 });
  });
  test('only the chosen kinds; status filter ignores case', () => {
    const files = [note('a.md', 'type: gear'), note('b.md', 'type: vehicle\nspeed: 3'), note('c.md', 'type: gear\nstatus: Needs-Review')];
    const r = read(files, { only: ['vehicle'], skipStatus: ['needs-review'] });
    assert.deepEqual(r.counts, { vehicle: 1 });
    assert.deepEqual(r.skipped.map((s) => s.reason).sort(), ['gear not chosen', 'status "Needs-Review"']);
  });
  test('no description when unticked; a description property comes first', () => {
    assert.equal((read([note('a.md', 'type: gear', 'Body text')], { description: false }).parsed.templates[0]!.system as any).description, undefined);
    const d = (read([note('a.md', 'type: gear\ndescription: Short line', 'Body text')]).parsed.templates[0]!.system as any).description;
    assert.equal(d, '<p>Short line</p><p>Body text</p>');
  });
  test('an existing template of the same type and name keeps its id', () => {
    const r = read([note('a.md', 'type: gear\ncost: 7', '# Lantern')], { existing: [{ id: 'keep', type: 'gear', name: 'lantern', system: {} }] });
    assert.equal(r.parsed.templates[0]!.id, 'keep');
  });
  test('a spirit-like critter and one without numbers are left out', () => {
    const r = read([note('s.md', 'type: critter\nbody: F + 1\nquickness: F\nstrength: F\ncharisma: F\nintelligence: F\nwillpower: F'),
      note('t.md', 'type: critter\nbody: 3')]);
    assert.equal(r.parsed.actors.length, 0);
    assert.deepEqual(r.skipped.map((s) => s.reason), ['attributes are written from Force (a spirit)', 'no Quickness number']);
  });
  test('two vehicles of one name: the first is kept', () => {
    const r = read([note('a/V.md', 'type: vehicle\nspeed: 1'), note('b/V.md', 'type: vehicle\nspeed: 2')]);
    assert.equal(r.parsed.actors.length, 1); assert.equal(r.parsed.actors[0]!.system.speed, 1);
  });
  test('non-Markdown files and the .obsidian folder are ignored', () => {
    const r = read([{ path: 'a.txt', text: '---\ntype: gear\n---' }, note('.obsidian/x.md', 'type: gear'), note('ok.md', 'type: gear')]);
    assert.equal(r.notes, 1);
  });
  test('note text is escaped HTML', () => {
    const d = (read([note('a.md', 'type: gear', '<script>alert(1)</script>\n\nline one\nline two')]).parsed.templates[0]!.system as any).description;
    assert.equal(d, '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p><p>line one<br>line two</p>');
  });
});

describe('the helpers', () => {
  test('unlink', () => {
    assert.equal(unlink('See [[Some Note|this]] and [[Other#Part]] ![[pic.png]] [web](http://x)'), 'See this and Other  web');
  });
  test('cellOf', () => {
    assert.equal(cellOf(['[[A]]', 'B']), 'A, B'); assert.equal(cellOf(true), 'yes'); assert.equal(cellOf(null), ''); assert.equal(cellOf(3), '3');
  });
  test('leadingNumber', () => {
    assert.equal(leadingNumber('15,000¥/refill'), 15000); assert.equal(leadingNumber('32 Mp'), 32); assert.equal(leadingNumber('2 x 2'), 2);
    assert.equal(leadingNumber('7/12'), 7); assert.equal(leadingNumber('0.5'), 0.5); assert.ok(Number.isNaN(leadingNumber('(Rating x 3) Mp')));
  });
  test('weaponClassSkill', () => {
    assert.deepEqual(weaponClassSkill('Sniper Rifle'), { skill: 'Firearms', specialization: 'Rifles' });
    assert.deepEqual(weaponClassSkill('Assault Rifle'), { skill: 'Firearms', specialization: 'Assault rifles' });
    assert.deepEqual(weaponClassSkill('LMG'), { skill: 'Gunnery' });
    assert.deepEqual(weaponClassSkill('Grenade Launcher'), { skill: 'Launch Weapons' });
    assert.deepEqual(weaponClassSkill('Pole Arm/Staff'), { skill: 'Polearms/Staffs', melee: true });
    assert.equal(weaponClassSkill('Oddity'), null);
  });
  test('textToHtml, noteDescription, keyLabel', () => {
    assert.equal(textToHtml('a & b\n\nc'), '<p>a &amp; b</p><p>c</p>');
    assert.equal(noteDescription('# T\nx %%hidden%% y'), 'x  y');
    assert.equal(noteDescription('a'.repeat(10), 4), 'aaaa…');
    assert.equal(keyLabel('street_index'), 'Street index');
  });
});

describe('the table reader (rules/catalogcsv.ts)', () => {
  test('pasted rows still drop a row with a bad cell', () => {
    const r = rowsToTemplates('Name,Type,Damage\nX,weapon,lots', { makeId });
    assert.equal(r.templates.length, 0); assert.equal(r.errors.length, 1);
  });
  test('lenient: the row stays, the cell is left out, the label is used', () => {
    const r = recordsToTemplates(['Name', 'Type', 'Damage', 'Concealability'], [{ cells: ['X', 'weapon', 'lots', '3'], row: 1 }], { makeId, lenient: true, rowLabel: () => 'x.md' });
    assert.equal(r.templates.length, 1); assert.equal((r.templates[0]!.system as any).concealability, 3);
    assert.ok(r.warnings[0]!.startsWith('x.md: Damage:'));
  });
});

// A minimal zip writer for the round trip (stored and deflated entries).
function crc32(b: Uint8Array): number {
  let c = ~0;
  for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}
function zip(entries: Array<{ path: string; text: string }>): Uint8Array {
  const parts: Buffer[] = []; const central: Buffer[] = []; let off = 0;
  for (const e of entries) {
    const name = Buffer.from(e.path, 'utf8'); const raw = Buffer.from(e.text, 'utf8'); const data = deflateRawSync(raw); const crc = crc32(raw);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x800, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x800, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, name, data); central.push(ch, name); off += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...parts, cd, end]));
}

test('a zip of the example folder reads the same as the folder', async () => {
  const files = exampleFiles();
  const z = await readZip(zip(files), { accept: (p) => /\.md$/i.test(p) });
  assert.deepEqual(z.errors, []);
  const fromZip = read(z.entries.map((e) => ({ path: e.path, text: decodeText(e.bytes) })), { skipStatus: ['draft'] });
  const fromFolder = read(files, { skipStatus: ['draft'] });
  assert.deepEqual(fromZip.counts, fromFolder.counts);
  assert.deepEqual(fromZip.parsed.actors, fromFolder.parsed.actors);
});

describe('review fixes', () => {
  test('a "system.…" property is not read from a note', () => {
    const r = read([note('a.md', 'type: gear\nsystem.description: "<img src=x onerror=alert(1)>"', '')]);
    assert.equal((r.parsed.templates[0]!.system as any).description, undefined);
    assert.ok(r.warnings.some((w) => /system\./.test(w)));
  });
  test('a list-valued status is checked item by item', () => {
    const r = read([note('a.md', 'type: gear\nstatus: [wip, draft]')], { skipStatus: ['draft'] });
    assert.equal(r.parsed.templates.length, 0);
    assert.equal(r.skipped[0]!.reason, 'status "draft"');
  });
  test('critter powers on several lines stay on one stat-block line', () => {
    const r = read([note('c.md', 'type: critter\nbody: 3\nquickness: 3\nstrength: 3\ncharisma: 1\nintelligence: 2\nwillpower: 2\npowers: |\n  Fear,\n  Skills: Stealth 9')]);
    const a = r.parsed.actors[0]!;
    assert.equal(a.statBlock.split('\n').length, 2);
    assert.ok(a.items.some((i) => i.name === 'Fear'));
  });
  test('a heading inside the text (not the title) is kept; a long name is cut', () => {
    const d = (read([note('a.md', 'type: gear\nname: Lamp', 'Intro\n```\n# a comment\n```')]).parsed.templates[0]!.system as any).description;
    assert.match(d, /# a comment/);
    assert.equal(read([note('b.md', `type: gear\nname: ${'x'.repeat(500)}`)]).parsed.templates[0]!.name.length, 200);
  });
  test('a huge note with unclosed comments and links is read quickly', () => {
    const t = Date.now();
    read([note('big.md', 'type: gear', '<!--x'.repeat(200_000) + '[a]('.repeat(200_000))]);
    assert.ok(Date.now() - t < 2000, `${Date.now() - t} ms`);
  });
  test('the column check follows the table reader (ambiguous names are not rewritten)', () => {
    const r = read([note('a.md', 'type: cyberware\nessence: "0.3 per level"')]);
    const c = r.parsed.templates[0]!.system as any;
    assert.equal(c.essenceCost, 0.3);
    assert.match(c.description, /Essence: 0.3 per level/);
  });
});

