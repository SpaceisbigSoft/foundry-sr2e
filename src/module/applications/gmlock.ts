/**
 * v0.81.1 (V-SEC 1–2): one queue for work the GM's client does with authority over other people's documents.
 *
 * `SR2Actor.runAsAuthor` re-runs a player's card as that player (write routing and the write guard read
 * `actingAuthor`). The acting state is module-wide, so nothing else that decides by the GM's rights may run while a
 * re-run awaits: a second re-run, a player's relay request, a timer tick or an auto-applied card would otherwise be
 * judged as the player (writes cancelled while reporting success), or a re-run's tail would run with GM rights.
 *
 * Every such entry point (runAsAuthor, the socket relay's request handler, the round/world-time ticks, auto-apply)
 * goes through `withGmLock`, which runs one task at a time in arrival order. There is no async context in the browser
 * to tell "called from inside the running task" from "called by something else meanwhile", so the lock never runs a
 * call inline: code running inside a locked task must not await another `withGmLock` (it would wait for itself).
 * Inside a re-run, call the handler directly (requestGm on the GM's own client does) and don't wait for user input
 * while holding the lock: ask first, then take it.
 */
import { t as tx } from '../helpers/i18n.ts';
import { escHtml } from '../rules/html.ts';

let tail: Promise<unknown> = Promise.resolve();
let held = 0;
let queued = 0;
let warned = false;

/** Whether a locked task is running on this client (diagnostics and tests). */
export function gmLockHeld(): boolean { return held > 0; }

/** Whether a locked task is running or waiting to run: a GM-rights task started now could overlap a re-run. */
export function gmLockBusy(): boolean { return held > 0 || queued > 0; }

/** How long a task may wait for the lock before the GM is told (a stuck task, or a task that waits for itself). */
export const GM_LOCK_WARN_MS = 15_000;

/**
 * v0.99.7 (audit SEC-A-6; review M1): how long one locked task may hold the lock before the GM is told. The lock is
 * never handed over while a task holds it (a re-run of a player's card sets the module-wide acting author; a task
 * started beside it would be judged as that player, or end the re-run's acting state). Instead the console and the GM
 * are told which task it is, again every GM_LOCK_TASK_MS while it still holds the lock.
 */
export const GM_LOCK_TASK_MS = 60_000;

let warnMs = GM_LOCK_WARN_MS;
let taskMs = GM_LOCK_TASK_MS;
/** Tests only: shorten the warning and task limits (no argument restores the defaults). */
export function setGmLockTimesForTests(t: { warnMs?: number; taskMs?: number } = {}): void {
  warnMs = t.warnMs ?? GM_LOCK_WARN_MS;
  taskMs = t.taskMs ?? GM_LOCK_TASK_MS;
}

/** Clear the stuck warning once nothing is running or waiting, so a later stall is reported again (audit PRAC-12). */
function drained(): void { if (held <= 0 && queued <= 0) warned = false; }

/**
 * Run `fn` after every locked task queued before it has finished; its result or error is passed back. `label` names the
 * task in the long-hold warning (else the function's name).
 */
export function withGmLock<T>(fn: () => Promise<T> | T, label?: string): Promise<T> {
  queued++;
  const timer = setTimeout(() => {
    if (warned) return;
    warned = true;
    console.warn('sr2e | a GM action has waited over 15 s for an earlier one to finish');
    (globalThis as any).ui?.notifications?.warn?.(tx('SR2E.Notify.Gmlock.sr2eAGmActionIsWaiting'));
  }, warnMs);
  (timer as any)?.unref?.();
  const run = async (): Promise<T> => {
    clearTimeout(timer);
    queued--;
    held++;
    const name = String(label || (fn as any)?.name || 'unnamed');
    const started = Date.now();
    const long = setInterval(() => {
      const seconds = Math.round((Date.now() - started) / 1000);
      console.warn(`sr2e | the GM action "${name}" has held the GM lock for ${seconds} s; later GM actions wait for it`);
      const u: any = (globalThis as any).game?.user;
      if (u?.isGM) (globalThis as any).ui?.notifications?.warn?.(tx('SR2E.Notify.Gmlock.heldLong', { name: escHtml(name), seconds }));
    }, taskMs);
    (long as any)?.unref?.();
    try { return await fn(); } finally { clearInterval(long); held--; drained(); }
  };
  const next = tail.then(run, run);
  tail = next.catch(() => undefined);
  return next;
}
