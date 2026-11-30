/**
 * v0.99.7: read the files in a ZIP archive (an exported Obsidian vault, say). Pure; no Foundry, no Node.
 *
 * Stored and deflated entries are read; deflate uses the web-standard DecompressionStream('deflate-raw'), which
 * browsers and Node 18+ have. ZIP64, encryption and other methods are reported and skipped. Paths that climb out
 * of the archive ("..") or are absolute are refused. The total size is bounded before and during inflating, and
 * each entry's CRC-32 is checked. Nothing here throws for bad input: problems come back in `errors`.
 */

export interface ZipEntry { path: string; bytes: Uint8Array }

export interface ReadZipOptions {
  /** The most central-directory records read (files and folders); more stops the read with an error. Default 20000; 0 reads none. */
  maxEntries?: number;
  /** The most uncompressed bytes returned in all; more stops the read with an error. Default 200 MB; 0 returns only empty files. */
  maxTotalBytes?: number;
  /** Only entries whose (cleaned) path this accepts are decompressed and returned. */
  accept?: (path: string) => boolean;
}

export const ZIP_DEFAULT_MAX_ENTRIES = 20000;
export const ZIP_DEFAULT_MAX_TOTAL_BYTES = 200 * 1024 * 1024;

const SIG_EOCD = 0x06054b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;
const EOCD_SIZE = 22;
const CENTRAL_SIZE = 46;
const LOCAL_SIZE = 30;

/** Read the files in a ZIP archive. */
export async function readZip(
  data: ArrayBuffer | Uint8Array,
  opts?: { maxEntries?: number; maxTotalBytes?: number; accept?: (path: string) => boolean },
): Promise<{ entries: ZipEntry[]; errors: string[] }> {
  const entries: ZipEntry[] = [];
  const errors: string[] = [];
  try {
    await read(data, opts ?? {}, entries, errors);
  } catch (e) {
    errors.push(`The archive could not be read: ${(e as Error)?.message ?? String(e)}`);
  }
  return { entries, errors };
}

/** UTF-8 text from bytes, without a leading byte-order mark. Invalid bytes become U+FFFD. */
export function decodeText(bytes: Uint8Array, opts: { truncated?: boolean } = {}): string {
  // v0.99.7: UTF-16 with its byte-order mark (Excel's "Unicode text").
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  const s = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  const out = utf8Looks(bytes, opts.truncated === true) ? s : new TextDecoder('windows-1252').decode(bytes);
  return out.charCodeAt(0) === 0xfeff ? out.slice(1) : out;
}

/**
 * v0.99.7: is this text UTF-8 (or plain ASCII)? Valid multi-byte sequences are counted against bytes that can't be
 * UTF-8: a file with any valid sequences and no more bad bytes than them is UTF-8 with a few damaged bytes (each shown
 * as U+FFFD), not an older Windows file (Windows-1252: é, ¥ and the like as single bytes, never valid sequences). An
 * incomplete sequence at the very end of a file cut at a size limit doesn't count.
 */
function utf8Looks(b: Uint8Array, truncated: boolean): boolean {
  let good = 0;
  let bad = 0;
  const n = b.length;
  for (let i = 0; i < n; i++) {
    const c = b[i]!;
    if (c < 0x80) continue;
    const len = c >= 0xc2 && c <= 0xdf ? 2 : c >= 0xe0 && c <= 0xef ? 3 : c >= 0xf0 && c <= 0xf4 ? 4 : 0;
    if (!len) { bad++; continue; }
    if (i + len > n) { if (!truncated) bad++; break; }
    let ok = true;
    for (let k = 1; k < len; k++) if ((b[i + k]! & 0xc0) !== 0x80) { ok = false; break; }
    if (ok) { good++; i += len - 1; } else bad++;
    if (bad > 64 && bad > good * 4) return false;
  }
  return bad === 0 || (good > 0 && bad <= good);
}

// ---------------------------------------------------------------- Reading

