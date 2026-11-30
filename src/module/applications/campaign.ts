/**
 * 0.99.7 (tours): "Set up your campaign": a GM-only tour and a one-click GM journal with one page per step
 * (demo → rules source → house rules → initiative → catalogue → characters → players → tokens → scene → NPCs →
 * first combat, then every session after), and a last page, "For your players", for the GM to show them.
 *
 * - The tour (`CAMPAIGN_STEPS`, registered by tours.ts as 'campaign-setup') only points and explains: no step changes
 *   the world, so it can be stopped, restarted or skipped.
 * - The journal ("SR2e: set up your campaign", in a folder of its own; both flagged `campaignSetup`) holds the
 *   buttons: `@SR2Campaign[act]` in its pages is enriched into a link, only for a GM and only in this journal, carrying
 *   a key made on this client at load (a link typed into any page's HTML lacks it and does nothing). The click runs
 *   one action of a fixed list (CAMPAIGN_ACTIONS); nothing is read from the page but the action's name.
 * - The "Done" ticks are a world setting (`campaignSetup`: step id → true), so the journal keeps your place.
 * The pure parts (the steps, the page HTML) are rules/campaign.ts.
 * Other code (tours, demo, GM panel, tools) is loaded with a dynamic import when a button is pressed, so this file
 * imports none of them (tours.ts imports this file).
 */
import type { SR2Step } from './tourtypes.ts';
import { SYSTEM } from '../config/system.ts';
import { escHtml } from '../rules/html.ts';
import { t as tx, tKey, tRaw } from '../helpers/i18n.ts';
import { onEveryDocument } from '../helpers/docs.ts';
import {
  CAMPAIGN_STEP_DEFS, CAMPAIGN_STEP_IDS, CAMPAIGN_FLAG, CAMPAIGN_SETTING, CAMPAIGN_PATTERN, CAMPAIGN_ACTS,
  campaignPages, stepBodyHtml, stepTitleKey, actLabelKey, cleanTicks, toggleTick, type CampaignAct,
} from '../rules/campaign.ts';

const isGm = (): boolean => Boolean((game as any).user?.isGM);
const FLAG = { [SYSTEM.id]: { [CAMPAIGN_FLAG]: true } };

/** The campaign-setup tour's steps (registered by tours.ts as tour id 'campaign-setup', GM only, window 'gm'). */
export const CAMPAIGN_STEPS: SR2Step[] = CAMPAIGN_STEP_DEFS.map((d) => {
  const step: SR2Step = { id: d.id, title: () => tKey(stepTitleKey(d.id)), body: () => stepBodyHtml(tRaw, d.id), target: d.target };
  if (d.window) step.window = d.window;
  if (d.gmTab) step.gmTab = d.gmTab;
  if (d.sidebarTab) step.sidebarTab = d.sidebarTab;
  return step;
});

// ---------------------------------------------------------------- The journal

/** The ids of the journal and folder this system made (a GM-only world setting). */
function madeIds(): { journal: string; folder: string } {
  try {
    const v: any = (game as any).settings.get(SYSTEM.id, 'campaignJournal') ?? {};
    return { journal: typeof v.journal === 'string' ? v.journal : '', folder: typeof v.folder === 'string' ? v.folder : '' };
  } catch { return { journal: '', folder: '' }; }
}

/**
 * A document this system made for the campaign setup: the flag AND its id in the GM-written setting (review M1: a
 * player who owns a journal can set the flag, but can't write a world setting). A duplicate or an import is left alone.
 */
export const isCampaignDoc = (d: any): boolean => {
  if (!(d?.flags?.[SYSTEM.id]?.[CAMPAIGN_FLAG] ?? d?.getFlag?.(SYSTEM.id, CAMPAIGN_FLAG))) return false;
  if (d?._stats?.duplicateSource || d?._stats?.compendiumSource) return false;
  const ids = madeIds();
  return Boolean(d?.id) && (d.id === ids.journal || d.id === ids.folder);
};

/** The campaign journal and its folders in this world. */
export function campaignDocuments(): { journal: any[]; folders: any[] } {
  const g: any = game;
  return {
    journal: [...(g.journal ?? [])].filter(isCampaignDoc),
    folders: [...(g.folders ?? [])].filter((f: any) => f.type === 'JournalEntry' && isCampaignDoc(f)),
  };
}

/** The steps already done (the world setting). */
export function campaignTicks(): Record<string, true> {
  try { return cleanTicks((game as any).settings.get(SYSTEM.id, CAMPAIGN_SETTING)); } catch { return {}; }
}

let busy: Promise<any> | null = null;

