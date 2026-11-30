/**
 * v0.99.7: read the tables of an HTML page for "Import a file…": mainly Google Sheets' "Download → Web page" (one
 * `<Sheet>.html` per tab, with its column-letter row, row-number cells and freezebar spacers), but also any saved web
 * page, Excel's "Save as Web page" and LibreOffice's HTML export. A small linear tokenizer, no DOM, Foundry-free.
 * Nested tables are not tables of their own: their text goes into the outer cell (cells joined by a space, rows by a
 * line break).
 */
import { tableFromRows, MAX_TABLE_ROWS, MAX_TABLE_COLUMNS } from './importtable.ts';
import type { ImportRead, ImportTable } from './importtable.ts';

/** v0.99.7: the most characters of HTML read (the rest is cut with an error). */
export const MAX_HTML_CHARS = 16_000_000;
/** v0.99.7: the most tags read (the rest is cut with an error). */
export const MAX_HTML_TAGS = 4_000_000;
/** v0.99.7: the largest colspan or rowspan honoured. */
export const MAX_SPAN = 50;
/** The widest grid laid out (tableFromRows cuts at its own limit; the few more let it say so). */
const MAX_GRID_COLUMNS = MAX_TABLE_COLUMNS + 10;
/** The most rows gathered for one table (tableFromRows cuts at its own limit; the few more let it say so). */
const MAX_GATHER_ROWS = MAX_TABLE_ROWS + 100;
/** v0.99.7: the most tables read from one page (the rest is cut with an error). */
export const MAX_HTML_TABLES = 200;
/** v0.99.7: the most cells gathered from one page (the rest is cut with an error). */
export const MAX_HTML_CELLS = 4_000_000;
/** The most characters gathered for one cell (tableFromRows caps cells at 20 000). */
const MAX_GATHER = 40_000;

// ---------------------------------------------------------------------------------------------- entities

const NAMED: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", shy: '',
  ensp: ' ', emsp: ' ', thinsp: ' ', zwnj: '‌', zwj: '‍',
  ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„',
  bull: '•', middot: '·', laquo: '«', raquo: '»', lsaquo: '‹', rsaquo: '›', prime: '′', Prime: '″',
  dagger: '†', Dagger: '‡', permil: '‰', minus: '−', times: '×', divide: '÷', plusmn: '±', deg: '°', micro: 'µ',
  frac12: '½', frac14: '¼', frac34: '¾', sup1: '¹', sup2: '²', sup3: '³', ordf: 'ª', ordm: 'º',
  copy: '©', reg: '®', trade: '™', sect: '§', para: '¶', cent: '¢', pound: '£', yen: '¥', euro: '€', curren: '¤',
  iexcl: '¡', iquest: '¿', brvbar: '¦', uml: '¨', macr: '¯', acute: '´', cedil: '¸', not: '¬', larr: '←',
  rarr: '→', uarr: '↑', darr: '↓', harr: '↔', le: '≤', ge: '≥', ne: '≠', asymp: '≈', infin: '∞', check: '✓',
  szlig: 'ß', AElig: 'Æ', aelig: 'æ', Oslash: 'Ø', oslash: 'ø', Aring: 'Å', aring: 'å', ETH: 'Ð', eth: 'ð',
  THORN: 'Þ', thorn: 'þ', OElig: 'Œ', oelig: 'œ', Scaron: 'Š', scaron: 'š', Yuml: 'Ÿ', yuml: 'ÿ',
  Ccedil: 'Ç', ccedil: 'ç', Ntilde: 'Ñ', ntilde: 'ñ', Atilde: 'Ã', atilde: 'ã', Otilde: 'Õ', otilde: 'õ',
};
// The accented vowels: &eacute; &Agrave; &ouml; &icirc; and the rest (their places in Latin-1).
for (const [v, base, marks] of [['a', 0xe0, 'grave acute circ tilde uml ring'], ['e', 0xe8, 'grave acute circ uml'],
  ['i', 0xec, 'grave acute circ uml'], ['o', 0xf2, 'grave acute circ tilde uml'], ['u', 0xf9, 'grave acute circ uml']] as const) {
  marks.split(' ').forEach((m, k) => {
    NAMED[v + m] = String.fromCharCode(base + k);
    NAMED[v.toUpperCase() + m] = String.fromCharCode(base - 0x20 + k);
  });
}
NAMED.yacute = 'ý'; NAMED.Yacute = 'Ý';

