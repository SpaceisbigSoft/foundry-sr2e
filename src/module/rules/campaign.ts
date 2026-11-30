/**
 * 0.99.7 (tours): "Set up your campaign" (pure: no Foundry). The steps of the GM's campaign-setup tour, in order, and
 * the pages of its GM journal. `applications/campaign.ts` makes the tour steps and the journal from these.
 *
 * The tour only points and explains. The journal's buttons (`@SR2Campaign[act]`, an enricher in
 * applications/campaign.ts) do the steps, on a GM's client only; the page text never says what a button writes.
 */
import { escHtml } from './html.ts';
import { SYSTEM_ID } from '../config/system.ts';

const esc = escHtml;

/** The flag the journal and its folder carry (`flags.shadowrun2e_unified.campaignSetup`), so they can be found again. */
export const CAMPAIGN_FLAG = 'campaignSetup';
/** The world setting with the journal's "Done" ticks (step id → true). */
export const CAMPAIGN_SETTING = 'campaignSetup';
/** The enricher's pattern: `@SR2Campaign[act]` or `@SR2Campaign[tick:step]`, with an optional `{label}`. */
export const CAMPAIGN_PATTERN = /@SR2Campaign\[([A-Za-z]+)(?::([A-Za-z]+))?\](?:\{([^}]*)\})?/g;
/** The enricher's name, read from its pattern (one place to change it). */
export const CAMPAIGN_ENRICHER = CAMPAIGN_PATTERN.source.slice(1, CAMPAIGN_PATTERN.source.indexOf('\\['));

/** What a journal button does (applications/campaign.ts CAMPAIGN_ACTIONS). Each has a label `SR2E.Campaign.act.<id>`. */
export const CAMPAIGN_ACTS = [
  'tour', 'demo', 'rules', 'houseRules', 'initiative', 'catalogue', 'createActor', 'permissions', 'sheetTour',
  'players', 'tokens', 'sceneBuilder', 'npcGenerator', 'combat', 'demoFight', 'checklist', 'remove',
] as const;
export type CampaignAct = typeof CAMPAIGN_ACTS[number];
/** The acts that write to the world (the demo, removing this journal); ticking a step writes the setting too. */
export const CAMPAIGN_WRITING_ACTS: readonly CampaignAct[] = ['demo', 'remove'];

export type CampaignWindow = 'gm' | 'sheet' | 'add' | 'sidebar';

export interface CampaignStepDef {
  id: string;
  /** The tour step's and the journal page's target (see tourtypes.ts SR2Step). */
  target: string;
  window?: CampaignWindow;
  gmTab?: string;
  sidebarTab?: string;
  /** The journal page's buttons. */
  acts: CampaignAct[];
  /** Placeholder → the key of the UI label it names (shown in bold). */
  labels: Record<string, string>;
}

const SETUP = 'SR2E.App.Ui.tabSetup';

