/**
 * v0.99.7: "Import from Obsidian notes". A folder (or zip) of Markdown notes with properties (YAML frontmatter), one
 * note per thing, becomes a catalogue the GM loads like a catalogue file: item templates, vehicles and drones, and
 * critters (as NPCs from a stat block). The format is documented in docs/OBSIDIAN-IMPORT.md.
 *
 * Foundry-free. The system ships no book data: this file knows only field names and how SR2 writes its numbers
 * ("9M", "38 (c)", "[(F/2)+1]S", "3/4"), never any real item's statistics. The notes are the user's own.
 *
 * How a note is read:
 * - its kind comes from the `sr2e_type` property, else `type` (see NOTE_KINDS; the catalogue's own type words work too);
 * - its name from `name`, else the first "# Heading", else the file name;
 * - every other property is a column, read with the catalogue's column names and aliases (rules/catalogcsv.ts), so
 *   `street_index`, `Street Index` and `si` all fill Street Index; a value that can't be read is left out with a warning;
 * - its text (without the properties) can become the description.
 */
import { parseNote, type FmValue } from './frontmatter.ts';
import {
  recordsToTemplates, catalogueTypeOf, readCell, parseNumberCell, normHeader, VEHICLE_COLUMNS, VEHICLE_SHORTHANDS, resolveColumn,
  CATALOGUE_TYPES, type CatalogueType, type CatalogueActor, type CatalogueColumn, MAX_STATBLOCK_CHARS,
} from './catalogcsv.ts';
import type { ItemTemplate } from './items.ts';
import { escHtml } from './html.ts';
import { addCount } from './importtable.ts';
import { own } from './util.ts';
import { parseStatBlock, statBlockItems } from './statblock.ts';

/** One file of the folder or zip. */
export interface NoteFile { path: string; text: string }

/** What a note's kind turns into. */
export type NoteKind =
  | { kind: 'item'; type: CatalogueType; preset?: Record<string, unknown> }
  | { kind: 'vehicle'; drone?: boolean }
  | { kind: 'critter' };

const item = (type: CatalogueType, preset?: Record<string, unknown>): NoteKind => (preset ? { kind: 'item', type, preset } : { kind: 'item', type });

/**
 * The note kinds read, by their `type` value (compared without case, spaces or punctuation). Anything else is left
 * out and listed (a note about a rule, a place or a person isn't a thing the catalogue holds).
 */
export const NOTE_KINDS: Readonly<Record<string, NoteKind>> = {
  weapon: item('weapon'), meleeweapon: item('weapon', { melee: true }), firearm: item('weapon'),
  armor: item('armor'), armour: item('armor'),
  gear: item('gear'), equipment: item('gear'), explosive: item('gear'), ammunition: item('gear'), ammo: item('gear'),
  weaponaccessory: item('gear'), accessory: item('gear'), compound: item('gear'), drug: item('gear'), toxin: item('gear'),
  biotech: item('gear'), cyberdeckoption: item('gear'), magicalgoods: item('gear'),
  cyberware: item('cyberware'), cyber: item('cyberware'),
  bioware: item('cyberware', { bioware: true }), genetech: item('cyberware', { bioware: true }),
  spell: item('spell'), adeptpower: item('adeptpower'), focus: item('focus'),
  critterpower: item('power'), spiritpower: item('power'), power: item('power'),
  cyberdeck: item('cyberdeck'), program: item('program'), utility: item('program'), matrixsoftware: item('program'),
  skill: item('skill'), activeskill: item('skill', { kind: 'active' }), knowledgeskill: item('skill', { kind: 'knowledge' }), language: item('skill', { kind: 'language' }),
  vehicle: { kind: 'vehicle' }, drone: { kind: 'vehicle', drone: true },
  critter: { kind: 'critter' }, creature: { kind: 'critter' }, animal: { kind: 'critter' },
};

/** The kind a `type` value names, or null. */
export function noteKindOf(type: string): NoteKind | null {
  const n = normHeader(type);
  if (!n) return null;
  const hit = Object.prototype.hasOwnProperty.call(NOTE_KINDS, n) ? NOTE_KINDS[n]! : null;
  if (hit) return hit;
  const c = catalogueTypeOf(type);
  return c ? item(c.type, c.preset) : null;
}