// &#150; and friends: the Windows-1252 characters people's old pages write as numbers.
const CP1252 = '€�‚ƒ„…†‡ˆ‰Š‹Œ�Ž��‘’“”•–—˜™š›œ�žŸ';

/** v0.99.7: decode HTML entities: the common named ones and every numeric one; unknown names are left as written. */
export function decodeEntities(s: string): string {
  if (s.indexOf('&') < 0) return s;
  return s.replace(/&(#[0-9]{1,8}|#[xX][0-9a-fA-F]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});?/g, (all, body: string) => {
    if (body[0] === '#') {
      const n = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (n >= 0x80 && n <= 0x9f) return CP1252[n - 0x80]!;
      if (!n || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return '�';
      return String.fromCodePoint(n);
    }
    // v0.99.7 (audit): own names only ("&constructor;" is no entity).
    return Object.hasOwn(NAMED, body) ? NAMED[body]! : all;
  });
}

// ---------------------------------------------------------------------------------------------- tokenizer

interface Tag { name: string; close: boolean; attrs: Record<string, string> }

const RAW_TEXT = new Set(['script', 'style', 'textarea', 'xmp', 'template', 'noscript', 'title', 'noframes', 'iframe']);
const isNameStart = (c: number) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
const isSpace = (c: number) => c === 32 || c === 9 || c === 10 || c === 13 || c === 12;

/** Read a tag starting at `i` (just after "<" or "</"); returns the tag and the index after its ">". */
function readTag(s: string, i: number, close: boolean): { tag: Tag; end: number } {
  const n = s.length;
  let j = i;
  while (j < n) { const c = s.charCodeAt(j); if (isSpace(c) || c === 47 || c === 62) break; j++; }
  const tag: Tag = { name: s.slice(i, j).toLowerCase(), close, attrs: {} };
  while (j < n) {
    let c = s.charCodeAt(j);
    if (c === 62) return { tag, end: j + 1 };
    if (isSpace(c) || c === 47) { j++; continue; }
    const a = j;
    while (j < n) { c = s.charCodeAt(j); if (isSpace(c) || c === 47 || c === 62 || c === 61) break; j++; }
    if (j === a) { j++; continue; } // a stray "=" before any name
    const key = s.slice(a, j).toLowerCase();
    while (j < n && isSpace(s.charCodeAt(j))) j++;
    let value = '';
    if (s.charCodeAt(j) === 61) {
      j++;
      while (j < n && isSpace(s.charCodeAt(j))) j++;
      const q = s.charCodeAt(j);
      if (q === 34 || q === 39) {
        const e = s.indexOf(q === 34 ? '"' : "'", j + 1);
        const stop = e < 0 ? n : e;
        value = s.slice(j + 1, stop);
        j = e < 0 ? n : e + 1;
      } else {
        const v = j;
        while (j < n) { c = s.charCodeAt(j); if (isSpace(c) || c === 62) break; j++; }
        value = s.slice(v, j);
      }
    }
    // v0.99.7 (audit): an attribute named "constructor" or "__proto__" is an attribute like any other (never the prototype's).
    if (!Object.hasOwn(tag.attrs, key)) Object.defineProperty(tag.attrs, key, { value: decodeEntities(value), writable: true, enumerable: true, configurable: true });
  }
  return { tag, end: n };
}

/** A tag's own attribute (undefined when it has none of that name). */
const attrOf = (tag: Tag, key: string): string | undefined => (Object.hasOwn(tag.attrs, key) ? tag.attrs[key] : undefined);

/** Find "</name" (any case) from `i`; the index of its "<", or -1. */
function findClose(s: string, i: number, name: string): number {
  const want = '</' + name;
  let k = s.indexOf('</', i);
  while (k >= 0) {
    if (s.slice(k, k + want.length).toLowerCase() === want) {
      const c = s.charCodeAt(k + want.length);
      if (!(isNameStart(c) || (c >= 48 && c <= 57))) return k;
    }
    k = s.indexOf('</', k + 2);
  }
  return -1;
}

/** Find the "</template" that closes a template whose content starts at `i`, counting templates nested in it; -1 if none. */
function findTemplateClose(s: string, i: number): number {
  let depth = 1;
  let k = s.indexOf('<', i);
  while (k >= 0) {
    const close = s.charCodeAt(k + 1) === 47;
    const at = k + (close ? 2 : 1);
    if (s.slice(at, at + 8).toLowerCase() === 'template') {
      const c = s.charCodeAt(at + 8);
      if (!(isNameStart(c) || (c >= 48 && c <= 57) || c === 45)) {
        if (!close) depth++;
        else if (--depth === 0) return k;
      }
    }
    k = s.indexOf('<', k + 1);
  }
  return -1;
}

// ---------------------------------------------------------------------------------------------- tables

interface Cell { parts: string[]; len: number; colspan: number; rowspan: number; th: boolean; cls: string; id: string }
interface Row { cells: Cell[] }
interface Pending { rows: Row[]; row: Row | null; cell: Cell | null; caption: string; name: string; rowCols: number; rowsCut: boolean; colsCut: boolean }

const BLOCK = new Set(['br', 'div', 'p', 'li', 'ul', 'ol', 'dl', 'dt', 'dd', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'blockquote', 'pre', 'hr', 'section', 'article', 'header', 'footer', 'center', 'address', 'figure', 'figcaption']);
const HEADING = /^h[1-6]$/;
const TABLE_PART = new Set(['tr', 'td', 'th', 'thead', 'tbody', 'tfoot']);

/** Text parts → the cell's text: lines from the block breaks, whitespace collapsed in each, blank lines dropped. */
function finishText(parts: readonly string[]): string {
  return parts.join('').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l !== '').join('\n');
}

