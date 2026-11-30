/**
 * v0.92.2 (RULES.CLOCK_V922, the owner's choice, 12 Nov 2026): a big jump of world time outside combat. The lead GM is
 * asked whether it counts as time passed or only changes the date (the system's clock keeps its whole days off). The
 * system's ticks wait for the answer (they run in the same queue, after it).
 */
import { SYSTEM } from '../config/system.ts';
import { RULES, isBigJump, nextClock, undoesLast, describeSpan, wholeDays } from '../rules/index.ts';
import { escHtml } from '../rules/html.ts';
import { t as tx } from '../helpers/i18n.ts';
import { CLOCK_SETTING, clockState } from '../helpers/clock.ts';
import type { ClockState } from '../rules/clock.ts';
import { isLeadGm } from './leader.ts';

/** The GM's answer (closing the window keeps the date only: nothing comes due by surprise). */
async function askGm(dt: number): Promise<'date' | 'count'> {
  try {
    const r = await (foundry as any).applications.api.DialogV2.wait({
      window: { title: tx('SR2E.Dialog.Clock.bigJumpTitle') },
      content: `<p>${tx('SR2E.Dialog.Clock.bigJumpBody', { span: escHtml(describeSpan(Math.abs(dt))), way: dt < 0 ? tx('SR2E.Dialog.Clock.back') : tx('SR2E.Dialog.Clock.forward') })}</p><p>${tx('SR2E.Dialog.Clock.bigJumpHint')}</p>`,
      buttons: [
        { action: 'date', label: tx('SR2E.Dialog.Clock.dateOnly'), default: true },
        { action: 'count', label: tx('SR2E.Dialog.Clock.countIt') },
      ],
      rejectClose: false,
    });
    return r === 'count' ? 'count' : 'date';
  } catch { return 'date'; }
}

/** v0.99.7 (audit PRAC-2): the GM's answer, asked before the GM lock is taken (`answer` absent: no question was needed). */
export interface ClockAsked { answer?: 'date' | 'count' }

/** Whether this change of world time needs the GM's question (only the lead GM asks; an undo of the last one doesn't). */
export function needsClockQuestion(worldTime: number, dt: number, options: any): boolean {
  if (!(game as any).user?.isGM || !isLeadGm()) return false;
  const to = Number(worldTime ?? 0);
  const from = to - Number(dt ?? 0);
  // Review 2 L2: against the clock state the questions already answered will leave (their settlement may not be stored
  // yet), so the exact rewind of a jump still being settled is an undo too, not a second question.
  if (undoesLast(pendingClock ?? clockState(), from, to)) return false;
  const inCombat = Boolean((game as any).combat?.started);
  return isBigJump(dt, { inCombat, marked: options?.sr2eTime === 'count' }, RULES.CLOCK_V922);
}

/** Ask the GM about a big jump now, outside the GM lock (gmlock.ts: never wait for user input inside it). */
export async function askClock(worldTime: number, dt: number, options: any): Promise<ClockAsked> {
  return needsClockQuestion(worldTime, dt, options) ? { answer: await askGm(dt) } : {};
}

let asking: Promise<unknown> = Promise.resolve();
/** Review 2 L2: the clock state once every answered, not yet settled change is settled (null when none is queued). */
let pendingClock: ClockState | null = null;
let queuedClock = 0;

/** Review 2 L2: the clock state `settleClock` will store for this change and answer (as it decides). */
function settledState(state: ClockState, worldTime: number, dt: number, options: any, asked: ClockAsked): ClockState {
  const to = Number(worldTime ?? 0);
  const from = to - Number(dt ?? 0);
  if (undoesLast(state, from, to)) return nextClock(state, from, to, 'count');
  const inCombat = Boolean((game as any).combat?.started);
  if (!isBigJump(dt, { inCombat, marked: options?.sr2eTime === 'count' }, RULES.CLOCK_V922)) return state;
  return nextClock(state, from, to, asked.answer ?? 'date');
}

/**
 * v0.99.7 (audit PRAC-2): ask first, then queue. Each change of world time is asked about in arrival order (a later
 * change waits for the earlier question, so the ticks keep their order), and `then` (which takes the GM lock, e.g.
 * `serialTicks`) is called with the answer only once it is given. Other GM work runs while the dialog is open.
 */
export function afterClockQuestion<T>(worldTime: number, dt: number, options: any, then: (asked: ClockAsked) => Promise<T> | T): Promise<T> {
  queuedClock++;
  const answered = asking.then(() => askClock(worldTime, dt, options)).catch((err) => { console.warn('sr2e | clock question', err); return {} as ClockAsked; })
    .then((asked) => { try { pendingClock = settledState(pendingClock ?? clockState(), worldTime, dt, options, asked); } catch { /* the stored state then */ } return asked; });
  asking = answered;
  return answered.then(then).finally(() => { if (--queuedClock <= 0) { queuedClock = 0; pendingClock = null; } });
}

/**
 * Settle a change of world time before the system's ticks run (call inside the tick queue). Returns when the clock
 * state is stored; only the lead GM asks and stores, everyone else returns at once.
 * v0.99.7 (audit PRAC-2): `asked` is the answer from `askClock`/`afterClockQuestion`, asked before the lock; with it,
 * nothing here waits for the GM (a big jump nobody was asked about keeps the date only, as closing the dialog does).
 * Without it (an older caller) the GM is asked here, as before.
 */
export async function settleClock(worldTime: number, dt: number, options: any, asked?: ClockAsked): Promise<void> {
  if (!(game as any).user?.isGM || !isLeadGm()) return;
  const to = Number(worldTime ?? 0);
  const from = to - Number(dt ?? 0);
  const state = clockState();
  // The same jump back as the last date-only one (an undo, or the GM putting the date back) takes its days off again.
  if (undoesLast(state, from, to)) { await (game as any).settings.set(SYSTEM.id, CLOCK_SETTING, nextClock(state, from, to, 'count')); return; }
  const inCombat = Boolean((game as any).combat?.started);
  if (!isBigJump(dt, { inCombat, marked: options?.sr2eTime === 'count' }, RULES.CLOCK_V922)) return;
  const answer = asked ? (asked.answer ?? 'date') : await askGm(dt);
  const next = nextClock(state, from, to, answer);
  if (next.offset !== state.offset || answer === 'date') await (game as any).settings.set(SYSTEM.id, CLOCK_SETTING, next);
  const gms = [...((game as any).users ?? [])].filter((u: any) => u.isGM).map((u: any) => u.id);
  await (globalThis as any).ChatMessage?.create?.({ whisper: gms, speaker: { alias: tx('SR2E.Card.Clock.alias') },
    content: `<p>${answer === 'date'
      ? tx('SR2E.Card.Clock.dateOnly', { span: escHtml(describeSpan(Math.abs(wholeDays(dt)))) })
      : tx('SR2E.Card.Clock.counted', { span: escHtml(describeSpan(Math.abs(dt))) })}</p>` });
}
