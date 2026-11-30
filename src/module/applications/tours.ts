/**
 * v0.66.0: guided tours (Foundry's Tours, listed under Settings → Tours): the character sheet for
 * players, the GM panel for the GM, and the Add window. Each step can open a window or switch a tab
 * first; its target is looked for inside that window.
 *
 * 0.99.7 (tours): each step's text is one string with its labels filled in (the real UI labels, escaped); a step whose
 * target is hidden (Play mode, the Compact layout, a section that isn't there) falls back to its tab's section, then
 * to the window; the Add step switches the sheet to Edit for the tour; a step can name its own window, including the
 * sidebar (`window: 'sidebar'`, `sidebarTab`); the campaign-setup tour (applications/campaign.ts) is registered here.
 */
import { SR2GmPanel } from './ui.ts';
import { SR2AddWindow } from './adding.ts';
import { escHtml } from '../rules/html.ts';
import { t as tx, tKey } from '../helpers/i18n.ts';
import { SYSTEM_ID } from '../config/system.ts';
import { sheetMode, setSheetMode, applyMode } from './sheettools.ts';
import { openCompactTab } from './interface.ts';
import { initiativeModeLabel } from './initmode.ts';
import { createDemo } from './demo.ts';
import { CAMPAIGN_STEPS } from './campaign.ts';

import { tooltipDirectionFor, type SR2Step, type SR2TourDef, type SR2TourWindow } from './tourtypes.ts';

/** A UI label (by its lang key) in bold, escaped. */
const L = (key: string): string => `<strong>${escHtml(tKey(key))}</strong>`;
/** A key on the keyboard. */
const K = (key: string): string => `<kbd>${escHtml(key)}</kbd>`;
const B = (text: string): string => `<strong>${escHtml(text)}</strong>`;
/** Undo's keys (Ctrl+Shift+Z). */
const undoKeys = (): string => [K('Ctrl'), K('Shift'), K('Z')].join('+');

const SHEET_STEPS: SR2Step[] = [
  { id: 'header', title: () => tx('SR2E.App.Tours.yourCharacterSheet'), body: () => `<p>${tx('SR2E.App.Tours.headerBody')}</p>`, target: '.sr2e-header' },
  { id: 'summary', title: () => tx('SR2E.App.Tours.atAGlance'), body: () => `<p>${tx('SR2E.App.Tours.stripBody', { yourTurn: L('SR2E.App.Tours.yourTurn') })}</p>`, target: '.sr2e-strip' },
  { id: 'tools', title: () => tx('SR2E.App.Tours.searchEditAndPlay'), body: () => `<p>${tx('SR2E.App.Tours.toolsBody', { play: L('SR2E.App.Sheettools.play'), edit: L('SR2E.App.Sheettools.edit') })}</p>`, target: '.sr2e-sheet-tools' },
  { id: 'tabs', title: () => tx('SR2E.App.Tours.theTabs'), body: () => `<p>${tx('SR2E.App.Tours.tabsBody', {
    main: L('SR2E.App.Sheets.main'), current: L('SR2E.App.Sheets.current'), armory: L('SR2E.App.Sheets.armory'), magic: L('SR2E.App.Sheets.magic'), matrix: L('SR2E.App.Sheets.matrix'),
    rigging: L('SR2E.App.Sheets.rigging'), gear: L('SR2E.App.Sheets.gear'), upkeep: L('SR2E.App.Sheets.upkeep'), creation: L('SR2E.App.Sheets.creation'), bio: L('SR2E.App.Sheets.bio') })}</p>`, target: '.sr2e-tabs' },
  { id: 'add', title: () => tx('SR2E.App.Tours.addingThings'), body: () => `<p>${tx('SR2E.App.Tours.addBody', { plus: B('+'), q: B('?') })}</p>`, target: 'a.sr2e-add', tab: 'main' },
  { id: 'current', title: () => tx('SR2E.App.Tours.current'), body: () => `<p>${tx('SR2E.App.Tours.currentBody')}</p>`, target: '.sr2e-tabs [data-tab="current"]', tab: 'current' },
  { id: 'creation', title: () => tx('SR2E.App.Tours.creationTitle'), body: () => `<p>${tx('SR2E.App.Tours.creationBody', { creation: L('SR2E.App.Sheets.creation'), createCharacter: L('SR2E.UI.createCharacter') })}</p>`, target: '.sr2e-create-wizard, .sr2e-tabs [data-tab="creation"]', tab: 'creation' },
  { id: 'upkeep', title: () => tx('SR2E.App.Tours.thingsThatTakeTime'), body: () => `<p>${tx('SR2E.App.Tours.upkeepBody', { underWay: L('SR2E.App.Tours.underWay'), upkeep: L('SR2E.App.Sheets.upkeep') })}</p>`, target: '.sr2e-tabs [data-tab="upkeep"]', tab: 'upkeep' },
  { id: 'rolls', title: () => tx('SR2E.App.Tours.rolling'), body: () => `<p>${tx('SR2E.App.Tours.rollsBody', { t: K('T'), shift: K('Shift') })}</p>`, target: '.sr2e-tabs [data-tab="main"]', tab: 'main' },
];

