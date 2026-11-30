/**
 * 0.99.7 (tours, H1): a new world's first sight for the GM is a welcome window, not a "world updates" chat card. It
 * says what the system is and offers the way in: Set up your campaign, Try the demo first, the GM panel's tour, Close.
 * Shown once per world (a world setting), only to a GM, when the migrations find a new world (migrations.ts).
 * Players get a one-time hint (per browser) pointing at the tools window, which has the sheet's tour.
 */
import { SYSTEM_ID } from '../config/system.ts';
import { t as tx } from '../helpers/i18n.ts';
import { startCampaignSetup } from './campaign.ts';
import { startTour } from './tours.ts';
import { SETUP_ACTIONS } from './setup.ts';

const SHOWN = 'welcomeShown';
const HINT = 'tourHintShown';

export function registerWelcome(): void {
  const s: any = (game as any).settings;
  s.register(SYSTEM_ID, SHOWN, { scope: 'world', config: false, type: Boolean, default: false });
  s.register(SYSTEM_ID, HINT, { scope: 'client', config: false, type: Boolean, default: false });
  Hooks.once('ready', () => {
    try { playerHint(); } catch (err) { console.warn('sr2e | tour hint', err); }
  });
}

/** A player's first login in this browser: one line on where the tours are. */
function playerHint(): void {
  const g: any = game;
  if (g.user?.isGM) return;
  if (g.settings.get(SYSTEM_ID, HINT)) return;
  ui.notifications?.info?.(tx('SR2E.Notify.Tours.playerHint'));
  void g.settings.set(SYSTEM_ID, HINT, true);
}

/** The welcome window's HTML (two short paragraphs, from the lang file). */
export function welcomeHtml(): string {
  return `<p>${tx('SR2E.Welcome.intro')}</p><p>${tx('SR2E.Welcome.next')}</p>`;
}

/** Show the welcome to the GM (once per world). Resolves when it is closed and its button's step has started. */
export async function showWelcome(o: { force?: boolean } = {}): Promise<void> {
  const g: any = game;
  if (!g.user?.isGM) return;
  let shown = false;
  try { shown = Boolean(g.settings.get(SYSTEM_ID, SHOWN)); } catch { shown = false; }
  if (shown && !o.force) return;
  try { await g.settings.set(SYSTEM_ID, SHOWN, true); } catch (err) { console.warn('sr2e | welcome', err); }
  const D: any = (foundry as any).applications?.api?.DialogV2;
  if (!D?.wait) return;
  const r = await D.wait({
    window: { title: tx('SR2E.Welcome.title'), icon: 'fa-solid fa-hand-sparkles' },
    classes: ['sr2e-dialog', 'sr2e-welcome'],
    position: { width: 520 },
    content: welcomeHtml(),
    buttons: [
      { action: 'setup', label: tx('SR2E.Welcome.setup'), icon: 'fa-solid fa-flag-checkered', default: true },
      { action: 'demo', label: tx('SR2E.Welcome.demo'), icon: 'fa-solid fa-flask' },
      { action: 'tour', label: tx('SR2E.Welcome.tour'), icon: 'fa-solid fa-person-chalkboard' },
      { action: 'close', label: tx('SR2E.Welcome.close') },
    ],
    rejectClose: false,
  });
  if (r === 'setup') await startCampaignSetup();
  else if (r === 'demo') await SETUP_ACTIONS['demoCreate']?.call(null, new Event('click'), document.body);
  else if (r === 'tour') await startTour('gm-panel');
}
