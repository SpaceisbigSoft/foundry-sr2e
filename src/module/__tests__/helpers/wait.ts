/**
 * v0.99.7 (audit, BLD-9): wait for an async effect by its condition instead of a fixed sleep, so a busy machine (a
 * Windows runner, a 2-core box) does not fail a test that a fast one passes. The wait ends as soon as the condition
 * holds, or quietly at the timeout: the assertion that follows then fails with its own message.
 * A check that something did NOT happen still needs a short fixed wait (there is no condition to wait for).
 */
export async function waitFor(cond: () => unknown, timeoutMs = 2000, stepMs = 2): Promise<void> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    let ok = false;
    try { ok = Boolean(cond()); } catch { ok = false; }
    if (ok || Date.now() >= end) return;
    await new Promise((r) => setTimeout(r, stepMs));
  }
}