/** The GM panel's six tabs and the top row's views, by their labels. */
function gmTabList(): string {
  return SR2GmPanel.GM_TABS.map((t) => B(tKey(t.label))).join(', ');
}

const GM_STEPS: SR2Step[] = [
  { id: 'tabs', title: () => tx('SR2E.App.Tours.theGmPanel'), body: () => `<p>${tx('SR2E.App.Tours.gmTabsBody', { tabs: gmTabList(), history: L('SR2E.App.Ui.tabLog'), setup: L('SR2E.App.Ui.tabSetup'), tools: L('SR2E.App.Ui.tabTools') })}</p>`, target: '.sr2e-gm-tabs' },
  { id: 'start', title: () => tx('SR2E.App.Tours.gettingStarted'), body: () => `<p>${tx('SR2E.App.Tours.gettingStartedBody', { setup: L('SR2E.App.Ui.tabSetup'), campaign: L('SR2E.UI.setUpYourCampaign') })}</p>`, gmTab: 'setup', target: '.sr2e-getting-started' },
  { id: 'demo', title: () => tx('SR2E.App.Tours.demoTitle'), body: () => `<p>${tx('SR2E.App.Tours.demoBody', { create: L('SR2E.UI.createTheDemo'), remove: L('SR2E.UI.removeTheDemo') })}</p>`, gmTab: 'setup', target: '.sr2e-demo' },
  { id: 'rules', title: () => tx('SR2E.App.Tours.rulesTitle'), body: () => `<p>${tx('SR2E.App.Tours.rulesBody')}</p>`, gmTab: 'setup', target: '.sr2e-rules-source' },
  { id: 'houseRules', title: () => tx('SR2E.App.Tours.houseRulesTitle'), body: () => `<p>${tx('SR2E.App.Tours.houseRulesBody', { button: L('SR2E.UI.editHouseRules') })}</p>`, gmTab: 'setup', target: '.sr2e-house-rules-open' },
  { id: 'initiative', title: () => tx('SR2E.App.Tours.initiativeTitle'), body: () => `<p>${tx('SR2E.App.Tours.initiativeBody', { sr2: B(initiativeModeLabel('sr2')), sr3: B(initiativeModeLabel('sr3')), sr1: B(initiativeModeLabel('sr1')) })}</p>`, gmTab: 'setup', target: '.sr2e-initiative-mode' },
  { id: 'players', title: () => tx('SR2E.App.Tours.playersTitle'), body: () => `<p>${tx('SR2E.App.Tours.playersBody', { save: L('SR2E.UI.saveWhoPlaysWhom') })}</p>`, gmTab: 'setup', target: '.sr2e-assign' },
  { id: 'tokens', title: () => tx('SR2E.App.Tours.tokensTitle'), body: () => `<p>${tx('SR2E.App.Tours.tokensBody', { party: L('SR2E.UI.thePartySTokens') })}</p>`, gmTab: 'setup', target: '.sr2e-token-setup' },
  { id: 'catalogue', title: () => tx('SR2E.App.Tours.catalogueTitle'), body: () => `<p>${tx('SR2E.App.Tours.catalogueBody', { importFile: L('SR2E.ImportFile997.button'), newEntry: L('SR2E.UI.newEntryButton'), paste: L('SR2E.UI.pasteSpreadsheetRows') })}</p>`, gmTab: 'setup', target: '.sr2e-catalogue' },
  { id: 'kits', title: () => tx('SR2E.App.Tours.kitsTitle'), body: () => `<p>${tx('SR2E.App.Tours.kitsBody', { plus: B('+') })}</p>`, gmTab: 'setup', target: '.sr2e-kits' },
  { id: 'scene', title: () => tx('SR2E.App.Tours.sceneTitle'), body: () => `<p>${tx('SR2E.App.Tours.sceneBody', { newScene: L('SR2E.SceneBuilder.newScene') })}</p>`, gmTab: 'scene', target: '.sr2e-gm-sb' },
  { id: 'npcs', title: () => tx('SR2E.App.Tours.npcsTitle'), body: () => `<p>${tx('SR2E.App.Tours.npcsBody', { open: L('SR2E.UI.openTheNpcGenerator') })}</p>`, gmTab: 'npcs', target: '[data-gm-focus="npcgen"]' },
  { id: 'combat', title: () => tx('SR2E.App.Tours.combatTitle'), body: () => `<p>${tx('SR2E.App.Tours.combatBody', { next: L('SR2E.UI.next'), rollNpcs: L('SR2E.UI.rollNpcs') })}</p>`, gmTab: 'combat', target: '.sr2e-gm-tabs [data-tab="combat"]' },
  { id: 'party', title: () => tx('SR2E.App.Tours.partyTitle'), body: () => `<p>${tx('SR2E.App.Tours.partyBody')}</p>`, gmTab: 'party', target: '.sr2e-gm-tabs [data-tab="party"]' },
  { id: 'world', title: () => tx('SR2E.App.Tours.worldTitle'), body: () => `<p>${tx('SR2E.App.Tours.worldBody')}</p>`, gmTab: 'world', target: '.sr2e-gm-tabs [data-tab="world"]' },
  { id: 'requests', title: () => tx('SR2E.App.Tours.requestsTitle'), body: () => `<p>${tx('SR2E.App.Tours.requestsBody')}</p>`, gmTab: 'requests', target: '.sr2e-gm-tabs [data-tab="requests"]' },
  { id: 'checklist', title: () => tx('SR2E.App.Tours.checklistTitle'), body: () => `<p>${tx('SR2E.App.Tours.checklistBody')}</p>`, gmTab: 'setup', target: '.sr2e-checklist' },
  { id: 'undo', title: () => tx('SR2E.App.Tours.undo'), body: () => `<p>${tx('SR2E.App.Tours.undoBody', { undo: L('SR2E.UI.undo'), keys: undoKeys(), history: L('SR2E.App.Ui.tabLog') })}</p>`, target: '.sr2e-gm-undobar' },
];