/** The steps, in the order a GM sets up a campaign. */
export const CAMPAIGN_STEP_DEFS: readonly CampaignStepDef[] = [
  { id: 'demo', gmTab: 'setup', target: '.sr2e-demo', acts: ['demo', 'tour'],
    labels: { create: 'SR2E.UI.createTheDemo', remove: 'SR2E.UI.removeTheDemo', setup: SETUP } },
  { id: 'rules', gmTab: 'setup', target: '.sr2e-rules-source', acts: ['rules'],
    labels: { book: 'SR2E.Settings.rulesSource.Choices.book', revamp: 'SR2E.Settings.rulesSource.Choices.urr', rules: 'SR2E.UI.rulesSource', setup: SETUP } },
  { id: 'houseRules', gmTab: 'setup', target: '.sr2e-house-rules-open', acts: ['houseRules'],
    labels: { edit: 'SR2E.Settings.houseRulesMenu.Label' } },
  { id: 'initiative', gmTab: 'setup', target: '.sr2e-initiative-mode', acts: ['initiative'],
    labels: { sr2: 'SR2E.App.InitMode.sr2', sr3: 'SR2E.App.InitMode.sr3', sr1: 'SR2E.App.InitMode.sr1', initiative: 'SR2E.App.InitMode.label', setup: SETUP } },
  { id: 'catalogue', gmTab: 'setup', target: '.sr2e-catalogue [data-action="catImportFile"]', acts: ['catalogue'],
    labels: { import: 'SR2E.ImportFile997.button', catalogue: 'SR2E.UI.itemCatalogue', setup: SETUP } },
  { id: 'characters', window: 'sidebar', sidebarTab: 'actors', target: 'button[data-action="createEntry"]', acts: ['createActor', 'permissions', 'sheetTour'],
    labels: { wizard: 'SR2E.UI.createCharacter', creation: 'SR2E.App.Sheets.creation' } },
  { id: 'players', gmTab: 'setup', target: '.sr2e-assign', acts: ['players'],
    labels: { players: 'SR2E.UI.playersAndCharacters', save: 'SR2E.UI.saveWhoPlaysWhom', setup: SETUP } },
  { id: 'tokens', gmTab: 'setup', target: '.sr2e-token-setup [data-action="tokenParty"]', acts: ['tokens'],
    labels: { tokens: 'SR2E.UI.tokenSetup', party: 'SR2E.UI.thePartySTokens', setup: SETUP } },
  { id: 'scene', window: 'sidebar', sidebarTab: 'scenes', target: '[data-sr2e-action="sceneBuilder"]', acts: ['sceneBuilder'],
    labels: { builder: 'SR2E.SceneBuilder.title' } },
  { id: 'npcs', window: 'sidebar', sidebarTab: 'actors', target: '[data-sr2e-action="npcGenerator"]', acts: ['npcGenerator', 'sceneBuilder'],
    labels: { generator: 'SR2E.App.Ui.npcGenerator', builder: 'SR2E.SceneBuilder.title', whosThere: 'SR2E.SceneBuilder.step.people' } },
  { id: 'combat', gmTab: 'combat', target: '.sr2e-gm-tabs [data-tab="combat"]', acts: ['combat', 'demoFight'],
    labels: { defend: 'SR2E.Text.Demo.defend', resist: 'SR2E.Text.Demo.resist', fight: 'SR2E.Text.Demo.aFight', combat: 'SR2E.App.Ui.tabCombat' } },
  { id: 'sessions', gmTab: 'setup', target: '.sr2e-checklist', acts: ['checklist', 'remove'],
    labels: { setup: SETUP } },
];

export const CAMPAIGN_STEP_IDS: readonly string[] = CAMPAIGN_STEP_DEFS.map((s) => s.id);

/** A step's title and body keys. */
export const stepTitleKey = (id: string): string => `SR2E.Campaign.step.${id}.title`;
export const stepBodyKey = (id: string): string => `SR2E.Campaign.step.${id}.body`;
export const actLabelKey = (act: string): string => `SR2E.Campaign.act.${act}`;

/** The "For your players" page: its paragraphs' keys and the labels they name. */
export const PLAYER_PAGE_KEYS = ['sheet', 'wizard', 'defend', 'help', 'tour'].map((k) => `SR2E.Campaign.players.${k}`);
const PLAYER_LABELS: Record<string, string> = {
  wizard: 'SR2E.UI.createCharacter', creation: 'SR2E.App.Sheets.creation', defend: 'SR2E.Text.Demo.defend',
  resist: 'SR2E.Text.Demo.resist', tour: 'SR2E.App.Tours.sr2eYourCharacterSheet',
};

/** Every key this file names (for the tests: each must be in lang/en.json). */
export function campaignKeys(): string[] {
  const keys = new Set<string>(['SR2E.Campaign.tourTitle', 'SR2E.Campaign.tourDescription', 'SR2E.Campaign.journalName',
    'SR2E.Campaign.folderName', 'SR2E.Campaign.intro', 'SR2E.Campaign.pageIntro', 'SR2E.Campaign.players.title',
    'SR2E.Campaign.tickDone', 'SR2E.Campaign.tickOpen', ...PLAYER_PAGE_KEYS, ...Object.values(PLAYER_LABELS)]);
  for (const s of CAMPAIGN_STEP_DEFS) {
    keys.add(stepTitleKey(s.id));
    keys.add(stepBodyKey(s.id));
    for (const k of Object.values(s.labels)) keys.add(k);
  }
  for (const a of CAMPAIGN_ACTS) keys.add(actLabelKey(a));
  return [...keys];
}

/** A translation as it is (placeholders unfilled). */
export type RawTranslate = (key: string) => string;

/** The one piece of the system's own markup a text can name: the help key. */
const KEYS_HTML = '<kbd>Alt</kbd>+<kbd>H</kbd>';

/** One piece of a text: a `{name}` becomes its label in bold (or the help key), anything else is escaped text. */
function fillPart(tr: RawTranslate, part: string, labels: Record<string, string>): string {
  const m = /^\{(\w+)\}$/.exec(part);
  if (!m) return esc(part);
  const name = m[1] ?? '';
  if (name === 'keys') return KEYS_HTML;
  const k = Object.hasOwn(labels, name) ? labels[name] : undefined;
  return k === undefined ? '' : `<strong>${esc(tr(k))}</strong>`;
}