/**
 * Properties that describe the note rather than the thing (where it came from, its tags, its review state). They are
 * never read as fields and never reported as unknown.
 */
const NOTE_KEYS = new Set(['type', 'sr2etype', 'name', 'title', 'edition', 'books', 'book', 'sources', 'source', 'page', 'pages', 'status', 'tags', 'tag', 'aliases',
  'alias', 'art', 'image', 'cover', 'versions', 'firstpublished', 'updatedby', 'updates', 'replaces', 'replacedby', 'variantof', 'created', 'modified', 'updated',
  'cssclasses', 'cssclass', 'publish', 'permalink', 'description']);

/** Property names (normalised) that mean a catalogue column under another name. */
const KEY_ALIASES: Readonly<Record<string, string>> = {
  bodycost: 'bodyIndex', bodyindex: 'bodyIndex', essencecost: 'essenceCost',
  spellcategory: 'category', spellclass: 'category',
  activememory: 'activeMemory', storagememory: 'storageMemory',
};

/** The weapon's class (`weapon_class`, `class`), when the note names no skill: SR2's skill, specialization and melee. */
const WEAPON_CLASS_SKILLS: ReadonlyArray<[RegExp, string, string?, boolean?]> = [
  [/hold-?out|light pistol|heavy pistol|machine pistol|pistol|taser/i, 'Firearms', 'Pistols'],
  [/\bsmg\b|sub-?machine/i, 'Firearms', 'SMGs'],
  [/assault rifle/i, 'Firearms', 'Assault rifles'],
  [/shotgun/i, 'Firearms', 'Shotguns'],
  [/assault cannon|\b[lmh]mg\b|machine gun|mortar|flamethrower|sentry|laser/i, 'Gunnery'],
  [/rifle/i, 'Firearms', 'Rifles'],
  [/grenade launcher|missile|rocket|launcher/i, 'Launch Weapons'],
  [/crossbow|\bbow\b|speargun|harpoon|sling/i, 'Projectile Weapons'],
  [/throw/i, 'Throwing Weapons'],
  [/edged|blade|knife|sword|axe/i, 'Edged Weapons', undefined, true],
  [/pole ?arm|staff/i, 'Polearms/Staffs', undefined, true],
  [/club|baton|blunt/i, 'Clubs', undefined, true],
  [/whip/i, 'Whips', undefined, true],
  [/other melee|melee/i, 'Unarmed Combat', undefined, true],
];

/** The skill, specialization and melee flag a weapon class gives, or null. */
export function weaponClassSkill(cls: string): { skill: string; specialization?: string; melee?: boolean } | null {
  for (const [re, skill, specialization, melee] of WEAPON_CLASS_SKILLS) {
    if (re.test(cls)) return { skill, ...(specialization ? { specialization } : {}), ...(melee ? { melee: true } : {}) };
  }
  return null;
}

// ---------------------------------------------------------------- Values

/**
 * Obsidian links as their text: [[Note|shown]] → shown, [[Note#part]] → Note, ![[embed]] → ''; Markdown links
 * [text](url) → text, images ![alt](url) → ''. v0.99.7 (audit): each kind in one pass, as the regexes
 * /!\[\[[^\]]*\]\]/g, /\[\[([^\]|#]*)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, /!\[[^\]]*\]\([^)]*\)/g and
 * /\[([^\]]+)\]\([^)]*\)/g read them (they were quadratic on a cell of many "[[" or "[x](").
 */
export function unlink(text: string): string {
  let s = String(text ?? '');
  if (s.indexOf('[') < 0) return s;
  s = embedsOut(s);
  s = wikiLinksOut(s);
  s = mdLinksOut(s, true);
  return mdLinksOut(s, false);
}

/** The first of `chars` at or after `from` (−1 when none). */
function firstOf(s: string, chars: string, from: number): number {
  for (let i = from; i < s.length; i++) if (chars.includes(s[i]!)) return i;
  return -1;
}

/**
 * A search for the first of `chars` from places that only move forward: a result is reused while it lies after the
 * place, and "none" is final (so each character is looked at once).
 */
function forwardFinder(s: string, chars: string): (from: number) => number {
  let at = -2;
  return (from) => {
    if (at === -1) return -1;
    if (at < from) at = firstOf(s, chars, from);
    return at;
  };
}

