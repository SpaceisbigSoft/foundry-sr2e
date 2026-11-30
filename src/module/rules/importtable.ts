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
  const where = sheet ? `${source} (${sheet})` : source;
  let headers = (rows[h] ?? []).map(clean);
  while (headers.length && headers[headers.length - 1] === '') headers.pop();
  if (headers.length > MAX_TABLE_COLUMNS) {
    errors.push(`${where}: more than ${MAX_TABLE_COLUMNS} columns; only the first ${MAX_TABLE_COLUMNS} were read.`);
    headers = headers.slice(0, MAX_TABLE_COLUMNS);
  }
  const body: DelimitedRecord[] = [];
  for (let i = h + 1; i < rows.length; i++) {
    const cells = (rows[i] ?? []).slice(0, headers.length).map(clean);
    if (!cells.some((c) => c !== '')) continue;
    if (body.length >= MAX_TABLE_ROWS) { errors.push(`${where}: more than ${MAX_TABLE_ROWS} rows; only the first ${MAX_TABLE_ROWS} were read.`); break; }
    body.push({ cells, row: firstRow + i });
  }
  return { source, sheet, headers, rows: body, headRow: firstRow + h };
}
