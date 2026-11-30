/**
 * v0.99.7: read generic JSON (someone's own database export, not the system's catalogue format) as ImportTables.
 * Foundry-free; nothing here throws.
 *
 * Shapes understood:
 * - a list of objects → one table (sheet '');
 * - an object whose values are lists of objects → one table per key (sheet = the key: "Weapons");
 * - one list under a wrapper key (`items`, `data`, `rows`, `records`, `entries`, `results`, `templates`) → that list
 *   (sheet ''); a wrapper holding an object of lists (`{data: {weapons: [...]}}`) → one table per inner key;
 * - a single object with a `name` / `Name` key → one row;
 * - JSON Lines (one object per line), when the whole text is not one JSON value.
 *
 * Headers are the union of the records' keys in first-seen order; nested objects flatten to dotted headers
 * (`damage.power`, `system.damage.power`), at most 4 levels deep (the `system` level itself doesn't count, so Foundry
 * exports keep their `system.*` paths); deeper objects become JSON text. Lists of plain values are joined with ", ",
 * lists holding objects become JSON text; null is blank, booleans "true"/"false".
 *
 * Row numbers: for JSON the header row is 1 and record k (1-based) is row k + 1, so "row 5" is the 4th record.
 * For JSON Lines there is no header line: headRow is 0 and each row is its line number in the file.
 */
import { tableFromRows, MAX_TABLE_ROWS, MAX_TABLE_COLUMNS, type ImportRead, type ImportTable } from './importtable.ts';

/** v0.99.7: the largest JSON text read (characters). */
export const MAX_JSON_CHARS = 30 * 1024 * 1024;
/** v0.99.7: the deepest a header path goes (not counting a `system` segment). */
export const MAX_FLATTEN_DEPTH = 4;
/** v0.99.7: the keys that hold "the list" in a wrapped export. */
export const WRAPPER_KEYS = ['items', 'data', 'rows', 'records', 'entries', 'results', 'templates'] as const;

const UNSAFE_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** v0.99.7: JSON.parse that drops `__proto__`, `prototype` and `constructor` keys. Throws like JSON.parse. */
export function safeJsonParse(text: string): unknown {
  return JSON.parse(text, (k, v) => (UNSAFE_KEYS.has(k) ? undefined : v));
}

/** A list holding at least one object, or null. */
function recordsOf(v: unknown): Obj[] | null {
  if (!Array.isArray(v)) return null;
  const objs = v.filter(isObj);
  return objs.length ? objs : null;
}

/** One value as a cell. */
function cellText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return v;
  if (typeof v === 'bigint') return String(v);
  if (Array.isArray(v)) {
    if (v.some((x) => typeof x === 'object' && x !== null)) return stringify(v);
    return v.map(cellText).filter((s) => s !== '').join(', ');
  }
  if (isObj(v)) return Object.keys(v).length ? stringify(v) : '';
  return '';
}

function stringify(v: unknown): string {
  try { return JSON.stringify(v) ?? ''; } catch { return ''; }
}

/** Flatten one record into header → cell. */
function flatten(rec: Obj, out: Map<string, string>, prefix = '', depth = 0): void {
  for (const k of Object.keys(rec)) {
    if (UNSAFE_KEYS.has(k)) continue;
    const v = rec[k];
    const key = prefix ? `${prefix}.${k}` : k;
    // The `system` segment (at any level) doesn't count towards the depth.
    const d = k === 'system' ? depth : depth + 1;
    if (isObj(v) && Object.keys(v).length) {
      if (d >= MAX_FLATTEN_DEPTH) out.set(key, stringify(v));
      else flatten(v, out, key, d);
    } else {
      out.set(key, cellText(v));
    }
  }
}

