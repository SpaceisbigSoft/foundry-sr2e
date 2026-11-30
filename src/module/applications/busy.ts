/**
 * v0.99.7 (audit PRAC-5): one click at a time per sheet action. A double click on a sheet button ran its action twice
 * (two combatants from Roll Initiative, two heal dialogs paid twice, two casts). `guardActions` wraps a window's
 * `actions` map once: while an action is still running for a window and the same button (the action, plus the item
 * row and data it carries), another click on it is ignored. Different buttons, rows or windows don't wait for each
 * other; an action that returns at once (a toggle) frees its button at once. Dialogs it opens work as before: the
 * dialog's own buttons are not sheet actions, and the sheet button is free again once the action is done.
 */

type Handler = (this: any, event: Event, target: HTMLElement) => unknown;

const GUARDED = Symbol.for('sr2e.busyGuarded');
const running = new WeakMap<object, Set<string>>();

/** The busy key of one click: the action, the item row it sits in, and the button's own data. */
export function busyKey(action: string, target: any): string {
  const ds: Record<string, string> = { ...(target?.dataset ?? {}) };
  delete ds['action'];
  const row = target?.closest?.('[data-item-id]')?.dataset?.itemId ?? '';
  const data = Object.keys(ds).sort().map((k) => `${k}=${ds[k]}`).join('&');
  return `${action}|${row}|${data}`;
}

/** Whether `app` is running the action for this key now (diagnostics and tests). */
export function actionBusy(app: object, key: string): boolean {
  return Boolean(running.get(app)?.has(key));
}

/** Wrap one action handler: a second click while the first is still running is ignored (returns undefined). */
export function busyGuard(action: string, fn: Handler): Handler {
  if ((fn as any)[GUARDED]) return fn;
  const wrapped: Handler = function (this: any, event: Event, target: HTMLElement): unknown {
    const owner: object = this && (typeof this === 'object' || typeof this === 'function') ? this : wrapped;
    const key = busyKey(action, target);
    let set = running.get(owner);
    if (!set) { set = new Set(); running.set(owner, set); }
    if (set.has(key)) return undefined;
    set.add(key);
    const done = (): void => { set!.delete(key); };
    let r: unknown;
    try { r = fn.call(this, event, target); } catch (err) { done(); throw err; }
    if (r && typeof (r as any).then === 'function') return Promise.resolve(r).finally(done);
    done();
    return r;
  };
  (wrapped as any)[GUARDED] = true;
  return wrapped;
}

/** Wrap every handler of an ApplicationV2 `actions` map in place (a handler or `{handler, buttons}`); returns the map. */
export function guardActions<T extends Record<string, any>>(actions: T | undefined): T | undefined {
  if (!actions) return actions;
  for (const [name, a] of Object.entries(actions)) {
    if (typeof a === 'function') (actions as any)[name] = busyGuard(name, a);
    else if (a && typeof a === 'object' && typeof a.handler === 'function') (actions as any)[name] = { ...a, handler: busyGuard(name, a.handler) };
  }
  return actions;
}
