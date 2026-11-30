/**
 * Audit 0.99.7 (SEC-A-1): a card whispered to the GMs only carries no `rolls`. Foundry hands a message's roll data
 * to every client (a player's console showed the hidden items, TNs and results in a live run), and Dice So Nice
 * would show the faces: the dice of a GM-only card are in its text. This scans every source file's object literals:
 * one with a GM-only `whisper` (the GM list, directly or in a spread branch) must not also have a `rolls` key.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(process.cwd(), 'src/module');

function files(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== '__tests__') files(p, out); } else if (p.endsWith('.ts')) out.push(p);
  }
  return out;
}

/** The source with string and template-literal text blanked (same length), so braces in text are not counted. */
export function blankStrings(s: string): string {
  const out = s.split('');
  let i = 0;
  const stack: string[] = []; // '`' for a template, '{' for a ${ } inside one
  const blank = (a: number, b: number) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' '; };
  while (i < s.length) {
    const c = s[i]!;
    const inTpl = stack[stack.length - 1] === '`';
    if (inTpl) {
      if (c === '\\') { blank(i, i + 2); i += 2; continue; }
      if (c === '`') { stack.pop(); i++; continue; }
      if (c === '$' && s[i + 1] === '{') { stack.push('{'); i += 2; continue; }
      blank(i, i + 1); i++; continue;
    }
    if (c === '/' && s[i + 1] === '/') { const e = s.indexOf('\n', i); const end = e < 0 ? s.length : e; blank(i, end); i = end; continue; }
    if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); const end = e < 0 ? s.length : e + 2; blank(i, end); i = end; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < s.length && s[j] !== c && s[j] !== '\n') j += s[j] === '\\' ? 2 : 1;
      blank(i + 1, j); i = j + 1; continue;
    }
    if (c === '`') { stack.push('`'); i++; continue; }
    if (c === '{' && stack.length) { stack.push('{'); i++; continue; }
    if (c === '}' && stack[stack.length - 1] === '{') { stack.pop(); i++; continue; }
    i++;
  }
  return out.join('');
}

const GM_ONLY = [
  /^gms$/, /^gmIds\(\)$/, /^\[\.\.\.gmIds\(\)\]$/, /^\[\.\.\.gms\]$/,
  /^\[\.\.\.\(.*\.users \?\? \[\]\)\]\.filter\(\(u: any\) => u\.isGM\)\.map\(\(u: any\) => (?:String\()?u\.id\)?\)$/,
];

interface Obj { start: number; end: number; keys: Map<string, string>; spreads: Array<[number, number]> }

/** Every `{ … }` object literal with its direct keys (value text) and its direct `...( … )` spreads. */
export function objects(clean: string): Obj[] {
  const out: Obj[] = [];
  const open: Array<{ start: number; ch: string }> = [];
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]!;
    if (c === '{' || c === '(' || c === '[') open.push({ start: i, ch: c });
    else if (c === '}' || c === ')' || c === ']') {
      const o = open.pop();
      if (!o || o.ch !== '{') continue;
      const body = clean.slice(o.start + 1, i);
      // Split the direct level on commas.
      const parts: Array<[number, number]> = [];
      let d = 0; let from = 0;
      for (let k = 0; k < body.length; k++) {
        const b = body[k]!;
        if ('{(['.includes(b)) d++; else if ('})]'.includes(b)) d--;
        else if (b === ',' && d === 0) { parts.push([from, k]); from = k + 1; }
      }
      parts.push([from, body.length]);
      const keys = new Map<string, string>(); const spreads: Array<[number, number]> = [];
      for (const [a, b] of parts) {
        const t = body.slice(a, b).trim();
        const m = /^([A-Za-z_$][\w$]*)\s*(?::\s*([\s\S]*))?$/.exec(t);
        if (m) keys.set(m[1]!, (m[2] ?? m[1]!).trim());
        else if (t.startsWith('...')) spreads.push([o.start + 1 + a, o.start + 1 + b]);
      }
      out.push({ start: o.start, end: i, keys, spreads });
    }
  }
  return out;
}

const gmOnly = (o: Obj) => { const w = o.keys.get('whisper'); return w != null && GM_ONLY.some((r) => r.test(w.replace(/\s+/g, ' '))); };

/** Lines (1-based) of object literals that give `rolls` to a GM-only whisper. */
export function gmCardsWithRolls(src: string): number[] {
  const clean = blankStrings(src);
  const objs = objects(clean);
  const lines: number[] = [];
  const lineOf = (i: number) => src.slice(0, i).split('\n').length;
  for (const o of objs) {
    if (!o.keys.has('rolls')) continue;
    // Direct: { whisper: gms, rolls }. Spread: { rolls, ...(x ? { whisper: gms } : {}) }.
    const bad = gmOnly(o) || o.spreads.some(([a, b]) => objs.some((n) => n.start >= a && n.end <= b && gmOnly(n)
      // a branch object directly in this spread (not one nested deeper inside another object)
      && !objs.some((m) => m !== n && m.start > a && m.start < n.start && m.end > n.end)));
    if (bad) lines.push(lineOf(o.start));
  }
  // { whisper: gms, ...(x ? { rolls } : {}) }
  for (const o of objs) {
    if (!gmOnly(o)) continue;
    if (o.spreads.some(([a, b]) => objs.some((n) => n.start >= a && n.end <= b && n.keys.has('rolls')))) lines.push(lineOf(o.start));
  }
  return lines;
}

describe('SEC-A-1: GM-only cards carry no rolls', () => {
  test('the scanner finds the patterns it is for', () => {
    const probe = [
      "a({ whisper: gms, blind: true, rolls, content: `<p>${x({ y })}</p>` });",
      'b({ rolls: r.rolls, whisper: gmIds() });',
      'c({ rolls, ...(opts.whisper ? { whisper: gms, blind: true } : {}) });',
      'd({ speaker, whisper: [...((game as any).users ?? [])].filter((u: any) => u.isGM).map((u: any) => u.id), rolls });',
    ].join('\n');
    assert.deepEqual(gmCardsWithRolls(probe), [1, 2, 3, 4]);
    const fine = [
      "a({ whisper: gms, blind: true, content: '{ rolls }' });",
      'b({ ...(o.public ? { rolls } : { whisper: gms }) });',
      'c({ rolls, whisper: [...new Set([...gms, me])] });',
      'd({ ...(opts.whisper ? { whisper: gms, blind: true } : { rolls }) });',
    ].join('\n');
    assert.deepEqual(gmCardsWithRolls(fine), []);
  });

  test('no source file gives rolls to a GM-only whisper', () => {
    const bad: string[] = [];
    for (const f of files(ROOT)) for (const l of gmCardsWithRolls(fs.readFileSync(f, 'utf8'))) bad.push(`${path.relative(process.cwd(), f)}:${l}`);
    assert.deepEqual(bad, []);
  });
});
