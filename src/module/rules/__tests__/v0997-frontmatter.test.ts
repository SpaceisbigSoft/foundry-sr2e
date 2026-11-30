import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseNote, MAX_FRONTMATTER_CHARS } from '../frontmatter.ts';

const fm = (yaml: string) => parseNote(`---\n${yaml}\n---\nBody text\n`);

describe('v0.99.7 frontmatter: splitting the note', () => {
  test('frontmatter, body and no errors', () => {
    const r = parseNote('---\nname: Zephyr Mk 2\n---\nSome body.\n');
    assert.deepEqual(r.frontmatter, { name: 'Zephyr Mk 2' });
    assert.equal(r.body, 'Some body.\n');
    assert.deepEqual(r.errors, []);
  });

  test('no frontmatter: empty object, the whole text is body', () => {
    const r = parseNote('Just text\nname: not a property\n');
    assert.deepEqual(r.frontmatter, {});
    assert.equal(r.body, 'Just text\nname: not a property\n');
    assert.deepEqual(r.errors, []);
  });

  test('CRLF line endings and a BOM', () => {
    const r = parseNote('\uFEFF---\r\nname: Quillon Fen\r\nrating: 4\r\n---\r\n# Quillon Fen\r\nText\r\n');
    assert.deepEqual(r.frontmatter, { name: 'Quillon Fen', rating: 4 });
    assert.equal(r.body, '# Quillon Fen\nText\n');
    assert.equal(r.title, 'Quillon Fen');
    assert.deepEqual(r.errors, []);
  });

  test('"..." closes the frontmatter too', () => {
    const r = parseNote('---\na: 1\n...\nbody');
    assert.deepEqual(r.frontmatter, { a: 1 });
    assert.equal(r.body, 'body');
  });

  test('unclosed frontmatter: read as no frontmatter, with an error', () => {
    const text = '---\nname: Zephyr Mk 2\nno end here\n';
    const r = parseNote(text);
    assert.deepEqual(r.frontmatter, {});
    assert.equal(r.body, text);
    assert.equal(r.errors.length, 1);
    assert.match(r.errors[0]!, /closing/);
  });

  test('frontmatter over 64 KB is ignored with an error', () => {
    const big = `pad: "${'x'.repeat(MAX_FRONTMATTER_CHARS + 10)}"`;
    const r = parseNote(`---\n${big}\n---\nafter\n`);
    assert.deepEqual(r.frontmatter, {});
    assert.equal(r.body, 'after\n');
    assert.equal(r.errors.length, 1);
    assert.match(r.errors[0]!, /64 KB/);
  });

  test('never throws on odd input', () => {
    for (const t of ['', '---', '---\n---', '---\n:\n---', '---\n  - a\n- b\n---', '---\n"unclosed: 1\n---', '---\n[\n---']) {
      assert.doesNotThrow(() => parseNote(t));
    }
    assert.doesNotThrow(() => parseNote(undefined as unknown as string));
  });
});

describe('v0.99.7 frontmatter: title', () => {
  test('from the first # heading', () => {
    assert.equal(parseNote('---\na: 1\n---\nIntro\n## Not this\n# Vortan Glide #\n# Later\n', 'x/y.md').title, 'Vortan Glide');
  });
  test('a heading inside fenced code does not count', () => {
    assert.equal(parseNote('```\n# code comment\n```\n# Real Title\n').title, 'Real Title');
  });
  test('from the file name without folders or .md', () => {
    assert.equal(parseNote('no heading', 'Vault/Gear/Zephyr Mk 2.md').title, 'Zephyr Mk 2');
    assert.equal(parseNote('no heading', 'Vault\\Gear\\Ashen Kite.MD').title, 'Ashen Kite');
    assert.equal(parseNote('#hashtag is not a heading').title, '');
  });
});

