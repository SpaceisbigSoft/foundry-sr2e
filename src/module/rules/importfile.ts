/**
 * v0.99.7: "Import a file…": which reader each chosen file goes to. Foundry-free; the window
 * (applications/importfile.ts) hands it the files' bytes.
 *
 * - .csv, .tsv, .txt: delimited text (tab, comma or semicolon, as the spreadsheet paste reads it) → one table;
 * - .xlsx, .ods: every sheet → a table (rules/sheetread.ts); an old binary .xls is refused with a hint;
 * - .json: the system's own catalogue file as it is, else any list of records (rules/jsonrecords.ts);
 * - .md: a note with a `type` property goes to the Obsidian notes reader; a note whose stats sit in a table gives
 *   its tables (rules/mdtable.ts); other notes go to the notes reader too, which lists them as left out;
 * - .zip: the files inside, by the same rules.
 */
import { decodeText, readZip } from './zipread.ts';
import { detectDelimiter, parseCatalogueJson, parseRecords, CATALOGUE_FORMAT, type CatalogueActor } from './catalogcsv.ts';
import type { ItemTemplate } from './items.ts';
import { parseNote } from './frontmatter.ts';
import { notesToCatalogue, noteDescription, MAX_NOTES, type NoteFile, type ObsidianOptions } from './obsidian.ts';
import { tableFromRows, tableChars, addCount, NAME_HEADER_WORDS, MAX_TABLE_COLUMNS, type ImportBudget, type ImportTable } from './importtable.ts';
import { readOds, readXlsx, sniffSpreadsheetKind } from './sheetread.ts';
import { markdownTables, noteHasTable } from './mdtable.ts';
import { jsonToTables } from './jsonrecords.ts';
import { htmlTables } from './htmltable.ts';

/** One chosen file (or a file inside a zip). */
export interface InputFile { path: string; bytes: Uint8Array }

export interface RoutedFiles {
  /** Tables to plan and map. */
  tables: ImportTable[];
  /** Markdown notes for the Obsidian notes reader. */
  notes: NoteFile[];
  /** Each note's place in the import (as ImportTable.seq), so a later file wins a duplicate whatever its format. */
  noteSeq: number[];
  /** Catalogue files (the system's own format), parsed, with their place in the import. */
  catalogues: Array<{ path: string; parsed: ReturnType<typeof parseCatalogueJson>; seq: number }>;
  /** Files no reader takes, by name. */
  ignored: string[];
  /** Sheets and tables with a header row and nothing under it (left out: blank templates, a cover tab). */
  emptyTables: number;
  errors: string[];
  /** v0.99.7 (audit): one of the import's limits (bytes, zip entries, cells, characters) stopped a read. */
  tooLarge: boolean;
}

/** The extensions the window offers (the file picker's accept list). */
export const IMPORT_EXTENSIONS = ['.csv', '.tsv', '.txt', '.xlsx', '.ods', '.xls', '.json', '.jsonl', '.ndjson', '.md', '.html', '.htm', '.zip'] as const;
/** The most bytes of files one import reads (what zips unpack to included). */
export const IMPORT_MAX_BYTES = 200 * 1024 * 1024;
/** The most characters of one text file read. */
export const IMPORT_MAX_TEXT = 30_000_000;
/** The most of one Markdown note read (the notes import's limit). */
export const MAX_NOTE = 1024 * 1024;
/** The most cells read from all the files together. */
export const IMPORT_MAX_CELLS = 4_000_000;
/**
 * v0.99.7 (audit): the most characters of table text read from all the files together, counted as the rows' notes
 * hold it (each filled cell with its header). A few KB of spreadsheet can repeat a long cell millions of times.
 */
export const IMPORT_MAX_CHARS = 32_000_000;
/** The most files read from zips in all (the parts of the workbooks inside them included). */
export const MAX_ZIP_ENTRIES = 40_000;

/** v0.99.7 (audit): the limits of one import; `routeFiles` takes lower ones (the tests' small files). */
export interface ImportLimits { bytes: number; text: number; note: number; cells: number; chars: number; zipEntries: number }
export const IMPORT_LIMITS: Readonly<ImportLimits> = Object.freeze({
  bytes: IMPORT_MAX_BYTES, text: IMPORT_MAX_TEXT, note: MAX_NOTE, cells: IMPORT_MAX_CELLS, chars: IMPORT_MAX_CHARS, zipEntries: MAX_ZIP_ENTRIES,
});

