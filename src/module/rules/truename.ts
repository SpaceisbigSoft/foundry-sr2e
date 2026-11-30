/**
 * Audit 0.99.7 (SEC-A-5): a free spirit's true name kept off the documents every client receives. Foundry sends every
 * world actor to every client, so a name stored on the spirit could be read from a player's console, and "bind it
 * if you know its true name" (Grimoire p. 77) became a lookup. The spirit keeps only a salted, slow fingerprint
 * (PBKDF2-SHA-256): a typed name is checked against it on any client, and the name itself can't be read back.
 * Case and outer spaces don't count (as before: `trueNameMatches`).
 */

export const TRUE_NAME_ITERATIONS = 150_000;

/** A true name as it is compared: trimmed, lower case. */
export function normalTrueName(name: unknown): string {
  return String(name ?? '').trim().toLowerCase();
}

function subtle(): SubtleCrypto {
  const s = (globalThis as any).crypto?.subtle;
  if (!s) throw new Error('sr2e | Web Crypto is not available');
  return s as SubtleCrypto;
}

const hex = (b: ArrayBuffer | Uint8Array): string => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** A new random salt (hex). */
export function newTrueNameSalt(): string {
  const b = new Uint8Array(16);
  (globalThis as any).crypto.getRandomValues(b);
  return hex(b);
}

/** The fingerprint (hex) of a true name with a salt. */
export async function trueNameHash(name: unknown, salt: string, iterations = TRUE_NAME_ITERATIONS): Promise<string> {
  const enc = new TextEncoder();
  const key = await subtle().importKey('raw', enc.encode(normalTrueName(name)), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(String(salt)), iterations }, key, 256);
  return hex(bits);
}

/** The fields a spirit keeps for a true name (an empty name: none). */
export async function sealTrueName(name: unknown): Promise<{ trueNameHash: string; trueNameSalt: string } | null> {
  if (!normalTrueName(name)) return null;
  const salt = newTrueNameSalt();
  return { trueNameHash: await trueNameHash(name, salt), trueNameSalt: salt };
}

/** Whether a typed name is the spirit's true name (no fingerprint, or an empty name: never). */
export async function isTrueName(sealed: { trueNameHash?: unknown; trueNameSalt?: unknown } | null | undefined, typed: unknown): Promise<boolean> {
  const h = String(sealed?.trueNameHash ?? ''), s = String(sealed?.trueNameSalt ?? '');
  if (!h || !s || !normalTrueName(typed)) return false;
  const got = await trueNameHash(typed, s);
  // Compared in full (not stopping at the first difference).
  let diff = got.length ^ h.length;
  for (let i = 0; i < Math.min(got.length, h.length); i++) diff |= got.charCodeAt(i) ^ h.charCodeAt(i);
  return diff === 0;
}

/** Whether a spirit has a true name recorded (as a fingerprint). */
export function hasTrueName(system: { trueNameHash?: unknown } | null | undefined): boolean {
  return Boolean(String(system?.trueNameHash ?? ''));
}
