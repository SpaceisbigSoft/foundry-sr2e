/**
 * v0.89.8: every SR2e tool in one list, for the SR2e tools window and the SR2e group in Foundry's left toolbar
 * (applications/tools.ts). Pure: the ids, icons, who sees each tool and its hotkey; what a tool does is in
 * applications/tools.ts (`TOOL_ACTIONS`), its text in lang/en.json (`SR2E.Tools.<id>.label` / `.hint`).
 */

export interface ToolDef {
  id: string;
  /** Font Awesome classes. */
  icon: string;
  /** 'player': everyone sees it; 'gm': the GM only. */
  who: 'player' | 'gm';
  /** Also a button in the left toolbar's SR2e group (the most used ones; the window lists them all). */
  toolbar: boolean;
  /** The hotkey's id (applications/hotkeys.ts HOTKEYS); the window shows its current binding. */
  hotkey?: string;
  /** 0.99.7 (the owner, 30 Nov 2026): the window's group, by what you are doing (TOOL_GROUPS). */
  group: ToolGroup;
  /** False: runnable (toolbar, API) but not a row of its own in the window (the three tours: one "Tours" row). */
  listed?: boolean;
}

/** 0.99.7: the window's groups, in order; the GM's are on the GM side. */
export type ToolGroup = 'fight' | 'character' | 'help' | 'settings' | 'gmRun' | 'gmPrep' | 'gmBook';
export const TOOL_GROUPS: readonly { id: ToolGroup; who: 'player' | 'gm' }[] = [
  { id: 'fight', who: 'player' }, { id: 'character', who: 'player' }, { id: 'help', who: 'player' }, { id: 'settings', who: 'player' },
  { id: 'gmRun', who: 'gm' }, { id: 'gmPrep', who: 'gm' }, { id: 'gmBook', who: 'gm' },
];