/** ![[embed]] → '' (to the first "]", which must be "]]"). */
function embedsOut(s: string): string {
  let out = '';
  let last = 0;
  const bracket = forwardFinder(s, ']');
  for (let i = s.indexOf('![['); i >= 0; i = s.indexOf('![[', i + 1)) {
    const r = bracket(i + 3);
    if (r < 0) break;
    if (s[r + 1] !== ']') continue;
    out += s.slice(last, i);
    last = r + 2;
    i = r + 1;
  }
  return out + s.slice(last);
}

/** [[target#part|shown]] → shown (else target), trimmed. */
function wikiLinksOut(s: string): string {
  let out = '';
  let last = 0;
  const stop = forwardFinder(s, ']|#');
  const sectionEnd = forwardFinder(s, ']|');
  const closing = forwardFinder(s, ']');
  // Where a link's end is decided only by the stop after its target: one answer per stop.
  let memoStop = -1;
  let memo: { end: number; shownAt: number; shownEnd: number } | null = null;
  for (let i = s.indexOf('[['); i >= 0; i = s.indexOf('[[', i + 1)) {
    const k = i + 2;
    const t = stop(k);
    if (t < 0) break;
    if (t !== memoStop) {
      memoStop = t;
      memo = null;
      let u = t;
      if (s[u] === '#') u = sectionEnd(u + 1);
      if (u >= 0) {
        if (s[u] === '|') {
          const v = closing(u + 1);
          if (v >= 0 && s[v + 1] === ']') memo = { end: v + 2, shownAt: u + 1, shownEnd: v };
        } else if (s[u] === ']' && s[u + 1] === ']') memo = { end: u + 2, shownAt: -1, shownEnd: -1 };
      }
    }
    if (!memo) continue;
    const target = s.slice(k, t);
    const shown = memo.shownAt >= 0 ? s.slice(memo.shownAt, memo.shownEnd) : null;
    out += s.slice(last, i) + (shown ?? target).trim();
    last = memo.end;
    i = memo.end - 1;
  }
  return out + s.slice(last);
}

/** ![alt](url) → '' (`image`), or [text](url) → text; each bracket runs to the first "]", the url to the first ")". */
function mdLinksOut(s: string, image: boolean): string {
  let out = '';
  let last = 0;
  const bracket = forwardFinder(s, ']');
  const paren = forwardFinder(s, ')');
  const open = image ? '![' : '[';
  for (let i = s.indexOf(open); i >= 0; i = s.indexOf(open, i + 1)) {
    const start = i + open.length;
    const r = bracket(start);
    if (r < 0) break;
    if ((!image && r === start) || s[r + 1] !== '(') continue;
    const c = paren(r + 2);
    if (c < 0) break;
    out += s.slice(last, i) + (image ? '' : s.slice(start, r));
    last = c + 1;
    i = c;
  }
  return out + s.slice(last);
}

/** A property's value as one cell: lists joined with ", ", links as their text, yes/no for true/false. */
export function cellOf(v: FmValue): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(cellOf).filter(Boolean).join(', ');
  if (typeof v === 'object') return '';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  return unlink(String(v)).trim();
}

/** A number at the start of a cell with a unit after it ("15,000¥/refill", "32 Mp", "2 x 2", "7/12"), or NaN. */
export function leadingNumber(text: string): number {
  const m = /^\s*[¥￥]?\s*([+-]?\d[\d,.]*)/.exec(String(text ?? ''));
  if (!m) return NaN;
  return parseNumberCell(m[1]!.replace(/[.,]$/, ''));
}

/** A value that means "none" ("—", "-", "NA", "N/A"). */
const EMPTY_VALUE = /^\s*(?:[-–—]|n\/?a)\s*$/i;

/** A property name as a label for a note line: "street_index" → "Street index". */
export function keyLabel(key: string): string {
  const t = String(key ?? '').replace(/[_-]+/g, ' ').trim();
  return t ? `${t[0]!.toUpperCase()}${t.slice(1)}` : t;
}

/**
 * A legality the system's list holds (Legal, Needs a permit, Restricted, Forbidden). Anything else (a code such as
 * "2-G" or "6P-CC", or "Partial suit 4P-K / Full suit 2P-K") becomes a line of the description.
 */