const ADD_STEPS: SR2Step[] = [
  { id: 'types', title: () => tx('SR2E.App.Tours.theAddWindow'), body: () => `<p>${tx('SR2E.App.Tours.typesBody', { kits: L('SR2E.App.Tours.kitsTab') })}</p>`, target: '.sr2e-add-tabs' },
  { id: 'search', title: () => tx('SR2E.App.Tours.findAndTick'), body: () => `<p>${tx('SR2E.App.Tours.searchBody')}</p>`, target: '.sr2e-add-search' },
  { id: 'pay', title: () => tx('SR2E.App.Tours.howToPay'), body: () => `<p>${tx('SR2E.App.Tours.payBody', { pay: L('SR2E.UI.pay2'), upkeep: L('SR2E.App.Sheets.upkeep'), underWay: L('SR2E.App.Tours.underWay') })}</p>`, target: '.sr2e-add-payment' },
  { id: 'find', title: () => tx('SR2E.App.Tours.findTitle'), body: () => `<p>${tx('SR2E.App.Tours.findBody', { findBuy: L('SR2E.App.Shop.findAndBuy'), findTicked: L('SR2E.UI.findTicked') })}</p>`, target: '.sr2e-add-go' },
  { id: 'haggle', title: () => tx('SR2E.App.Tours.haggleTitle'), body: () => `<p>${tx('SR2E.App.Tours.haggleBody', { buy: L('SR2E.App.Tours.buyLabel'), haggle: L('SR2E.Card.Actor.haggle') })}</p>`, target: '.sr2e-add-payment, .sr2e-add-foot' },
  { id: 'approval', title: () => tx('SR2E.App.Tours.approvalTitle'), body: () => `<p>${tx('SR2E.App.Tours.approvalBody', { requests: L('SR2E.App.Ui.tabRequests') })}</p>`, target: '.sr2e-approval-note, .sr2e-add-foot' },
  { id: 'kits', title: () => tx('SR2E.App.Tours.kitsTabTitle'), body: () => `<p>${tx('SR2E.App.Tours.kitsTabBody', { kits: L('SR2E.App.Tours.kitsTab') })}</p>`, target: '.sr2e-add-tab[data-type="kit"], .sr2e-add-tabs' },
];

