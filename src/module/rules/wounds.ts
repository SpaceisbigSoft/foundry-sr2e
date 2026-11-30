/**
 * Audit 0.99.7 (PRAC-7, PRAC-8): the wound modifier and the wound level for a number of boxes, in one place. This file
 * imports only config.ts, so every rules file can use it without an import cycle.
 */
import { RULES, type DamageLevel } from './config.ts';

/**
 * The wound modifier (added to every TN) for `boxes` marked on one track: the highest band of RULES.WOUND_MODIFIERS
 * the boxes reach. The table is sorted (a copy) highest first, so a house-rule table listed in any order gives the
 * same answer (Core p. 112: +1 Light, +2 Moderate, +3 Serious).
 */
export function woundModFor(boxes: number): number {
  const b = Number(boxes) || 0;
  const rows = [...(RULES.WOUND_MODIFIERS ?? [])].filter((r) => Array.isArray(r) && Number.isFinite(Number(r[0]))).sort((x, y) => Number(y[0]) - Number(x[0]));
  for (const [min, mod] of rows) if (b >= Number(min)) return Number(mod) || 0;
  return 0;
}

/** The worst wound level `boxes` on a track reach (null if unhurt), from RULES.BOXES_PER_LEVEL: the one table. */
export function woundLevelOf(boxes: number): DamageLevel | null {
  const b = RULES.BOXES_PER_LEVEL;
  if (boxes >= b.D) return 'D';
  if (boxes >= b.S) return 'S';
  if (boxes >= b.M) return 'M';
  if (boxes >= b.L) return 'L';
  return null;
}

/** RULES.BOXES_PER_LEVEL as [boxes, level] rows, lowest first (the monitor's dividers). */
export function woundLevelRows(): Array<[number, DamageLevel]> {
  const b = RULES.BOXES_PER_LEVEL;
  return ([['L', b.L], ['M', b.M], ['S', b.S], ['D', b.D]] as Array<[DamageLevel, number]>).map(([l, n]): [number, DamageLevel] => [n, l]).sort((x, y) => x[0] - y[0]);
}
