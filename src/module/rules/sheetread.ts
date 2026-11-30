/**
 * v0.99.7: read spreadsheet files for "Import a file…": Excel workbooks (.xlsx, as Excel, Google Sheets and
 * LibreOffice save them) and OpenDocument spreadsheets (.ods). Each sheet with something in it becomes one
 * ImportTable (rules/importtable.ts), named by its tab, in workbook order, with the sheet's own row numbers.
 *
 * Pure: no Foundry, no DOM, no packages, so it runs in browsers and in Node 18+ tests. Both formats are ZIP
 * archives (rules/zipread.ts) of XML parts; the XML is read by the small tokenizer below (`xmlEvents`), which is
 * linear, bounded, and never expands entities other than the five built-in ones and character references.
 * Nothing here throws for bad input: problems come back as plain-English strings beginning with the file's name.
 */
import { readZip, decodeText, ZIP_DEFAULT_MAX_ENTRIES } from './zipread.ts';
import { tableFromRows, MAX_TABLE_COLUMNS, MAX_TABLE_ROWS, MAX_CELL_CHARS, type ImportBudget, type ImportRead, type ImportTable } from './importtable.ts';

/** v0.99.7: the most uncompressed bytes read from one spreadsheet file. */
export const SHEET_MAX_TOTAL_BYTES = 50 * 1024 * 1024;
/** v0.99.7: the most tokenizer events (tags and text runs) read from one XML part. */
export const XML_DEFAULT_MAX_EVENTS = 20_000_000;

/** v0.99.7 review (H2): the most cells one workbook gives, all its sheets together. */
export const SHEET_MAX_CELLS = 4_000_000;
/** The most sheets one workbook gives. */
export const MAX_SHEETS = 100;
/**
 * v0.99.7 (audit): the most characters of cell text one workbook gives, all its sheets together. Repeated rows and
 * cells (.ods) and shared strings (.xlsx) let a file of a few KB name gigabytes of text; they are counted as read.
 */
export const SHEET_MAX_CHARS = 32_000_000;
/** The most characters gathered for one cell (tableFromRows keeps 20 000; the rest of a longer one is dropped as read). */
const MAX_GATHER = MAX_CELL_CHARS * 2;

/** Columns kept per row: one more than a table keeps, so tableFromRows can report the limit. */
const COL_LIMIT = MAX_TABLE_COLUMNS + 1;
/** Non-empty rows kept per sheet: the header, the most body rows a table keeps, and one more to trip its limit. */
const ROW_BUDGET = MAX_TABLE_ROWS + 2;
/** The most row numbers one sheet may span (the size of the dense row array handed to tableFromRows). */
const MAX_DENSE_ROWS = 1_048_576;
/** The most spaces one `<text:s text:c="…">` gives. */
const MAX_SPACE_RUN = 1000;

const EMPTY_ROW: readonly string[] = Object.freeze([]);

// ===================================================================== XML tokenizer

/**
 * v0.99.7: one thing the tokenizer met. `attrs` is keyed by the attribute's qualified name ("table:name") with
 * entities decoded; `local` is the tag's name without its prefix ("x:row" → "row"). A self-closing tag gives an
 * `open` (selfClosing true) followed at once by its `close`. CDATA sections come as text (not entity-decoded).
 */
export type XmlEvent =
  | { kind: 'open'; name: string; local: string; attrs: Map<string, string>; selfClosing: boolean }
  | { kind: 'close'; name: string; local: string }
  | { kind: 'text'; text: string };

interface XmlHandler {
  /** Return false to stop reading. */
  open?(local: string, attrs: Map<string, string>, name: string, selfClosing: boolean): boolean | void;
  close?(local: string, name: string): boolean | void;
  text?(text: string): boolean | void;
}

/**
 * v0.99.7: tokenize XML into events, for the tests and for anyone who wants the raw stream. Skips `<?…?>`,
 * comments and the DOCTYPE (an internal subset's entity declarations are ignored, never expanded); keeps CDATA
 * text. Tolerant: a stray "<" that starts no tag is text, mismatched closing tags are passed on as they are, an
 * unknown entity is left as written. Stops at `max` events (default 20 million) or at damage it cannot step
 * over (an unclosed tag, comment or quoted value), reporting it in `error`.
 */
export function xmlEvents(xml: string, max = XML_DEFAULT_MAX_EVENTS): { events: XmlEvent[]; error: string | null } {
  const events: XmlEvent[] = [];
  const { error } = scanXml(String(xml ?? ''), {
    open: (local, attrs, name, selfClosing) => { events.push({ kind: 'open', name, local, attrs, selfClosing }); },
    close: (local, name) => { events.push({ kind: 'close', name, local }); },
    text: (text) => { events.push({ kind: 'text', text }); },
  }, max);
  return { events, error };
}

const localName = (name: string): string => name.slice(name.lastIndexOf(':') + 1);

function isSpace(c: number): boolean { return c === 32 || c === 9 || c === 10 || c === 13; }
/** A character that may begin a tag name: a letter, "_", ":" or anything past ASCII. */
function isNameStart(c: number): boolean {
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c === 58 || c > 127;
}

