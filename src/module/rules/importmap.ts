/**
 * v0.99.7: the column mapping of "Import a file…". Every table a reader found (rules/importtable.ts: a sheet, a CSV
 * file, a Markdown table, a JSON list) is planned here: which column names the thing, which gives its kind, and what
 * each other column fills. A header the system doesn't know ("Dmg Code", "Conc.") can be pointed at a field instead of
 * being dropped, and a Type value it doesn't know ("Hold-out") at a kind. The choices are remembered per set of
 * headers, so the next file laid out the same way needs none.
 *
 * Each row then becomes a note with properties and goes through the Obsidian notes reader (rules/obsidian.ts), so a
 * table row and a note are read by exactly the same rules: items through the catalogue's table reader, vehicles and
 * critters as actors. Foundry-free.
 */
import {
  CATALOGUE_COLUMNS, CATALOGUE_SHORTHANDS, VEHICLE_COLUMNS, VEHICLE_SHORTHANDS, TYPE_COLUMN_FALLBACK, catalogueTypeOf, normHeader, resolveColumn,
  type CatalogueType,
} from './catalogcsv.ts';
import { noteKindOf, notesToCatalogue, OBSIDIAN_KINDS, type NoteFile, type ObsidianResult } from './obsidian.ts';
import type { ImportTable } from './importtable.ts';
import type { ItemTemplate } from './items.ts';

/** A kind a row can be: an item type, 'vehicle' or 'critter' (the notes reader's kinds). */
export type ImportKind = string;
export const IMPORT_KINDS: readonly ImportKind[] = OBSIDIAN_KINDS;

/** A column choice: keep what the header means by itself, don't use the column, or read it as this header. */
export const AUTO = '@auto';
/** The header a column read as the kind is written under (the notes reader's own). */
export const KIND_FIELD = 'sr2e_type';
export const SKIP = '@skip';

const NAME_WORDS = new Set(['name', 'itemname', 'item', 'title']);
const TYPE_WORDS = new Set(['type', 'itemtype', 'kind', 'sr2etype', 'category']);
/** The property the notes reader takes a note's kind from first. */
const KIND_KEY = 'sr2e_type';
const CRITTER_KEYS = ['body', 'quickness', 'strength', 'charisma', 'intelligence', 'willpower', 'essence', 'reaction', 'powers', 'weaknesses', 'attacks', 'habitat', 'range', 'armor'];

/** The kind a cell names (any word the notes reader takes: "Weapons", "Bioware", "Drone"…), or null. */
export function kindOfCell(text: string): ImportKind | null {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const k = noteKindOf(t) ?? noteKindOf(t.replace(/s$/i, '')) ?? noteKindOf(t.replace(/es$/i, ''));
  if (k) return k.kind === 'item' ? k.type : k.kind;
  const c = catalogueTypeOf(t);
  return c ? c.type : null;
}

/** The kind a table's own name suggests: the sheet's tab ("Weapons"), else the file name ("cyberware.csv"). */
export function defaultKindFor(t: Pick<ImportTable, 'source' | 'sheet'>): ImportKind | null {
  const base = (t.source.split('/').pop() ?? t.source).replace(/\.[a-z0-9]+$/i, '');
  return (t.sheet ? kindOfCell(t.sheet) : null) ?? kindOfCell(base) ?? kindOfCell(base.split(/[\s_\-]+/).pop() ?? '');
}

/** One choice of the column menu: the header a column is read as, and its label. */
export interface FieldChoice { value: string; label: string }