describe('v0.99.7 frontmatter: scalars', () => {
  test('quoted strings and escapes', () => {
    const r = fm([
      'damage: "38 (c)"',
      `single: 'it''s # not a comment'`,
      'double: "say \\"hi\\" \\\\ a\\nb\\tc"',
      'essence: "—"',
      'quotedNum: "12"',
      'trail: "x" # a comment',
    ].join('\n'));
    assert.deepEqual(r.frontmatter, {
      damage: '38 (c)', single: "it's # not a comment", double: 'say "hi" \\ a\nb\tc', essence: '—', quotedNum: '12', trail: 'x',
    });
    assert.deepEqual(r.errors, []);
  });

  test('plain scalars: numbers, text that only looks numeric, comments', () => {
    const r = fm([
      'street_index: 2',
      'neg: -3',
      'plus: +4',
      'float: 1.5',
      'exp: 2e3',
      'cost: 15,000¥/refill',
      'thousands: 1,500',
      'time: 3/36 hrs',
      'money: 8M',
      'zeros: 007',
      'zero: 0',
      'clock: 10:30',
      'note: plain text # trailing comment',
      'hash: C#minor',
      'spaced:    padded value   ',
    ].join('\n'));
    assert.deepEqual(r.frontmatter, {
      street_index: 2, neg: -3, plus: 4, float: 1.5, exp: 2000, cost: '15,000¥/refill', thousands: '1,500', time: '3/36 hrs',
      money: '8M', zeros: '007', zero: 0, clock: '10:30', note: 'plain text', hash: 'C#minor', spaced: 'padded value',
    });
    assert.deepEqual(r.errors, []);
  });

  test('booleans (true/false only) and nulls', () => {
    const r = fm('a: true\nb: FALSE\nc: yes\nd: no\nart:\ne: ~\nf: null\ng: Null # c');
    assert.deepEqual(r.frontmatter, { a: true, b: false, c: 'yes', d: 'no', art: null, e: null, f: null, g: null });
  });

  test('wikilinks stay as text', () => {
    const r = fm('source: [[Some Book (X)]]\nimg: ![[pic.png]]\nquoted: "[[Other Book|alias]]"');
    assert.deepEqual(r.frontmatter, { source: '[[Some Book (X)]]', img: '![[pic.png]]', quoted: '[[Other Book|alias]]' });
    assert.deepEqual(r.errors, []);
  });

  test('keys with spaces, dashes and quotes', () => {
    const r = fm('Street Index: 3\nfire-mode: SA/BF\n"odd: key": 1\n\'other\': two');
    assert.deepEqual(r.frontmatter, { 'Street Index': 3, 'fire-mode': 'SA/BF', 'odd: key': 1, other: 'two' });
  });

  test('comment lines and blank lines are skipped', () => {
    const r = fm('# a comment\n\na: 1\n   # indented comment\nb: 2');
    assert.deepEqual(r.frontmatter, { a: 1, b: 2 });
    assert.deepEqual(r.errors, []);
  });
});

describe('v0.99.7 frontmatter: lists and maps', () => {
  test('inline lists, with quoted commas and brackets', () => {
    const r = fm('mix: [a, "b, c", 3, \'d]\', true]\nempty: []\nnested: [[1, 2], x]\ntags: [a/b, c]\nlinks: [[[Zeta Note]], "[[Eta Note]]"]');
    assert.deepEqual(r.frontmatter, {
      mix: ['a', 'b, c', 3, 'd]', true], empty: [], nested: [[1, 2], 'x'], tags: ['a/b', 'c'], links: ['[[Zeta Note]]', '[[Eta Note]]'],
    });
    assert.deepEqual(r.errors, []);
  });

  test('block lists, indented or at the key\'s indent', () => {
    const r = fm([
      'sources:',
      '  - "[[Some Book (X)]]"',
      '  - "[[Other Book (Y)]]"',
      'aliases:',
      '- Zephyr',
      '- "Zephyr, Mk 2"',
      '- 4',
      'after: done',
    ].join('\n'));
    assert.deepEqual(r.frontmatter, {
      sources: ['[[Some Book (X)]]', '[[Other Book (Y)]]'], aliases: ['Zephyr', 'Zephyr, Mk 2', 4], after: 'done',
    });
    assert.deepEqual(r.errors, []);
  });

  test('unquoted wikilinks in a block list stay text', () => {
    assert.deepEqual(fm('up:\n  - [[Parent Note]]').frontmatter, { up: ['[[Parent Note]]'] });
  });

  test('nested maps (two levels) and lists of maps', () => {
    const r = fm([
      'stats:',
      '  body: 4',
      '  quick: 5',
      '  extra:',
      '    reach: 1',
      '    tags: [a/b, c]',
      'modes:',
      '  - name: Burst',
      '    rounds: 3',
      '  - name: Single',
      'top: 1',
    ].join('\n'));
    assert.deepEqual(r.frontmatter, {
      stats: { body: 4, quick: 5, extra: { reach: 1, tags: ['a/b', 'c'] } },
      modes: [{ name: 'Burst', rounds: 3 }, { name: 'Single' }],
      top: 1,
    });
    assert.deepEqual(r.errors, []);
  });

  test('block scalars: literal keeps lines, folded joins them, chomping', () => {
    const r = fm([
      'lit: |',
      '  line one',
      '    indented',
      '',
      '  line three',
      'fold: >',
      '  joined',
      '  together',
      '',
      '  new paragraph',
      'strip: |-',
      '  no newline',
      'next: 1',
    ].join('\n'));
    assert.deepEqual(r.frontmatter, {
      lit: 'line one\n  indented\n\nline three\n', fold: 'joined together\nnew paragraph\n', strip: 'no newline', next: 1,
    });
  });
});