/** Make (or find and open) the "SR2e: set up your campaign" GM journal. Returns the JournalEntry. */
export async function createCampaignJournal(): Promise<any> {
  if (!isGm()) { ui.notifications?.warn?.(tx('SR2E.Campaign.gmOnly')); return null; }
  if (busy) return busy;
  busy = (async () => {
    let entry: any = campaignDocuments().journal[0] ?? null;
    if (!entry) {
      let folder: any = campaignDocuments().folders[0] ?? null;
      const F: any = (globalThis as any).Folder;
      folder ??= await F.create({ name: tx('SR2E.Campaign.folderName'), type: 'JournalEntry', color: '#3a6ea5', flags: FLAG });
      const J: any = (globalThis as any).JournalEntry;
      entry = await J.create({ name: tx('SR2E.Campaign.journalName'), folder: folder?.id ?? null, flags: FLAG, ownership: { default: 0 },
        pages: campaignPages(tRaw, campaignTicks()) });
      await (game as any).settings.set(SYSTEM.id, 'campaignJournal', { journal: entry?.id ?? '', folder: folder?.id ?? '' });
    }
    try { entry?.sheet?.render?.({ force: true }); } catch { /* no sheet */ }
    return entry;
  })().finally(() => { busy = null; });
  return busy;
}

/** Delete the campaign journal and its folder (asks first). The ticks stay, so a new journal keeps your place. */
export async function removeCampaignJournal(o: { confirm?: boolean } = {}): Promise<boolean> {
  if (!isGm()) return false;
  const d = campaignDocuments();
  if (!d.journal.length && !d.folders.length) return false;
  if (o.confirm !== false) {
    const ok = await (foundry as any).applications.api.DialogV2.confirm({
      window: { title: tx('SR2E.Campaign.removeTitle') }, classes: ['sr2e-dialog'],
      content: `<p>${escHtml(tx('SR2E.Campaign.removeAsk'))}</p>`,
    });
    if (!ok) return false;
  }
  const G: any = globalThis;
  if (d.journal.length) await G.JournalEntry.deleteDocuments(d.journal.map((j: any) => j.id));
  const folders = campaignDocuments().folders;
  if (folders.length) await G.Folder.deleteDocuments(folders.map((f: any) => f.id));
  return true;
}

/** Open the campaign journal and start the campaign-setup tour (GM only). */
export async function startCampaignSetup(): Promise<void> {
  if (!isGm()) { ui.notifications?.warn?.(tx('SR2E.Campaign.gmOnly')); return; }
  try { await createCampaignJournal(); } catch (err) { console.warn('sr2e | campaign journal', err); }
  const { startTour } = await import('./tours.ts');
  await startTour('campaign-setup');
}

// ---------------------------------------------------------------- The journal's buttons

/** Open one of Foundry's sidebar tabs (and the sidebar, if it is collapsed). */
function openSidebarTab(name: string): void {
  const u: any = ui;
  try { u.sidebar?.changeTab?.(name, 'primary'); } catch { try { u[name]?.activate?.(); } catch { /* no tab */ } }
  try { u.sidebar?.expand?.(); } catch { /* already open */ }
}