function pathLabel(path: string): string {
  return path.replace(/\./g, ' › ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
}

/** The fields a kind's columns can fill, for the column menu (the name, the kind and the description first). */
export function fieldChoices(kind: ImportKind | null): FieldChoice[] {
  // The first three have no label here: the window names them in the user's language (SR2E.ImportFile997.field*).
  const out: FieldChoice[] = [{ value: 'name', label: '' }, { value: KIND_KEY, label: '' }, { value: 'description', label: '' }];
  const seen = new Set(out.map((c) => normHeader(c.value)));
  const add = (value: string, label: string) => { const n = normHeader(value); if (!seen.has(n)) { seen.add(n); out.push({ value, label }); } };
  if (kind === 'vehicle') {
    for (const s of VEHICLE_SHORTHANDS) add(s.aliases[0]!, `${s.name.toLowerCase()} (${s.fills})`);
    for (const c of VEHICLE_COLUMNS) add(c.path, pathLabel(c.path));
  } else if (kind === 'critter') {
    for (const k of CRITTER_KEYS) add(k, k);
  } else if (kind && (CATALOGUE_COLUMNS as Record<string, unknown>)[kind]) {
    const t = kind as CatalogueType;
    for (const s of CATALOGUE_SHORTHANDS[t] ?? []) add(s.aliases[0]!, `${s.name.toLowerCase()} (${s.fills})`);
    for (const c of CATALOGUE_COLUMNS[t]) add(c.path, pathLabel(c.path));
  }
  return out;
}

/** What a header fills for a kind by itself (a field's label), or null when the kind doesn't use it. */
export function headerTarget(kind: ImportKind | null, header: string): string | null {
  const n = normHeader(header);
  if (!n) return null;
  if (NAME_WORDS.has(n)) return 'name';
  if (n === normHeader(KIND_KEY)) return 'kind';
  if (n === 'description' || n === 'desc') return 'description';
  if (/^system\./i.test(header.trim())) return header.trim();
  if (!kind) return null;
  if (n === 'type') { const f = (TYPE_COLUMN_FALLBACK as Record<string, string>)[kind]; return f ? pathLabel(f) : null; }
  if (kind === 'vehicle') {
    const sh = VEHICLE_SHORTHANDS.find((s) => s.aliases.some((a) => normHeader(a) === n));
    if (sh) return sh.fills;
    if (n === 'vehicleclass' || n === 'class' || n === 'category') return 'category';
    const c = VEHICLE_COLUMNS.find((x) => normHeader(x.path) === n) ?? VEHICLE_COLUMNS.find((x) => x.aliases.some((a) => normHeader(a) === n));
    return c ? pathLabel(c.path) : null;
  }
  if (kind === 'critter') return CRITTER_KEYS.includes(n) ? n : null;
  if (!(CATALOGUE_COLUMNS as Record<string, unknown>)[kind]) return null;
  const t = kind as CatalogueType;
  const strip = header.replace(/\([^)]*\)|\[[^\]]*\]/g, '');
  for (const h of [n, normHeader(strip)]) {
    const sh = (CATALOGUE_SHORTHANDS[t] ?? []).find((s) => s.aliases.some((a) => normHeader(a) === h));
    if (sh) return sh.fills;
  }
  const c = resolveColumn(t, header);
  return c ? pathLabel(c.path) : null;
}

// ---------------------------------------------------------------- Plans

export interface ColumnPlan {
  index: number;
  header: string;
  /** The first few values, for the window. */
  samples: string[];
  /** What the header fills by itself for the table's kinds ("cost", "damage level, damage type"), or null. */
  auto: string | null;
  /** AUTO, SKIP, or the header to read it as (a value of fieldChoices). */
  choice: string;
}

export interface KindValuePlan { value: string; rows: number; choice: ImportKind | typeof SKIP | '' }

export interface TablePlan {
  /** The column that names each row's kind, or -1. */
  kindColumn: number;
  /** The kind for rows with no kind cell ('' = none chosen). */
  defaultKind: ImportKind | '';
  /** The column with the names, or -1 (then nothing can be read until one is chosen). */
  nameColumn: number;
  columns: ColumnPlan[];
  /** Kind-column values that aren't kinds, with how many rows have them. */
  unknownKinds: KindValuePlan[];
}

/** What a remembered layout holds: the choices by header and by kind value (both compared without case or punctuation). */
export interface RememberedMapping {
  columns: Record<string, string>;
  kinds: Record<string, string>;
  defaultKind?: string;
  /** When it was last used (ms), to keep the most recent ones. */
  used?: number;
}