const LEGALITY_WORD = /^\s*(legal|permit|needs a permit|restricted|forbidden)\s*$/i;

const ATTRS = ['body', 'quickness', 'strength', 'charisma', 'intelligence', 'willpower'] as const;

/**
 * Per-kind fixes for how SR2 writes some values, applied before the columns are read. Each returns the cells to use
 * instead ([] = nothing), plus a line for the description when the value is kept only as text.
 */
type Fix = (cell: string) => { cells: Array<[string, string]>; note?: string };
const FIXES: Partial<Record<CatalogueType, Record<string, Fix>>> = {
  spell: {
    // "LOS (A)": line of sight, area. "Touch", "LOS".
    range: (c) => {
      const area = /\(\s*a\s*\)|\barea\b/i.test(c);
      const base = c.replace(/\(\s*a\s*\)|\barea\b/gi, '').trim();
      return { cells: [['range', base], ...(area ? [['area', 'yes'] as [string, string]] : [])] };
    },
    // "Willpower (R)": resisted with Willpower; "4": a fixed TN; anything else ("Object Resistance") stays text.
    target: (c) => {
      const attr = ATTRS.find((a) => new RegExp(`^${a}\\b`, 'i').test(c.trim()));
      if (attr) return { cells: [['resist', attr]] };
      if (/^\d+$/.test(c.trim())) return { cells: [['targetNumber', c.trim()]] };
      return { cells: [], note: `Target: ${c}` };
    },
    // "Mana" / "M", "Physical" / "P".
    spelltype: (c) => ({ cells: [['spellType', /^m/i.test(c.trim()) ? 'mana' : /^p/i.test(c.trim()) ? 'physical' : c]] }),
  },
  program: {
    // "Read-Write Program", "Attack utility": the utility's own name.
    utility: (c) => ({ cells: [['utility', c.replace(/\s+(program|utility)$/i, '')]] }),
    kind: (c) => ({ cells: [['kind', c.replace(/\s+(program|utility)$/i, '')]] }),
  },
  adeptpower: {
    // "fixed" / "per level": the cost is per level either way in the item; the note keeps it.
    costtype: (c) => ({ cells: [], note: `Cost: ${c}` }),
  },
};

/** Fields every kind may keep as a note line in the description when they can't be a field. */
const AS_NOTE = new Set(['legality']);

// ---------------------------------------------------------------- Notes to a catalogue

export interface ObsidianOptions {
  /** World templates already there (a note with the same type and name updates one). */
  existing?: ItemTemplate[];
  makeId: () => string;
  /** The note's text becomes the description (default true). */
  description?: boolean;
  /** Leave out notes whose `status` is one of these (compared without case). */
  skipStatus?: string[];
  /** Only these kinds ('weapon', 'vehicle', 'critter'…); empty = all. */
  only?: string[];
  /** The longest description kept (characters). */
  maxDescription?: number;
  /** v0.99.7: read "system.…" properties as raw fields (the file import's tables; never a vault's notes). */
  allowSystem?: boolean;
  /** v0.99.7: the most characters of a note's properties (default 64 KB; the file import's rows may hold more). */
  maxFrontmatter?: number;
}

export interface ObsidianResult {
  /** The catalogue, ready for loadCatalogue's `parsed`. */
  parsed: { templates: ItemTemplate[]; kits: unknown[]; actors: CatalogueActor[]; errors: string[] };
  /** Notes read (Markdown files). */
  notes: number;
  /** How many of each kind ('weapon', …, 'vehicle', 'critter'). */
  counts: Record<string, number>;
  /** Notes left out, with why. */
  skipped: Array<{ path: string; reason: string }>;
  /** Values that couldn't be read (the note kept its other fields), and other notes. */
  warnings: string[];
  /** Properties no kind understood, with how many notes had them. */
  unknownFields: Record<string, number>;
}

/** The `status` values the window leaves out by default (notes still being written or checked). */
export const DEFAULT_SKIP_STATUS: readonly string[] = ['needs-review', 'draft'];

/** The longest name kept (characters). */
export const MAX_NAME = 200;

/** The most notes one import reads. */
export const MAX_NOTES = 20_000;

const fileName = (path: string) => path.split('/').pop() ?? path;

