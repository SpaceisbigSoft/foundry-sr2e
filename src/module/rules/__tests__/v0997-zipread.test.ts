import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { readZip, decodeText } from '../zipread.ts';

// ---------------------------------------------------------------- A tiny ZIP writer for the tests

const CRC_TABLE = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = CRC_TABLE[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

interface FileSpec {
  name: string;
  data?: string | Uint8Array;
  method?: 0 | 8 | 12;
  flags?: number;
  /** Override the recorded uncompressed size (to fake a lying header). */
  uSize?: number;
  /** Override the recorded CRC. */
  crc?: number;
}

const enc = new TextEncoder();

function makeZip(files: FileSpec[], comment = ''): Uint8Array {
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const raw = typeof f.data === 'string' ? enc.encode(f.data) : f.data ?? new Uint8Array(0);
    const method = f.method ?? 8;
    const packed = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
    const name = enc.encode(f.name);
    const flags = (f.flags ?? 0) | 0x800;
    const crc = f.crc ?? crc32(raw);
    const uSize = f.uSize ?? raw.length;

    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, flags, true);
    lh.setUint16(8, method, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, packed.length, true);
    lh.setUint32(22, uSize, true);
    lh.setUint16(26, name.length, true);
    const local = concat([new Uint8Array(lh.buffer), name, packed]);

    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, flags, true);
    ch.setUint16(10, method, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, packed.length, true);
    ch.setUint32(24, uSize, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    centrals.push(concat([new Uint8Array(ch.buffer), name]));
    locals.push(local);
    offset += local.length;
  }
  const cd = concat(centrals);
  const c = enc.encode(comment);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(8, files.length, true);
  eocd.setUint16(10, files.length, true);
  eocd.setUint32(12, cd.length, true);
  eocd.setUint32(16, offset, true);
  eocd.setUint16(20, c.length, true);
  return concat([...locals, cd, new Uint8Array(eocd.buffer), c]);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const texts = (r: { entries: { path: string; bytes: Uint8Array }[] }) => r.entries.map((e) => [e.path, decodeText(e.bytes)]);

// ---------------------------------------------------------------- Tests