/** The GM panel's Setup view, scrolled to a section. */
async function setupAt(selector: string): Promise<void> {
  const { SR2GmPanel } = await import('./ui.ts');
  SR2GmPanel.open('setup');
  const end = Date.now() + 2000;
  while (Date.now() < end) {
    const el = document.querySelector(`#sr2e-gm-panel ${selector}`);
    if (el) { el.scrollIntoView({ block: 'center' }); return; }
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function tool(id: string): Promise<void> {
  const { TOOL_ACTIONS } = await import('./tools.ts');
  TOOL_ACTIONS[id]?.();
}

/** What each journal button does. Every one is the GM's own click; the ones that write ask or are the demo's own button. */
export const CAMPAIGN_ACTIONS: Record<CampaignAct, () => Promise<unknown>> = {
  tour: async () => { const { startTour } = await import('./tours.ts'); return startTour('campaign-setup'); },
  demo: async () => {
    // The GM panel's own button (review: it refreshes an open Setup view, and asks nothing because it only adds).
    const { SETUP_ACTIONS } = await import('./setup.ts');
    return (SETUP_ACTIONS as any).demoCreate?.call(null, new Event('click'), document.body);
  },
  rules: () => setupAt('.sr2e-rules-source'),
  houseRules: () => tool('houseRules'),
  initiative: () => setupAt('.sr2e-initiative-mode'),
  catalogue: () => setupAt('.sr2e-catalogue'),
  createActor: async () => {
    openSidebarTab('actors');
    const A: any = CONFIG.Actor.documentClass;
    return A?.createDialog?.({}, {});
  },
  permissions: async () => {
    const Cls: any = (foundry as any).applications?.apps?.PermissionConfig;
    if (Cls) return new Cls().render({ force: true });
    openSidebarTab('settings');
    return undefined;
  },
  sheetTour: async () => { const { startTour } = await import('./tours.ts'); return startTour('character-sheet'); },
  players: () => setupAt('.sr2e-assign'),
  tokens: () => setupAt('.sr2e-token-setup'),
  sceneBuilder: async () => { openSidebarTab('scenes'); return tool('sceneBuilder'); },
  npcGenerator: async () => { openSidebarTab('actors'); return tool('npcGenerator'); },
  combat: async () => {
    const { SR2GmPanel } = await import('./ui.ts');
    SR2GmPanel.open('combat');
    openSidebarTab('combat');
  },
  demoFight: async () => {
    const { demoDocuments } = await import('./demo.ts');
    const entry: any = demoDocuments().journal[0];
    if (!entry) return void ui.notifications?.info?.(tx('SR2E.Campaign.noDemo'));
    const fight = tx('SR2E.Text.Demo.aFight');
    const page: any = [...(entry.pages ?? [])].find((p: any) => p.name === fight);
    return entry.sheet?.render?.({ force: true, ...(page ? { pageId: page.id } : {}) });
  },
  checklist: () => setupAt('.sr2e-checklist'),
  remove: () => removeCampaignJournal(),
};

/** A key made on this client: only links this client's enricher made carry it. */
const LINK_KEY = Math.random().toString(36).slice(2) + Date.now().toString(36);

/** The page an enrichment is for is in the campaign journal. */
function inCampaignJournal(options: any): boolean {
  const rel: any = options?.relativeTo;
  const entry = rel?.documentName === 'JournalEntryPage' ? rel.parent : rel;
  return entry?.documentName === 'JournalEntry' && isCampaignDoc(entry);
}

function tickLabel(id: string): string {
  return campaignTicks()[id] ? tx('SR2E.Campaign.tickDone') : tx('SR2E.Campaign.tickOpen');
}

/** `@SR2Campaign[act]` (or `[tick:step]`) as a link: for a GM in the campaign journal; for anyone else nothing. */
function enrich(match: RegExpMatchArray, options: any): HTMLElement {
  const act = match[1] ?? '';
  const step = match[2] ?? '';
  const ok = isGm() && inCampaignJournal(options)
    && (act === 'tick' ? CAMPAIGN_STEP_IDS.includes(step) : (CAMPAIGN_ACTS as readonly string[]).includes(act));
  if (!ok) return document.createElement('span');
  const a = document.createElement('a');
  a.className = act === 'tick' ? 'sr2e-campaign-act sr2e-campaign-tick' : 'sr2e-campaign-act sr2e-chip';
  a.dataset['sr2eCampaignAct'] = act === 'tick' ? `tick:${step}` : act;
  a.dataset['sr2eCampaignKey'] = LINK_KEY;
  a.textContent = act === 'tick' ? tickLabel(step) : tKey(actLabelKey(act));
  if (act === 'tick' && campaignTicks()[step]) a.classList.add('sr2e-done');
  return a;
}

async function onClick(ev: MouseEvent): Promise<void> {
  const el = (ev.target as Element | null)?.closest?.('a[data-sr2e-campaign-act]') as HTMLElement | null;
  if (!el) return;
  ev.preventDefault();
  ev.stopPropagation();
  if (!isGm() || el.dataset['sr2eCampaignKey'] !== LINK_KEY) return;
  const act = el.dataset['sr2eCampaignAct'] ?? '';
  try {
    if (act.startsWith('tick:')) {
      const id = act.slice(5);
      if (!CAMPAIGN_STEP_IDS.includes(id)) return;
      const next = toggleTick((game as any).settings.get(SYSTEM.id, CAMPAIGN_SETTING), id);
      await (game as any).settings.set(SYSTEM.id, CAMPAIGN_SETTING, next);
      el.textContent = tickLabel(id);
      el.classList.toggle('sr2e-done', Boolean(next[id]));
      return;
    }
    if (!Object.hasOwn(CAMPAIGN_ACTIONS, act)) return;
    await CAMPAIGN_ACTIONS[act as CampaignAct]();
  } catch (err) {
    console.error('sr2e | campaign setup', err);
    ui.notifications?.error?.(tx('SR2E.Campaign.failed'));
  }
}

let registered = false;

/** Hooks for the journal's action buttons; called once at init. */
export function registerCampaign(): void {
  if (registered) return;
  registered = true;
  CONFIG.TextEditor ??= {};
  CONFIG.TextEditor.enrichers ??= [];
  CONFIG.TextEditor.enrichers.push({
    id: 'sr2eCampaign',
    pattern: new RegExp(CAMPAIGN_PATTERN.source, CAMPAIGN_PATTERN.flags),
    enricher: async (match: RegExpMatchArray, options: any) => enrich(match, options),
  });
  onEveryDocument((d) => d.addEventListener('click', (ev) => { void onClick(ev); }));
  Hooks.on('updateSetting', (setting: any) => { if (setting?.key === `${SYSTEM.id}.${CAMPAIGN_SETTING}`) campaignTicksChanged(); });
}

/** The setting changed (any GM ticked a step): open campaign journals show it. */
export function campaignTicksChanged(): void {
  for (const j of campaignDocuments().journal) { try { if (j.sheet?.rendered) j.sheet.render(); } catch { /* no sheet */ } }
}