/** The note's text as a plain description: no links, no embeds, no comments, at most `max` characters. */
export function noteDescription(body: string, max = 4000): string {
  // Cut first: the clean-up below must never run over a huge note (a few times the kept length is plenty).
  let t = String(body ?? '').slice(0, Math.max(max * 3, 1000))
    .replace(/^\s*#[ \t]+[^\n]*\n?/, ''); // a title heading at the top (the note's name)
  t = between(between(unlink(t), '%%', '%%'), '<!--', '-->')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (t.length > max) t = `${t.slice(0, max).trimEnd()}…`;
  return t;
}

/**
 * Every `open … close` (the first close after each open) dropped, as /open[\s\S]*?close/g does, in one pass: once an
 * open has no close after it, none after it has either.
 */
function between(s: string, open: string, close: string): string {
  let out = '';
  let last = 0;
  for (let i = s.indexOf(open, 0); i >= 0; i = s.indexOf(open, last)) {
    const e = s.indexOf(close, i + open.length);
    if (e < 0) break;
    out += s.slice(last, i);
    last = e + close.length;
  }
  return out + s.slice(last);
}

/** Plain text as HTML for a description field: escaped, a paragraph per blank-line block, line breaks kept. */
export function textToHtml(text: string): string {
  return String(text ?? '').trim().split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p>${escHtml(p).replace(/\n/g, '<br>')}</p>`).join('');
}

/** Turn notes into a catalogue. Pure: the window reads the files and loads the result. */
export function notesToCatalogue(files: readonly NoteFile[], opts: ObsidianOptions): ObsidianResult {
  const res: ObsidianResult = { parsed: { templates: [], kits: [], actors: [], errors: [] }, notes: 0, counts: {}, skipped: [], warnings: [], unknownFields: {} };
  const md = files.filter((f) => /\.md$/i.test(f.path) && !/(^|\/)\.(obsidian|trash)\//.test(f.path));
  if (md.length > MAX_NOTES) res.warnings.push(`Only the first ${MAX_NOTES} notes are read.`);
  const skip = new Set((opts.skipStatus ?? []).map((s) => normHeader(s)).filter(Boolean));
  const only = new Set((opts.only ?? []).filter(Boolean));
  const wantDesc = opts.description !== false;
  const maxDesc = opts.maxDescription ?? 4000;

  // Items go through the catalogue's table reader: one row per note, one column per property name.
  const headers: string[] = ['Name', 'Type'];
  const col = new Map<string, number>();
  const rows: Array<{ cells: string[]; row: number }> = [];
  const rowPath: string[] = [];
  const rowExtra: Array<{ notes: string[]; desc: string; type: CatalogueType }> = [];
  const colFor = (h: string) => { let i = col.get(h); if (i === undefined) { i = headers.length; headers.push(h); col.set(h, i); } return i; };
  const rawRefused = new Set<string>();
  const vehicleOrCritter: Array<{ path: string; name: string; fm: Record<string, FmValue>; kind: NoteKind; desc: string }> = [];

  for (const f of md.slice(0, MAX_NOTES)) {
    res.notes++;
    const note = parseNote(f.text, fileName(f.path), opts.maxFrontmatter ? { maxFrontmatter: opts.maxFrontmatter } : {});
    for (const e of note.errors.slice(0, 3)) res.warnings.push(`${f.path}: ${e}`);
    const fm = note.frontmatter;
    const prop = (k: string): FmValue | undefined => {
      for (const [key, v] of Object.entries(fm)) if (normHeader(key) === k) return v;
      return undefined;
    };
    const typeText = cellOf(prop('sr2etype') ?? prop('type') ?? null);
    if (!typeText) { res.skipped.push({ path: f.path, reason: 'no type property' }); continue; }
    const kind = noteKindOf(typeText);
    if (!kind) { res.skipped.push({ path: f.path, reason: `type "${typeText}" isn't imported` }); continue; }
    const st = prop('status');
    const statuses = (Array.isArray(st) ? st : [st ?? null]).map((x) => cellOf(x as FmValue)).filter(Boolean);
    const hit = statuses.find((x) => skip.has(normHeader(x)));
    if (hit) { res.skipped.push({ path: f.path, reason: `status "${hit}"` }); continue; }
    const kindName = kind.kind === 'item' ? kind.type : kind.kind;
    if (only.size && !only.has(kindName)) { res.skipped.push({ path: f.path, reason: `${kindName} not chosen` }); continue; }
    const name = (cellOf(prop('name') ?? null) || cellOf(prop('title') ?? null) || note.title).trim().slice(0, MAX_NAME);
    if (!name) { res.skipped.push({ path: f.path, reason: 'no name' }); continue; }
    const descProp = cellOf(prop('description') ?? null);
    const body = note.body.slice(0, maxDesc * 3 + 1000).replace(/^\s*#[ \t]+[^\n]*\n?/, '');
    const desc = wantDesc ? noteDescription(descProp ? `${descProp}\n\n${body}` : body, maxDesc) : '';

    if (kind.kind !== 'item') { vehicleOrCritter.push({ path: f.path, name, fm, kind, desc }); continue; }

    const cells: string[] = [];
    const notes: string[] = [];
    cells[0] = name;
    cells[1] = kind.type;
    const set = (h: string, v: string) => { if (v !== '') cells[colFor(h)] = v; };
    for (const [key, raw] of Object.entries(fm)) {
      const k = normHeader(key);
      if (NOTE_KEYS.has(k)) continue;
      // "system.x" would write a field as it is (the spreadsheet paste allows it); notes may come from anyone's vault.
      // v0.99.7: a file import's table (rules/importmap.ts) may carry them, as the paste and the CSV export do.
      if (/^\s*system\./i.test(key) && !opts.allowSystem) { rawRefused.add(key); continue; }
      const v = cellOf(raw);
      if (!v || EMPTY_VALUE.test(v)) continue;
      if (kind.type === 'weapon' && (k === 'weaponclass' || k === 'class')) {
        const s = weaponClassSkill(v);
        if (s && !Object.keys(fm).some((x) => ['skill', 'weaponskill'].includes(normHeader(x)))) {
          set('skill', s.skill);
          if (s.specialization) set('specialization', s.specialization);
          if (s.melee) set('melee', 'yes');
        }
        continue;
      }
      if (AS_NOTE.has(k) && !LEGALITY_WORD.test(v)) { notes.push(`Legality: ${v}`); continue; }
      const fix = own(FIXES[kind.type], k);
      if (fix) {
        const r = fix(v);
        for (const [h, c] of r.cells) set(h, c);
        if (r.note) notes.push(r.note);
        continue;
      }
      set(own(KEY_ALIASES, k) ?? key, v);
    }
    rows.push({ cells, row: rows.length + 1 });
    rowPath.push(f.path);
    rowExtra.push({ notes, desc, type: kind.type });
    if (kind.preset) for (const [k, v] of Object.entries(kind.preset)) set(k, typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v));
  }

  if (rawRefused.size) res.warnings.push(`Properties named "system.…" aren't read from notes: ${[...rawRefused].slice(0, 5).join(', ')}.`);
  if (rows.length) {
    for (const r of rows) for (let i = 0; i < headers.length; i++) r.cells[i] ??= '';
    const label = (row: number) => rowPath[row - 1] ?? `Note ${row}`;
    // A number with a unit after it ("15,000¥/refill", "32 Mp") reads as its number; the rest of the value is noted.
    const numbered = withLeadingNumbers(headers, rows, rowExtra);
    const imp = recordsToTemplates(headers, numbered, {
      existing: opts.existing ?? [], makeId: opts.makeId, lenient: true, rowLabel: label,
      // A value no field could take is kept as a line of the description, so nothing in the note is lost.
      onLeftOut: (row, h, cell) => { rowExtra[row - 1]?.notes.push(`${keyLabel(h)}: ${cell}`); },
    });
    for (const e of imp.errors) res.skipped.push({ path: label(e.row), reason: e.message });
    res.warnings.push(...imp.warnings.filter((w) => !/ means nothing for a /.test(w)));
    for (const h of imp.unknownColumns) {
      const i = headers.indexOf(h);
      addCount(res.unknownFields, h, rows.filter((r) => r.cells[i]).length);
    }
    // Which row each template came from (the reader keeps the order; a repeated name replaces the earlier row).
    const byName = new Map<string, number>();
    rows.forEach((r, i) => byName.set(`${r.cells[1]}|${r.cells[0]!.trim().toLowerCase()}`, i));
    for (const t of imp.templates) {
      const i = byName.get(`${t.type}|${t.name.trim().toLowerCase()}`);
      const extra = i !== undefined ? rowExtra[i] : undefined;
      const text = [extra?.notes.length ? extra.notes.join('\n') : '', extra?.desc ?? ''].filter(Boolean).join('\n\n');
      if (text) t.system = { ...t.system, description: textToHtml(text) };
      res.counts[t.type] = (res.counts[t.type] ?? 0) + 1;
    }
    res.parsed.templates = imp.templates;
  }

  const seen = new Set<string>();
  for (const v of vehicleOrCritter) {
    const key = `${v.kind.kind}|${v.name.toLowerCase()}`;
    if (seen.has(key)) { res.skipped.push({ path: v.path, reason: `a second ${v.kind.kind} named "${v.name}"` }); continue; }
    const actor = v.kind.kind === 'vehicle' ? vehicleActor(v.name, v.fm, v.kind.drone === true, v.desc, v.path, res.warnings)
      : critterActor(v.name, v.fm, v.desc);
    if ('skip' in actor) { res.skipped.push({ path: v.path, reason: actor.skip }); continue; }
    seen.add(key);
    res.parsed.actors.push(actor);
    res.counts[v.kind.kind] = (res.counts[v.kind.kind] ?? 0) + 1;
  }
  return res;
}

