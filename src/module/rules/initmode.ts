/**
 * The initiative mode (29 Nov 2026, the owner's request): how a Combat Turn's actions are ordered from the same
 * initiative totals. Pure: no Foundry globals (the world setting `initiativeMode` sets the module value through
 * `setInitiativeMode`, settings.ts).
 *
 *  - 'sr2' (the default; SR2 Core Rulebook pp. 79–80, Combat Phases): the phases count down from the highest total; a
 *    character acts at his total and again every 10 phases lower. 27 and 12 act at 27, 17, 12, 7, 2.
 *  - 'sr3' (a non-book choice for this system: Shadowrun Third Edition, Combat chapter, Initiative Passes): everyone
 *    still above 0 acts once in each pass in order of their totals, then 10 comes off every total. 27 and 12 act at
 *    27, 12 | 17, 2 | 7.
 *
 * Both run on the system's pass machinery (SR2Combat): a "pass" is the stretch of turns between two drops of 10.
 * Under 'sr3' it is the book's Initiative Pass (everyone above 0 is in it; at its end everyone drops 10). Under 'sr2'
 * it is a band of up to 10 Combat Phases from the highest score still in play: those above (top − 10) act in it, in
 * order of their phase, and at its end only they drop 10. Nobody has two actions in one band (actions are 10 apart),
 * and the bands one after another give the book's countdown, so delays, full defense, the per-action pool refresh and
 * the recoil phase keep working on "the pass" unchanged. Ties are broken by the caller's comparison (the system's
 * RULES.INITIATIVE_TIES order).
 */

import { compareInitiative } from './core.ts';

export type InitiativeMode = 'sr2' | 'sr3';
export const INITIATIVE_MODES: readonly InitiativeMode[] = ['sr2', 'sr3'];

/** A stored value as a mode: anything but 'sr3' is the default 'sr2'. */
export function asInitiativeMode(v: unknown): InitiativeMode {
  return v === 'sr3' ? 'sr3' : 'sr2';
}

let modeNow: InitiativeMode = 'sr2';
/** Set from the world setting (settings.ts) at load and on change. */
export function setInitiativeMode(v: unknown): InitiativeMode { modeNow = asInitiativeMode(v); return modeNow; }
export function initiativeModeNow(): InitiativeMode { return modeNow; }

/** One combatant as the ordering sees it. `eligible` false: takes no turns (defeated, out); its score still drops. */
export interface InitEntry { id: string; initiative: number | null; eligible?: boolean; ties?: number[] }

const score = (e: InitEntry): number | null => (e.initiative === null || e.initiative === undefined || !Number.isFinite(Number(e.initiative)) ? null : Number(e.initiative));

/**
 * The lowest score that is not in the current pass: those above it (or not rolled yet) act in it. 'sr3': 0. 'sr2':
 * the highest eligible score above 0, less `step` (never below 0); with nobody eligible above 0, 0.
 */
export function passFloor(entries: readonly InitEntry[], mode: InitiativeMode, step = 10): number {
  if (mode !== 'sr2') return 0;
  const tops = entries.filter((e) => e.eligible !== false).map(score).filter((s): s is number => s !== null && s > 0);
  if (!tops.length) return 0;
  return Math.max(0, Math.max(...tops) - Math.max(1, step));
}

/** Whether a score is in the pass above `floor` (not rolled yet counts as in, as Foundry lists it). */
export function inPass(initiative: number | null | undefined, floor: number): boolean {
  return initiative === null || initiative === undefined || Number(initiative) > floor;
}

/**
 * The scores after the pass ends: 'sr3' everyone − step; 'sr2' those in the band (above the floor) − step, the rest
 * as they are. Not rolled stays not rolled.
 */
export function passEndScores(entries: readonly InitEntry[], mode: InitiativeMode, step = 10): Record<string, number | null> {
  const floor = passFloor(entries, mode, step);
  const out: Record<string, number | null> = {};
  for (const e of entries) {
    const s = score(e);
    out[e.id] = s === null ? null : (mode === 'sr3' || s > floor ? s - step : s);
  }
  return out;
}

export interface OrderedAction { id: string; score: number; pass: number }

/**
 * The whole Combat Turn's actions in order, from the rolled totals: who acts, at what score, in which pass (0-based).
 * Eligible entries with a score act; `compare` breaks ties (default: score, then `ties`, as compareInitiative), then
 * the id. Bounded: at most 100 passes.
 */
export function initiativeOrder(entries: readonly InitEntry[], mode: InitiativeMode, opts: { step?: number; compare?: (a: InitEntry, b: InitEntry) => number } = {}): OrderedAction[] {
  const step = Math.max(1, Math.floor(Number(opts.step ?? 10)) || 10);
  const cmp = opts.compare ?? ((a: InitEntry, b: InitEntry) => compareInitiative({ initiative: score(a), ties: a.ties ?? [] }, { initiative: score(b), ties: b.ties ?? [] }));
  let now: InitEntry[] = entries.filter((e) => score(e) !== null).map((e) => ({ ...e }));
  const out: OrderedAction[] = [];
  for (let pass = 0; pass < 100; pass++) {
    const live = now.filter((e) => e.eligible !== false && (score(e) ?? 0) > 0);
    if (!live.length) break;
    const floor = passFloor(now, mode, step);
    const acting = live.filter((e) => (score(e) ?? 0) > floor).sort((a, b) => cmp(a, b) || a.id.localeCompare(b.id));
    for (const e of acting) out.push({ id: e.id, score: score(e) as number, pass });
    const next = passEndScores(now, mode, step);
    now = now.map((e) => ({ ...e, initiative: next[e.id] ?? null }));
  }
  return out;
}

/** The Combat Phase now under 'sr2' (the acting combatant's score), for the tracker; null if none. */
export function phaseNow(actingScore: number | null | undefined): number | null {
  const s = Number(actingScore);
  return actingScore === null || actingScore === undefined || !Number.isFinite(s) ? null : s;
}