/** Every tour (made when asked: the campaign tour's steps come from another file and may still be empty). */
function allTours(): SR2TourDef[] {
  return [
    { id: 'character-sheet', title: () => tx('SR2E.App.Tours.sr2eYourCharacterSheet'), description: () => tx('SR2E.App.Tours.theCharacterSheetTheSummary'), gm: false, window: 'sheet', steps: SHEET_STEPS },
    { id: 'add-window', title: () => tx('SR2E.App.Tours.sr2eAddingThings'), description: () => tx('SR2E.App.Tours.theAddWindowFinding'), gm: false, window: 'add', steps: ADD_STEPS },
    { id: 'gm-panel', title: () => tx('SR2E.App.Tours.sr2eTheGmPanel'), description: () => tx('SR2E.App.Tours.theGmPanelTheSession'), gm: true, window: 'gm', steps: GM_STEPS },
    { id: 'campaign-setup', title: () => tx('SR2E.App.Tours.sr2eSetUpYourCampaign'), description: () => tx('SR2E.App.Tours.campaignDescription'), gm: true, window: 'gm', steps: CAMPAIGN_STEPS },
  ];
}

/** The character a tour shows: the user's own, else the first character they own. */
function tourActor(): any | null {
  const u: any = (game as any).user;
  if (u?.character) return u.character;
  return [...((game as any).actors ?? [])].find((a: any) => a.type === 'character' && a.isOwner) ?? null;
}

async function waitFor(fn: () => Element | null, ms = 2000): Promise<Element | null> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const el = fn();
    if (el) return el;
    await new Promise((r) => setTimeout(r, 50));
  }
  return fn();
}

/** Is an element on screen (not display:none, not in a closed section)? */
function shown(el: Element | null): boolean {
  if (!el) return false;
  const e: any = el;
  if (typeof e.checkVisibility === 'function') return Boolean(e.checkVisibility());
  return e.offsetParent !== null;
}

/**
 * GM with no character: make the demo (then the tour goes on with one of its runners) or a new character in the
 * creation wizard. True = go on with the tour.
 */