/** In lenient reading, a number with a unit after it keeps its number (only for cells that aren't numbers already). */
function withLeadingNumbers(headers: string[], rows: Array<{ cells: string[]; row: number }>, extra: Array<{ notes: string[]; type: CatalogueType }>): Array<{ cells: string[]; row: number }> {
  return rows.map((r, ri) => {
    const type = extra[ri]!.type;
    const cells = r.cells.map((c, i) => {
      if (i < 2 || !c) return c;
      const spec = columnFor(type, headers[i]!);
      if (!spec || (spec.kind !== 'number' && spec.kind !== 'integer')) return c;
      if ('value' in readCell(c, spec) || EMPTY_VALUE.test(c)) return c;
      const n = leadingNumber(c);
      if (!Number.isFinite(n)) return c;
      const out = spec.kind === 'integer' ? Math.round(n) : n;
      if (!/^\s*[¥￥]?\s*[\d,.]+\s*(nuyen|¥)?\s*$/i.test(c)) extra[ri]!.notes.push(`${keyLabel(headers[i]!)}: ${c}`);
      return String(out);
    });
    return { cells, row: r.row };
  });
}

/** The column a property means for an item type, exactly as the table reader resolves it (null for a shorthand). */
function columnFor(type: CatalogueType, header: string): CatalogueColumn | null {
  return resolveColumn(type, header);
}

