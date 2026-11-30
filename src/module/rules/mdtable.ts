/**
 * v0.99.7: read the pipe tables in a Markdown note (GitHub / Obsidian style) as ImportTables, for notes whose stats
 * sit in a table instead of in properties. Foundry-free; nothing here throws.
 *
 * - A table is a header line, a delimiter line (`|---|:--:|`, outer pipes optional) with as many columns, then body
 *   lines up to a blank line, a heading, a fence or a line with no pipe.
 * - `\|` is a pipe inside a cell; a pipe inside a `code span` or a `[[link|alias]]` (also `[[link\|alias]]`) doesn't
 *   split.
 * - Tables in fenced code (``` / ~~~) and in the frontmatter are ignored. Row numbers are the note's own line numbers.
 * - `sheet` is the nearest heading above the table ('' when none).
 * - A two-column "Stat | Value" table (one thing's stats) becomes a one-row table; see `keyValueTable`.
 */
import { parseNote, atxHeading } from './frontmatter.ts';
import { unlink } from './obsidian.ts';
import { tableFromRows, MAX_TABLE_COLUMNS, MAX_CELL_CHARS, type ImportRead, type ImportTable } from './importtable.ts';

/** v0.99.7: options for `markdownTables`. */
export interface MarkdownTableOptions {
  /** The note's name when it has no `name` property and no `# Heading` (default: the file name of `source`). */
  noteName?: string;
  /** Turn "Stat | Value" tables into one row (default true). */
  keyValue?: boolean;
}

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const DELIM_CELL = /^\s*:?-+:?\s*$/;

/**
 * v0.99.7 (audit): the line's backtick runs (each as long as it goes), by length: where a code span of that many
 * backticks can close. Built once per line, so finding a span's end is a lookup, not a search over the rest of the
 * line for every backtick (quadratic, or worse, on a line of many runs).
 */
class TickRuns {
  private readonly byLen = new Map<number, number[]>();
  constructor(s: string) {
    for (let i = s.indexOf('`'); i >= 0; i = s.indexOf('`', i)) {
      let n = 1;
      while (s[i + n] === '`') n++;
      let list = this.byLen.get(n);
      if (!list) { list = []; this.byLen.set(n, list); }
      list.push(i);
      i += n;
    }
  }

  /** The first run of exactly `n` backticks starting at or after `from`, or −1. */
  next(n: number, from: number): number {
    const list = this.byLen.get(n);
    if (!list) return -1;
    let lo = 0;
    let hi = list.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid]! < from) lo = mid + 1; else hi = mid; }
    return lo < list.length ? list[lo]! : -1;
  }
}

/** The cells of one table line (raw, uncleaned), or null when the line has no pipe that splits. */
function splitRow(line: string): string[] | null {
  const s = line.trim();
  const cells: string[] = [];
  let cur = '';
  let splits = 0;
  let endedOnPipe = false;
  let noLinkEnd = -1;
  let runs: TickRuns | null = null;
  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    endedOnPipe = false;
    if (ch === '\\' && s[i + 1] === '|') { cur += '|'; i += 2; continue; }
    if (ch === '\\' && i + 1 < s.length) { cur += ch + s[i + 1]!; i += 2; continue; }
    if (ch === '`') {
      let n = 1;
      while (s[i + n] === '`') n++;
      const ticks = '`'.repeat(n);
      // The span closes at the next run of exactly as many backticks.
      runs ??= new TickRuns(s);
      const close = runs.next(n, i + n);
      if (close < 0) { cur += ticks; i += n; continue; }
      cur += s.slice(i, close + n).replace(/\\\|/g, '|');
      i = close + n;
      continue;
    }
    if (ch === '[' && s[i + 1] === '[' && noLinkEnd < i + 2) {
      const close = s.indexOf(']]', i + 2);
      if (close >= 0) { cur += s.slice(i, close + 2).replace(/\\\|/g, '|'); i = close + 2; continue; }
      // v0.99.7 (audit): no "]]" after this "[[", so none after a later one: don't look again (quadratic on "[[[[…").
      noLinkEnd = Infinity;
    }
    if (ch === '|') { cells.push(cur); cur = ''; splits++; endedOnPipe = true; i++; continue; }
    cur += ch;
    i++;
  }
  if (splits === 0) return null;
  cells.push(cur);
  if (s.startsWith('|')) cells.shift();
  if (endedOnPipe) cells.pop();
  return cells;
}

