/**
 * v0.99.7: the shape every reader of "Import a file…" produces. A spreadsheet's sheet, a CSV file, a Markdown table
 * or a JSON list each become one ImportTable: a header row and body rows, with the row numbers the user would see
 * in their own file. The column mapping (rules/importmap.ts) and the table reader (rules/catalogcsv.ts
 * `recordsToTemplates`) take it from there. Foundry-free.
 */
import type { DelimitedRecord } from './catalogcsv.ts';

export interface ImportTable {
  /** Where it came from, as the user knows it: "gear.xlsx", "Book.zip/Weapons.md". */
  source: string;
  /** The sheet's tab name, the heading above a Markdown table, or a JSON key ("Weapons"); '' when there is none. */
  sheet: string;
  /** The header row's cells (trimmed; may hold blanks). */
  headers: string[];
  /** The body rows, each with its row number in the user's file (the header row counts). */
  rows: DelimitedRecord[];
  /** The header row's own number (1 for a CSV file; the line of a Markdown table's header). */
  headRow: number;
  /** A sheet hidden in its workbook (read, but left unticked in the window). */
  hidden?: boolean;
  /** v0.99.7: the place of its file in the import (rules/importfile.ts), so a later file's entry wins a duplicate. */
  seq?: number;
  /** From a web page: its cells are text already (the HTML reader decoded their entities). */
  fromHtml?: boolean;
  /** v0.99.7 (audit): a table in a Markdown note: its rows are read as notes are (no raw `system.…` columns). */
  fromMarkdown?: boolean;
}

/**
 * v0.99.7 (audit): what one import may still read, shared by every reader and decremented as they go: the bytes
 * unpacked (zips and the workbooks inside them), the files taken out of zips, the cells, and the characters (cell
 * text, as the rows' notes will hold it). `tooLarge` is set when a limit stopped a read.
 */
export interface ImportBudget { bytes: number; entries: number; cells: number; chars: number; tooLarge?: boolean }

/**
 * v0.99.7 (audit): `o[k] += n` for a count keyed by data ("constructor", "__proto__" and the like are counted as
 * the names they are, never read from or written through the object's prototype).
 */
export function addCount(o: Record<string, number>, k: string, n: number): void {
  const was = Object.hasOwn(o, k) ? o[k]! : 0;
  Object.defineProperty(o, k, { value: was + n, writable: true, enumerable: true, configurable: true });
}

/**
 * v0.99.7 (audit): about how many characters a table's rows become as notes: each filled cell's text, its header
 * (a note repeats it on every row) and a few for the quotes. What the character budget counts.
 */
export function tableChars(t: Pick<ImportTable, 'headers' | 'rows'>): number {
  const head = t.headers.map((h) => String(h ?? '').length + 8);
  let n = 0;
  for (const r of t.rows) {
    n += 40;
    for (let i = 0; i < r.cells.length; i++) { const c = r.cells[i]; if (c) n += c.length + (head[i] ?? 8); }
  }
  return n;
}

/** Header words that name things, in the languages people write their sheets in (compared without case or accents). */
export const NAME_HEADER_WORDS: ReadonlySet<string> = new Set(['name', 'itemname', 'item', 'title', 'nombre', 'nom', 'nome', 'bezeichnung', 'gegenstand', 'artikel', 'objeto', 'objet', 'naam']);

const bare = (s: string) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * v0.99.7 (the corpus): which of the first rows is the header. A sheet often has a title ("Pell's gear list, updated
 * May") or a merged heading above its header: a row with only its first cell filled, no name word in it, and a
 * blank row or a wider row under it. So the header is the first of the first 10 filled rows that isn't one (else the
 * first filled row); a later one of them with a name word in it ("Name",
 * "Item", "Nombre") and more cells filled, within the next two rows, wins (a short note row above the real header).
 */