/** One text as HTML: the translation's text escaped, each `{name}` filled with its label in bold (escaped too). */
export function fillHtml(tr: RawTranslate, key: string, labels: Record<string, string> = {}): string {
  return tr(key).split(/(\{\w+\})/).map((part) => fillPart(tr, part, labels)).join('');
}

const para = (s: string): string => `<p>${s}</p>`;
/** A button's enricher token: `@SR2Campaign[act]{label}`. */
const token = (act: string, label: string): string => `@${esc(CAMPAIGN_ENRICHER)}[${esc(act)}]{${tokenLabel(label)}}`;
/** An enricher token's label: no character that ends the token. */
const tokenLabel = (s: string): string => esc(s).replace(/[[\]{}@]/g, '');

/** The intro sentence (the first tour step and the journal's first page): stop any time, the journal keeps your place. */
export function introHtml(tr: RawTranslate): string {
  return fillHtml(tr, 'SR2E.Campaign.intro', { journal: 'SR2E.Campaign.journalName' });
}

/** A tour step's HTML: what it is, what to do (the first step also says the tour can be stopped). */
export function stepBodyHtml(tr: RawTranslate, id: string): string {
  const def = CAMPAIGN_STEP_DEFS.find((s) => s.id === id);
  if (!def) return '';
  const first = CAMPAIGN_STEP_DEFS[0]?.id === id;
  return [first ? para(introHtml(tr)) : '', para(fillHtml(tr, stepBodyKey(id), def.labels))].join('');
}

/** A journal page's data (JournalEntryPage create data): a text page flagged with its step id ('players' for the last). */
export interface CampaignPageData {
  name: string;
  type: 'text';
  sort: number;
  flags: Record<string, Record<string, string>>;
  text: { content: string; format: 1 };
}

/** The step id a page was made for. */
export const pageStepId = (p: { flags?: any }): string => String(p?.flags?.[SYSTEM_ID]?.[CAMPAIGN_FLAG] ?? '');

/** The journal's pages: one per step in order, then "For your players". `ticks` are the steps already done. */
export function campaignPages(tr: RawTranslate, ticks: Record<string, unknown> = {}): CampaignPageData[] {
  const flags = (id: string) => ({ [SYSTEM_ID]: { [CAMPAIGN_FLAG]: id } });
  const pages: CampaignPageData[] = CAMPAIGN_STEP_DEFS.map((def, i) => {
    const acts = def.acts.map((a) => token(a, tr(actLabelKey(a))));
    const done = ticks[def.id] === true;
    const tick = token(`tick:${def.id}`, tr(done ? 'SR2E.Campaign.tickDone' : 'SR2E.Campaign.tickOpen'));
    const parts = [
      i === 0 ? para(introHtml(tr)) : '',
      i === 0 ? para(fillHtml(tr, 'SR2E.Campaign.pageIntro', { players: 'SR2E.Campaign.players.title' })) : '',
      para(fillHtml(tr, stepBodyKey(def.id), def.labels)),
      `<p class="sr2e-campaign-acts">${acts.join(' ')}</p>`,
      `<p class="sr2e-campaign-tick">${tick}</p>`,
    ];
    return { name: `${i + 1}. ${tr(stepTitleKey(def.id))}`, type: 'text', sort: (i + 1) * 100, flags: flags(def.id), text: { content: parts.join(''), format: 1 } };
  });
  const players = PLAYER_PAGE_KEYS.map((k) => para(fillHtml(tr, k, PLAYER_LABELS)));
  pages.push({ name: tr('SR2E.Campaign.players.title'), type: 'text', sort: (pages.length + 1) * 100, flags: flags('players'), text: { content: players.join(''), format: 1 } });
  return pages;
}

/** The ticks with only known steps set to true (what the setting keeps). */
export function cleanTicks(raw: unknown): Record<string, true> {
  const out: Record<string, true> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of CAMPAIGN_STEP_IDS) if (Object.hasOwn(raw, id) && (raw as Record<string, unknown>)[id] === true) out[id] = true;
  return out;
}

/** The ticks after turning one step on or off (unknown steps change nothing). */
export function toggleTick(raw: unknown, id: string): Record<string, true> {
  const out = cleanTicks(raw);
  if (!CAMPAIGN_STEP_IDS.includes(id)) return out;
  if (out[id]) delete out[id];
  else out[id] = true;
  return out;
}