describe('v0.99.7 zipread', () => {
  test('stored and deflated entries', async () => {
    const long = 'Zephyr Mk 2 '.repeat(500);
    const r = await readZip(makeZip([
      { name: 'Notes/stored.md', data: '# Stored\nplain', method: 0 },
      { name: 'Notes/deflated.md', data: long, method: 8 },
      { name: 'Notes/empty.md', data: '', method: 8 },
    ]));
    assert.deepEqual(r.errors, []);
    assert.deepEqual(texts(r), [['Notes/stored.md', '# Stored\nplain'], ['Notes/deflated.md', long], ['Notes/empty.md', '']]);
  });

  test('accepts an ArrayBuffer and a Uint8Array view with an offset', async () => {
    const z = makeZip([{ name: 'a.md', data: 'A' }]);
    const r1 = await readZip(z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength) as ArrayBuffer);
    assert.deepEqual(texts(r1), [['a.md', 'A']]);
    const padded = new Uint8Array(z.length + 7);
    padded.set(z, 7);
    const r2 = await readZip(padded.subarray(7));
    assert.deepEqual(texts(r2), [['a.md', 'A']]);
  });

  test('folders and __MACOSX are skipped quietly; backslashes become slashes', async () => {
    const r = await readZip(makeZip([
      { name: 'Vault/', method: 0 },
      { name: '__MACOSX/Vault/._a.md', data: 'junk' },
      { name: 'Vault\\Sub\\b.md', data: 'B' },
    ]));
    assert.deepEqual(r.errors, []);
    assert.deepEqual(texts(r), [['Vault/Sub/b.md', 'B']]);
  });

  test('paths that leave the archive are refused and reported', async () => {
    const r = await readZip(makeZip([
      { name: '../evil.md', data: 'x' },
      { name: 'ok/../../evil2.md', data: 'x' },
      { name: '/abs.md', data: 'x' },
      { name: 'C:/win.md', data: 'x' },
      { name: 'good.md', data: 'fine' },
    ]));
    assert.deepEqual(texts(r), [['good.md', 'fine']]);
    assert.equal(r.errors.length, 4);
    assert.ok(r.errors.every((e) => /refused/.test(e)));
  });

  test('accept filters before decompressing', async () => {
    const r = await readZip(makeZip([
      { name: 'a.md', data: 'A' },
      { name: 'pic.png', data: 'not really', method: 12 },
      { name: 'b.MD', data: 'B' },
    ]), { accept: (p) => /\.md$/i.test(p) });
    assert.deepEqual(r.errors, []);
    assert.deepEqual(texts(r).map((t) => t[0]), ['a.md', 'b.MD']);
  });

  test('encrypted entries and unknown methods are reported and skipped', async () => {
    const r = await readZip(makeZip([
      { name: 'secret.md', data: 'x', flags: 1 },
      { name: 'bz.md', data: 'x', method: 12 },
      { name: 'ok.md', data: 'ok' },
    ]));
    assert.deepEqual(texts(r), [['ok.md', 'ok']]);
    assert.equal(r.errors.length, 2);
    assert.match(r.errors[0]!, /encrypted/);
    assert.match(r.errors[1]!, /method 12/);
  });

  test('maxEntries stops the read with an error', async () => {
    const files = Array.from({ length: 5 }, (_, i) => ({ name: `n${i}.md`, data: `${i}` }));
    const r = await readZip(makeZip(files), { maxEntries: 3 });
    assert.equal(r.entries.length, 3);
    assert.equal(r.errors.length, 1);
    assert.match(r.errors[0]!, /more than 3 entries/);
  });

  test('maxTotalBytes is checked against the declared sizes and the real output', async () => {
    const r1 = await readZip(makeZip([{ name: 'a.md', data: 'x'.repeat(600) }, { name: 'b.md', data: 'y'.repeat(600) }]), { maxTotalBytes: 1000 });
    assert.deepEqual(r1.entries.map((e) => e.path), ['a.md']);
    assert.match(r1.errors[0]!, /reading stopped/);
    // A header that understates its size: inflating stops at the recorded size.
    const r2 = await readZip(makeZip([{ name: 'bomb.md', data: 'z'.repeat(100000), uSize: 10 }]));
    assert.deepEqual(r2.entries, []);
    assert.match(r2.errors[0]!, /recorded size/);
  });

  test('a wrong checksum is reported', async () => {
    const r = await readZip(makeZip([{ name: 'a.md', data: 'A', crc: 1234 }]));
    assert.deepEqual(r.entries, []);
    assert.match(r.errors[0]!, /checksum/);
  });

  test('a zip comment is allowed', async () => {
    const r = await readZip(makeZip([{ name: 'a.md', data: 'A' }], 'Exported by a made-up tool, with a PK\u0005\u0006 in it'));
    assert.deepEqual(r.errors, []);
    assert.deepEqual(texts(r), [['a.md', 'A']]);
  });

  test('garbage, empty and truncated buffers return errors, never throw', async () => {
    const z = makeZip([{ name: 'a.md', data: 'some text '.repeat(50) }]);
    for (const bad of [new Uint8Array(0), enc.encode('not a zip at all, just text'), z.subarray(0, z.length - 30), z.subarray(40)]) {
      const r = await readZip(bad);
      assert.deepEqual(r.entries, []);
      assert.ok(r.errors.length >= 1);
    }
    // Damaged deflate data inside an otherwise valid archive.
    const d = makeZip([{ name: 'a.md', data: 'some text '.repeat(50) }]);
    for (let i = 30 + 4; i < 30 + 4 + 10; i++) d[i] = 0xff;
    const r = await readZip(d);
    assert.deepEqual(r.entries, []);
    assert.equal(r.errors.length, 1);
    const r2 = await readZip(null as unknown as Uint8Array);
    assert.match(r2.errors[0]!, /Not a ZIP/);
  });

  test('ZIP64 markers are reported', async () => {
    const z = makeZip([{ name: 'a.md', data: 'A' }]);
    const v = new DataView(z.buffer, z.byteOffset, z.byteLength);
    v.setUint32(z.length - 22 + 16, 0xffffffff, true);
    const r = await readZip(z);
    assert.deepEqual(r.errors, ['ZIP64 archives are not supported.']);
  });

  test('decodeText strips a BOM and decodes UTF-8', () => {
    assert.equal(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, ...enc.encode('¥ — ok')])), '¥ — ok');
    assert.equal(decodeText(enc.encode('plain')), 'plain');
  });
});