/** The key a table's layout is remembered by: its headers, compared without case, punctuation or order. */
export function mappingKey(headers: readonly string[]): string {
  const set = [...new Set(headers.map((h) => normHeader(h)).filter(Boolean))].sort().join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < set.length; i++) { h ^= set.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `h${h.toString(16).padStart(8, '0')}-${set.length}`;
}

/** The kinds a table's rows can be, as the plan says (the kind cells, mapped, and the default). */
export function planKinds(t: ImportTable, p: TablePlan): ImportKind[] {
  const out = new Set<ImportKind>();
  if (p.kindColumn >= 0) {
    for (const r of t.rows) {
      const cell = r.cells[p.kindColumn] ?? '';
      const k = cell ? (kindOfCell(cell) ?? mappedKind(p, cell)) : p.defaultKind;
      if (k && k !== SKIP) out.add(k);
    }
  } else if (p.defaultKind) out.add(p.defaultKind);
  return [...out];
}

function mappedKind(p: TablePlan, cell: string): ImportKind | '' {
  const n = normHeader(cell);
  const hit = p.unknownKinds.find((u) => normHeader(u.value) === n);
  return hit?.choice ?? '';
}

/** The auto meaning of a header for any of the kinds. */
function autoFor(kinds: readonly ImportKind[], header: string): string | null {
  for (const k of kinds.length ? kinds : [null]) { const a = headerTarget(k, header); if (a) return a; }
  return null;
}

/**
 * Plan a table: find the name and kind columns, the default kind (the tab's or file's name, a remembered one, or
 * `defaultKind`), what each column fills, and the kind values that aren't kinds. `remembered` (the layout's saved
 * choices) is applied over the automatic ones.
 */
export function planTable(t: ImportTable, opts: { defaultKind?: ImportKind; remembered?: RememberedMapping | null } = {}): TablePlan {
  const rem = opts.remembered ?? null;
  const norms = t.headers.map((h) => normHeader(h));
  const nameColumn = norms.findIndex((n) => NAME_WORDS.has(n));
  const defaultKind: ImportKind | '' = (rem?.defaultKind && IMPORT_KINDS.includes(rem.defaultKind) ? rem.defaultKind : '') || opts.defaultKind || defaultKindFor(t) || '';
  // The kind column: sr2e_type first, then a Type/Kind/Category column whose values are mostly kinds. A Type column
  // that isn't (a spell's M/P, a gear category) stays an ordinary column for the default kind.
  let kindColumn = norms.indexOf(normHeader(KIND_KEY));
  if (kindColumn < 0) {
    for (let i = 0; i < norms.length; i++) {
      if (!TYPE_WORDS.has(norms[i]!)) continue;
      const cells = t.rows.map((r) => r.cells[i] ?? '').filter(Boolean);
      if (!cells.length) continue;
      const kinds = cells.filter((c) => kindOfCell(c)).length;
      const remembered = cells.filter((c) => own(rem?.kinds, normHeader(c)) !== undefined).length;
      if (kinds + remembered >= cells.length / 2 || (!defaultKind && norms[i] !== 'category')) { kindColumn = i; break; }
    }
  }
  const unknown = new Map<string, KindValuePlan>();
  if (kindColumn >= 0) {
    for (const r of t.rows) {
      const cell = r.cells[kindColumn] ?? '';
      if (!cell || kindOfCell(cell)) continue;
      const n = normHeader(cell);
      const u = unknown.get(n) ?? { value: cell, rows: 0, choice: validKind(own(rem?.kinds, n)) };
      u.rows++;
      unknown.set(n, u);
    }
  }
  const plan: TablePlan = { kindColumn, defaultKind, nameColumn, columns: [], unknownKinds: [...unknown.values()].sort((a, b) => b.rows - a.rows) };
  const kinds = planKinds(t, plan);
  plan.columns = t.headers.map((header, index) => {
    const samples = t.rows.map((r) => r.cells[index] ?? '').filter(Boolean).slice(0, 3);
    const auto = index === kindColumn ? 'kind' : index === nameColumn ? 'name' : autoFor(kinds, header);
    const r = own(rem?.columns, normHeader(header));
    const choice = r !== undefined && (r === AUTO || r === SKIP || typeof r === 'string') ? r : AUTO;
    return { index, header, samples, auto, choice };
  });
  // A remembered "read it as name" choice gives the table its name column.
  if (plan.nameColumn < 0) {
    const named = plan.columns.find((c) => normHeader(c.choice) === 'name');
    if (named) plan.nameColumn = named.index;
  }
  return plan;
}

