/**
 * The initiative mode (29 Nov 2026, the owner's request): how a Combat Turn's actions are ordered from the same
 * initiative totals. Pure: no Foundry globals (the world setting `initiativeMode` sets the module value through
 * `setInitiativeMode`, settings.ts).
 *
 *  - 'sr2' (the default; SR2 Core Rulebook pp. 79–80, Combat Phases): the phases count down from the highest total; a
 *    character acts at his total and again every 10 phases lower. 27 and 12 act at 27, 17, 12, 7, 2.
 *  - 'sr3' (a non-book choice for this system: Shadowrun Third Edition, SR3 Core pp. 100–103, Initiative Passes): everyone
 *    still above 0 acts once in each pass in order of their totals, then 10 comes off every total. 27 and 12 act at
 *    27, 12 | 17, 2 | 7.
 *
 *  - 'sr1' (a non-book choice for this system: Shadowrun First Edition, SR1 Core pp. 62–63): a countdown as SR2's, but
 *    actions come every 7 points and at most 4: a score of 1–10 gives 1 action, 11–16 two, 17–22 three, 23 and more
 *    four. 23 and 12 act at 23, 16, 12, 9, 5, 2. Ties: an earlier action before anyone's later one on the same
 *    number, then the higher Reaction, then a die roll. Run as bands of 7 phases; after the last action the score
 *    goes to 0 or below.
 *
 * All run on the system's pass machinery (SR2Combat): a "pass" is the stretch of turns between two drops of 10.
 * Under 'sr3' it is the book's Initiative Pass (everyone above 0 is in it; at its end everyone drops 10). Under 'sr2'
 * it is a band of up to 10 Combat Phases from the highest score still in play: those above (top − 10) act in it, in
 * order of their phase, and at its end only they drop 10. Nobody has two actions in one band (actions are 10 apart),
 * and the bands one after another give the book's countdown, so delays, full defense, the per-action pool refresh and
 * the recoil phase keep working on "the pass" unchanged. Ties: under 'sr2' the system's own order (RULES.INITIATIVE_TIES);
 * under 'sr3' SR3's (SR3 Core pp. 100–103, `sr3Compare`): the higher score in the first Initiative Pass, then the higher
 * adjusted Reaction, the higher unaugmented Reaction, then a die roll.
 */

import { compareInitiative } from './core.ts';

export type InitiativeMode = 'sr1' | 'sr2' | 'sr3';
export const INITIATIVE_MODES: readonly InitiativeMode[] = ['sr1', 'sr2', 'sr3'];

/** A stored value as a mode: anything but 'sr1' or 'sr3' is the default 'sr2'. */
export function asInitiativeMode(v: unknown): InitiativeMode {
  return v === 'sr3' ? 'sr3' : v === 'sr1' ? 'sr1' : 'sr2';
}

/** SR1's points between actions (SR1 Core pp. 62–63). */
export const SR1_STEP = 7;
/** SR1's most actions in a Combat Turn. */
export const SR1_MAX_ACTIONS = 4;

/** The points between one action and the next in this mode: SR1's 7, else the system's (RULES.INITIATIVE_PASS_DECREMENT). */
export function modeStep(mode: InitiativeMode, step = 10): number {
  return mode === 'sr1' ? SR1_STEP : Math.max(1, Math.floor(Number(step)) || 10);
}

/** SR1 (SR1 Core pp. 62–63): the actions a rolled score gives: 1–10 one, 11–16 two, 17–22 three, 23+ four; 0 at 0 or less. */
export function sr1Actions(rolled: number | null | undefined): number {
  const s = Math.floor(Number(rolled));
  if (!Number.isFinite(s) || s <= 0) return 0;
  return s <= 10 ? 1 : s <= 16 ? 2 : s <= 22 ? 3 : SR1_MAX_ACTIONS;
}

/** SR1: which of the combatant's actions the score now is (0 = the first), from the rolled score. */
export function sr1ActionIndex(e: Pick<InitEntry, 'initiative' | 'firstPass' | 'taken'>): number {
  // The actions taken, where they are kept (a score paid down before an action doesn't count as one).
  if (typeof e.taken === 'number' && Number.isFinite(e.taken)) return Math.max(0, Math.floor(e.taken));
  const s = score(e as InitEntry), f = e.firstPass ?? s;
  if (s === null || f === null || f === undefined) return 0;
  return Math.max(0, Math.floor((Number(f) - s) / SR1_STEP));
}

let modeNow: InitiativeMode = 'sr2';
/** Set from the world setting (settings.ts) at load and on change. */
export function setInitiativeMode(v: unknown): InitiativeMode { modeNow = asInitiativeMode(v); return modeNow; }
export function initiativeModeNow(): InitiativeMode { return modeNow; }