/** True when the cells are a delimiter row (`---`, `:--`, `--:`, `:-:`). */
function isDelimiter(cells: string[] | null): boolean {
  return !!cells && cells.length > 0 && cells.every((c) => DELIM_CELL.test(c));
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d{1,7});/g, (m, d: string) => codePoint(Number(d), m))
    .replace(/&#[xX]([0-9a-fA-F]{1,6});/g, (m, h: string) => codePoint(parseInt(h, 16), m))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&');
}

function codePoint(n: number, fallback: string): string {
  if (!Number.isFinite(n) || n <= 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return fallback;
  return n === 0xa0 ? ' ' : String.fromCodePoint(n);
}

/**
 * v0.99.7: one table cell (or heading) as plain text: links to their text, emphasis/code/strike marks dropped,
 * `<br>` to a line break, the common HTML entities decoded, trimmed. Not a Markdown engine.
 */
export function cleanCell(raw: string): string {
  // v0.99.7 (audit): no cell is longer than a table keeps (tableFromRows' limit), and each step below is linear.
  let s = String(raw ?? '');
  if (s.length > MAX_CELL_CHARS * 2) s = s.slice(0, MAX_CELL_CHARS * 2);
  // Code spans: keep their text untouched by the other rules.
  const codes: string[] = [];
  s = codeSpansOut(s, (body) => {
    codes.push(body.trim());
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = unlink(s);
  s = emphasisOut(s, '**', false);
  s = emphasisOut(s, '__', true);
  s = emphasisOut(s, '~~', false);
  s = s
    .replace(/\*(?=\S)([^*]*?\S)\*/g, '$1')
    .replace(/(^|[^\w])_(?=\S)([^_]*?\S)_(?![\w])/g, '$1$2');
  s = s.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => codes[Number(i)] ?? '');
  s = decodeEntities(s);
  return s.split('\n').map((l) => l.trim()).join('\n').trim();
}

const isWordChar = (c: string | undefined) => c !== undefined && /\w/.test(c);
const isNonSpace = (c: string | undefined) => c !== undefined && /\S/.test(c);

/**
 * Code spans replaced, as /(`+)([\s\S]*?[^`])\1(?!`)/g does: from a run of backticks (or the first part of it, when no
 * run as long closes it) to the next run of exactly as many, with at least one character between that ends in no
 * backtick. Each run is tried once, as an opening with each length it can give, longest first.
 */
function codeSpansOut(s: string, replace: (body: string) => string): string {
  if (s.indexOf('`') < 0) return s;
  const runs = new TickRuns(s);
  let out = '';
  let last = 0;
  for (let p = s.indexOf('`'); p >= 0; p = s.indexOf('`', p)) {
    let r = 1;
    while (s[p + r] === '`') r++;
    let done = false;
    for (let L = r; L >= 1 && !done; L--) {
      // The body runs from p + L to the closing run; it ends in a non-backtick, so the run starts after one.
      const q = runs.next(L, p + L + 1);
      if (q < 0) continue;
      out += s.slice(last, p) + replace(s.slice(p + L, q));
      last = q + L;
      p = q + L;
      done = true;
    }
    // (A run that opens nothing: neither does any part of it, so the search goes on after it.)
    if (!done) p += r;
  }
  return out + s.slice(last);
}

/**
 * `mark…mark` (`**`, `__`, `~~`) as its text, as /mark(?=\S)([\s\S]*?\S)mark/g does (for `__`, with
 * /(^|[^\w])__(?=\S)([\s\S]*?\S)__(?![\w])/g: not inside a word), in one pass: where a closing mark may stand is
 * worked out once, from the end.
 */
function emphasisOut(s: string, mark: string, flank: boolean): string {
  if (s.indexOf(mark) < 0) return s;
  const n = s.length;
  const L = mark.length;
  // next[k]: the first place at or after k where a closing mark may stand (after a non-space; for `__` not before a word character).
  const next = new Int32Array(n + 2).fill(-1);
  for (let k = n - L; k >= 0; k--) {
    const ok = s.startsWith(mark, k) && isNonSpace(s[k - 1]) && !(flank && isWordChar(s[k + L]));
    next[k] = ok ? k : next[k + 1]!;
  }
  const closeAfter = (q: number): number => {
    if (!s.startsWith(mark, q) || !isNonSpace(s[q + L])) return -1;
    const k = q + L + 1;
    return k <= n ? next[k]! : -1;
  };
  let out = '';
  let last = 0;
  let p = 0;
  while (p < n) {
    let q = -1;
    let j = -1;
    if (!flank) { j = closeAfter(p); q = p; }
    else {
      if (p === 0) { j = closeAfter(0); q = 0; }
      if (j < 0 && !isWordChar(s[p])) { j = closeAfter(p + 1); q = p + 1; }
    }
    if (j < 0) { p++; continue; }
    out += s.slice(last, q) + s.slice(q + L, j);
    last = j + L;
    p = j + L;
  }
  return out + s.slice(last);
}

const KV_KEYS = new Set(['stat', 'stats', 'property', 'properties', 'field', 'fields', 'key', 'attribute', 'attributes', 'statistic']);
const KV_VALUES = new Set(['value', 'values', 'rating', '']);
const normWord = (s: string): string => s.toLowerCase().replace(/[^a-z]/g, '');

/**
 * v0.99.7: a two-column table that lists one thing's stats ("Stat | Value", "Property | Value", "Field | Value"; or
 * a header that is itself a pair, like "Damage | 9M", with ≥3 pairs in all) as a one-row table: the keys become the
 * headers ("Name" first, filled with `name`, when no key is a name) and the values the row. Null for any other table.
 * A header counts as a pair when its second cell has a digit in it ("9M", "750¥"), so "Name | Cost" is left alone.
 * A repeated key keeps its first value.
 */
export function keyValueTable(t: ImportTable, name: string): ImportTable | null {
  if (!t || t.headers.length !== 2) return null;
  const [h0 = '', h1 = ''] = t.headers;
  let pairs: { k: string; v: string; row: number }[];
  if (KV_KEYS.has(normWord(h0)) && KV_VALUES.has(normWord(h1))) {
    pairs = t.rows.map((r) => ({ k: r.cells[0] ?? '', v: r.cells[1] ?? '', row: r.row }));
  } else if (h0 !== '' && /\d/.test(h1) && !/\d/.test(h0) && t.rows.length >= 2) {
    pairs = [{ k: h0, v: h1, row: t.headRow }, ...t.rows.map((r) => ({ k: r.cells[0] ?? '', v: r.cells[1] ?? '', row: r.row }))];
  } else {
    return null;
  }
  const keys: string[] = [];
  const values: string[] = [];
  const seen = new Set<string>();
  let nameAt = -1;
  for (const p of pairs) {
    const k = p.k.trim();
    if (!k) continue;
    const low = k.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    if (low === 'name') nameAt = keys.length;
    keys.push(k);
    values.push(p.v);
  }
  if (!keys.length) return null;
  if (nameAt < 0) { keys.unshift('Name'); values.unshift(name); } else if (!values[nameAt]) values[nameAt] = name;
  const errors: string[] = [];
  const firstRow = pairs.find((p) => p.k.trim())?.row ?? t.headRow;
  const out = tableFromRows(t.source, t.sheet, [keys.slice(0, MAX_TABLE_COLUMNS + 1), values], errors, firstRow - 1);
  if (!out) return null;
  out.headRow = t.headRow;
  return out;
}

/** v0.99.7: cheap check: does the text have a pipe table outside fenced code (and outside the frontmatter)? */
export function noteHasTable(text: string): boolean {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  if (lines[0]?.replace(/^﻿/, '').trimEnd() === '---') {
    let close = -1;
    for (let j = 1; j < lines.length; j++) { const t = lines[j]!.trimEnd(); if (t === '---' || t === '...') { close = j; break; } }
    if (close > 0) i = close + 1;
  }
  let fence: { ch: string; n: number } | null = null;
  let prev: string | null = null;
  for (; i < lines.length; i++) {
    const line = lines[i]!;
    const f = FENCE.exec(line);
    if (f) {
      const mark = f[1]!;
      if (!fence) fence = { ch: mark[0]!, n: mark.length };
      else if (mark[0] === fence.ch && mark.length >= fence.n && line.trim() === mark) fence = null;
      prev = null;
      continue;
    }
    if (fence) continue;
    if (prev !== null && line.includes('-')) {
      const d = splitRow(line);
      const h = splitRow(prev);
      if (h && isDelimiter(d) && d!.length === h.length) return true;
    }
    prev = line.includes('|') ? line : null;
  }
  return false;
}

/**
 * v0.99.7: every pipe table in a Markdown note, as ImportTables. `source` names the note ("Book.zip/Weapons.md").
 * Row numbers are the note's line numbers (headRow = the header line). Frontmatter problems are not reported here
 * (the properties reader reports them).
 */
export function markdownTables(text: string, source: string, opts: MarkdownTableOptions = {}): ImportRead {
  const errors: string[] = [];
  const tables: ImportTable[] = [];
  let src = typeof text === 'string' ? text : '';
  if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);
  src = src.replace(/\r\n?/g, '\n');
  const all = src.split('\n');
  const note = parseNote(src, opts.noteName ?? source);
  const bodyLines = note.body.split('\n');
  const offset = Math.max(0, all.length - bodyLines.length);
  const fmName = note.frontmatter['name'] ?? note.frontmatter['Name'];
  const name = typeof fmName === 'string' || typeof fmName === 'number' ? cleanCell(String(fmName)) : note.title;

  let fence: { ch: string; n: number } | null = null;
  let sheet = '';
  for (let i = 0; i < bodyLines.length; i++) {
    const line = bodyLines[i]!;
    const f = FENCE.exec(line);
    if (f) {
      const mark = f[1]!;
      if (!fence) fence = { ch: mark[0]!, n: mark.length };
      else if (mark[0] === fence.ch && mark.length >= fence.n && line.trim() === mark) fence = null;
      continue;
    }
    if (fence) continue;
    const h = atxHeading(line);
    if (h) { sheet = cleanCell(h.text); continue; }
    if (!line.includes('|') || i + 1 >= bodyLines.length) continue;
    const head = splitRow(line);
    if (!head) continue;
    const delim = splitRow(bodyLines[i + 1]!);
    if (!isDelimiter(delim) || delim!.length !== head.length) continue;

    const width = head.length;
    const rows: string[][] = [head.map(cleanCell)];
    if (!rows[0]!.some((c) => c !== '')) continue;
    let j = i + 2;
    for (; j < bodyLines.length; j++) {
      const b = bodyLines[j]!;
      if (b.trim() === '' || FENCE.test(b) || atxHeading(b)) break;
      const cells = splitRow(b);
      if (!cells) break;
      const row = cells.slice(0, width).map(cleanCell);
      while (row.length < width) row.push('');
      rows.push(row);
    }
    // rows[0] is line i, rows[k] (k ≥ 1) is line i+1+k; tableFromRows numbers rows[k] as firstRow + k, so number
    // the header separately and shift the body past the delimiter line.
    const headLine = offset + i + 1;
    const t = tableFromRows(source, sheet, rows, errors, headLine + 1);
    if (t) {
      t.headRow = headLine;
      if (t.headers.length) {
        let out: ImportTable = t;
        if (opts.keyValue !== false) out = keyValueTable(t, name) ?? t;
        tables.push(out);
      }
    }
    i = j - 1;
  }
  return { tables, errors };
}
