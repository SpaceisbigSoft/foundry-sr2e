/**
 * v0.99.7: read a Markdown note's frontmatter (Obsidian "properties") and body. Pure; no Foundry, no Node.
 *
 * The frontmatter is read with a small YAML subset, enough for what Obsidian writes and what people type by hand:
 * `key: value` scalars, quoted strings, numbers, true/false, null, inline lists, block lists, nested maps and
 * `|` / `>` block scalars. Anything else is reported as an error and skipped; nothing here throws.
 * Wikilinks (`[[Note]]`) are left as text for another module to resolve.
 */

export type FmValue = string | number | boolean | null | FmValue[] | { [k: string]: FmValue };

export interface ParsedNote {
  frontmatter: Record<string, FmValue>;
  body: string;
  title: string;
  errors: string[];
}

/** Frontmatter longer than this (in characters) is ignored, with an error. */
export const MAX_FRONTMATTER_CHARS = 64 * 1024;

/**
 * Keys that are never created inside a nested map, so a note cannot reach an object's prototype. v0.99.7 (audit): a
 * top-level property of these names is kept, as an own key (never written through the prototype), so it reads as
 * the unknown property it is.
 */
const UNSAFE_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

/** One line of the frontmatter: its 1-based line number in the file, its indent and its text without the indent. */
interface Line { n: number; indent: number; text: string; raw: string }

/**
 * Split a note into frontmatter, body and title. `fileName` (folders and `.md` are dropped) is the title when the
 * body has no `# Heading`.
 */
export function parseNote(text: string, fileName = '', opts: { maxFrontmatter?: number } = {}): ParsedNote {
  const maxFm = opts.maxFrontmatter ?? MAX_FRONTMATTER_CHARS;
  const errors: string[] = [];
  let src = typeof text === 'string' ? text : '';
  if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);
  src = src.replace(/\r\n?/g, '\n');
  const lines = src.split('\n');

  let frontmatter: Record<string, FmValue> = {};
  let body = src;
  if (lines.length > 0 && lines[0]!.trimEnd() === '---') {
    let close = -1;
    for (let i = 1; i < lines.length; i++) {
      const t = lines[i]!.trimEnd();
      if (t === '---' || t === '...') { close = i; break; }
    }
    if (close < 0) {
      errors.push('The frontmatter has no closing "---" line; it was read as part of the note.');
    } else {
      body = lines.slice(close + 1).join('\n');
      const fmLines = lines.slice(1, close);
      const size = fmLines.reduce((s, l) => s + l.length + 1, 0);
      if (size > maxFm) {
        errors.push(`The frontmatter is larger than ${Math.round(maxFm / 1024)} KB; it was ignored.`);
      } else {
        try { frontmatter = parseYamlSubset(fmLines, errors); } catch (e) { frontmatter = {}; errors.push(`the properties couldn't be read (${(e as Error)?.message ?? e})`); }
      }
    }
  }
  return { frontmatter, body, title: headingTitle(body) ?? fileTitle(fileName), errors };
}

// ---------------------------------------------------------------- Title

/** The text of the body's first level-1 ATX heading (outside fenced code), or null. */
function headingTitle(body: string): string | null {
  let fence: string | null = null;
  for (const line of body.split('\n')) {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (fence === null) fence = f[1]![0]!;
      else if (f[1]![0] === fence) fence = null;
      continue;
    }
    if (fence !== null) continue;
    const h = atxHeading(line, 1);
    if (h && h.level === 1 && h.text.trim()) return h.text.trim();
  }
  return null;
}

/**
 * v0.99.7 (audit): an ATX heading line ("## Title ##") as its level and text, or null; what
 * /^\s{0,3}(#{1,maxLevel})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/ gives, without its quadratic time on a long line of spaces.
 */
export function atxHeading(line: string, maxLevel = 6): { level: number; text: string } | null {
  const s = String(line ?? '');
  let i = 0;
  while (i < 3 && i < s.length && /\s/.test(s[i]!)) i++;
  // (Up to three of JavaScript's spaces, then the marks: "\s{0,3}#" never needs fewer, as no space is a "#".)
  if (s[i] !== '#') return null;
  let j = i;
  while (s[j] === '#') j++;
  const level = j - i;
  if (level > maxLevel || (s[j] !== ' ' && s[j] !== '\t')) return null;
  while (s[j] === ' ' || s[j] === '\t') j++;
  // "." matches no line terminator: a line holding one is not a heading.
  for (let k = j; k < s.length; k++) { const c = s.charCodeAt(k); if (c === 10 || c === 13 || c === 0x2028 || c === 0x2029) return null; }
  let end = s.length;
  while (end > j && (s[end - 1] === ' ' || s[end - 1] === '\t')) end--;
  // A closing run of "#" after a space or tab is not part of the text.
  let h = end;
  while (h > j && s[h - 1] === '#') h--;
  if (h < end && h > j && (s[h - 1] === ' ' || s[h - 1] === '\t')) {
    let t = h;
    while (t > j && (s[t - 1] === ' ' || s[t - 1] === '\t')) t--;
    end = t;
  }
  return { level, text: s.slice(j, end) };
}

