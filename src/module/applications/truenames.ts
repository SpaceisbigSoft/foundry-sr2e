/**
 * Audit 0.99.7 (SEC-A-5 follow-up): sealing the true names older worlds keep as text is the GM's choice, never
 * automatic: a sealed name can't be read back. On load the lead GM is asked once (world setting `trueNameSealAsked`);
 * the Settings button "Seal spirit true names…" asks again at any time. On yes, the names are first posted to the GMs
 * as a record (a card whispered to the GMs, no rolls), then sealed. New names typed on a spirit's sheet are sealed at
 * once (documents/index.ts _preUpdate): the GM typed them.
 */
import { SYSTEM_ID } from '../config/system.ts';
import { escName } from '../rules/html.ts';
import { t as tx, tCount } from '../helpers/i18n.ts';
import { isLeadGm } from './leader.ts';

const g = (): any => (globalThis as any).game;
/** documents/index.ts, loaded when used (settings.ts imports this file; the actor class needs Foundry loaded). */
const actors = async (): Promise<any> => (await import('../documents/index.ts')).SR2Actor;

/** This session's answer (a closed dialog doesn't ask again before a reload). */
let askedThisSession = false;

/** The GMs' record of true names: one line per spirit (where it is, if a token), all text escaped. */
export function trueNameRecordHtml(spirits: ReadonlyArray<{ name?: unknown; system?: any; parent?: any; token?: any }>): string {
  const rows = spirits.map((a) => {
    const where = a?.token?.parent?.name ? ` (${escName(String(a.token.parent.name))})` : '';
    return `<li><strong>${escName(String(a?.name ?? ''))}</strong>${where}: ${escName(String(a?.system?.trueName ?? '').trim())}</li>`;
  });
  return `<p><em>${tx('SR2E.App.TrueNames.gmOnly')}</em> ${tx('SR2E.App.TrueNames.recordHead')}</p><ul>${rows.join('')}</ul><p class="hint">${tx('SR2E.App.TrueNames.recordHint')}</p>`;
}

function asked(): boolean {
  try { return Boolean(g()?.settings?.get?.(SYSTEM_ID, 'trueNameSealAsked')); } catch { return false; }
}

async function markAsked(): Promise<void> {
  try { await g()?.settings?.set?.(SYSTEM_ID, 'trueNameSealAsked', true); } catch (err) { console.warn('sr2e | trueNameSealAsked', err); }
}

/**
 * Offer to seal the plain true names (GM). `force` (the Settings button): ask even if asked before, and say so when
 * there is nothing to seal. Returns how many were sealed.
 */
export async function offerTrueNameSeal(o: { force?: boolean } = {}): Promise<number> {
  if (!g()?.user?.isGM) return 0;
  if (!o.force && (askedThisSession || asked())) return 0;
  const SR2Actor = await actors();
  const spirits: any[] = SR2Actor.plainTrueNameSpirits();
  if (!spirits.length) {
    if (o.force) (globalThis as any).ui?.notifications?.info?.(tx('SR2E.App.TrueNames.none'));
    return 0;
  }
  askedThisSession = true;
  const DialogV2: any = (globalThis as any).foundry?.applications?.api?.DialogV2;
  const ok = await DialogV2?.confirm?.({
    window: { title: tx('SR2E.App.TrueNames.title') },
    content: `<p>${tCount(spirits.length, 'SR2E.App.TrueNames.ask')}</p><p class="hint">${tx('SR2E.App.TrueNames.askHint')}</p>`,
    yes: { label: tx('SR2E.App.TrueNames.yes') }, no: { label: tx('SR2E.App.TrueNames.no') },
    rejectClose: false,
  });
  // Closed without an answer: asked again at the next load. Yes or no: not asked by itself again.
  if (ok === null || ok === undefined) return 0;
  await markAsked();
  if (!ok) return 0;
  // The GMs' record first: if it can't be posted, nothing is sealed.
  const gms = [...(g()?.users ?? [])].filter((u: any) => u.isGM).map((u: any) => String(u.id));
  try {
    await (globalThis as any).ChatMessage.create({ speaker: { alias: tx('SR2E.App.TrueNames.speaker') }, whisper: gms, content: trueNameRecordHtml(spirits) });
  } catch (err) {
    console.warn('sr2e | true-name record', err);
    (globalThis as any).ui?.notifications?.error?.(tx('SR2E.App.TrueNames.recordFailed'));
    return 0;
  }
  const n: number = Number(await SR2Actor.sealTrueNames(spirits)) || 0;
  (globalThis as any).ui?.notifications?.info?.(tCount(n, 'SR2E.App.TrueNames.sealed'));
  return n;
}

/** On load: the lead GM is asked once. */
export function registerTrueNameOffer(): void {
  (globalThis as any).Hooks?.once?.('ready', () => {
    if (!isLeadGm()) return;
    void offerTrueNameSeal().catch((err: unknown) => console.warn('sr2e | true names', err));
  });
}

/** The Settings button: opens nothing of its own, it asks (Foundry builds and renders a menu's `type`). */
export class TrueNameSealMenu {
  render(): this {
    void offerTrueNameSeal({ force: true }).catch((err: unknown) => console.warn('sr2e | true names', err));
    return this;
  }
}

/** Test hook: forget this session's answer. */
export function _resetTrueNameOffer(): void { askedThisSession = false; }
