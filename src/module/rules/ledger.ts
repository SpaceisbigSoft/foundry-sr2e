/**
 * Audit 0.99.7 (PRAC-4): money and Karma written by two clients at once. Foundry has no "add n" update: each writer
 * sends an absolute value and the whole ledger, so of a GM's Karma award and a player's purchase made at the same
 * moment, the later write wins and the other's money and ledger line are lost.
 *
 * Each new ledger line carries an id. The writing client remembers what it wrote (`moneyWrite`); when a later update
 * of the actor arrives with its lines gone and someone else's new lines in their place (a concurrent overwrite, not a
 * cleared ledger), `lostWrite` says which of its changes to apply again on top of what is there now: the deltas of
 * the fields the other write overwrote (a field still holding the written value was not overwritten) and the lost
 * lines. The overwriting client's own lines survived, so only the client that lost does anything: the two writes
 * end up both counted.
 */

/** The money and Karma fields a ledger line explains. */
export const MONEY_PATHS: readonly string[] = ['system.nuyen', 'system.karma.good', 'system.karma.pool', 'system.karma.career'];

export interface LedgerLine { t?: number; kind?: string; amount?: number; reason?: string; id?: string }

/** One client's money write, remembered for a short while. */
export interface MoneyWrite {
  /** Field path → how much this write changed it. */
  deltas: Record<string, number>;
  /** Field path → the value this write left. */
  wrote: Record<string, number>;
  /** The ledger lines this write added (with their ids). */
  entries: LedgerLine[];
  /** The ledger's line ids before this write. */
  seen: string[];
  /** When the record is dropped (ms). */
  until: number;
}

const ids = (list: readonly LedgerLine[] | null | undefined): string[] => (Array.isArray(list) ? list : []).map((e) => String(e?.id ?? '')).filter(Boolean);

/**
 * The write an update makes, or null when it adds no ledger line with an id or changes no money field.
 * `next` reads a field's new value from the update (undefined when it doesn't set it), `now` its value before.
 */
export function moneyWrite(next: (path: string) => unknown, now: (path: string) => unknown, before: readonly LedgerLine[] | null | undefined,
  after: readonly LedgerLine[] | null | undefined, until: number): MoneyWrite | null {
  if (!Array.isArray(after)) return null;
  const seen = ids(before);
  const old = new Set(seen);
  const entries = after.filter((e) => e?.id && !old.has(String(e.id))).map((e) => ({ ...e }));
  if (!entries.length) return null;
  const deltas: Record<string, number> = {};
  const wrote: Record<string, number> = {};
  for (const p of MONEY_PATHS) {
    const v = next(p);
    if (v === undefined || v === null || !Number.isFinite(Number(v))) continue;
    const d = Number(v) - (Number(now(p)) || 0);
    if (!d) continue;
    deltas[p] = d;
    wrote[p] = Number(v);
  }
  return { deltas, wrote, entries, seen, until };
}

/**
 * What of `w` to write again, given the actor's values and ledger now, or null when nothing of it was lost (its lines
 * are there, or they went with no one else's new lines in their place: the ledger was cleared or edited by hand).
 */
export function lostWrite(w: MoneyWrite, now: (path: string) => unknown, ledger: readonly LedgerLine[] | null | undefined): { deltas: Record<string, number>; entries: LedgerLine[] } | null {
  const have = new Set(ids(ledger));
  const missing = w.entries.filter((e) => e.id && !have.has(String(e.id)));
  if (!missing.length) return null;
  const known = new Set([...w.seen, ...ids(w.entries)]);
  if (![...have].some((id) => !known.has(id))) return null;
  const deltas: Record<string, number> = {};
  for (const [p, d] of Object.entries(w.deltas)) if ((Number(now(p)) || 0) !== w.wrote[p]) deltas[p] = d;
  return { deltas, entries: missing };
}

/** The update that writes `lost` again on top of the values and ledger now (the ledger kept to `max` lines). */
export function reapplyUpdate(lost: { deltas: Record<string, number>; entries: LedgerLine[] }, now: (path: string) => unknown,
  ledger: readonly LedgerLine[] | null | undefined, max: number): Record<string, unknown> {
  const upd: Record<string, unknown> = {};
  for (const [p, d] of Object.entries(lost.deltas)) upd[p] = (Number(now(p)) || 0) + d;
  upd['system.ledger'] = [...(Array.isArray(ledger) ? ledger : []), ...lost.entries].slice(-Math.max(1, max));
  return upd;
}