/** A file name without its folders and without a `.md` extension. */
function fileTitle(fileName: string): string {
  const base = String(fileName ?? '').split(/[\\/]/).pop() ?? '';
  return base.replace(/\.md$/i, '').trim();
}

// ---------------------------------------------------------------- YAML subset

/** A plain key, or a quoted one, then a colon at the end of the line or before whitespace. */
const PLAIN_KEY = /^([\p{L}\p{N}_][\p{L}\p{N}_.\-]*(?:[ \t]+[\p{L}\p{N}_.\-]+)*)[ \t]*:(?:[ \t]+(.*))?$/u;
const QUOTED_KEY = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*')[ \t]*:(?:[ \t]+(.*))?$/;
const BLOCK_SCALAR = /^([|>])([+-]?)[1-9]?[+-]?(?:[ \t]+#.*)?$/;

function parseYamlSubset(rawLines: string[], errors: string[]): Record<string, FmValue> {
  const lines: Line[] = rawLines.map((raw, i) => {
    const indent = /^[ \t]*/.exec(raw)![0].length;
    return { n: i + 2, indent, text: raw.slice(indent).trimEnd(), raw };
  });
  const p = new Parser(lines, errors);
  const out = p.map(0, firstIndent(lines));
  for (let i = p.pos; i < lines.length; i++) {
    if (isMeaningful(lines[i]!)) { errors.push(`line ${lines[i]!.n}: could not be read; skipped`); }
  }
  return out;
}

function isMeaningful(l: Line): boolean {
  return l.text !== '' && !l.text.startsWith('#');
}

function firstIndent(lines: Line[]): number {
  for (const l of lines) if (isMeaningful(l)) return l.indent;
  return 0;
}

const isDash = (t: string): boolean => t === '-' || t.startsWith('- ') || t.startsWith('-\t');

class Parser {
  pos = 0;

  constructor(private readonly lines: Line[], private readonly errors: string[]) {}

  /** The next line that is not blank or a comment (moving pos to it), or null at the end. */
  private peek(): Line | null {
    while (this.pos < this.lines.length && !isMeaningful(this.lines[this.pos]!)) this.pos++;
    return this.lines[this.pos] ?? null;
  }

  private err(l: Line, msg: string): void {
    if (this.errors.length < 200) this.errors.push(`line ${l.n}: ${msg}`);
  }

  /** Skip a line and any lines indented under it. */
  private skipUnder(l: Line): void {
    this.pos++;
    while (this.pos < this.lines.length) {
      const next = this.lines[this.pos]!;
      if (isMeaningful(next) && next.indent <= l.indent) break;
      this.pos++;
    }
  }

  /** A block mapping whose keys sit at `indent`. */
  map(depth: number, indent: number): Record<string, FmValue> {
    const out: Record<string, FmValue> = {};
    for (;;) {
      const l = this.peek();
      if (!l || l.indent < indent) return out;
      if (l.indent > indent) { this.err(l, 'unexpected indent; skipped'); this.skipUnder(l); continue; }
      if (isDash(l.text)) { this.err(l, 'a list item where a "key: value" line was expected; skipped'); this.skipUnder(l); continue; }

      const m = PLAIN_KEY.exec(l.text) ?? QUOTED_KEY.exec(l.text);
      if (!m) { this.err(l, 'not a "key: value" line; skipped'); this.skipUnder(l); continue; }
      const rawKey = m[1]!;
      const key = rawKey.startsWith('"') || rawKey.startsWith("'") ? unquote(rawKey) : rawKey.trim();
      const rest = (m[2] ?? '').trim();
      this.pos++;

      const value = this.valueAfterKey(l, rest, depth);
      if (UNSAFE_KEYS.has(key) && depth > 0) { this.err(l, `the key "${key}" is not allowed; ignored`); continue; }
      if (Object.hasOwn(out, key)) this.err(l, `the key "${key}" appears twice; the last one is used`);
      // An own key whatever its name ("__proto__" assigned would set the object's prototype).
      Object.defineProperty(out, key, { value, writable: true, enumerable: true, configurable: true });
    }
  }

  /** The value of `key:` given the rest of its line; reads any block (list, map, block scalar) under it. */
  private valueAfterKey(l: Line, rest: string, depth: number): FmValue {
    if (rest === '' || rest.startsWith('#')) {
      const next = this.peek();
      if (!next) return null;
      if (isDash(next.text) && next.indent >= l.indent) return this.list(depth + 1, next.indent);
      if (next.indent > l.indent) {
        if (depth >= 16) { this.err(next, 'nested too deeply; skipped'); this.skipUnder(l); return null; }
        return this.map(depth + 1, next.indent);
      }
      return null;
    }
    const bs = BLOCK_SCALAR.exec(rest);
    if (bs) return this.blockScalar(l.indent, bs[1] as '|' | '>', bs[2] as '' | '+' | '-');
    return scalar(rest, (msg) => this.err(l, msg));
  }

  /** A block list whose dashes sit at `indent`. */
  private list(depth: number, indent: number): FmValue[] {
    const out: FmValue[] = [];
    for (;;) {
      const l = this.peek();
      if (!l || l.indent !== indent || !isDash(l.text)) {
        if (l && l.indent > indent) { this.err(l, 'unexpected indent in a list; skipped'); this.skipUnder(l); continue; }
        return out;
      }
      const item = l.text.slice(1).replace(/^[ \t]+/, '');
      const offset = l.text.length - item.length;
      if (item === '' || item.startsWith('#')) {
        this.pos++;
        const next = this.peek();
        if (next && next.indent > indent) {
          if (depth >= 16) { this.err(next, 'nested too deeply; skipped'); this.skipUnder(next); out.push(null); continue; }
          out.push(isDash(next.text) ? this.list(depth + 1, next.indent) : this.map(depth + 1, next.indent));
        } else out.push(null);
        continue;
      }
      if (isDash(item) && depth >= 16) { this.err(l, 'nested too deeply; skipped'); this.skipUnder(l); out.push(null); continue; }
      if (isDash(item)) {
        // "- - a": a list inside a list, read from a stand-in line at the inner dash.
        this.lines[this.pos] = { ...l, indent: l.indent + offset, text: item };
        out.push(this.list(depth + 1, l.indent + offset));
        continue;
      }
      const keyed = (!/^["'[{]/.test(item) && PLAIN_KEY.test(item)) || /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*')[ \t]*:(?:[ \t]|$)/.test(item);
      if (keyed && depth < 16) {
        // "- key: value": a map item; its keys line up with the text after the dash.
        this.lines[this.pos] = { ...l, indent: l.indent + offset, text: item };
        out.push(this.map(depth + 1, l.indent + offset));
        continue;
      }
      this.pos++;
      out.push(scalar(item, (msg) => this.err(l, msg)));
    }
  }

  /** A `|` (literal) or `>` (folded) block scalar under a key at `parentIndent`. */
  private blockScalar(parentIndent: number, style: '|' | '>', chomp: '' | '+' | '-'): string {
    const raw: string[] = [];
    while (this.pos < this.lines.length) {
      const l = this.lines[this.pos]!;
      if (l.text !== '' && l.indent <= parentIndent) break;
      raw.push(l.raw);
      this.pos++;
    }
    const indents = raw.filter((r) => r.trim() !== '').map((r) => /^[ \t]*/.exec(r)![0].length);
    const common = indents.length ? Math.min(...indents) : 0;
    const content = raw.map((r) => (r.trim() === '' ? '' : r.slice(common).trimEnd()));
    let trailing = 0;
    while (content.length && content[content.length - 1] === '') { content.pop(); trailing++; }

    let text: string;
    if (style === '|') text = content.join('\n');
    else {
      text = '';
      let prevBlank = true;
      for (const c of content) {
        if (c === '') { text += '\n'; prevBlank = true; continue; }
        text += prevBlank ? c : ` ${c}`;
        prevBlank = false;
      }
    }
    if (content.length === 0) return '';
    if (chomp === '-') return text;
    if (chomp === '+') return text + '\n'.repeat(trailing + 1);
    return `${text}\n`;
  }
}

// ---------------------------------------------------------------- Scalars

const NUMBER = /^[+-]?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;
const WIKILINK = /^!?\[\[[^[\]]+\]\]$/;

/** One scalar or inline list, as written after `key: ` or `- `. */
function scalar(text: string, err: (msg: string) => void): FmValue {
  const t = text.trim();
  if (t.startsWith('"') || t.startsWith("'")) {
    const q = readQuoted(t, 0);
    if (!q) { err('a quoted value has no closing quote; read as text'); return t; }
    const after = t.slice(q.end).trim();
    if (after && !after.startsWith('#')) err('text after a closing quote was ignored');
    return q.value;
  }
  if (t.startsWith('[') && !WIKILINK.test(stripComment(t))) {
    const r = readFlowList(t, 0, err);
    if (!r) { err('an inline list has no closing "]"; read as text'); return stripComment(t); }
    const after = t.slice(r.end).trim();
    if (after && !after.startsWith('#')) err('text after an inline list was ignored');
    return r.value;
  }
  return plain(stripComment(t));
}

/** A plain (unquoted) scalar: null, true/false, a number, or text. */
function plain(t: string): FmValue {
  if (t === '' || t === '~' || /^null$/i.test(t)) return null;
  if (/^true$/i.test(t)) return true;
  if (/^false$/i.test(t)) return false;
  if (NUMBER.test(t)) {
    const n = Number(t);
    if (Number.isFinite(n)) return n;
  }
  return t;
}

/** Drop a trailing ` # comment` (a `#` after whitespace) from a plain value. */
function stripComment(t: string): string {
  const m = /[ \t]#/.exec(t);
  return (m ? t.slice(0, m.index) : t).trim();
}

/** Remove the quotes from a quoted key. */
function unquote(s: string): string {
  return readQuoted(s, 0)?.value ?? s;
}

/** A quoted string starting at `start` (which holds the quote): its value and the index after the closing quote. */
function readQuoted(s: string, start: number): { value: string; end: number } | null {
  const q = s[start];
  let out = '';
  for (let i = start + 1; i < s.length; i++) {
    const c = s[i]!;
    if (q === "'") {
      if (c === "'") {
        if (s[i + 1] === "'") { out += "'"; i++; continue; }
        return { value: out, end: i + 1 };
      }
      out += c;
      continue;
    }
    if (c === '"') return { value: out, end: i + 1 };
    if (c === '\\' && i + 1 < s.length) {
      const e = s[++i]!;
      const map: Record<string, string> = { n: '\n', t: '\t', r: '\r', '0': '\0', '"': '"', '\\': '\\', '/': '/', ' ': ' ' };
      if (Object.hasOwn(map, e)) out += map[e];
      else if (e === 'u' && /^[0-9a-fA-F]{4}$/.test(s.slice(i + 1, i + 5))) { out += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16)); i += 4; }
      else out += `\\${e}`;
      continue;
    }
    out += c;
  }
  return null;
}

/** An inline list starting at `start` (which holds `[`): its items and the index after the closing `]`. */
function readFlowList(s: string, start: number, err: (msg: string) => void, depth = 0): { value: FmValue[]; end: number } | null {
  const out: FmValue[] = [];
  let i = start + 1;
  let item = '';
  // An empty item (as in "[a, , b]") is skipped.
  const push = () => {
    const t = item.trim();
    if (t !== '') out.push(plain(t));
    item = '';
  };
  while (i < s.length) {
    const c = s[i]!;
    if ((c === '"' || c === "'") && item.trim() === '') {
      const q = readQuoted(s, i);
      if (!q) return null;
      out.push(q.value);
      item = '';
      i = q.end;
      // Skip to the next comma or the end of the list.
      while (i < s.length && s[i] !== ',' && s[i] !== ']') i++;
      if (s[i] === ',') { i++; continue; }
      if (s[i] === ']') return { value: out, end: i + 1 };
      return null;
    }
    if (c === '[' && item.trim() === '') {
      const rest = s.slice(i);
      const link = /^\[\[[^[\]]+\]\]/.exec(rest);
      if (link) { item += link[0]; i += link[0].length; continue; }
      if (depth >= 16) return null;
      const inner = readFlowList(s, i, err, depth + 1);
      if (!inner) return null;
      out.push(inner.value);
      item = '';
      i = inner.end;
      while (i < s.length && s[i] !== ',' && s[i] !== ']') i++;
      if (s[i] === ',') { i++; continue; }
      if (s[i] === ']') return { value: out, end: i + 1 };
      return null;
    }
    if (c === ',') { push(); i++; continue; }
    if (c === ']') {
      push();
      return { value: out, end: i + 1 };
    }
    item += c;
    i++;
  }
  return null;
}