/** A size for a message: "200 MB", or bytes below 1 MB (the tests' small limits). */
const sizeText = (n: number) => (n >= 1024 * 1024 ? `${Math.round(n / 1024 / 1024)} MB` : `${n.toLocaleString('en')} bytes`);

const ext = (path: string) => (/\.([a-z0-9]+)$/i.exec(path)?.[1] ?? '').toLowerCase();

function text(bytes: Uint8Array, max = IMPORT_MAX_TEXT): string {
  return bytes.length > max ? decodeText(bytes.subarray(0, max), { truncated: true }) : decodeText(bytes);
}

/** Delimited text as a table (row numbers as in the file, blank rows counted). */
export function delimitedTable(source: string, body: string, tab: boolean, errors: string[]): ImportTable | null {
  const t = body.replace(/^﻿/, '');
  const records = parseRecords(t, tab ? '\t' : detectDelimiter(t), (row) =>
    errors.push(`${source}: a quote (") opened on row ${row} is never closed, so every row after it was read as one cell.`));
  if (!records.length) return null;
  const dense: string[][] = [];
  for (const r of records) dense[r.row - 1] = r.cells;
  for (let i = 0; i < dense.length; i++) dense[i] ??= [];
  return tableFromRows(source, '', dense, errors, 1);
}

/** A note's file name without its folder or ".md". */
const noteName = (path: string) => (path.split('/').pop() ?? path).replace(/\.md$/i, '');

/** Does a note's properties give it a kind (`type` or `sr2e_type`)? */
function noteHasType(body: string): boolean {
  const fm = parseNote(body.slice(0, 70_000), '').frontmatter;
  return Object.keys(fm).some((k) => ['type', 'sr2etype', 'sr2e_type'].includes(k.toLowerCase().replace(/[^a-z0-9_]/g, '')));
}

/**
 * Route the chosen files (zips opened) to their readers. Never throws for bad input. One budget is shared by every
 * file, zip and workbook (rules/importtable.ts `ImportBudget`); `limits` lowers the import's limits.
 */