/** Records to a table. `lines` (JSON Lines) gives each record's line number; otherwise record k is row k + 1. */
function recordsTable(source: string, sheet: string, recs: Obj[], errors: string[], lines?: number[]): ImportTable | null {
  const where = sheet ? `${source} (${sheet})` : source;
  const headers: string[] = [];
  const index = new Map<string, number>();
  const flat: Map<string, string>[] = [];
  const take = Math.min(recs.length, MAX_TABLE_ROWS + 1);
  for (let i = 0; i < take; i++) {
    const m = new Map<string, string>();
    flatten(recs[i]!, m);
    for (const k of m.keys()) {
      if (index.has(k)) continue;
      if (headers.length > MAX_TABLE_COLUMNS) continue; // tableFromRows reports the cut
      index.set(k, headers.length);
      headers.push(k);
    }
    flat.push(m);
  }
  if (!headers.length) { errors.push(`${where}: the records have no fields.`); return null; }
  const rows: string[][] = [headers];
  for (const m of flat) {
    const r = new Array<string>(headers.length).fill('');
    for (const [k, v] of m) { const at = index.get(k); if (at !== undefined) r[at] = v; }
    rows.push(r);
  }
  const t = tableFromRows(source, sheet, rows, errors, lines ? 0 : 1);
  if (!t) return null;
  if (lines) {
    t.headRow = 0;
    for (const r of t.rows) r.row = lines[r.row - 1] ?? r.row;
  }
  return t;
}

/**
 * The offset of the first syntax error in `text` (a small JSON checker, for engines whose message gives no position),
 * or -1 when none is found.
 */
function errorOffset(text: string): number {
  let i = 0;
  const ws = (): void => { while (i < text.length && (text[i] === ' ' || text[i] === '\t' || text[i] === '\n' || text[i] === '\r')) i++; };
  const fail = (): never => { throw i; };
  const lit = (w: string): void => { if (text.startsWith(w, i)) i += w.length; else fail(); };
  const str = (): void => {
    i++;
    for (;;) {
      if (i >= text.length) fail();
      const c = text.charCodeAt(i);
      if (c === 34) { i++; return; }
      if (c < 32) fail();
      if (c === 92) {
        const e = text[i + 1] ?? '';
        if (e === 'u') { if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) { i++; fail(); } i += 6; continue; }
        if (!'"\\/bfnrt'.includes(e) || !e) { i++; fail(); }
        i += 2;
        continue;
      }
      i++;
    }
  };
  const num = (): void => {
    const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i, i + 400));
    if (!m) fail();
    i += m![0].length;
  };
  const value = (): void => {
    ws();
    const c = text[i];
    if (c === '{') {
      i++; ws();
      if (text[i] === '}') { i++; return; }
      for (;;) {
        ws();
        if (text[i] !== '"') fail();
        str(); ws();
        if (text[i] !== ':') fail();
        i++; value(); ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return; }
        fail();
      }
    }
    if (c === '[') {
      i++; ws();
      if (text[i] === ']') { i++; return; }
      for (;;) {
        value(); ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return; }
        fail();
      }
    }
    if (c === '"') return str();
    if (c === 't') return lit('true');
    if (c === 'f') return lit('false');
    if (c === 'n') return lit('null');
    return num();
  };
  try {
    value(); ws();
    return i < text.length ? i : -1;
  } catch (e) {
    return typeof e === 'number' ? e : -1;
  }
}

/** Where in the text a JSON.parse error happened, as "line L, column C", or ''. */
function errorWhere(text: string, message: string): string {
  const lc = /line (\d+) column (\d+)/i.exec(message);
  if (lc) return `line ${lc[1]}, column ${lc[2]}`;
  const p = /position (\d+)/i.exec(message);
  const pos = p ? Math.min(Number(p[1]), text.length) : errorOffset(text);
  if (pos < 0) return '';
  let line = 1;
  let col = 1;
  for (let i = 0; i < pos; i++) { if (text.charCodeAt(i) === 10) { line++; col = 1; } else col++; }
  return `line ${line}, column ${col}`;
}