/** The streaming core of the tokenizer; one pass, each search moving forward only. */
function scanXml(xml: string, h: XmlHandler, max: number): { error: string | null; stopped: boolean } {
  const n = xml.length;
  const limit = Number.isFinite(max) && max > 0 ? Math.floor(max) : XML_DEFAULT_MAX_EVENTS;
  let count = 0;
  let i = 0;
  const tooMany = `more than ${limit} XML events`;
  while (i < n) {
    const lt = xml.indexOf('<', i);
    const end = lt < 0 ? n : lt;
    if (end > i && h.text) {
      if (++count > limit) return { error: tooMany, stopped: true };
      if (h.text(decodeEntities(xml.slice(i, end))) === false) return { error: null, stopped: true };
    }
    if (lt < 0) break;
    const c = xml.charCodeAt(lt + 1);
    if (c === 63 /* ? */) {
      const e = xml.indexOf('?>', lt + 2);
      if (e < 0) return { error: 'an unclosed processing instruction', stopped: true };
      i = e + 2;
      continue;
    }
    if (c === 33 /* ! */) {
      if (xml.startsWith('<!--', lt)) {
        const e = xml.indexOf('-->', lt + 4);
        if (e < 0) return { error: 'an unclosed comment', stopped: true };
        i = e + 3;
        continue;
      }
      if (xml.startsWith('<![CDATA[', lt)) {
        const e = xml.indexOf(']]>', lt + 9);
        if (e < 0) return { error: 'an unclosed CDATA section', stopped: true };
        if (h.text && e > lt + 9) {
          if (++count > limit) return { error: tooMany, stopped: true };
          if (h.text(xml.slice(lt + 9, e)) === false) return { error: null, stopped: true };
        }
        i = e + 3;
        continue;
      }
      // <!DOCTYPE …> or another declaration: skip it, quotes and an internal [subset] included.
      let j = lt + 2;
      let quote = 0;
      let subset = false;
      for (; j < n; j++) {
        const d = xml.charCodeAt(j);
        if (quote) { if (d === quote) quote = 0; continue; }
        if (d === 34 || d === 39) quote = d;
        else if (d === 91) subset = true;
        else if (d === 93) subset = false;
        else if (d === 62 && !subset) break;
      }
      if (j >= n) return { error: 'an unclosed declaration', stopped: true };
      i = j + 1;
      continue;
    }
    if (c === 47 /* / */) {
      const e = xml.indexOf('>', lt + 2);
      if (e < 0) return { error: 'an unclosed tag', stopped: true };
      const name = xml.slice(lt + 2, e).trim();
      if (++count > limit) return { error: tooMany, stopped: true };
      if (h.close && h.close(localName(name), name) === false) return { error: null, stopped: true };
      i = e + 1;
      continue;
    }
    if (!isNameStart(c)) {
      // A "<" that starts no tag: tolerate it as text.
      if (h.text) {
        if (++count > limit) return { error: tooMany, stopped: true };
        if (h.text('<') === false) return { error: null, stopped: true };
      }
      i = lt + 1;
      continue;
    }
    // A start tag.
    let j = lt + 1;
    while (j < n) {
      const d = xml.charCodeAt(j);
      if (isSpace(d) || d === 47 || d === 62) break;
      j++;
    }
    const name = xml.slice(lt + 1, j);
    const attrs = new Map<string, string>();
    let selfClosing = false;
    let closed = false;
    while (j < n) {
      const d = xml.charCodeAt(j);
      if (isSpace(d)) { j++; continue; }
      if (d === 62) { j++; closed = true; break; }
      if (d === 47) {
        if (xml.charCodeAt(j + 1) === 62) { j += 2; selfClosing = true; closed = true; break; }
        j++;
        continue;
      }
      const s = j;
      while (j < n) {
        const e = xml.charCodeAt(j);
        if (isSpace(e) || e === 61 || e === 62 || e === 47) break;
        j++;
      }
      const aname = xml.slice(s, j);
      if (aname === '') { j++; continue; }
      while (j < n && isSpace(xml.charCodeAt(j))) j++;
      let value = '';
      if (xml.charCodeAt(j) === 61 /* = */) {
        j++;
        while (j < n && isSpace(xml.charCodeAt(j))) j++;
        const q = xml.charCodeAt(j);
        if (q === 34 || q === 39) {
          const e = xml.indexOf(q === 34 ? '"' : "'", j + 1);
          if (e < 0) return { error: 'an unclosed attribute value', stopped: true };
          value = decodeEntities(xml.slice(j + 1, e));
          j = e + 1;
        } else {
          const s2 = j;
          while (j < n) {
            const e = xml.charCodeAt(j);
            if (isSpace(e) || e === 62) break;
            j++;
          }
          value = decodeEntities(xml.slice(s2, j));
        }
      }
      if (!attrs.has(aname)) attrs.set(aname, value);
    }
    if (!closed) return { error: 'an unclosed tag', stopped: true };
    const local = localName(name);
    if (++count > limit) return { error: tooMany, stopped: true };
    if (h.open && h.open(local, attrs, name, selfClosing) === false) return { error: null, stopped: true };
    if (selfClosing) {
      if (++count > limit) return { error: tooMany, stopped: true };
      if (h.close && h.close(local, name) === false) return { error: null, stopped: true };
    }
    i = j;
  }
  return { error: null, stopped: false };
}

const NAMED_ENTITIES: ReadonlyMap<string, string> = new Map([['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"]]);

/** The five built-in entities and numeric character references; anything else is left as written. */
function decodeEntities(s: string): string {
  let amp = s.indexOf('&');
  if (amp < 0) return s;
  let out = '';
  let last = 0;
  while (amp >= 0) {
    const semi = s.indexOf(';', amp + 1);
    if (semi < 0) break;
    if (semi - amp <= 10) {
      const body = s.slice(amp + 1, semi);
      let rep: string | undefined;
      if (body.charCodeAt(0) === 35 /* # */) {
        const hex = body.charCodeAt(1) === 120 || body.charCodeAt(1) === 88;
        const digits = hex ? body.slice(2) : body.slice(1);
        if (digits !== '' && (hex ? /^[0-9A-Fa-f]+$/ : /^[0-9]+$/).test(digits)) {
          const cp = parseInt(digits, hex ? 16 : 10);
          rep = cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : '�';
        }
      } else {
        rep = NAMED_ENTITIES.get(body);
      }
      if (rep !== undefined) {
        out += s.slice(last, amp) + rep;
        last = semi + 1;
      }
    }
    amp = s.indexOf('&', amp + 1);
  }
  return out + s.slice(last);
}

/** The attribute whose local name is `local` ("r:id" answers "id"); the unprefixed one wins. */
function attr(attrs: Map<string, string>, local: string): string | undefined {
  const direct = attrs.get(local);
  if (direct !== undefined) return direct;
  const tail = ':' + local;
  for (const [k, v] of attrs) if (k.endsWith(tail)) return v;
  return undefined;
}

// ===================================================================== Sniffing

/**
 * v0.99.7: a cheap check of a file's first bytes: 'zip' for a ZIP archive (.xlsx, .ods and others), 'xls' for an
 * old binary Office file (OLE compound document, D0 CF 11 E0 A1 B1 1A E1: an Excel 97–2003 .xls, which cannot be
 * read here), otherwise null. `sniffSpreadsheetKind` looks a little further.
 */
export function sniffSpreadsheet(bytes: Uint8Array): 'zip' | 'xls' | null {
  if (!(bytes instanceof Uint8Array) || bytes.length < 4) return null;
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) return 'xls';
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 3 || bytes[2] === 5) && (bytes[3] === 4 || bytes[3] === 6)) return 'zip';
  return null;
}