function validKind(k: string | undefined): ImportKind | typeof SKIP | '' {
  if (k === SKIP) return SKIP;
  return k && IMPORT_KINDS.includes(k) ? k : '';
}

function own<T>(o: Record<string, T> | undefined | null, k: string): T | undefined {
  return o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
}

/** The choices of a plan, to remember for the next table with these headers. */
export function rememberPlan(p: TablePlan, now = Date.now()): RememberedMapping {
  const columns: Record<string, string> = Object.create(null);
  for (const c of p.columns) if (c.choice !== AUTO && normHeader(c.header)) columns[normHeader(c.header)] = c.choice;
  const kinds: Record<string, string> = Object.create(null);
  for (const u of p.unknownKinds) if (u.choice) kinds[normHeader(u.value)] = u.choice;
  return { columns: { ...columns }, kinds: { ...kinds }, ...(p.defaultKind ? { defaultKind: p.defaultKind } : {}), used: now };
}

/** Keep the most recently used layouts (at most `max`). */
export function pruneMappings(all: Record<string, RememberedMapping>, max = 50): Record<string, RememberedMapping> {
  const list = Object.entries(all ?? {}).filter(([k, v]) => /^h[0-9a-f]{8}-\d+$/.test(k) && v && typeof v === 'object');
  list.sort((a, b) => Number(b[1].used ?? 0) - Number(a[1].used ?? 0));
  return Object.fromEntries(list.slice(0, max));
}

// ---------------------------------------------------------------- Rows to notes