export const TOOLS: readonly ToolDef[] = [
  // Everyone
  { id: 'guide', icon: 'fa-solid fa-book-open', who: 'player', toolbar: true, hotkey: 'openGuide', group: 'help' },
  { id: 'sheet', icon: 'fa-solid fa-id-card', who: 'player', toolbar: true, hotkey: 'openSheet', group: 'character' },
  // v0.91.1: the shop (the Add window, set to buy) for your character (the GM: the selected token).
  { id: 'shop', icon: 'fa-solid fa-store', who: 'player', toolbar: true, group: 'character' },
  // v0.93.5: the players' party view (report item 47).
  { id: 'partyView', icon: 'fa-solid fa-users-viewfinder', who: 'player', toolbar: true, group: 'character' },
  // v0.91.3: the Catalogue: browse everything you can get, a page per entry.
  { id: 'catalogue', icon: 'fa-solid fa-book-atlas', who: 'player', toolbar: true, group: 'character' },
  { id: 'defend', icon: 'fa-solid fa-shield-halved', who: 'player', toolbar: true, hotkey: 'defendNewest', group: 'fight' },
  { id: 'resist', icon: 'fa-solid fa-heart-pulse', who: 'player', toolbar: true, hotkey: 'resistNewest', group: 'fight' },
  { id: 'initiative', icon: 'fa-solid fa-dice-d6', who: 'player', toolbar: true, hotkey: 'rollInitiative', group: 'fight' },
  { id: 'endTurn', icon: 'fa-solid fa-forward-step', who: 'player', toolbar: true, hotkey: 'endTurn', group: 'fight' },
  { id: 'newestCard', icon: 'fa-solid fa-message', who: 'player', toolbar: false, hotkey: 'focusCard', group: 'fight' },
  { id: 'rollPrivacy', icon: 'fa-solid fa-eye-slash', who: 'player', toolbar: false, group: 'settings' },
  { id: 'settings', icon: 'fa-solid fa-palette', who: 'player', toolbar: false, group: 'settings' },
  { id: 'tourSheet', icon: 'fa-solid fa-person-chalkboard', who: 'player', toolbar: false, group: 'help', listed: false },
  { id: 'tourAdding', icon: 'fa-solid fa-person-chalkboard', who: 'player', toolbar: false, group: 'help', listed: false },
  // 0.99.7: one row for the tours (it opens the list of the tours this user can take).
  { id: 'tours', icon: 'fa-solid fa-person-chalkboard', who: 'player', toolbar: false, group: 'help' },
  { id: 'bugReport', icon: 'fa-solid fa-bug', who: 'player', toolbar: true, group: 'help' },
  // v0.91.1: make a new entry (a player's goes to the GM).
  { id: 'newEntry', icon: 'fa-solid fa-file-circle-plus', who: 'player', toolbar: false, group: 'character' },
  // v0.92.0: the rules interpretations (every † in one list).
  { id: 'interpretations', icon: 'fa-solid fa-scale-unbalanced', who: 'player', toolbar: false, group: 'help' },
  // v0.93.3: the shared Team Karma tracker (when the GM turns it on).
  { id: 'teamKarma', icon: 'fa-solid fa-people-group', who: 'player', toolbar: false, group: 'character' },
  // v0.94.2: the Loot window (take from the lootable tokens on the scene).
  { id: 'loot', icon: 'fa-solid fa-sack-dollar', who: 'player', toolbar: false, group: 'character' },
  // GM
  // 0.99.7 (tours): the campaign setup (a GM journal and a tour; applications/campaign.ts).
  { id: 'campaignStart', icon: 'fa-solid fa-flag-checkered', who: 'gm', toolbar: false, group: 'gmPrep' },
  { id: 'gmPanel', icon: 'fa-solid fa-sliders', who: 'gm', toolbar: true, hotkey: 'gmPanel', group: 'gmRun' },
  { id: 'sceneBuilder', icon: 'fa-solid fa-map-location-dot', who: 'gm', toolbar: true, group: 'gmPrep' },
  { id: 'npcGenerator', icon: 'fa-solid fa-user-plus', who: 'gm', toolbar: true, group: 'gmPrep' },
  { id: 'award', icon: 'fa-solid fa-award', who: 'gm', toolbar: true, group: 'gmRun' },
  { id: 'calculator', icon: 'fa-solid fa-calculator', who: 'gm', toolbar: false, group: 'gmRun' },
  { id: 'undoLog', icon: 'fa-solid fa-clock-rotate-left', who: 'gm', toolbar: false, group: 'gmRun' },
  { id: 'requests', icon: 'fa-solid fa-user-check', who: 'gm', toolbar: false, group: 'gmRun' },
  { id: 'setup', icon: 'fa-solid fa-screwdriver-wrench', who: 'gm', toolbar: false, group: 'gmPrep' },
  { id: 'houseRules', icon: 'fa-solid fa-scale-balanced', who: 'gm', toolbar: true, group: 'gmPrep' },
  { id: 'skillWeb', icon: 'fa-solid fa-diagram-project', who: 'gm', toolbar: false, group: 'gmPrep' },
  { id: 'macros', icon: 'fa-solid fa-scroll', who: 'gm', toolbar: false, group: 'gmPrep' },
  // v0.94.2: weapons' accessory fields into attached accessory items, or back (applications/nesting942.ts).
  { id: 'accessoryItems', icon: 'fa-solid fa-puzzle-piece', who: 'gm', toolbar: false, group: 'gmPrep' },
  // v0.95.0 (RULES.CORE_V95): an NPC's racism, a group Perception test, a group's averaged ratings.
  { id: 'bookRules95', icon: 'fa-solid fa-book-skull', who: 'gm', toolbar: false, group: 'gmBook' },
  // v0.98.0 (RULES.VRIG_V98.flux, Rigger 2 p. 30): the scene's Flux conditions for remote links.
  { id: 'rigging98', icon: 'fa-solid fa-tower-broadcast', who: 'gm', toolbar: false, group: 'gmBook' },
  // v0.96.0 (RULES.SPIRITS_V96.spiritDuel): spirit against spirit, Force against Force.
  { id: 'spirits96', icon: 'fa-solid fa-ghost', who: 'gm', toolbar: false, group: 'gmBook' },
  // v0.98.0 (RULES.VDRIVE_V98): the Maneuver Scores, Hiding, Relocating and hitting a wall (applications/vdrive98.ts).
  { id: 'chase98', icon: 'fa-solid fa-car-on', who: 'gm', toolbar: false, group: 'gmBook' },
  // v0.98.0 (RULES.VSEC_V98): building security and vehicle upkeep (a site's CCSS values, rigger perception and combat, design).
  { id: 'vsec98', icon: 'fa-solid fa-building-shield', who: 'gm', toolbar: false, group: 'gmBook' },
  // v0.99.0 (RULES.CLINIC_V99): shadow clinics, removing cyberware and ware damage levels.
  { id: 'clinic99', icon: 'fa-solid fa-user-doctor', who: 'gm', toolbar: false, group: 'gmBook' },
  // v0.99.0 (RULES.KIT_V99.policeCheck, Shadowtech p. 103): the police check against what a character carries.
  { id: 'kit99', icon: 'fa-solid fa-handcuffs', who: 'gm', toolbar: false, group: 'gmBook' },
  { id: 'tourGm', icon: 'fa-solid fa-person-chalkboard', who: 'gm', toolbar: false, group: 'help', listed: false },
];