describe('v0.99.7 frontmatter: bad lines and unsafe keys', () => {
  test('__proto__, prototype and constructor keys are dropped inside a map; at the top they are own properties', () => {
    // v0.99.7 (audit, SEC-B-4): a property named "constructor" is an unknown property like any other, never the prototype.
    const r = fm('__proto__: 5\nprototype: 1\nconstructor: x\nsafe: 1\nnested:\n  __proto__:\n    polluted: true\n  constructor: y\n  ok: 2');
    assert.deepEqual(Object.keys(r.frontmatter), ['__proto__', 'prototype', 'constructor', 'safe', 'nested']);
    assert.equal(Object.getOwnPropertyDescriptor(r.frontmatter, '__proto__')?.value, 5);
    assert.equal(r.frontmatter.prototype, 1);
    assert.equal(r.frontmatter.constructor, 'x');
    assert.equal(Object.getPrototypeOf(r.frontmatter), Object.prototype);
    assert.deepEqual({ ...(r.frontmatter.nested as object) }, { ok: 2 });
    assert.equal(Object.getPrototypeOf(r.frontmatter.nested), Object.prototype);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
    assert.equal(r.errors.length, 2);
  });

  test('unreadable lines are reported with their line number and skipped', () => {
    const r = fm('a: 1\nnot a property line\nkey:value\nb: "unclosed\nc: [1, 2\nd: 4');
    assert.equal(r.frontmatter.a, 1);
    assert.equal(r.frontmatter.d, 4);
    assert.equal(r.frontmatter.b, '"unclosed');
    assert.equal(r.frontmatter.c, '[1, 2');
    assert.ok(!('not a property line' in r.frontmatter));
    assert.ok(r.errors.some((e) => e.startsWith('line 3:')), r.errors.join('; '));
    assert.ok(r.errors.some((e) => e.startsWith('line 4:')));
    assert.ok(r.errors.some((e) => e.startsWith('line 5:')));
    assert.ok(r.errors.some((e) => e.startsWith('line 6:')));
  });

  test('a duplicate key keeps the last value and says so', () => {
    const r = fm('a: 1\na: 2');
    assert.deepEqual(r.frontmatter, { a: 2 });
    assert.equal(r.errors.length, 1);
  });
});

test('v0.99.7 review: very deep lists and long key-less lines never throw or stall', () => {
  let t = Date.now();
  const deep = parseNote(`---\nk:\n${'- '.repeat(9000)}x\nb: 2\n---\n`);
  assert.equal(deep.frontmatter.b, 2);
  assert.ok(deep.errors.some((e) => /nested too deeply/.test(e)));
  const long = parseNote(`---\na${' '.repeat(60000)}b\nc: 1\n---\n`);
  assert.equal(long.frontmatter.c, 1);
  assert.ok(Date.now() - t < 1000, `${Date.now() - t} ms`);
  t = 0;
});