/** JSON Lines: every non-blank line one object; null when the text isn't that. */
function jsonLines(text: string): { recs: Obj[]; lines: number[] } | null {
  const all = text.split('\n');
  const recs: Obj[] = [];
  const lines: number[] = [];
  for (let i = 0; i < all.length; i++) {
    const s = all[i]!.trim();
    if (!s) continue;
    if (s[0] !== '{') return null;
    let v: unknown;
    try { v = safeJsonParse(s); } catch { return null; }
    if (!isObj(v)) return null;
    recs.push(v);
    lines.push(i + 1);
  }
  return recs.length ? { recs, lines } : null;
}

/** One table per key of `o` whose value is a list of objects (sheet = the key). */
function tablesByKey(source: string, o: Obj, errors: string[]): ImportTable[] {
  const out: ImportTable[] = [];
  for (const k of Object.keys(o)) {
    const recs = recordsOf(o[k]);
    if (!recs) continue;
    const t = recordsTable(source, k, recs, errors);
    if (t) out.push(t);
  }
  return out;
}

/**
 * v0.99.7: generic JSON as ImportTables (see the file's notes for the shapes, headers and row numbers). Problems —
 * too large, not JSON, no list of records — are in `errors`.
 */
export function jsonToTables(text: string, source: string): ImportRead {
  const errors: string[] = [];
  const tables: ImportTable[] = [];
  let src = typeof text === 'string' ? text : '';
  if (src.length > MAX_JSON_CHARS) {
    errors.push(`${source}: the file is larger than ${MAX_JSON_CHARS / 1024 / 1024} MB; it was not read.`);
    return { tables, errors };
  }
  if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);
  src = src.replace(/\r\n?/g, '\n');
  if (!src.trim()) { errors.push(`${source}: the file is empty.`); return { tables, errors }; }

  let data: unknown;
  try {
    data = safeJsonParse(src);
  } catch (e) {
    const jl = jsonLines(src);
    if (jl) {
      const t = recordsTable(source, '', jl.recs, errors, jl.lines);
      if (t) tables.push(t);
      return { tables, errors };
    }
    const msg = String((e as Error)?.message ?? e).replace(/\s+/g, ' ').slice(0, 200);
    const at = errorWhere(src, msg);
    errors.push(`${source}: not valid JSON${at ? ` at ${at}` : ''} (${msg}).`);
    return { tables, errors };
  }

  if (Array.isArray(data)) {
    const recs = recordsOf(data);
    if (!recs) { errors.push(`${source}: the list holds no records (objects).`); return { tables, errors }; }
    const t = recordsTable(source, '', recs, errors);
    if (t) tables.push(t);
    return { tables, errors };
  }
  if (!isObj(data)) { errors.push(`${source}: the file holds a single value, not records.`); return { tables, errors }; }

  const keys = Object.keys(data);
  const listKeys = keys.filter((k) => recordsOf(data[k]));
  const wrapper = keys.find((k) => (WRAPPER_KEYS as readonly string[]).includes(k.toLowerCase()));

  // (c) the one list sits under a wrapper key.
  if (wrapper && listKeys.length === 1 && listKeys[0] === wrapper) {
    const t = recordsTable(source, '', recordsOf(data[wrapper])!, errors);
    if (t) tables.push(t);
    return { tables, errors };
  }
  // (c) a wrapper holding an object of lists: {data: {weapons: [...]}}.
  if (wrapper && listKeys.length === 0 && isObj(data[wrapper])) {
    const inner = data[wrapper] as Obj;
    const innerTables = tablesByKey(source, inner, errors);
    if (innerTables.length) return { tables: innerTables, errors };
    if ('name' in inner || 'Name' in inner) {
      const t = recordsTable(source, '', [inner], errors);
      if (t) tables.push(t);
      return { tables, errors };
    }
  }
  // (b) an object of lists.
  if (listKeys.length) return { tables: tablesByKey(source, data, errors), errors };
  // (d) one record.
  if ('name' in data || 'Name' in data) {
    const t = recordsTable(source, '', [data], errors);
    if (t) tables.push(t);
    return { tables, errors };
  }
  errors.push(`${source}: no list of records was found (expected a list of objects, or an object holding such lists).`);
  return { tables, errors };
}