/** The tools a user may run: everyone's, then the GM's for a GM. */
export function toolsFor(gm: boolean): ToolDef[] {
  return TOOLS.filter((t) => gm || t.who === 'player');
}

/** 0.99.7: the window's groups for one side ('player' or, for a GM, 'gm'), each with its listed tools in order. */
export function toolGroups(side: 'player' | 'gm', gm: boolean): { id: ToolGroup; tools: ToolDef[] }[] {
  const s = side === 'gm' && gm ? 'gm' : 'player';
  return TOOL_GROUPS.filter((g) => g.who === s)
    .map((g) => ({ id: g.id, tools: TOOLS.filter((t) => t.group === g.id && t.listed !== false && (gm || t.who === 'player')) }))
    .filter((g) => g.tools.length > 0);
}

/** 0.99.7: does a tool's text match the search? Every word must appear in its name or its line (case and accents ignored). */
export function toolMatches(query: string, text: string): boolean {
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = norm(text);
  return words.every((w) => hay.includes(w));
}

export const toolLabelKey = (id: string): string => `SR2E.Tools.${id}.label`;
export const toolHintKey = (id: string): string => `SR2E.Tools.${id}.hint`;

/** A key binding as text ("Alt+H"): its modifiers, then the key without Foundry's "Key"/"Digit" prefix. */
export function bindingText(b: { key?: string; modifiers?: string[] } | null | undefined): string {
  if (!b?.key) return '';
  const key = String(b.key).replace(/^Key|^Digit/, '');
  return [...(b.modifiers ?? []), key].join('+');
}

/**
 * The SR2e group for Foundry's left toolbar (v14 `getSceneControlButtons`: controls and tools are records). Every tool
 * is a button. It has no canvas layer of its own: the layer that was active stays active (usually the tokens), so the
 * map works as before while the group is open. (A group that activated the token layer would be sent straight back to
 * the Token controls: activating a layer selects its own control.)
 */
export function sceneControlSpec(gm: boolean, o: { id: string; openTools: () => void; runTool: (id: string) => void }): Record<string, any> {
  const tools: Record<string, any> = {
    allTools: { name: 'allTools', order: 0, title: 'SR2E.Tools.allTools', icon: 'fa-solid fa-toolbox', button: true, onChange: () => o.openTools() },
  };
  let order = 1;
  for (const t of toolsFor(gm).filter((x) => x.toolbar)) {
    tools[t.id] = { name: t.id, order: order++, title: toolLabelKey(t.id), icon: t.icon, button: true, onChange: () => o.runTool(t.id) };
  }
  return { name: o.id, order: 20, title: 'SR2E.Tools.title', icon: 'fa-solid fa-toolbox', tools };
}