export function headerRowIndex(rows: readonly (readonly unknown[])[], start: number): number {
  const filled = (r: readonly unknown[] | undefined) => (r ?? []).filter((c) => String(c ?? '').trim() !== '').length;
  const look: number[] = [];
  for (let i = start; i < rows.length && look.length < 10; i++) if (filled(rows[i]) > 0) look.push(i);
  if (!look.length) return start;
  // A title: one cell filled, in the first column (as a merged title row is).
  // It counts as one only when something says a header comes later: a blank row under it, or a later row with a name
  // word in it (a one-column header over wider rows is kept).
  const hasName = (i: number) => (rows[i] ?? []).some((c) => NAME_HEADER_WORDS.has(bare(String(c ?? ''))));
  const nameLater = (i: number) => look.some((j) => j > i && hasName(j));
  // (A row with a name word is never a title: a one-column list headed "Name".)
  const nextWide = (i: number) => { const j = look.find((x) => x > i); return j !== undefined && filled(rows[j]) >= 2; };
  const title = (i: number) => filled(rows[i]) === 1 && !hasName(i) && String((rows[i] ?? [])[0] ?? '').trim() !== ''
    && (filled(rows[i + 1]) === 0 || nameLater(i) || nextWide(i));
  const first = look.find((i) => !title(i)) ?? look[0]!;
  const near = look.slice(look.indexOf(first) + 1, look.indexOf(first) + 3);
  const named = near.find((i) => filled(rows[i]) > filled(rows[first]) && hasName(i));
  const firstNamed = hasName(first);
  return named !== undefined && !firstNamed ? named : first;
}

/** What a reader gives back: the tables it found and the problems it met (it never throws for bad input). */
export interface ImportRead {
  tables: ImportTable[];
  errors: string[];
}

/** The most rows one table keeps (a big catalogue is a few thousand; more is cut with an error). */
export const MAX_TABLE_ROWS = 20_000;
/** The most columns one table keeps. */
export const MAX_TABLE_COLUMNS = 200;
/** The most characters one cell keeps. */
export const MAX_CELL_CHARS = 20_000;

/**
 * Turn plain rows (the first holding the headers) into an ImportTable: blank leading rows skipped, cells trimmed and
 * capped, rows with nothing in them dropped, and the row and column limits applied (reported in `errors`).
 * `firstRow` is the number of `rows[0]` in the user's file.
 */
export function tableFromRows(source: string, sheet: string, rows: readonly (readonly unknown[])[], errors: string[], firstRow = 1): ImportTable | null {
  const clean = (c: unknown): string => {
    const s = String(c ?? '').trim();
    return s.length > MAX_CELL_CHARS ? s.slice(0, MAX_CELL_CHARS) : s;
  };
  let h = 0;
  while (h < rows.length && !(rows[h] ?? []).some((c) => clean(c) !== '')) h++;
  if (h >= rows.length) return null;
  h = headerRowIndex(rows, h);
  const where = sheet ? `${source} (${sheet})` : source;
  let headers = (rows[h] ?? []).map(clean);
  while (headers.length && headers[headers.length - 1] === '') headers.pop();
  if (headers.length > MAX_TABLE_COLUMNS) {
    errors.push(`${where}: more than ${MAX_TABLE_COLUMNS} columns; only the first ${MAX_TABLE_COLUMNS} were read.`);
    headers = headers.slice(0, MAX_TABLE_COLUMNS);
  }
  const body: DelimitedRecord[] = [];
  const headNorm = headers.map((x) => bare(x));
  for (let i = h + 1; i < rows.length; i++) {
    const cells = (rows[i] ?? []).slice(0, headers.length).map(clean);
    if (!cells.some((c) => c !== '')) continue;
    // v0.99.7 (the owner's master tables): the header repeated above each section of a long sheet isn't a row.
    const same = cells.filter((c, k) => c !== '' && headNorm[k] !== '' && bare(c) === headNorm[k]).length;
    if (same >= 2 && same >= cells.filter((c) => c !== '').length * 0.6) continue;
    if (body.length >= MAX_TABLE_ROWS) { errors.push(`${where}: more than ${MAX_TABLE_ROWS} rows; only the first ${MAX_TABLE_ROWS} were read.`); break; }
    body.push({ cells, row: firstRow + i });
  }
  return { source, sheet, headers, rows: body, headRow: firstRow + h };
}