/**
 * v0.99.7: which spreadsheet a ZIP holds, without unpacking it: 'ods' when its stored `mimetype` (the first entry,
 * as OpenDocument requires) names a spreadsheet, 'xlsx' when its uncompressed file names include
 * "xl/workbook.xml", 'zip' for any other archive; 'xls' and null as for `sniffSpreadsheet`.
 */
export function sniffSpreadsheetKind(bytes: Uint8Array): 'xlsx' | 'ods' | 'xls' | 'zip' | null {
  const base = sniffSpreadsheet(bytes);
  if (base !== 'zip') return base;
  if (indexOfAscii(bytes, 'application/vnd.oasis.opendocument.spreadsheet', 0, 256) >= 0) return 'ods';
  if (indexOfAscii(bytes, 'xl/workbook.xml', 0, bytes.length) >= 0) return 'xlsx';
  return 'zip';
}

function indexOfAscii(bytes: Uint8Array, needle: string, from: number, to: number): number {
  const m = needle.length;
  const end = Math.min(bytes.length, to) - m;
  const first = needle.charCodeAt(0);
  outer: for (let i = from; i <= end; i++) {
    if (bytes[i] !== first) continue;
    for (let k = 1; k < m; k++) if (bytes[i + k] !== needle.charCodeAt(k)) continue outer;
    return i;
  }
  return -1;
}

function notZipError(bytes: Uint8Array, source: string, kind: string): string | null {
  const s = sniffSpreadsheet(bytes);
  if (s === 'xls') return `${source}: this is an old Excel 97–2003 (.xls) file, which cannot be read; save it as an Excel Workbook (.xlsx), OpenDocument (.ods) or CSV file and import that.`;
  if (s === null) return `${source}: not ${kind} (the file is not a ZIP archive; it may be damaged or another kind of file).`;
  return null;
}

function toBytes(data: ArrayBuffer | Uint8Array): Uint8Array {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return new Uint8Array(0);
}

// ===================================================================== Cell text

/**
 * v0.99.7: a number as the shortest faithful text: rounded to 15 significant digits (what Excel shows) with
 * trailing zeros dropped, so "0.1000000000000001" reads "0.1". Text that is not a finite number is kept as it is.
 * Very large or small numbers use JavaScript's exponent form ("1e+21").
 */
export function numberText(raw: string): string {
  const t = String(raw ?? '').trim();
  if (t === '') return '';
  const n = Number(t);
  if (!Number.isFinite(n)) return t;
  if (n === 0) return '0';
  return String(Number(n.toPrecision(15)));
}

const pad2 = (n: number): string => String(n).padStart(2, '0');
const DAY_MS = 86_400_000;

/**
 * v0.99.7: an Excel date serial as "YYYY-MM-DD", with " HH:MM" when it has a time part (rounded to the minute).
 * The 1900 system counts 1900-01-01 as 1 and keeps Lotus 1-2-3's phantom 1900-02-29 (serial 60); the 1904 system
 * counts 1904-01-01 as 0. A serial below 1 (a time with no date) gives "HH:MM" alone. Null for negative or
 * out-of-range serials (past 9999-12-31).
 */
export function serialToIso(serial: number, date1904 = false): string | null {
  if (!Number.isFinite(serial) || serial < 0 || serial >= 2958466) return null;
  let days = Math.floor(serial);
  let mins = Math.round((serial - days) * 1440);
  if (mins >= 1440) { days += 1; mins -= 1440; }
  const time = `${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}`;
  if (days === 0) return time;
  const suffix = mins ? ` ${time}` : '';
  if (!date1904 && days === 60) return `1900-02-29${suffix}`;
  const ms = date1904 ? Date.UTC(1904, 0, 1) + days * DAY_MS
    : days < 60 ? Date.UTC(1899, 11, 31) + days * DAY_MS
      : Date.UTC(1899, 11, 30) + days * DAY_MS;
  const d = new Date(ms);
  return `${String(d.getUTCFullYear()).padStart(4, '0')}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}${suffix}`;
}

/**
 * v0.99.7: true for a plain "YYYY-MM-DD" date (no time) whose day and month are both 31 or less: the kind of cell
 * that may be a Shadowrun value such as "4/8" which Excel turned into a date when it was typed. The import window
 * uses it to warn; the text itself is left alone.
 */
export function looksLikeMangledFraction(cell: string): boolean {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(cell ?? '').trim());
  if (!m) return false;
  const month = Number(m[1]);
  const day = Number(m[2]);
  return month >= 1 && month <= 31 && day >= 1 && day <= 31;
}