const spanOf = (v: string | undefined) => {
  const n = parseInt(String(v ?? '').trim(), 10);
  return Number.isFinite(n) && n > 1 ? Math.min(n, MAX_SPAN) : 1;
};

/** The spreadsheet column letters: 0 → A, 25 → Z, 26 → AA. */
function columnLetter(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/**
 * Drop Google's apparatus (freezebar cells, the column-letter row, the row-number cells), lay the cells out on a
 * grid (colspan: value in the first column, rowspan: blank below; at most MAX_GRID_COLUMNS wide, `onCut` told when
 * cells fall past it) and give each grid row its number. Rows are not padded: tableFromRows reads ragged rows.
 */
function layOut(raw: readonly Row[], onCut: () => void): { grid: string[][]; nums: number[] } {
  type Done = { text: string; colspan: number; rowspan: number; th: boolean; id: string; cls: string };
  let rows: Done[][] = [];
  for (const r of raw) {
    const cells = r.cells.filter((c) => !/(^|\s)freezebar-cell(\s|$)/.test(c.cls))
      .map((c) => ({ text: finishText(c.parts), colspan: c.colspan, rowspan: c.rowspan, th: c.th, id: c.id, cls: c.cls }));
    if (cells.length) rows.push(cells);
  }
  const widthOf = (r: readonly Done[]) => r.reduce((w, c) => w + c.colspan, 0);
  // The column-letter row. Google's (its corner <th> is a row-header / freezebar-origin, or the letters are <th>s with
  // ids ending in C<n>), or an empty corner followed by A, B, C… running the table's full width.
  const first = rows[0];
  let underCorner = false; // a letters row with an empty corner was dropped: the numbers below it start at row 1
  if (first && rows.length > 1) {
    const corner = first[0]!.text === '' && first.length > 1;
    const letters = first.slice(corner ? 1 : 0);
    const googleCorner = corner && first[0]!.th && /(^|\s)(row-header|freezebar-origin)/.test(first[0]!.cls);
    const googleIds = letters.length > 0 && letters.every((c) => c.th && /C\d+$/.test(c.id));
    const lettered = letters.every((c, i) => c.colspan === 1 && c.text === columnLetter(i));
    const width = Math.max(...rows.slice(1).map(widthOf));
    if (googleCorner || googleIds || (corner && lettered && 1 + letters.length >= width)) { rows = rows.slice(1); underCorner = corner; }
  }
  // The row-number cells: every row starts with a plain <th> holding a number. Google's own (its id ends in R<n>)
  // may skip hidden rows (and its number falls back on that n + 1); anyone else's need an empty corner atop them
  // (the letters row's, or the header row's first cell) and run 1, 2, 3… (under the header's corner, or 2, 3, 4…)
  // from the first row below it.
  let nums: number[] = [];
  if (rows.length > 1) {
    const lead = rows.map((r) => r[0]!);
    const plain = (c: Done) => c.th && c.colspan === 1 && c.rowspan === 1;
    const google = lead.every((c) => plain(c) && /R\d+$/.test(c.id));
    if (google) {
      const values = lead.map((c) => {
        if (/^\d{1,7}$/.test(c.text)) return Number(c.text);
        const m = /R(\d{1,7})$/.exec(c.id);
        return m ? Number(m[1]) + 1 : NaN;
      });
      if (values.every((v, i) => v >= 1 && (i === 0 || v > values[i - 1]!))) {
        nums = values;
        rows = rows.map((r) => r.slice(1));
      }
    } else if (underCorner || (lead[0]!.text === '' && rows[0]!.length > 1)) {
      const body = underCorner ? lead : lead.slice(1);
      const start = /^\d{1,7}$/.test(body[0]!.text) ? Number(body[0]!.text) : NaN;
      if ((start === 1 || (!underCorner && start === 2)) && body.every((c, i) => plain(c) && c.text === String(start + i))) {
        rows = rows.map((r) => r.slice(1));
      }
    }
  }
  if (!nums.length) nums = rows.map((_, i) => i + 1);
  // The grid: `down[c]` is how many rows below are still covered by a rowspan in column c.
  const grid: string[][] = [];
  let down: number[] = [];
  let cut = false;
  rows.forEach((r, ri) => {
    const out: string[] = [];
    const next = down.map((d) => Math.max(d - 1, 0));
    const left = rows.length - ri; // this row and those below it
    let col = 0;
    for (const c of r) {
      while (col < MAX_GRID_COLUMNS && (down[col] ?? 0) > 0) out[col++] = '';
      if (col >= MAX_GRID_COLUMNS) { cut = true; break; }
      const span = Math.min(c.rowspan, left);
      for (let k = 0; k < c.colspan; k++) {
        if (col + k >= MAX_GRID_COLUMNS) { cut = true; break; }
        out[col + k] = k === 0 ? c.text : '';
        if (span > 1) next[col + k] = Math.max(next[col + k] ?? 0, span - 1);
      }
      col += c.colspan;
    }
    // A rowspan's blank columns past this row's last cell.
    for (let k = col; k < down.length && k < MAX_GRID_COLUMNS; k++) if ((down[k] ?? 0) > 0) out[k] = '';
    for (let k = 0; k < out.length; k++) if (out[k] === undefined) out[k] = '';
    for (let k = 0; k < next.length; k++) if (next[k] === undefined) next[k] = 0;
    grid.push(out);
    down = next;
  });
  if (cut) onCut();
  return { grid, nums };
}

/**
 * v0.99.7: the tables of an HTML page, one ImportTable each (a table needs two rows of cells). `opts.sheet` names
 * them (the router passes the file's name, "Weapons"); else the table's `<caption>`, else the nearest heading above
 * it; several unnamed tables become "Table 1", "Table 2". Google's row numbers are kept as the rows' numbers.
 * Never throws; errors start with `source`.
 */
export function htmlTables(html: string, source: string, opts: { sheet?: string } = {}): ImportRead {
  const errors: string[] = [];
  const tables: ImportTable[] = [];
  try {
    let s = String(html ?? '');
    if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
    if (s.length > MAX_HTML_CHARS) {
      errors.push(`${source}: the page is longer than ${MAX_HTML_CHARS} characters; only the first ${MAX_HTML_CHARS} were read.`);
      s = s.slice(0, MAX_HTML_CHARS);
    }
    const found: { caption: string; name: string; grid: string[][]; nums: number[] }[] = [];
    let heading = '';
    let headParts: string[] | null = null;
    let capParts: string[] | null = null;
    let cur: Pending | null = null;
    let nest = 0;
    let tags = 0;
    let cellCount = 0;
    let stop = false;

    const cellAdd = (t: string) => {
      const c = cur?.cell;
      if (!c || c.len > MAX_GATHER) return;
      c.parts.push(t);
      c.len += t.length;
    };
    const closeCell = () => { if (cur) cur.cell = null; };
    const closeRow = () => { if (cur) { closeCell(); cur.row = null; } };
    const colsCut = () => {
      if (!cur || cur.colsCut) return;
      cur.colsCut = true;
      errors.push(`${source}: a table is wider than ${MAX_GRID_COLUMNS} columns; the cells past column ${MAX_GRID_COLUMNS} were not read.`);
    };
    const endTable = () => {
      if (!cur) return;
      closeRow();
      const { grid, nums } = layOut(cur.rows, colsCut);
      if (grid.length >= 2) found.push({ caption: cur.caption, name: cur.name, grid, nums });
      cur = null;
    };
    /** Start a row of the current table, unless it has all the rows it keeps. */
    const openRow = (): boolean => {
      if (!cur) return false;
      cur.rowCols = 0;
      if (cur.rows.length >= MAX_GATHER_ROWS) {
        cur.row = null;
        if (!cur.rowsCut) { cur.rowsCut = true; errors.push(`${source}: a table has more than ${MAX_GATHER_ROWS} rows; only the first ${MAX_GATHER_ROWS} were read.`); }
        return false;
      }
      cur.row = { cells: [] };
      cur.rows.push(cur.row);
      return true;
    };
    const text = (raw: string) => {
      const t = decodeEntities(raw.replace(/[\t\n\r\f ]+/g, ' '));
      if (cur && nest === 0 && capParts) capParts.push(t);
      else if (cur) cellAdd(t);
      else if (headParts) headParts.push(t);
    };
    const onTag = (tag: Tag) => {
      const { name, close } = tag;
      if (name === 'table') {
        if (!close) {
          if (cur) { nest++; cellAdd('\n'); return; }
          if (found.length >= MAX_HTML_TABLES) {
            errors.push(`${source}: the page has more than ${MAX_HTML_TABLES} tables; only the first ${MAX_HTML_TABLES} were read.`);
            stop = true;
            return;
          }
          cur = { rows: [], row: null, cell: null, caption: '', name: heading, rowCols: 0, rowsCut: false, colsCut: false };
          capParts = null;
          return;
        }
        if (nest > 0) { nest--; cellAdd('\n'); return; }
        endTable();
        return;
      }
      if (cur && nest > 0) { // inside a nested table: its structure only separates its text
        if (name === 'td' || name === 'th') cellAdd(' ');
        else if (name === 'tr' || BLOCK.has(name)) cellAdd('\n');
        return;
      }
      if (cur) {
        if (name === 'caption') {
          if (!close) { closeRow(); capParts = []; } else if (capParts) { cur.caption = finishText(capParts).replace(/\n/g, ' '); capParts = null; }
          return;
        }
        if (capParts) {
          // A caption never closed ends where the table's rows begin.
          if (TABLE_PART.has(name)) { cur.caption = finishText(capParts).replace(/\n/g, ' '); capParts = null; }
          else { if (BLOCK.has(name)) capParts.push('\n'); return; }
        }
        if (name === 'tr' || name === 'thead' || name === 'tbody' || name === 'tfoot') {
          closeRow();
          if (name === 'tr' && !close) openRow();
          return;
        }
        if (name === 'td' || name === 'th') {
          closeCell();
          if (close) return;
          if (!cur.row && !openRow()) return;
          const colspan = spanOf(attrOf(tag, 'colspan'));
          if (cur.rowCols >= MAX_GRID_COLUMNS) { colsCut(); return; } // past the widest grid: never laid out
          if (++cellCount > MAX_HTML_CELLS) {
            errors.push(`${source}: the page has more than ${MAX_HTML_CELLS} table cells; only the first ${MAX_HTML_CELLS} were read.`);
            stop = true;
            return;
          }
          cur.rowCols += colspan;
          cur.cell = { parts: [], len: 0, colspan, rowspan: spanOf(attrOf(tag, 'rowspan')), th: name === 'th', cls: attrOf(tag, 'class') ?? '', id: attrOf(tag, 'id') ?? '' };
          cur.row!.cells.push(cur.cell);
          return;
        }
        if (BLOCK.has(name)) cellAdd('\n');
        return;
      }
      if (HEADING.test(name)) {
        if (!close) headParts = [];
        else if (headParts) { const h = finishText(headParts).replace(/\n/g, ' '); if (h) heading = h; headParts = null; }
        return;
      }
      if (headParts && BLOCK.has(name)) headParts.push('\n');
    };

    const n = s.length;
    let i = 0;
    while (i < n) {
      const lt = s.indexOf('<', i);
      if (lt < 0) { text(s.slice(i)); break; }
      if (lt > i) text(s.slice(i, lt));
      const c = s.charCodeAt(lt + 1);
      if (c === 33 || c === 63) { // <!-- comment -->, <!DOCTYPE>, <![if …]>, <?xml …?>
        if (s.startsWith('<!-->', lt)) i = lt + 5; // an empty comment
        else if (s.startsWith('<!--->', lt)) i = lt + 6;
        else if (s.startsWith('<!--', lt)) { const e = s.indexOf('-->', lt + 4); i = e < 0 ? n : e + 3; }
        else if (s.startsWith('<![CDATA[', lt)) { const e = s.indexOf(']]>', lt + 9); i = e < 0 ? n : e + 3; }
        else { const e = s.indexOf('>', lt + 2); i = e < 0 ? n : e + 1; }
        continue;
      }
      const close = c === 47;
      if (!(isNameStart(close ? s.charCodeAt(lt + 2) : c))) { text('<'); i = lt + 1; continue; }
      if (++tags > MAX_HTML_TAGS) { errors.push(`${source}: the page has more than ${MAX_HTML_TAGS} tags; only the first ${MAX_HTML_TAGS} were read.`); break; }
      const { tag, end } = readTag(s, lt + (close ? 2 : 1), close);
      i = end;
      if (!close && RAW_TEXT.has(tag.name)) {
        const e = tag.name === 'template' ? findTemplateClose(s, i) : findClose(s, i, tag.name);
        if (e < 0) { i = n; break; }
        const g = s.indexOf('>', e);
        i = g < 0 ? n : g + 1;
        continue;
      }
      onTag(tag);
      if (stop) break;
    }
    nest = 0;
    endTable(); // a table never closed

    const named = found.map((f) => opts.sheet ?? (f.caption || f.name));
    const used = new Map<string, number>();
    found.forEach((f, k) => {
      let sheet = named[k]!;
      if (!sheet && found.length > 1) sheet = `Table ${k + 1}`;
      if (sheet) { const seen = (used.get(sheet) ?? 0) + 1; used.set(sheet, seen); if (seen > 1) sheet = `${sheet} (${seen})`; }
      const t = tableFromRows(source, sheet, f.grid, errors, 0);
      if (!t) return;
      const num = (r: number) => f.nums[r] ?? r + 1;
      const width = t.headers.length;
      for (const r of t.rows) {
        r.row = num(r.row);
        while (r.cells.length < width) r.cells.push(''); // the grid's rows are ragged; the table's are not
      }
      t.headRow = num(t.headRow);
      tables.push(t);
    });
    if (!tables.length) errors.push(`${source}: no table with a header and rows was found in the page.`);
  } catch (e) {
    errors.push(`${source}: the page could not be read: ${(e as Error)?.message ?? String(e)}`);
  }
  return { tables, errors };
}