// ---------------------------------------------------------------- Vehicles and critters

function vehicleActor(name: string, fm: Record<string, FmValue>, drone: boolean, desc: string, path: string, warnings: string[]): CatalogueActor | { skip: string } {
  const system: Record<string, unknown> = {};
  const notes: string[] = [];
  const find = (k: string) => VEHICLE_COLUMNS.find((c) => normHeader(c.path) === k) ?? VEHICLE_COLUMNS.find((c) => c.aliases.some((a) => normHeader(a) === k));
  for (const [key, raw] of Object.entries(fm)) {
    const k = normHeader(key);
    if (NOTE_KEYS.has(k) || /^\s*system\./i.test(key)) continue;
    const v = cellOf(raw);
    if (!v || EMPTY_VALUE.test(v)) continue;
    const sh = VEHICLE_SHORTHANDS.find((s) => s.aliases.some((a) => normHeader(a) === k));
    if (sh) {
      const staged: Array<[string, unknown]> = [];
      const err = sh.apply(v, (p, x) => staged.push([p, x]));
      if (err) warnings.push(`${path}: ${key}: ${err}; left out.`); else for (const [p, x] of staged) system[p] = x;
      continue;
    }
    if (k === 'vehicleclass' || k === 'class' || k === 'category') {
      const spec = find('category')!;
      const r = readCell(v, spec);
      const r2 = 'value' in r ? r : readCell(v.replace(/e?s$/i, ''), spec);
      if ('value' in r2) system.category = r2.value; else notes.push(`Class: ${v}`);
      if (/drone/i.test(v)) system.drone = true;
      continue;
    }
    if (AS_NOTE.has(k) && !LEGALITY_WORD.test(v)) { notes.push(`Legality: ${v}`); continue; }
    const spec = find(k);
    if (!spec) continue;
    let r = readCell(v, spec);
    if ('error' in r && (spec.kind === 'number' || spec.kind === 'integer')) {
      const n = leadingNumber(v);
      if (Number.isFinite(n)) { r = readCell(String(spec.kind === 'integer' ? Math.round(n) : n), spec); notes.push(`${keyLabel(key)}: ${v}`); }
    }
    if ('error' in r) { warnings.push(`${path}: ${key}: ${r.error}; left out.`); continue; }
    system[spec.path] = r.value;
  }
  if (drone) system.drone = true;
  const text = [notes.join('\n'), desc].filter(Boolean).join('\n\n');
  if (text) system.notes = textToHtml(text);
  return { type: 'vehicle', name, system, items: [], statBlock: '', critter: false };
}