async function offerCharacter(): Promise<boolean> {
  const D: any = (foundry as any).applications?.api?.DialogV2;
  if (!D?.wait) return false;
  const r = await D.wait({
    window: { title: tx('SR2E.App.Tours.noCharacterTitle') }, classes: ['sr2e-dialog'],
    content: `<p>${tx('SR2E.App.Tours.noCharacterBody')}</p>`,
    buttons: [
      { action: 'demo', label: tx('SR2E.App.Tours.noCharacterDemo'), icon: 'fa-solid fa-flask', default: true },
      { action: 'new', label: tx('SR2E.App.Tours.noCharacterNew'), icon: 'fa-solid fa-wand-magic-sparkles' },
      { action: 'close', label: tx('SR2E.Welcome.close') },
    ],
    rejectClose: false,
  });
  if (r === 'demo') {
    try { const msg = await createDemo(); if (msg) ui.notifications?.info?.(escHtml(msg)); } catch (err) { console.warn('sr2e | demo', err); return false; }
    return Boolean(tourActor());
  }
  if (r === 'new') {
    const A: any = (globalThis as any).Actor;
    const a: any = await A?.create?.({ name: tx('SR2E.App.Tours.newCharacterName'), type: 'character' });
    if (a) { await a.sheet?.render?.({ force: true }); (game as any).sr2e?.api?.creationWizard?.(a); }
  }
  return false;
}