/**
 * One combatant as the ordering sees it. `eligible` false: takes no turns (defeated, out); its score still drops.
 * `ties`: the system's tie values (SR2). SR3's: `firstPass` (the score in the first Initiative Pass), `reaction`
 * (adjusted), `naturalReaction` (unaugmented), `roll` (the die roll that settles the rest).
 */
export interface InitEntry {
  id: string; initiative: number | null; eligible?: boolean; ties?: number[]; firstPass?: number | null; reaction?: number; naturalReaction?: number; roll?: number;
  /** v0.99.4: the actions this combatant has had (or lost) this Combat Turn, when known: counts before any score drop. */
  taken?: number;
}

const n0 = (v: unknown): number => { const x = Number(v); return Number.isFinite(x) ? x : 0; };

/**
 * SR3's initiative order (SR3 Core pp. 100–103): the higher score; at a tie the higher score in the first Initiative
 * Pass (a character whose score dropped, say by a wound, keeps the place that score gave him), the higher adjusted
 * Reaction, the higher unaugmented Reaction, the higher die roll. Negative: `a` first; 0: still tied.
 */
export function sr3Compare(a: InitEntry, b: InitEntry): number {
  const sa = score(a) ?? -Infinity, sb = score(b) ?? -Infinity;
  if (sa !== sb) return sb - sa;
  const fa = a.firstPass ?? score(a) ?? -Infinity, fb = b.firstPass ?? score(b) ?? -Infinity;
  if (fa !== fb) return fb - fa;
  return (n0(b.reaction) - n0(a.reaction)) || (n0(b.naturalReaction) - n0(a.naturalReaction)) || (n0(b.roll) - n0(a.roll));
}

/**
 * The die roll that settles an SR3 tie nobody else breaks: a d6 every client works out alike for this combatant in this
 * Combat Turn (a hash, so the order doesn't change between renders or clients), plus a fraction that keeps two equal
 * faces apart.
 */