/**
 * A critter as an NPC from a stat block (the character import reads it): the six attributes, Essence and Reaction,
 * its powers and weaknesses. A critter whose attributes are written from its Force ("F + 5") is left out: that is a
 * spirit, which the system makes from its Force itself.
 */
function critterActor(name: string, fm: Record<string, FmValue>, desc: string): CatalogueActor | { skip: string } {
  // One line each: a value on several lines must not add lines to the stat block.
  const get = (k: string) => { for (const [key, v] of Object.entries(fm)) if (normHeader(key) === k) return cellOf(v).replace(/\s+/g, (w) => (w.includes('\n') ? ' ' : w)); return ''; };
  const vals: string[] = [];
  const notes: string[] = [];
  for (const a of ATTRS) {
    const v = get(a);
    if (/\bF\b/.test(v)) return { skip: 'attributes are written from Force (a spirit)' };
    // An attribute written "—" (not given) reads as 1, the lowest rating, and the note says so.
    if (EMPTY_VALUE.test(v)) { vals.push('1'); notes.push(`${keyLabel(a)}: ${v} (read as 1)`); continue; }
    const n = leadingNumber(v);
    if (!Number.isFinite(n)) return { skip: `no ${a[0]!.toUpperCase()}${a.slice(1)} number` };
    vals.push(String(Math.round(n)));
  }
  const head = ['B', 'Q', 'S', 'C', 'I', 'W'];
  const ess = leadingNumber(get('essence'));
  if (Number.isFinite(ess)) { head.push('E'); vals.push(String(ess)); }
  const rea = leadingNumber(get('reaction'));
  if (Number.isFinite(rea)) { head.push('R'); vals.push(String(Math.round(rea))); }
  const lines = [head.join(' '), vals.join(' ')];
  // The powers and weaknesses become the actor's items here (the stat-block reader's critter items): the character
  // import the catalogue load uses for an NPC reads "Powers" as adept powers, so the block carries only attributes.
  const powerLines: string[] = [];
  const powers = get('powers');
  if (powers) powerLines.push(`Critter Powers: ${powers}`);
  const weak = get('weaknesses');
  if (weak) powerLines.push(`Weaknesses: ${weak}`);
  const items: CatalogueActor['items'] = [];
  if (powerLines.length) {
    const sb = statBlockItems(parseStatBlock([...lines, ...powerLines].join('\n')), { adept: false });
    for (const it of sb.items) if ((CATALOGUE_TYPES as readonly string[]).includes(it.type)) items.push({ type: it.type as CatalogueType, name: it.name, system: it.system });
  }
  const statBlock = lines.join('\n').slice(0, MAX_STATBLOCK_CHARS);
  const extra = ['attacks', 'habitat', 'range', 'armor'].map((k) => { const v = get(k); return v ? `${k[0]!.toUpperCase()}${k.slice(1)}: ${v}` : ''; }).filter(Boolean);
  const text = [[...notes, ...extra].join('\n'), desc].filter(Boolean).join('\n\n');
  return { type: 'npc', name, system: text ? { biography: textToHtml(text) } : {}, items, statBlock, critter: true };
}

/** The kinds the window offers to pick from, in its order. */
export const OBSIDIAN_KINDS: readonly string[] = [...CATALOGUE_TYPES, 'vehicle', 'critter'];