export async function routeFiles(files: readonly InputFile[], opts: { limits?: Partial<ImportLimits> } = {}): Promise<RoutedFiles> {
  const lim: ImportLimits = { ...IMPORT_LIMITS, ...(opts.limits ?? {}) };
  const out: RoutedFiles = { tables: [], notes: [], noteSeq: [], catalogues: [], ignored: [], emptyTables: 0, errors: [], tooLarge: false };
  let seq = 0;
  // v0.99.7 review (H2), audit: the cells, characters, bytes and zip entries across every file, as each workbook has its own.
  const budget: ImportBudget = { bytes: lim.bytes, entries: lim.zipEntries, cells: lim.cells, chars: lim.chars };
  let cellsTold = false;
  let charsTold = false;
  const addTables = (list: readonly ImportTable[]) => {
    for (const t of list) {
      if (!t.rows.length) { out.emptyTables++; continue; }
      // One column with no name in its header: a tab of notes (a workbook's "Read me"), not a list of things.
      if (t.headers.length < 2 && !NAME_HEADER_WORDS.has(String(t.headers[0] ?? '').toLowerCase().replace(/[^a-z]/g, ''))) { if (out.ignored.length < 200) out.ignored.push(`${t.source}${t.sheet ? ` (${t.sheet})` : ''}`); continue; }
      const where = `${t.source}${t.sheet ? ` (${t.sheet})` : ''}`;
      const n = t.rows.length * Math.max(1, t.headers.length);
      if (n > budget.cells) {
        out.tooLarge = true;
        if (!cellsTold) { cellsTold = true; out.errors.push(`More than ${lim.cells.toLocaleString('en')} cells in all; ${where} and the tables after it were not read.`); }
        // (As the message says: a smaller table after it isn't read either.)
        budget.cells = 0;
        continue;
      }
      let c = tableChars(t);
      if (c > budget.chars) {
        // The rows that fit are read; the rest of the table and the tables after it are not.
        out.tooLarge = true;
        let keep = 0;
        let used = 0;
        while (keep < t.rows.length) { const r = tableChars({ headers: t.headers, rows: [t.rows[keep]!] }); if (used + r > budget.chars) break; used += r; keep++; }
        if (!charsTold) {
          charsTold = true;
          out.errors.push(`More than ${lim.chars.toLocaleString('en')} characters of text in all; ${keep ? `only the first ${keep} rows of ${where} were read, and` : `${where} and`} the tables after it were not read. The files are too large: split them, or leave out repeated or very long cells.`);
        }
        budget.chars = 0;
        if (!keep) continue;
        t.rows = t.rows.slice(0, keep);
        c = used;
      }
      budget.cells -= n;
      budget.chars -= c;
      t.seq = seq;
      out.tables.push(t);
    }
  };
  const one = async (path: string, bytes: Uint8Array, inZip: boolean): Promise<void> => {
    const e = ext(path);
    seq++;
    const base = (path.split('/').pop() ?? '').toLowerCase();
    if (/(^|\/)(\.obsidian|\.trash|__MACOSX)\//.test(path) || /(^|\/)\./.test(path.split('/').pop() ?? '')) return;
    if (e === 'zip') {
      if (inZip) { out.ignored.push(path); return; }
      seq--; // the zip's files take the places, in the zip's order
      // v0.99.7 (audit): the earlier zips used up the entries or bytes: this one isn't opened (0 is none left, not the default).
      if (budget.entries <= 0 || budget.bytes <= 0) {
        out.tooLarge = true;
        out.errors.push(`${path}: not opened; the files before it used up what one import may read (${budget.entries <= 0 ? `${lim.zipEntries.toLocaleString('en')} files from zips` : sizeText(lim.bytes)}).`);
        return;
      }
      const z = await readZip(bytes, {
        // A zip inside is listed as skipped (only one level is opened).
        accept: (p) => IMPORT_EXTENSIONS.some((x) => p.toLowerCase().endsWith(x)),
        maxTotalBytes: budget.bytes, maxEntries: budget.entries,
      });
      for (const err of z.errors.slice(0, 20)) out.errors.push(`${path}: ${err}`);
      if (z.errors.some((x) => /reading stopped/.test(x))) out.tooLarge = true;
      budget.entries -= z.entries.length;
      for (const en of z.entries) { budget.bytes -= en.bytes.length; await one(`${path}/${en.path}`, en.bytes, true); }
      return;
    }
    // The kind a workbook really is (a .xlsx saved by another program as .ods, or the other way round).
    const sniffed = e === 'xlsx' || e === 'ods' ? sniffSpreadsheetKind(bytes) : null;
    if (e === 'xls' || sniffed === 'xls') {
      out.errors.push(`${path}: an old Excel workbook (.xls) can't be read here; save it as .xlsx or .csv and choose that.`);
      return;
    }
    if (e === 'xlsx' || e === 'ods') {
      const xlsx = sniffed === 'xlsx' || sniffed === 'ods' ? sniffed === 'xlsx' : e === 'xlsx';
      const r = xlsx ? await readXlsx(bytes, path, budget) : await readOds(bytes, path, budget);
      if (budget.tooLarge) out.tooLarge = true;
      addTables(r.tables);
      out.errors.push(...r.errors);
      if (!r.tables.length && !r.errors.length) out.errors.push(`${path}: no sheet has anything in it.`);
      return;
    }
    if (e === 'csv' || e === 'tsv' || e === 'txt') {
      // A readme or licence beside the data (a shared folder's) isn't a table.
      if (/^(readme|read me|read_me|licen[cs]e|changelog|changes|notes?)(\.txt)$/.test(base) && e === 'txt') { out.ignored.push(path); return; }
      if (bytes.length > lim.text) out.errors.push(`${path}: only the first ${lim.text.toLocaleString('en')} bytes were read.`);
      const t = delimitedTable(path, text(bytes, lim.text), e === 'tsv', out.errors);
      // A .txt of plain prose reads as one column with no name in its header: not a table.
      if (t && e === 'txt' && t.headers.length < 2 && !NAME_HEADER_WORDS.has(t.headers[0]?.toLowerCase().replace(/[^a-z]/g, '') ?? '')) { out.ignored.push(path); return; }
      if (t) addTables([t]); else out.errors.push(`${path}: nothing in it.`);
      return;
    }
    if (e === 'json' || e === 'jsonl' || e === 'ndjson') {
      const body = text(bytes, lim.text);
      if (body.slice(0, 4096).includes(`"${CATALOGUE_FORMAT}"`)) { out.catalogues.push({ path, parsed: parseCatalogueJson(body), seq }); return; }
      const r = jsonToTables(body, path);
      addTables(r.tables);
      // A list nobody filled in is an empty table, not a problem (as a header-only sheet is).
      const empty = r.errors.filter((x) => / holds no records/.test(x));
      out.emptyTables += empty.length;
      out.errors.push(...r.errors.filter((x) => !empty.includes(x)));
      if (!r.tables.length && !r.errors.length) out.errors.push(`${path}: no list of records in it.`);
      return;
    }
    if (e === 'html' || e === 'htm') {
      // A web page's tables (Google Sheets' "Web page" download: one page per tab, named by the tab).
      // The page's own names (a caption, the heading above) first; one unnamed table takes the page's name (each tab
      // of Google's export is one page named after it).
      const r = htmlTables(text(bytes, lim.text), path);
      const page = (path.split('/').pop() ?? path).replace(/\.html?$/i, '');
      for (const t of r.tables) { t.fromHtml = true; if (!t.sheet && r.tables.length === 1) t.sheet = page; }
      addTables(r.tables);
      out.errors.push(...r.errors);
      return;
    }
    if (e === 'md') {
      if (bytes.length > lim.note) out.errors.push(`${path}: only the first ${lim.note.toLocaleString('en')} bytes of the note were read.`);
      const body = text(bytes, lim.note);
      if (!noteHasType(body) && noteHasTable(body)) {
        const r = markdownTables(body, path, { noteName: noteName(path) });
        // v0.99.7 (audit): a note's table is read as notes are (rules/obsidian.ts): no raw "system.…" columns.
        for (const t of r.tables) t.fromMarkdown = true;
        // One thing written as a stats table: the note's own text (without the table) is its description.
        if (r.tables.length === 1 && r.tables[0]!.rows.length === 1 && !r.tables[0]!.headers.some((h) => /^desc(ription)?$/i.test(h.trim()))) {
          const prose = noteDescription(parseNote(body, '').body.split('\n').filter((l) => !/^\s*\|/.test(l)).join('\n'));
          if (prose && r.tables[0]!.headers.length < MAX_TABLE_COLUMNS) { r.tables[0]!.headers.push('Description'); r.tables[0]!.rows[0]!.cells[r.tables[0]!.headers.length - 1] = prose; }
        }
        addTables(r.tables);
        out.errors.push(...r.errors);
        return;
      }
      out.notes.push({ path, text: body });
      out.noteSeq.push(seq);
      return;
    }
    if (out.ignored.length < 200) out.ignored.push(path);
  };
  for (const f of files) {
    if (f.bytes.length > budget.bytes) { out.tooLarge = true; out.errors.push(`Only the first ${sizeText(lim.bytes)} of files were read.`); break; }
    if (ext(f.path) !== 'zip') budget.bytes -= f.bytes.length;
    await one(f.path.replace(/\\/g, '/'), f.bytes, false);
  }
  if (budget.tooLarge) out.tooLarge = true;
  return out;
}

/** One catalogue, the shape loadCatalogue's `parsed` takes. */
export interface ParsedCatalogue { templates: ItemTemplate[]; kits: unknown[]; actors: CatalogueActor[]; errors: string[] }

/** Fields merged: the later's values win, nested objects merged the same way, the earlier's other fields kept. */
function mergeFields(a: unknown, b: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
  if (isObj(a)) for (const [k, v] of Object.entries(a)) if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') out[k] = v;
  if (isObj(b)) for (const [k, v] of Object.entries(b)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    out[k] = isObj(v) && isObj(out[k]) ? mergeFields(out[k], v) : v;
  }
  return out;
}

/**
 * Several catalogues (the tables', the notes', the catalogue files') as one. A template or actor named twice (same
 * type, name without case) is one entry: the later wins field by field (what it doesn't give is kept from the
 * earlier) and keeps the earlier one's id, so nothing points at a template that is gone. Kits and errors are kept.
 */
export function combineCatalogues(parts: readonly ParsedCatalogue[]): ParsedCatalogue {
  const out: ParsedCatalogue = { templates: [], kits: [], actors: [], errors: [] };
  const tIndex = new Map<string, number>();
  const aIndex = new Map<string, number>();
  for (const p of parts) {
    for (const t of p.templates) {
      const k = `${t.type}\u0000${t.name.trim().toLowerCase()}`;
      const i = tIndex.get(k);
      // The later entry wins field by field; what it doesn't give (a price list's row with only a cost) is kept.
      if (i === undefined) { tIndex.set(k, out.templates.length); out.templates.push(t); } else { const was = out.templates[i]!; out.templates[i] = { ...was, ...t, id: was.id, system: mergeFields(was.system, t.system) }; }
    }
    for (const a of p.actors) {
      const k = `${a.type}\u0000${a.name.trim().toLowerCase()}`;
      const i = aIndex.get(k);
      if (i === undefined) { aIndex.set(k, out.actors.length); out.actors.push(a); } else {
        const was = out.actors[i]!;
        out.actors[i] = { ...was, ...a, system: mergeFields(was.system ?? {}, a.system ?? {}), items: a.items?.length ? a.items : was.items, statBlock: a.statBlock || was.statBlock };
      }
    }
    out.kits.push(...p.kits);
    out.errors.push(...p.errors);
  }
  return out;
}

/** One part of an import (a table's, a note's or a catalogue file's), with its place in it. */
export interface OrderedPart { seq: number; parsed: ParsedCatalogue }

/**
 * The parts as one catalogue, in the order their files were read: a later file's entry wins a duplicate. `duplicates`
 * names each thing that came more than once ("Kestrel Sidearm (weapon)"), for the window's notes.
 */
export function combineInOrder(parts: readonly OrderedPart[]): ParsedCatalogue & { duplicates: string[] } {
  const ordered = [...parts].sort((a, b) => a.seq - b.seq).map((p) => p.parsed);
  const seen = new Map<string, number>();
  for (const p of ordered) {
    for (const t of p.templates) { const k = `${t.name.trim()} (${t.type})`; seen.set(k.toLowerCase(), (seen.get(k.toLowerCase()) ?? 0) + 1); }
    for (const a of p.actors) { const k = `${a.name.trim()} (${a.type === 'vehicle' ? 'vehicle' : a.critter ? 'critter' : a.type})`; seen.set(k.toLowerCase(), (seen.get(k.toLowerCase()) ?? 0) + 1); }
  }
  const duplicates = [...seen.entries()].filter(([, n]) => n > 1).map(([k]) => k);
  return { ...combineCatalogues(ordered), duplicates };
}

/**
 * The notes read one by one (each its own part, so its place in the import counts), with the notes reader's report
 * summed: what each kind made, the notes left out, the values not read, the properties no field uses.
 */
export function readNotesInOrder(routed: Pick<RoutedFiles, 'notes' | 'noteSeq'>, opts: ObsidianOptions, maxNotes = MAX_NOTES) {
  const parts: OrderedPart[] = [];
  const skipped: Array<{ path: string; reason: string }> = [];
  const warnings: string[] = [];
  const unknown: Record<string, number> = {};
  if (routed.notes.length > maxNotes) warnings.push(`Only the first ${maxNotes} notes are read.`);
  routed.notes.slice(0, maxNotes).forEach((note, i) => {
    const r = notesToCatalogue([note], opts);
    parts.push({ seq: routed.noteSeq[i] ?? 0, parsed: r.parsed });
    skipped.push(...r.skipped);
    warnings.push(...r.warnings);
    for (const [k, n] of Object.entries(r.unknownFields)) addCount(unknown, k, n);
  });
  // (What each kind makes is counted after combineInOrder merges duplicates.)
  return { parts, skipped, warnings, unknown, notes: routed.notes.length };
}