export function tieRoll(combatId: string, round: number, combatantId: string): number {
  let h = 2166136261;
  for (const ch of `${combatId}|${Math.floor(n0(round))}|${combatantId}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return 1 + (h % 6) + ((h >>> 3) % 1000) / 1000;
}

const score = (e: InitEntry): number | null => (e.initiative === null || e.initiative === undefined || !Number.isFinite(Number(e.initiative)) ? null : Number(e.initiative));

/**
 * The lowest score that is not in the current pass: those above it (or not rolled yet) act in it. 'sr3': 0. 'sr2':
 * the highest eligible score above 0, less `step` (never below 0); with nobody eligible above 0, 0.
 */
export function passFloor(entries: readonly InitEntry[], mode: InitiativeMode, step = 10): number {
  if (mode === 'sr3') return 0;
  const tops = entries.filter((e) => e.eligible !== false).map(score).filter((s): s is number => s !== null && s > 0);
  if (!tops.length) return 0;
  // 'sr1': a band of 7 phases (actions are 7 apart).
  return Math.max(0, Math.max(...tops) - modeStep(mode, step));
}

/**
 * SR1's order (SR1 Core pp. 62–63): the higher score; on the same number an earlier action (a first before anyone's
 * second, a second before a third) goes first, then the higher Reaction, then the higher die roll.
 */
export function sr1Compare(a: InitEntry, b: InitEntry): number {
  const sa = score(a) ?? -Infinity, sb = score(b) ?? -Infinity;
  if (sa !== sb) return sb - sa;
  return (sr1ActionIndex(a) - sr1ActionIndex(b)) || (n0(b.reaction) - n0(a.reaction)) || (n0(b.roll) - n0(a.roll));
}

/** Whether a score is in the pass above `floor` (not rolled yet counts as in, as Foundry lists it). */
export function inPass(initiative: number | null | undefined, floor: number): boolean {
  return initiative === null || initiative === undefined || Number(initiative) > floor;
}

/**
 * The scores after the pass ends: 'sr3' everyone − step; 'sr2' those in the band (above the floor) − step, the rest
 * as they are; 'sr1' those in the band − 7, and after their last action (sr1Actions of the rolled score, `firstPass`)
 * 0 or below. Not rolled stays not rolled.
 */
export function passEndScores(entries: readonly InitEntry[], mode: InitiativeMode, step = 10, members?: ReadonlySet<string>): Record<string, number | null> {
  const floor = passFloor(entries, mode, step);
  // `members` (sr1/sr2): who was in the band (recorded at its start, or had a turn in it), so a score that dropped
  // after acting (an initiative cost, a wound) or a late roll above the top doesn't move anyone in or out of it.
  const inBand = (e: InitEntry, s: number) => (members ? members.has(e.id) : s > floor);
  const d = modeStep(mode, step);
  const out: Record<string, number | null> = {};
  for (const e of entries) {
    const s = score(e);
    if (s === null) { out[e.id] = null; continue; }
    if (mode === 'sr3') { out[e.id] = s - d; continue; }
    if (!inBand(e, s)) { out[e.id] = s; continue; }
    if (mode === 'sr1') {
      const more = sr1ActionIndex(e) + 1 < sr1Actions(e.firstPass ?? s);
      out[e.id] = more ? s - d : Math.min(0, s - d);
      continue;
    }
    out[e.id] = s - d;
  }
  return out;
}

export interface OrderedAction { id: string; score: number; pass: number }

/**
 * The whole Combat Turn's actions in order, from the rolled totals: who acts, at what score, in which pass (0-based).
 * Eligible entries with a score act; `compare` breaks ties (default: score, then `ties`, as compareInitiative), then
 * the id. Bounded: at most 100 passes. Not called in play (SR2Combat orders turn by turn with passFloor and
 * passEndScores): it is the tests' model of a whole turn, built from those same pieces (v0.99.7 audit DEAD-3).
 */
export function initiativeOrder(entries: readonly InitEntry[], mode: InitiativeMode, opts: { step?: number; compare?: (a: InitEntry, b: InitEntry) => number } = {}): OrderedAction[] {
  const step = Math.max(1, Math.floor(Number(opts.step ?? 10)) || 10);
  const cmp = opts.compare ?? (mode === 'sr3' ? sr3Compare : mode === 'sr1' ? sr1Compare : (a: InitEntry, b: InitEntry) => compareInitiative({ initiative: score(a), ties: a.ties ?? [] }, { initiative: score(b), ties: b.ties ?? [] }));
  // The first pass's score is the rolled total unless the caller says otherwise.
  let now: InitEntry[] = entries.filter((e) => score(e) !== null).map((e) => ({ ...e, firstPass: e.firstPass ?? score(e) }));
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

/** The Combat Phase now under 'sr2' or 'sr1' (the acting combatant's score), for the tracker; null if none. */
export function phaseNow(actingScore: number | null | undefined): number | null {
  const s = Number(actingScore);
  return actingScore === null || actingScore === undefined || !Number.isFinite(s) ? null : s;
}

/**
 * Which of a combatant's actions this Combat Turn the score now is (0 = the first), from the rolled score
 * (`firstPass`): 'sr1' every 7 points, 'sr2' every `step`; 'sr3' none (the pass says it). 0 when unknown.
 */
export function actionIndex(e: Pick<InitEntry, 'initiative' | 'firstPass' | 'taken'>, mode: InitiativeMode, step = 10): number {
  if (mode === 'sr1') return sr1ActionIndex(e);
  if (mode === 'sr3') return 0;
  if (typeof e.taken === 'number' && Number.isFinite(e.taken)) return Math.max(0, Math.floor(e.taken));
  const sc = score(e as InitEntry), f = e.firstPass ?? sc;
  if (sc === null || f === null || f === undefined) return 0;
  return Math.max(0, Math.floor((Number(f) - sc) / modeStep(mode, step)));
}

/**
 * 'sr1'/'sr2': the phase of a combatant's next action. `taken`: the action at the score now has been taken (or is
 * being taken). Null: no action left this Combat Turn (SR1's cap, or nothing above 0).
 */
export function nextActionPhase(e: Pick<InitEntry, 'initiative' | 'firstPass' | 'taken'>, mode: InitiativeMode, taken: boolean, step = 10): number | null {
  const sc = score(e as InitEntry);
  if (sc === null) return null;
  if (!taken) return sc > 0 ? sc : null;
  const d = modeStep(mode, step);
  if (mode === 'sr1' && sr1ActionIndex(e) + 1 >= sr1Actions(e.firstPass ?? sc)) return null;
  return sc - d > 0 ? sc - d : null;
}

/**
 * 'sr1'/'sr2' full defense (it lasts until the defender's next action): still up while the Combat Phase now is above
 * that action's phase, or at it until the defender's own turn there is reached. `next` null: up until the Combat Turn ends.
 */
export function fullDefenseHolds(o: { next: number | null; phase: number | null; reached: boolean }): boolean {
  if (o.next === null || o.phase === null) return true;
  if (o.phase > o.next) return true;
  return o.phase === o.next && !o.reached;
}