/** A YAML double-quoted scalar the frontmatter reader takes back exactly. */
function yamlString(s: string): string {
  return JSON.stringify(s).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** The name a row's note is shown under in warnings: "gear.xlsx (Weapons) row 5". */
export function rowLabel(t: Pick<ImportTable, 'source' | 'sheet'>, row: number): string {
  return `${t.source}${t.sheet ? ` (${t.sheet})` : ''} row ${row}`;
}

/** What `tableNotes` made: the notes, and the rows it left out (no name, no kind, or a kind chosen to leave out). */
export interface TableNotes { notes: NoteFile[]; skipped: Array<{ path: string; reason: string }>; restored: string[] }

/**
 * A spreadsheet turns a Handling of "4/8" into a date (8 April); a date never means anything there, so it is read back
 * as month/day ("2026-04-08" → "4/8"), as such a sheet's dates are written in the United States. Null for anything else.
 */
export function dateAsFraction(v: string): string | null {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(v.trim());
  return m ? `${Number(m[1])}/${Number(m[2])}` : null;
}

/**
 * Each row of a table as a note: its kind as `sr2e_type`, its name as `name`, every used column under the header the
 * plan reads it as. The notes reader (rules/obsidian.ts) reads them as it reads notes.
 */
export function tableNotes(t: ImportTable, p: TablePlan): TableNotes {
  const out: TableNotes = { notes: [], skipped: [], restored: [] };
  const keys = t.headers.map((h, i) => {
    if (i === p.kindColumn) return null;
    if (i === p.nameColumn) return 'name';
    const c = p.columns[i];
    if (!c || c.choice === SKIP) return null;
    const key = c.choice === AUTO ? h : c.choice;
    if (!key.trim()) return null;
    // A column read as the kind becomes the kind column's job; as "name", only for the name column itself.
    if (normHeader(key) === normHeader(KIND_KEY) || NAME_WORDS.has(normHeader(key))) return null;
    // A "Type" that isn't the kind column is the kind's own type field (a spell's M/P), as the table reader reads it.
    if (normHeader(key) === 'type') return { fallback: true } as const;
    return key;
  });
  const kindCol = p.kindColumn >= 0 ? p.kindColumn : p.columns.find((c) => normHeader(c.choice) === normHeader(KIND_KEY))?.index ?? -1;
  for (const r of t.rows) {
    const path = `${rowLabel(t, r.row)}.md`;
    const name = p.nameColumn >= 0 ? (r.cells[p.nameColumn] ?? '').trim() : '';
    if (!name) { out.skipped.push({ path, reason: 'no name' }); continue; }
    const cell = kindCol >= 0 ? (r.cells[kindCol] ?? '').trim() : '';
    let kind: ImportKind | '' | typeof SKIP = cell ? (kindOfCell(cell) ?? mappedKind(p, cell)) : p.defaultKind;
    if (kind === SKIP) { out.skipped.push({ path, reason: `kind "${cell}" left out` }); continue; }
    if (!kind) { out.skipped.push({ path, reason: cell ? `"${cell}" is not a kind` : 'no kind' }); continue; }
    // An item row keeps its own words (Bioware, Melee weapon…), which set a field; anything else is the kind itself.
    const kindWord = cell && kindOfCell(cell) === kind ? cell : kind;
    const lines = ['---', `${KIND_KEY}: ${yamlString(kindWord)}`, `name: ${yamlString(name)}`];
    const used = new Set<string>([normHeader(KIND_KEY), 'name']);
    keys.forEach((k0, i) => {
      if (!k0) return;
      const k = typeof k0 === 'string' ? k0 : ((TYPE_COLUMN_FALLBACK as Record<string, string>)[kind as string] ?? '');
      if (!k) return;
      const v = r.cells[i] ?? '';
      if (!v) return;
      const n = normHeader(k);
      if (used.has(n)) return; // the first column read as a field wins
      used.add(n);
      const fixed = kind === 'vehicle' && headerTarget('vehicle', k)?.startsWith('handling') ? dateAsFraction(v) : null;
      if (fixed) out.restored.push(`${rowLabel(t, r.row)}: ${k}: the date ${v} read back as ${fixed}.`);
      lines.push(`${yamlString(k)}: ${yamlString(fixed ?? v)}`);
    });
    lines.push('---', '');
    out.notes.push({ path, text: lines.join('\n') });
  }
  return out;
}

/** One table and its plan, for `tablesToCatalogue`. */
export interface PlannedTable { table: ImportTable; plan: TablePlan }

/**
 * Every planned table read into one catalogue (the shape the Obsidian import gives, so the window loads or saves it
 * the same way). A name appearing twice across tables: the later table wins, as the notes reader decides.
 */
export function tablesToCatalogue(list: readonly PlannedTable[], opts: { existing?: ItemTemplate[]; makeId: () => string; only?: string[] }): ObsidianResult & { rowsSkipped: Array<{ path: string; reason: string }> } {
  const notes: NoteFile[] = [];
  const rowsSkipped: Array<{ path: string; reason: string }> = [];
  const restored: string[] = [];
  for (const { table, plan } of list) {
    const n = tableNotes(table, plan);
    notes.push(...n.notes);
    rowsSkipped.push(...n.skipped);
    restored.push(...n.restored);
  }
  const res = notesToCatalogue(notes, { existing: opts.existing ?? [], makeId: opts.makeId, description: true, skipStatus: [], allowSystem: true, ...(opts.only ? { only: opts.only } : {}) });
  const strip = (s: string) => s.replace(/\.md(?=:|$)/, '');
  res.skipped = [...rowsSkipped, ...res.skipped].map((s) => ({ path: strip(s.path), reason: s.reason }));
  res.warnings = [...restored, ...res.warnings.map((w) => w.replace(/\.md: /, ': '))];
  return { ...res, rowsSkipped };
}