/** Make the tour class (Foundry's Tour, found at run time). */
function tourClass(): any {
  const Base: any = (foundry as any).nue?.Tour ?? (globalThis as any).Tour;
  if (!Base) return null;
  return class SR2Tour extends Base {
    sr2e: SR2TourDef;
    /** The sheet this tour switched to Edit (and the mode to put back). */
    #modeWas: { uuid: string; mode: 'edit' | 'play' } | null = null;
    constructor(def: SR2TourDef) {
      super({ title: def.title(), description: def.description(), canBeResumed: false, display: true, restricted: def.gm,
        steps: def.steps.map((s) => ({ id: s.id, title: s.title(), content: s.body(), selector: 'body', tooltipDirection: s.tooltipDirection ?? 'UP' })) }, { id: def.id, namespace: SYSTEM_ID });
      this.sr2e = def;
    }

    async start(): Promise<void> {
      if (this.sr2e.gm && !(game as any).user?.isGM) { ui.notifications.warn(tx('SR2E.Notify.Tours.thatTourIsForTheGm')); return; }
      if ((this.sr2e.window === 'sheet' || this.sr2e.window === 'add') && !tourActor()) {
        // L3: the GM is offered the demo or a new character; a player is told to ask for one.
        if (!(game as any).user?.isGM) { ui.notifications.warn(tx('SR2E.Notify.Tours.thisTourShowsYourCharacterSheet')); return; }
        if (!(await offerCharacter())) return;
      }
      return super.start();
    }

    async complete(): Promise<any> { this.#restoreMode(); return super.complete?.(); }
    exit(): any { this.#restoreMode(); return super.exit?.(); }

    /** Put the sheet back in Play when the tour switched it to Edit (and the player hasn't switched it since). */
    #restoreMode(): void {
      const was = this.#modeWas;
      this.#modeWas = null;
      if (!was) return;
      try {
        const a: any = (globalThis as any).fromUuidSync?.(was.uuid);
        if (!a || sheetMode(a) !== 'edit') return;
        setSheetMode(a, was.mode);
        if (a.sheet?.rendered) applyMode(a.sheet, a.sheet.element);
      } catch (err) { console.warn('sr2e | tour mode', err); }
    }

    /** Open the window this step is about; its root element (null when it can't be opened). */
    async #open(kind: SR2TourWindow, def: SR2Step, notes: string[]): Promise<HTMLElement | null> {
      if (kind === 'gm') {
        if (!(game as any).user?.isGM) return null;
        if (def.gmTab) SR2GmPanel.tab = def.gmTab;
        const p: any = SR2GmPanel.open();
        await p?.render?.({ force: true });
        // Live check: the campaign journal opens after the panel and covered it; the step's window comes to the front.
        try { p?.bringToFront?.(); } catch { /* older API */ }
        return (await waitFor(() => document.getElementById('sr2e-gm-panel'))) as HTMLElement | null;
      }
      if (kind === 'sidebar') {
        const sb: any = (ui as any).sidebar;
        try { sb?.expand?.(); } catch { /* older API */ }
        if (def.sidebarTab) {
          try { if (typeof sb?.changeTab === 'function') sb.changeTab(def.sidebarTab, 'primary'); else sb?.activateTab?.(def.sidebarTab); } catch { /* no such tab */ }
        }
        return (await waitFor(() => document.getElementById('sidebar'))) as HTMLElement | null;
      }
      const actor = tourActor();
      if (!actor) return null;
      const sheet: any = actor.sheet;
      if (!sheet.rendered) await sheet.render({ force: true });
      if (kind === 'add') {
        const w: any = SR2AddWindow.show(actor, 'gear');
        // Live check: show() renders without waiting; the tour marked a target the render then replaced.
        try { await w?.render?.({ force: true }); } catch { /* not rendered */ }
        try { w?.bringToFront?.(); } catch { /* older API */ }
        return (await waitFor(() => w?.element ?? null)) as HTMLElement | null;
      }
      if (def.tab) { try { sheet.changeTab?.(def.tab, 'primary', { force: true }); } catch { /* older sheets */ } }
      sheet.bringToFront?.();
      const root = (await waitFor(() => sheet.element ?? null)) as HTMLElement | null;
      // H3: the Add buttons show only in Edit mode: switch for the tour, put back afterwards.
      if (def.id === 'add' && actor.isOwner && sheetMode(actor) === 'play') {
        this.#modeWas ??= { uuid: String(actor.uuid), mode: 'play' };
        setSheetMode(actor, 'edit');
        applyMode(sheet, root);
      }
      if (def.id === 'add' && this.#modeWas) notes.push(`<p><em>${tx('SR2E.App.Tours.addEditNote', { edit: L('SR2E.App.Sheettools.edit'), play: L('SR2E.App.Sheettools.play') })}</em></p>`);
      // H3: Compact has no tab bar; each tab is a folding section. The tour opens the step's section and says so.
      if (root?.querySelector('.sr2e-layout-compact')) {
        if (def.tab) openCompactTab(root, def.tab);
        if (def.id === 'tabs' || def.tab) notes.push(`<p><em>${tx('SR2E.App.Tours.compactNote')}</em></p>`);
      }
      return root;
    }

    /** Open the window (and tab) the step is about, then aim the step at its target inside it. */
    async _preStep(): Promise<void> {
      await super._preStep?.();
      const step: any = this.currentStep;
      const def = this.sr2e.steps.find((s) => s.id === step?.id);
      if (!step || !def) return;
      const kind: SR2TourWindow = def.window ?? this.sr2e.window;
      if (!(kind === 'sheet' && def.id === 'add')) this.#restoreMode();
      const notes: string[] = [];
      let root: HTMLElement | null = null;
      try { root = await this.#open(kind, def, notes); } catch (err) { console.warn('sr2e | tour step', err); }
      step.content = def.body() + notes.join('');
      const scope = root?.id ? `#${CSS.escape(root.id)}` : '';
      if (!root || !scope) { step.selector = 'body'; step.tooltipDirection = 'CENTER'; return; }
      // H3: the first target that is on screen; else the step's tab section; else the whole window.
      const tries = [...(def.target ? def.target.split(',').map((s) => s.trim()).filter(Boolean) : []),
        ...(def.tab ? [`section.sr2e-tab[data-tab="${def.tab}"]`] : [])];
      // The first VISIBLE match (hidden copies, such as an inactive sidebar tab's buttons, come first in the DOM):
      // it is marked so Foundry's Tour, which takes the first match of the selector, finds the same element.
      const aim = (): { sel: string; el: Element } => {
        for (const m of document.querySelectorAll('[data-sr2e-tour-target]')) m.removeAttribute('data-sr2e-tour-target');
        const within: Element = root!.isConnected ? root! : (document.querySelector(scope) ?? root!);
        for (const t of tries) {
          let found: Element | null = null;
          try { found = [...within.querySelectorAll(t)].find((e) => shown(e)) ?? null; } catch { found = null; }
          if (found) { found.setAttribute('data-sr2e-tour-target', ''); return { sel: '[data-sr2e-tour-target]', el: found }; }
        }
        return { sel: scope, el: within };
      };
      let { sel, el } = aim();
      try { el.scrollIntoView?.({ block: 'center', inline: 'nearest' }); } catch { /* no layout */ }
      // Live check: a window that re-renders after opening (the Add window) replaces the marked element, and one that
      // restores its own scroll (the GM panel) left the target under the tooltip: after a moment, aim and scroll again.
      await new Promise((r) => setTimeout(r, 150));
      if (!el.isConnected || !document.querySelector('[data-sr2e-tour-target]')) ({ sel, el } = aim());
      try { el.scrollIntoView?.({ block: 'center', inline: 'nearest' }); } catch { /* no layout */ }
      step.selector = sel;
      // L2: beside a big target, above or below a small one.
      if (def.tooltipDirection) step.tooltipDirection = def.tooltipDirection;
      else {
        try {
          const r = el.getBoundingClientRect();
          step.tooltipDirection = tooltipDirectionFor(r, { width: globalThis.innerWidth, height: globalThis.innerHeight });
        } catch { step.tooltipDirection = 'UP'; }
      }
    }
  };
}

const made = new Map<string, any>();

/** Register the tours (Settings → Tours). A tour with no steps yet is left out. */
export function registerTours(): void {
  Hooks.once('ready', () => {
    const Cls = tourClass();
    const tours: any = (game as any).tours;
    if (!Cls || !tours?.register) return;
    for (const def of allTours()) {
      if (!def.steps.length) continue;
      try { const t = new Cls(def); tours.register(SYSTEM_ID, def.id, t); made.set(def.id, t); }
      catch (err) { console.warn(`sr2e | tour ${def.id}`, err); }
    }
  });
}

/** Start a tour by id (character-sheet, add-window, gm-panel, campaign-setup). */
export async function startTour(id: string): Promise<boolean> {
  const t = made.get(id) ?? (game as any).tours?.get?.(`${SYSTEM_ID}.${id}`);
  if (!t) { ui.notifications.warn(tx('SR2E.Notify.Tours.noTour', { id: escHtml(id) })); return false; }
  try { await t.reset?.(); } catch { /* fresh */ }
  await t.start();
  return true;
}

/** M3: a small window listing the tours this user can take (the guide's Tours button). */
export async function chooseTour(): Promise<void> {
  const D: any = (foundry as any).applications?.api?.DialogV2;
  if (!D?.wait) return;
  const gm = Boolean((game as any).user?.isGM);
  const list = allTours().filter((d) => d.steps.length && (gm || !d.gm) && made.has(d.id));
  const r = await D.wait({
    window: { title: tx('SR2E.App.Tours.chooseTitle'), icon: 'fa-solid fa-person-chalkboard' }, classes: ['sr2e-dialog'],
    content: `<p>${tx('SR2E.App.Tours.chooseBody')}</p>`,
    buttons: [...list.map((d, i) => ({ action: d.id, label: d.title(), icon: 'fa-solid fa-person-chalkboard', default: i === 0 })),
      { action: 'close', label: tx('SR2E.Welcome.close') }],
    rejectClose: false,
  });
  if (r && r !== 'close' && list.some((d) => d.id === r)) await startTour(String(r));
}
