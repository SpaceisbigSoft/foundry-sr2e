/**
 * v0.99.4 (the owner's request, 29 Nov 2026): the initiative mode in the combat tracker's header. The GM gets a select
 * (SR2: Combat Phases / SR3: Initiative Passes / SR1: every 7 points, up to 4 actions) that writes the world setting `initiativeMode`; everyone sees which one
 * is in use, and under SR3 the current Initiative Pass. Switching mid-combat re-orders every combat from the current
 * totals (nothing is re-rolled) and posts a short note to everyone. The order itself is rules/initmode.ts.
 *
 * Security: the mode is only ever read from the world setting (which only a GM can write), never from a flag; the
 * select is built only for a GM and `switchInitiativeMode` refuses anyone else.
 */
import { SYSTEM_ID } from '../config/system.ts';
import { escHtml } from '../rules/html.ts';
import { t as tx } from '../helpers/i18n.ts';
import { asInitiativeMode, initiativeModeNow, setInitiativeMode, type InitiativeMode } from '../rules/initmode.ts';

/** The mode's name in the header and the select. */
export function initiativeModeLabel(mode: InitiativeMode): string {
  return mode === 'sr3' ? tx('SR2E.App.InitMode.sr3') : mode === 'sr1' ? tx('SR2E.App.InitMode.sr1') : tx('SR2E.App.InitMode.sr2');
}

/** The header strip's text for everyone: the mode, and under SR3 in a started combat the pass (1-based). */
export function initiativeModeView(o: { mode: InitiativeMode; started: boolean; pass: number }): { mode: string; pass: string } {
  const pass = Math.max(1, Math.floor(Number(o.pass) || 0) + 1);
  return { mode: initiativeModeLabel(o.mode), pass: o.mode === 'sr3' && o.started ? tx('SR2E.App.InitMode.pass', { pass }) : '' };
}

/** Every combat's turns again from the current totals (each client, after the setting changed). */
export function initiativeModeChanged(): void {
  try {
    for (const c of ((game as any).combats?.contents ?? [])) (c as any).setupTurns?.();
    (ui as any).combat?.render?.();
    // 0.99.7 (tours review): the Setup view's Initiative select follows a change made elsewhere.
    void import('./ui.ts').then((m: any) => m.SR2GmPanel?.refresh?.()).catch(() => { /* no panel */ });
  } catch (err) { console.warn('sr2e | initiative mode', err); }
}

/**
 * The GM switches the mode: the setting, then each started combat keeps its acting combatant acting where it still
 * acts this pass (else the first of the new order), and a note to everyone. False when refused or unchanged.
 */
export async function switchInitiativeMode(next: unknown): Promise<boolean> {
  if (!(game as any).user?.isGM) { ui.notifications?.warn?.(tx('SR2E.Notify.InitMode.gmOnly')); return false; }
  const mode = asInitiativeMode(next);
  if (mode === initiativeModeNow()) return false;
  const acting = new Map<string, string | null>();
  for (const c of ((game as any).combats?.contents ?? [])) acting.set(String(c.id), c.started ? (c.combatant?.id ?? null) : null);
  await (game as any).settings.set(SYSTEM_ID, 'initiativeMode', mode);
  // onChange has run on this client too; set it again in case the write was answered before it ran.
  setInitiativeMode(mode);
  for (const c of ((game as any).combats?.contents ?? [])) {
    if (!c.started) continue;
    // The band again under the new mode's floor (SR1's 7, SR2's 10), keeping who has acted in it.
    try { await c.rebuildBand?.(); } catch (err) { console.warn('sr2e | band', err); }
    const turns: any[] = c.setupTurns?.() ?? c.turns ?? [];
    const id = acting.get(String(c.id));
    const i = id ? turns.findIndex((t: any) => t?.id === id) : -1;
    const turn = turns.length ? Math.max(0, i) : 0;
    if (turn !== c.turn) await c.update({ turn });
  }
  await ChatMessage.create({ speaker: { alias: tx('SR2E.Card.InitMode.speaker') }, content: `<p>${tx('SR2E.Card.InitMode.switched', { mode: escHtml(mode === 'sr3' ? tx('SR2E.Card.InitMode.sr3') : mode === 'sr1' ? tx('SR2E.Card.InitMode.sr1') : tx('SR2E.Card.InitMode.sr2')) })}</p>` });
  (ui as any).combat?.render?.();
  return true;
}

/** The header strip (built on every render of the tracker). */
export function decorateInitiativeMode(htmlIn: any): void {
  const root: HTMLElement | null = htmlIn?.querySelector ? htmlIn : htmlIn?.[0] ?? null;
  if (!root) return;
  root.querySelector('.sr2e-init-mode')?.remove();
  const combat: any = (game as any).combat;
  const mode = initiativeModeNow();
  const view = initiativeModeView({ mode, started: Boolean(combat?.started), pass: Number(combat?.pass ?? 0) });
  const wrap = document.createElement('div');
  wrap.className = `sr2e-init-mode sr2e-init-${mode}`;
  wrap.setAttribute('role', 'status');
  const lab = document.createElement('span');
  lab.className = 'sr2e-init-label';
  lab.textContent = tx('SR2E.App.InitMode.label');
  wrap.appendChild(lab);
  if ((game as any).user?.isGM) {
    const sel = document.createElement('select');
    sel.className = 'sr2e-init-select';
    sel.title = tx('SR2E.App.InitMode.selectTitle');
    sel.setAttribute('aria-label', tx('SR2E.App.InitMode.label'));
    for (const m of ['sr2', 'sr3', 'sr1'] as InitiativeMode[]) {
      const o = document.createElement('option');
      o.value = m;
      o.textContent = initiativeModeLabel(m);
      o.selected = m === mode;
      sel.appendChild(o);
    }
    sel.addEventListener('change', (ev) => {
      ev.stopPropagation();
      sel.disabled = true;
      void switchInitiativeMode(sel.value).finally(() => { sel.disabled = false; });
    });
    wrap.appendChild(sel);
  } else {
    const s = document.createElement('span');
    s.className = 'sr2e-init-name';
    s.textContent = view.mode;
    s.title = tx('SR2E.App.InitMode.inUseTitle');
    wrap.appendChild(s);
  }
  if (view.pass) {
    const p = document.createElement('span');
    p.className = 'sr2e-init-pass';
    p.textContent = view.pass;
    wrap.appendChild(p);
  }
  const anchor = root.querySelector('.combat-tracker-header, header:not(.window-header), .encounter-controls') ?? root.firstElementChild;
  (anchor ?? root).appendChild(wrap);
}

export function registerInitiativeModeTracker(): void {
  Hooks.on('renderCombatTracker', (_app: any, html: any) => {
    try { decorateInitiativeMode(html); } catch (err) { console.warn('sr2e | initiative mode tracker', err); }
  });
}