async function read(data: ArrayBuffer | Uint8Array, opts: ReadZipOptions, entries: ZipEntry[], errors: string[]): Promise<void> {
  const u8 = data instanceof Uint8Array ? data : data instanceof ArrayBuffer ? new Uint8Array(data) : null;
  if (!u8) { errors.push('Not a ZIP archive (no data).'); return; }
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const len = u8.byteLength;
  const maxEntries = limitOf(opts.maxEntries, ZIP_DEFAULT_MAX_ENTRIES);
  const maxTotal = limitOf(opts.maxTotalBytes, ZIP_DEFAULT_MAX_TOTAL_BYTES);
  const accept = typeof opts.accept === 'function' ? opts.accept : null;

  const eocd = findEocd(view, len);
  if (eocd < 0) { errors.push('Not a ZIP archive (no end of central directory found).'); return; }
  const total = view.getUint16(eocd + 10, true);
  const cdSize = view.getUint32(eocd + 12, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  if (total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) { errors.push('ZIP64 archives are not supported.'); return; }
  if (view.getUint16(eocd + 4, true) !== 0 || view.getUint16(eocd + 6, true) !== 0) { errors.push('Multi-part (spanned) archives are not supported.'); return; }
  if (cdOffset + cdSize > eocd) { errors.push('The archive is damaged (the central directory lies outside it).'); return; }

  let p = cdOffset;
  let totalBytes = 0;
  for (let rec = 0; rec < total; rec++) {
    if (rec >= maxEntries) { errors.push(`The archive has more than ${maxEntries} entries; reading stopped.`); return; }
    if (p + CENTRAL_SIZE > len || view.getUint32(p, true) !== SIG_CENTRAL) { errors.push('The archive is damaged (a central directory record is missing).'); return; }
    const flags = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    const crc = view.getUint32(p + 16, true);
    const cSize = view.getUint32(p + 20, true);
    const uSize = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localOffset = view.getUint32(p + 42, true);
    if (p + CENTRAL_SIZE + nameLen > len) { errors.push('The archive is damaged (a file name runs past its end).'); return; }
    const rawName = decodeName(u8.subarray(p + CENTRAL_SIZE, p + CENTRAL_SIZE + nameLen), (flags & 0x800) !== 0);
    p += CENTRAL_SIZE + nameLen + extraLen + commentLen;

    const path = rawName.replace(/\\/g, '/').replace(/^(\.\/)+/, '');
    if (path === '' || path.endsWith('/')) continue;
    if (path.startsWith('__MACOSX/') || path.includes('/__MACOSX/')) continue;
    const segments = path.split('/');
    if (path.startsWith('/') || /^[A-Za-z]:/.test(path) || segments.includes('..')) {
      errors.push(`${rawName}: refused (the path leaves the archive).`);
      continue;
    }
    if (accept) {
      let ok = false;
      try { ok = !!accept(path); } catch { ok = false; }
      if (!ok) continue;
    }
    if (cSize === 0xffffffff || uSize === 0xffffffff || localOffset === 0xffffffff) { errors.push('ZIP64 archives are not supported.'); return; }
    if (flags & 0x1) { errors.push(`${path}: skipped (encrypted).`); continue; }
    if (method !== 0 && method !== 8) { errors.push(`${path}: skipped (compression method ${method} is not supported).`); continue; }
    if (totalBytes + uSize > maxTotal) { errors.push(`The archive holds more than ${formatBytes(maxTotal)} of files; reading stopped.`); return; }

    if (localOffset + LOCAL_SIZE > len || view.getUint32(localOffset, true) !== SIG_LOCAL) { errors.push(`${path}: skipped (its local header is missing).`); continue; }
    const start = localOffset + LOCAL_SIZE + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
    if (start + cSize > len) { errors.push(`${path}: skipped (its data runs past the end of the archive).`); continue; }
    const packed = u8.subarray(start, start + cSize);

    let bytes: Uint8Array;
    if (method === 0) {
      if (cSize !== uSize) { errors.push(`${path}: skipped (stored sizes do not match).`); continue; }
      bytes = packed.slice();
    } else {
      const r = await inflateRaw(packed, uSize);
      if (typeof r === 'string') { errors.push(`${path}: skipped (${r}).`); continue; }
      bytes = r;
    }
    if (bytes.byteLength !== uSize) { errors.push(`${path}: skipped (its size does not match the archive's record).`); continue; }
    if (crc32(bytes) !== crc) { errors.push(`${path}: skipped (its checksum does not match; the archive may be damaged).`); continue; }
    totalBytes += bytes.byteLength;
    entries.push({ path, bytes });
  }
}

/** The offset of the End Of Central Directory record, searching back over a comment of up to 64 KB; −1 if none. */
function findEocd(view: DataView, len: number): number {
  if (len < EOCD_SIZE) return -1;
  const stop = Math.max(0, len - EOCD_SIZE - 0xffff);
  for (let i = len - EOCD_SIZE; i >= stop; i--) {
    if (view.getUint32(i, true) !== SIG_EOCD) continue;
    const commentLen = view.getUint16(i + 20, true);
    if (i + EOCD_SIZE + commentLen <= len) return i;
  }
  return -1;
}

/** A file name: UTF-8 (flag bit 11, or valid UTF-8 anyway), else Latin-1. */
function decodeName(bytes: Uint8Array, utf8Flag: boolean): string {
  try {
    return new TextDecoder('utf-8', { fatal: !utf8Flag }).decode(bytes);
  } catch {
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return s;
  }
}

/** Inflate raw deflate data to at most `limit` bytes; a short reason string on failure. */
async function inflateRaw(packed: Uint8Array, limit: number): Promise<Uint8Array | string> {
  if (typeof DecompressionStream !== 'function') return 'this browser cannot decompress deflate data';
  let ds: DecompressionStream;
  try { ds = new DecompressionStream('deflate-raw'); } catch { return 'this browser cannot decompress deflate data'; }
  const writer = ds.writable.getWriter();
  const reader = ds.readable.getReader();
  // A copy with its own ArrayBuffer (the stream wants a BufferSource, not a view of a shared buffer).
  const input = new Uint8Array(packed.byteLength);
  input.set(packed);
  const writing = writer.write(input).then(() => writer.close()).catch(() => undefined);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => undefined);
        await writing;
        return 'it inflates to more than its recorded size';
      }
      chunks.push(value);
    }
  } catch {
    await writing;
    return 'its compressed data is damaged';
  }
  await writing;
  const out = new Uint8Array(size);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.byteLength; }
  return out;
}

let CRC_TABLE: Uint32Array | null = null;

/** The CRC-32 (as used by ZIP) of some bytes. */
function crc32(bytes: Uint8Array): number {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** A limit as given (0 or less: none left), or the default when none is given. */
function limitOf(v: unknown, dflt: number): number {
  // v0.99.7 (audit): a budget used up elsewhere (0) means nothing more, not the default.
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : dflt;
}

function formatBytes(n: number): string {
  return n >= 1024 * 1024 ? `${Math.round(n / (1024 * 1024))} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} bytes`;
}