/** "_x000D_"-style escapes in OOXML strings become their characters ("_x005F_" escapes the underscore itself). */
function unescapeOoxml(s: string): string {
  return s.indexOf('_x') < 0 ? s : s.replace(/_x([0-9A-Fa-f]{4})_/g, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

/** An ISO date-time ("2024-03-05T10:30:00…") as "2024-03-05", plus " 10:30" when the time is not midnight. */
function isoDateText(raw: string): string {
  const t = String(raw ?? '').trim();
  const m = /^(-?\d{4,}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(t);
  if (!m) return t;
  const [, date, hh, mm, ss] = m;
  const timed = (hh && Number(hh) !== 0) || (mm && Number(mm) !== 0) || (ss && Number(ss) !== 0);
  return timed ? `${date} ${hh}:${mm}` : date!;
}

/** Put `value` at `col` in `row`, padding any gap with blanks (never leaving holes in the array). */
function setCell(row: string[], col: number, value: string): void {
  while (row.length < col) row.push('');
  row[col] = value;
}

/** A dense row array (index 0 = row 1) from sparse rows, the gaps shared empty rows. */
function denseRows(byRow: Map<number, string[]>): (readonly string[])[] {
  let maxRow = 0;
  for (const r of byRow.keys()) if (r > maxRow) maxRow = r;
  const out: (readonly string[])[] = new Array(maxRow);
  for (let r = 1; r <= maxRow; r++) out[r - 1] = byRow.get(r) ?? EMPTY_ROW;
  return out;
}

// ===================================================================== .xlsx

interface XlsxSheetRef { name: string; rid: string; hidden: boolean }

/**
 * v0.99.7: read an Excel workbook (.xlsx, .xlsm). The workbook lists the sheets (name and relationship id) in tab
 * order; its relationships give each sheet's part. Shared strings (rich text runs joined, phonetic runs left out),
 * inline strings, numbers, booleans (TRUE/FALSE), error cells (blank) and formulas (their cached value) are read;
 * a number in a date-formatted cell becomes "YYYY-MM-DD". Hidden and very hidden sheets are read and marked `hidden`.
 * Chart sheets hold no cells and give no table.
 */
export async function readXlsx(data: ArrayBuffer | Uint8Array, source: string, budget?: ImportBudget): Promise<ImportRead> {
  const tables: ImportTable[] = [];
  const errors: string[] = [];
  const src = String(source ?? '') || 'The file';
  try {
    await readXlsxInto(toBytes(data), src, tables, errors, limitsOf(budget));
  } catch (e) {
    errors.push(`${src}: the workbook could not be read (${(e as Error)?.message ?? String(e)}).`);
  }
  return { tables, errors };
}

/**
 * v0.99.7 (audit): one workbook's limits: its own, or what the import has left when that is less. `budget` (the
 * import's) is decremented by the bytes and parts the workbook unpacks.
 */
interface SheetLimits { bytes: number; entries: number; chars: number; budget: ImportBudget | null }

function limitsOf(budget: ImportBudget | undefined): SheetLimits {
  const b = budget ?? null;
  return {
    bytes: Math.min(SHEET_MAX_TOTAL_BYTES, b ? Math.max(0, b.bytes) : Infinity),
    entries: Math.min(ZIP_DEFAULT_MAX_ENTRIES, b ? Math.max(0, b.entries) : Infinity),
    chars: Math.min(SHEET_MAX_CHARS, b ? Math.max(0, b.chars) : Infinity),
    budget: b,
  };
}

/**
 * What a workbook unpacked, taken from the import's budget. (Its characters are not: the import counts them when it
 * takes the tables, as the rows' notes will hold them; here they only stop the parsing at what is left.)
 */
function spend(lim: SheetLimits, z: { entries: { bytes: Uint8Array }[]; errors: string[] }): void {
  const bytes = z.entries.reduce((n, e) => n + e.bytes.byteLength, 0);
  lim.bytes -= bytes;
  lim.entries -= z.entries.length;
  if (!lim.budget) return;
  lim.budget.bytes -= bytes;
  lim.budget.entries -= z.entries.length;
  if (z.errors.some((e) => / reading stopped\.$/.test(e))) lim.budget.tooLarge = true;
}

/** The message for a workbook the import has no room left for (null when there is room). */
function noRoom(lim: SheetLimits, source: string): string | null {
  if (lim.bytes > 0 && lim.entries > 0 && lim.chars > 0) return null;
  if (lim.budget) lim.budget.tooLarge = true;
  return `${source}: not read; the files before it used up what one import may read.`;
}

async function readXlsxInto(bytes: Uint8Array, source: string, tables: ImportTable[], errors: string[], lim: SheetLimits): Promise<void> {
  const bad = notZipError(bytes, source, 'an Excel workbook');
  if (bad) { errors.push(bad); return; }
  const full = noRoom(lim, source);
  if (full) { errors.push(full); return; }

  // Phase 1: the package relationships and the workbook with its relationships (all small).
  const first = await readZip(bytes, {
    maxTotalBytes: lim.bytes, maxEntries: lim.entries,
    accept: (p) => {
      const l = p.toLowerCase();
      return l === '_rels/.rels' || l.endsWith('workbook.xml') || l.endsWith('workbook.xml.rels');
    },
  });
  for (const e of first.errors) errors.push(`${source}: ${e}`);
  const parts = new Map<string, Uint8Array>();
  for (const e of first.entries) parts.set(e.path.toLowerCase(), e.bytes);
  spend(lim, first);

  let wbPath = 'xl/workbook.xml';
  const pkgRels = parts.get('_rels/.rels');
  if (pkgRels) {
    for (const r of parseRels(decodeText(pkgRels)).values()) {
      if (r.type.endsWith('/officeDocument') && !r.external) { wbPath = resolvePath('', r.target); break; }
    }
  }
  const wbBytes = parts.get(wbPath.toLowerCase()) ?? parts.get('xl/workbook.xml');
  if (!wbBytes) {
    if (!first.errors.length) errors.push(`${source}: not an Excel workbook (it has no workbook part, xl/workbook.xml).`);
    return;
  }
  const wbDir = wbPath.includes('/') ? wbPath.slice(0, wbPath.lastIndexOf('/') + 1) : '';
  const wbFile = wbPath.slice(wbDir.length);

  // The workbook: sheets in tab order, and the date system.
  const sheets: XlsxSheetRef[] = [];
  let date1904 = false;
  const wbScan = scanXml(decodeText(wbBytes), {
    open(local, a) {
      if (local === 'workbookPr') {
        const v = (attr(a, 'date1904') ?? '').trim().toLowerCase();
        date1904 = v === '1' || v === 'true';
      } else if (local === 'sheet') {
        const state = (attr(a, 'state') ?? '').toLowerCase();
        sheets.push({ name: attr(a, 'name') ?? '', rid: attr(a, 'id') ?? '', hidden: state === 'hidden' || state === 'veryhidden' });
      }
    },
  }, XML_DEFAULT_MAX_EVENTS);
  if (wbScan.error) errors.push(`${source}: the workbook part is damaged (${wbScan.error}); some sheets may be missing.`);
  if (!sheets.length) { errors.push(`${source}: the workbook lists no sheets.`); return; }

  const relsBytes = parts.get(`${wbDir}_rels/${wbFile}.rels`.toLowerCase());
  const rels = relsBytes ? parseRels(decodeText(relsBytes)) : new Map<string, Rel>();
  if (!relsBytes) errors.push(`${source}: the workbook's relationships part is missing; guessing where its sheets are.`);

  let sharedPath = `${wbDir}sharedStrings.xml`;
  let stylesPath = `${wbDir}styles.xml`;
  for (const r of rels.values()) {
    if (r.external) continue;
    if (r.type.endsWith('/sharedStrings')) sharedPath = resolvePath(wbDir, r.target);
    else if (r.type.endsWith('/styles')) stylesPath = resolvePath(wbDir, r.target);
  }
  const sheetPaths = sheets.map((s, i) => {
    const r = rels.get(s.rid);
    if (r && !r.external) return resolvePath(wbDir, r.target);
    return relsBytes ? null : `${wbDir}worksheets/sheet${i + 1}.xml`;
  });

  // Phase 2: only the parts these sheets need.
  const wanted = new Set<string>([sharedPath.toLowerCase(), stylesPath.toLowerCase()]);
  for (const p of sheetPaths) if (p) wanted.add(p.toLowerCase());
  const second = await readZip(bytes, {
    maxTotalBytes: Math.max(0, lim.bytes), maxEntries: Math.max(0, lim.entries) + first.entries.length,
    accept: (p) => wanted.has(p.toLowerCase()),
  });
  for (const e of second.errors) errors.push(`${source}: ${e}`);
  for (const e of second.entries) parts.set(e.path.toLowerCase(), e.bytes);
  spend(lim, second);

  const sharedBytes = parts.get(sharedPath.toLowerCase());
  const shared = sharedBytes ? readSharedStrings(decodeText(sharedBytes), source, errors) : null;
  const stylesBytes = parts.get(stylesPath.toLowerCase());
  const dateStyles = stylesBytes ? readDateStyles(decodeText(stylesBytes), source, errors) : [];

  let missingShared = false;
  if (sheets.length > MAX_SHEETS) errors.push(`${source}: more than ${MAX_SHEETS} sheets; only the first ${MAX_SHEETS} were read.`);
  let cellsLeft = SHEET_MAX_CELLS;
  const chars = { left: lim.chars };
  let charsTold = false;
  sheets.slice(0, MAX_SHEETS).forEach((s, i) => {
    if (cellsLeft <= 0 || chars.left <= 0) return;
    const where = s.name ? `${source} (${s.name})` : source;
    const path = sheetPaths[i];
    const sb = path ? parts.get(path.toLowerCase()) : undefined;
    if (!sb) { errors.push(`${where}: the sheet's part is missing; it was skipped.`); return; }
    const res = readWorksheet(decodeText(sb), shared, dateStyles, date1904, chars);
    if (res.error) errors.push(`${where}: the sheet is damaged (${res.error}); only the cells before the damage were read.`);
    if (res.tooMuchText && !charsTold) { charsTold = true; if (lim.budget) lim.budget.tooLarge = true; errors.push(charsMessage(where)); }
    if (res.usedShared && !shared) missingShared = true;
    if (res.badShared) errors.push(`${where}: some text cells point past the end of the shared strings and were left blank.`);
    if (res.tooTall) errors.push(`${where}: the sheet spans more than ${MAX_DENSE_ROWS} rows; reading stopped there.`);
    const t = tableFromRows(source, s.name, denseRows(res.rows), errors, 1);
    if (t && s.hidden) t.hidden = true;
    if (t) {
      cellsLeft -= t.rows.length * Math.max(1, t.headers.length);
      if (cellsLeft < 0) errors.push(`${source}: more than ${SHEET_MAX_CELLS.toLocaleString('en')} cells in all; the sheets after "${s.name}" were not read.`);
      tables.push(t);
    }
  });
  if (missingShared) errors.push(`${source}: the shared strings part (${sharedPath}) is missing, so text cells were left blank; numbers and other cells were read.`);
  if (!tables.length && !errors.length) errors.push(`${source}: no sheet holds any data.`);
}

/** The message for a workbook whose text ran past its character limit. */
function charsMessage(where: string): string {
  return `${where}: more text than one import may read (repeated or very long cells count as often as they appear); reading stopped here. The file is too large: split it, or remove repeated or very long cells.`;
}

interface Rel { target: string; type: string; external: boolean }

function parseRels(xml: string): Map<string, Rel> {
  const out = new Map<string, Rel>();
  scanXml(xml, {
    open(local, a) {
      if (local !== 'Relationship') return;
      const id = attr(a, 'Id') ?? '';
      if (id && !out.has(id)) {
        out.set(id, { target: attr(a, 'Target') ?? '', type: attr(a, 'Type') ?? '', external: (attr(a, 'TargetMode') ?? '').toLowerCase() === 'external' });
      }
    },
  }, XML_DEFAULT_MAX_EVENTS);
  return out;
}

/** A relationship target as a package path: "/xl/x.xml" from the root, otherwise relative to `baseDir`. */
function resolvePath(baseDir: string, target: string): string {
  let t = String(target ?? '').replace(/\\/g, '/');
  try { t = decodeURIComponent(t); } catch { /* keep it as written */ }
  const joined = t.startsWith('/') ? t.slice(1) : baseDir + t;
  const out: string[] = [];
  for (const seg of joined.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') out.pop();
    else out.push(seg);
  }
  return out.join('/');
}

function readSharedStrings(xml: string, source: string, errors: string[]): string[] {
  const out: string[] = [];
  let inSi = false;
  let inT = false;
  let rph = 0;
  let buf: string[] = [];
  const res = scanXml(xml, {
    open(local) {
      if (local === 'si') { inSi = true; buf = []; rph = 0; inT = false; }
      else if (!inSi) return;
      else if (local === 'rPh') rph++;
      else if (local === 't' && rph === 0) inT = true;
    },
    close(local) {
      if (!inSi) return;
      if (local === 'si') { out.push(unescapeOoxml(buf.join(''))); inSi = false; inT = false; }
      else if (local === 'rPh') { if (rph > 0) rph--; }
      else if (local === 't') inT = false;
    },
    text(t) { if (inSi && inT && rph === 0) buf.push(t); },
  }, XML_DEFAULT_MAX_EVENTS);
  if (res.error) errors.push(`${source}: the shared strings part is damaged (${res.error}); later text cells may be blank.`);
  return out;
}

/** Built-in number formats that are dates or times: 14–22 and 45–47, plus 27–36 and 50–58 (East Asian locales). */
function builtInDate(id: number): boolean {
  return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (id >= 27 && id <= 36) || (id >= 50 && id <= 58);
}

/**
 * v0.99.7: true when a number format code shows a date or time: a d, m, y, h or s outside quoted text, [brackets]
 * (colours, locales, elapsed-time markers), backslash escapes and the _x / *x spacing codes. "General" is not.
 */
export function isDateFormatCode(code: string): boolean {
  const s = String(code ?? '');
  if (s.trim().toLowerCase() === 'general') return false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === '"') { const e = s.indexOf('"', i + 1); if (e < 0) break; i = e; continue; }
    if (ch === '[') { const e = s.indexOf(']', i + 1); if (e < 0) break; i = e; continue; }
    if (ch === '\\' || ch === '_' || ch === '*') { i++; continue; }
    const l = ch.toLowerCase();
    if (l === 'd' || l === 'm' || l === 'y' || l === 'h' || l === 's') return true;
  }
  return false;
}

/** For each cell format (cellXfs, by index), whether it shows a date. */
function readDateStyles(xml: string, source: string, errors: string[]): boolean[] {
  const custom = new Map<number, string>();
  const xfIds: number[] = [];
  let inCellXfs = false;
  const res = scanXml(xml, {
    open(local, a) {
      if (local === 'numFmt') {
        const id = parseInt(attr(a, 'numFmtId') ?? '', 10);
        if (Number.isFinite(id)) custom.set(id, attr(a, 'formatCode') ?? '');
      } else if (local === 'cellXfs') inCellXfs = true;
      else if (local === 'xf' && inCellXfs) {
        const id = parseInt(attr(a, 'numFmtId') ?? '0', 10);
        xfIds.push(Number.isFinite(id) ? id : 0);
      }
    },
    close(local) { if (local === 'cellXfs') inCellXfs = false; },
  }, XML_DEFAULT_MAX_EVENTS);
  if (res.error) errors.push(`${source}: the styles part is damaged (${res.error}); some dates may read as numbers.`);
  return xfIds.map((id) => {
    const code = custom.get(id);
    return code !== undefined ? isDateFormatCode(code) : builtInDate(id);
  });
}

/** Column index (A = 0) from a cell reference's letters, or −1 when it has none. */
function columnOf(ref: string): number {
  let col = 0;
  let k = 0;
  for (; k < ref.length && k < 4; k++) {
    const c = ref.charCodeAt(k) | 32;
    if (c < 97 || c > 122) break;
    col = col * 26 + (c - 96);
  }
  return k === 0 ? -1 : col - 1;
}

interface SheetResult { rows: Map<number, string[]>; error: string | null; usedShared: boolean; badShared: boolean; tooTall: boolean; tooMuchText: boolean }

function readWorksheet(xml: string, shared: string[] | null, dateStyles: boolean[], date1904: boolean, chars: { left: number }): SheetResult {
  const rows = new Map<number, string[]>();
  const out: SheetResult = { rows, error: null, usedShared: false, badShared: false, tooTall: false, tooMuchText: false };
  let inData = false;
  let rowNum = 0;
  let prevCol = -1;
  let nonEmpty = 0;
  // The open cell.
  let inCell = false;
  let col = 0;
  let type = '';
  let style = -1;
  let v: string[] = [];
  let is: string[] = [];
  let inV = false;
  let inIs = false;
  let inT = false;
  let rph = 0;

  const finish = (): boolean => {
    inCell = false;
    const raw = v.join('');
    let value = '';
    switch (type) {
      case 's': {
        if (raw.trim() === '') break;
        out.usedShared = true;
        if (!shared) break;
        const idx = Number(raw.trim());
        const s = Number.isInteger(idx) && idx >= 0 ? shared[idx] : undefined;
        if (s === undefined) out.badShared = true; else value = s;
        break;
      }
      case 'inlineStr': value = unescapeOoxml(is.length ? is.join('') : raw); break;
      case 'str': value = unescapeOoxml(raw); break;
      case 'b': { const b = raw.trim().toLowerCase(); value = b === '' ? '' : b === '1' || b === 'true' ? 'TRUE' : 'FALSE'; break; }
      case 'e': value = ''; break;
      case 'd': value = isoDateText(raw); break;
      default: {
        value = numberText(raw);
        if (value !== '' && style >= 0 && dateStyles[style]) {
          const iso = serialToIso(Number(raw.trim()), date1904);
          if (iso !== null) value = iso;
        }
      }
    }
    if (value === '' || col >= COL_LIMIT || rowNum < 1) return true;
    // v0.99.7 (audit): many cells can name one long shared string; each is counted as the text it gives.
    chars.left -= Math.min(value.length, MAX_CELL_CHARS);
    if (chars.left < 0) { out.tooMuchText = true; return false; }
    let row = rows.get(rowNum);
    if (!row) {
      if (nonEmpty >= ROW_BUDGET) return false;
      if (rowNum > MAX_DENSE_ROWS) { out.tooTall = true; return false; }
      nonEmpty++;
      row = [];
      rows.set(rowNum, row);
    }
    setCell(row, col, value);
    return true;
  };

  const res = scanXml(xml, {
    open(local, a) {
      if (local === 'sheetData') { inData = true; return; }
      if (!inData) return;
      if (inCell) {
        if (local === 'v') inV = true;
        else if (local === 'is') inIs = true;
        else if (local === 'rPh') rph++;
        else if (local === 't' && inIs && rph === 0) inT = true;
        return;
      }
      if (local === 'row') {
        const r = parseInt(attr(a, 'r') ?? '', 10);
        rowNum = Number.isFinite(r) && r >= 1 ? r : rowNum + 1;
        prevCol = -1;
      } else if (local === 'c') {
        const ref = (attr(a, 'r') ?? '').trim();
        const c = columnOf(ref);
        col = c >= 0 ? c : prevCol + 1;
        prevCol = col;
        if (rowNum < 1) {
          // A cell outside any <row>: take the row from its reference.
          const r = parseInt(ref.replace(/^[A-Za-z]+/, ''), 10);
          if (Number.isFinite(r) && r >= 1) rowNum = r;
        }
        type = attr(a, 't') ?? '';
        const s = parseInt(attr(a, 's') ?? '', 10);
        style = Number.isFinite(s) ? s : -1;
        v = []; is = [];
        inV = inIs = inT = false;
        rph = 0;
        inCell = true;
      }
    },
    close(local) {
      if (local === 'sheetData') { inData = false; return; }
      if (!inCell) return;
      if (local === 'c') return finish();
      if (local === 'v') inV = false;
      else if (local === 'is') inIs = false;
      else if (local === 't') inT = false;
      else if (local === 'rPh') { if (rph > 0) rph--; }
      return true;
    },
    text(t) {
      if (!inCell) return;
      if (inV) v.push(t);
      else if (inT && rph === 0) is.push(t);
    },
  }, XML_DEFAULT_MAX_EVENTS);
  out.error = res.error;
  return out;
}

// ===================================================================== .ods

/**
 * v0.99.7: read an OpenDocument spreadsheet (.ods). Each `table:table` in content.xml is a sheet. Repeated rows and
 * cells are expanded only as far as needed: blank repeats (LibreOffice pads sheets with a million blank rows and
 * thousands of blank columns) are counted, never built, unless real content follows them; filled repeats stop at
 * the table limits. Numbers, percentages and currency read their stored value, dates their date (and time when not
 * midnight), booleans TRUE/FALSE, everything else its paragraphs' text joined by line breaks. Comments
 * (office:annotation) and notes are left out. Hidden sheets are read like any other.
 */
export async function readOds(data: ArrayBuffer | Uint8Array, source: string, budget?: ImportBudget): Promise<ImportRead> {
  const tables: ImportTable[] = [];
  const errors: string[] = [];
  const src = String(source ?? '') || 'The file';
  try {
    await readOdsInto(toBytes(data), src, tables, errors, limitsOf(budget));
  } catch (e) {
    errors.push(`${src}: the spreadsheet could not be read (${(e as Error)?.message ?? String(e)}).`);
  }
  return { tables, errors };
}

async function readOdsInto(bytes: Uint8Array, source: string, tables: ImportTable[], errors: string[], lim: SheetLimits): Promise<void> {
  const bad = notZipError(bytes, source, 'an OpenDocument spreadsheet');
  if (bad) { errors.push(bad); return; }
  const full = noRoom(lim, source);
  if (full) { errors.push(full); return; }
  const zip = await readZip(bytes, { maxTotalBytes: lim.bytes, maxEntries: lim.entries, accept: (p) => p === 'content.xml' || p === 'mimetype' });
  for (const e of zip.errors) errors.push(`${source}: ${e}`);
  spend(lim, zip);
  const mime = zip.entries.find((e) => e.path === 'mimetype');
  const mimeText = mime ? decodeText(mime.bytes).trim() : '';
  if (mimeText && !mimeText.startsWith('application/vnd.oasis.opendocument.spreadsheet')) {
    errors.push(`${source}: not an OpenDocument spreadsheet (it is ${mimeText}).`);
    return;
  }
  const content = zip.entries.find((e) => e.path === 'content.xml');
  if (!content) {
    if (!zip.errors.length) errors.push(`${source}: not an OpenDocument spreadsheet (it has no content.xml).`);
    return;
  }
  const chars = { left: lim.chars };
  if (readOdsContent(decodeText(content.bytes), source, tables, errors, chars) && lim.budget) lim.budget.tooLarge = true;
  if (!tables.length && !errors.length) errors.push(`${source}: no sheet holds any data.`);
}

const repeatOf = (a: Map<string, string>, local: string): number => {
  const n = parseInt(attr(a, local) ?? '1', 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
};

/** Read content.xml's sheets into `tables`; true when the character limit stopped the read. */
function readOdsContent(xml: string, source: string, tables: ImportTable[], errors: string[], chars: { left: number }): boolean {
  // v0.99.7 review (H2): repeats expand a few bytes into many cells, so the workbook as a whole has a cell budget and a
  // sheet count, not only each sheet its row and column limits.
  let budget = SHEET_MAX_CELLS;
  let sheets = 0;
  let overBudget = false;
  let budgetTold = false;
  let tooMuchText = false;
  let depth = 0; // table:table nesting (subtables inside cells are ignored)
  let name = '';
  let rows: (readonly string[])[] = [];
  let pendingRows = 0;
  let nonEmpty = 0;
  let full = false;
  let tooTall = false;
  // The open row.
  let inRow = false;
  let rowRep = 1;
  let cells: string[] = [];
  let col = 0;
  // The open cell.
  let inCell = false;
  let cellRep = 1;
  let vtype = '';
  let fixed: string | null = null;
  let paras: string[] = [];
  let para: string[] = [];
  let pDepth = 0;
  let skip = 0;
  // v0.99.7 (audit): the characters gathered for the open cell (`<text:s text:c="1000"/>` repeats spaces).
  let gathered = 0;
  const gather = (t: string): void => { if (gathered >= MAX_GATHER) return; const k = t.length > MAX_GATHER - gathered ? t.slice(0, MAX_GATHER - gathered) : t; gathered += k.length; para.push(k); };

  const endTable = (): void => {
    const where = name ? `${source} (${name})` : source;
    if (tooTall) errors.push(`${where}: the sheet spans more than ${MAX_DENSE_ROWS} rows; reading stopped there.`);
    if (sheets > MAX_SHEETS) {
      if (sheets === MAX_SHEETS + 1) errors.push(`${source}: more than ${MAX_SHEETS} sheets; only the first ${MAX_SHEETS} were read.`);
      return;
    }
    if (overBudget && !budgetTold) { budgetTold = true; errors.push(tooMuchText ? charsMessage(where) : `${where}: more than ${SHEET_MAX_CELLS.toLocaleString('en')} cells in the workbook; reading stopped here.`); }
    const t = tableFromRows(source, name, rows, errors, 1);
    if (t) tables.push(t);
    rows = [];
  };

  const endCell = (): void => {
    inCell = false;
    const value = fixed ?? paras.join('\n');
    if (value.trim() === '') { col += cellRep; return; }
    for (let k = 0; k < cellRep; k++) {
      if (col >= COL_LIMIT) { col += cellRep - k; break; }
      setCell(cells, col, value);
      col++;
    }
  };

  const endRow = (): void => {
    inRow = false;
    if (full) return;
    if (!cells.length) { pendingRows += rowRep; return; }
    if (rows.length + pendingRows >= MAX_DENSE_ROWS) { tooTall = true; full = true; return; }
    for (; pendingRows > 0; pendingRows--) rows.push(EMPTY_ROW);
    // v0.99.7 (audit): a repeated row is counted as often as it repeats, as its cells' text (a repeated cell as often too).
    let rowChars = 0;
    for (const c of cells) if (c) rowChars += Math.min(c.length, MAX_CELL_CHARS);
    for (let k = 0; k < rowRep; k++) {
      if (nonEmpty >= ROW_BUDGET || rows.length >= MAX_DENSE_ROWS) { full = true; if (nonEmpty < ROW_BUDGET) tooTall = true; break; }
      budget -= Math.max(1, cells.length);
      if (budget < 0) { full = true; overBudget = true; break; }
      chars.left -= rowChars;
      if (chars.left < 0) { full = true; overBudget = true; tooMuchText = true; break; }
      rows.push(cells);
      nonEmpty++;
    }
  };

  const res = scanXml(xml, {
    open(local, a) {
      if (local === 'table') {
        depth++;
        if (depth === 1) {
          sheets++;
          name = attr(a, 'name') ?? '';
          rows = []; pendingRows = 0; nonEmpty = 0; full = false; tooTall = false; inRow = false; inCell = false;
        }
        return;
      }
      if (depth !== 1) return;
      if (inCell) {
        if (local === 'annotation' || local === 'note') { skip++; return; }
        if (skip) return;
        if (local === 'p' || local === 'h') { if (pDepth++ === 0) para = []; return; }
        if (pDepth === 0) return;
        if (local === 's') gather(' '.repeat(Math.min(repeatOf(a, 'c'), MAX_SPACE_RUN, Math.max(0, MAX_GATHER - gathered))));
        else if (local === 'tab') gather('\t');
        else if (local === 'line-break') gather('\n');
        return;
      }
      if (local === 'table-row') {
        inRow = true;
        rowRep = repeatOf(a, 'number-rows-repeated');
        cells = [];
        col = 0;
      } else if (inRow && (local === 'table-cell' || local === 'covered-table-cell')) {
        inCell = true;
        cellRep = repeatOf(a, 'number-columns-repeated');
        vtype = (attr(a, 'value-type') ?? '').toLowerCase();
        fixed = null;
        if (vtype === 'float' || vtype === 'percentage' || vtype === 'currency') {
          const v = attr(a, 'value');
          if (v !== undefined && v.trim() !== '') fixed = numberText(v);
        } else if (vtype === 'date') {
          const v = attr(a, 'date-value');
          if (v !== undefined && v.trim() !== '') fixed = isoDateText(v);
        } else if (vtype === 'boolean') {
          const v = (attr(a, 'boolean-value') ?? '').trim().toLowerCase();
          if (v !== '') fixed = v === 'true' || v === '1' ? 'TRUE' : 'FALSE';
        }
        paras = []; para = []; pDepth = 0; skip = 0; gathered = 0;
      }
    },
    close(local) {
      if (local === 'table') {
        if (depth === 1) { if (inRow) endRow(); endTable(); }
        if (depth > 0) depth--;
        return;
      }
      if (depth !== 1) return;
      if (inCell) {
        if (local === 'table-cell' || local === 'covered-table-cell') { endCell(); return; }
        if (local === 'annotation' || local === 'note') { if (skip > 0) skip--; return; }
        if (skip) return;
        if ((local === 'p' || local === 'h') && pDepth > 0 && --pDepth === 0) paras.push(para.join(''));
        return;
      }
      if (local === 'table-row' && inRow) endRow();
    },
    text(t) { if (inCell && !skip && pDepth > 0) gather(t); },
  }, XML_DEFAULT_MAX_EVENTS);
  if (res.error) {
    errors.push(`${source}: content.xml is damaged (${res.error}); only the cells before the damage were read.`);
    if (depth >= 1) { if (inCell) endCell(); if (inRow) endRow(); endTable(); }
  }
  return tooMuchText;
}
