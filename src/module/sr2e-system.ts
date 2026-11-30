import { SYSTEM } from "./config/system.ts";
// v0.87.0: first, so the system's console errors are kept for "Report a bug" from the start.
import { registerBugReport, bugReport, openBugReport } from "./applications/bugreport.ts";
import { registerPrint, printActor, printPage } from "./applications/print.ts";
import { createDemo, removeDemo } from "./applications/demo.ts";
import { registerSceneBuilder, openSceneBuilder, buildScene, applyToScene, removeBuiltScene } from "./applications/scenebuilder.ts";
import { registerInterpretations, SR2Interpretations } from "./applications/interpretations.ts";
import { SR2NewEntry } from "./applications/newentry.ts";
import { registerShopButton, openShop } from "./applications/adding.ts";
import { registerReference, openReference } from "./applications/reference.ts";
import { SR2Codex } from "./applications/codex.ts";
import {
  CharacterDataModel, SpiritDataModel, BarrierDataModel, SkillDataModel, WeaponDataModel, ArmorDataModel, GearDataModel, CyberwareDataModel, SpellDataModel, PowerDataModel, FocusDataModel, AdeptPowerDataModel,
  CyberdeckDataModel, ProgramDataModel, HostDataModel, IcDataModel, VehicleDataModel, SiteDataModel, SafehouseDataModel,
} from "./models/index.ts";
import { SR2Actor, SR2Item, SR2Combat, SR2Combatant, registerEssenceHoleHooks, registerCombatRelay } from "./documents/index.ts";
import { registerSocket } from "./applications/socket.ts";
import { registerItemTypeGuard } from "./applications/drops.ts";
import { registerAreaHooks } from "./applications/canvas.ts";
import { registerFloatingDamage, registerQuickRolls, registerHotkeys } from "./applications/hotkeys.ts";
import { registerHiddenNumbers } from "./applications/hidden941.ts";
import { registerNesting942 } from "./applications/nesting942.ts";
import { registerGruntGroups } from "./applications/groups942.ts";
import { registerAccessibility } from "./applications/a11y.ts";
import { registerFoundryTooltips } from "./applications/tooltips.ts";
import { registerPopOutWatch } from "./helpers/docs.ts";
import { registerI18nHelpers, t as tx } from "./helpers/i18n.ts";
import { RULES } from "./rules/index.ts";
import { SR2SafehouseSheet } from "./applications/safehouse.ts";
import { SR2CharacterSheet, SR2NpcSheet, SR2SpiritSheet, SR2BarrierSheet, SR2HostSheet, SR2IcSheet, SR2VehicleSheet, SR2SiteSheet, SR2ItemSheet, registerGuideButton } from "./applications/sheets.ts";
import { registerChatHandlers } from "./applications/chat.ts";
import { configureTokens, registerTokenHooks, useItem, runSheetAction, syncTokenVision, registerStateStatusHooks, registerMovementRuler, latestAttackOn } from "./applications/tokens.ts";
import { registerMigrationSetting, runMigrations, pendingMigrations } from "./migrations.ts";
import { moveClientSettings } from "./helpers/move.ts";
import { registerClockSetting } from "./helpers/clock.ts";
import { registerSettings } from "./settings.ts";
import { registerInitiativeModeTracker } from "./applications/initmode.ts";
import { registerUiHooks, SR2GmPanel } from "./applications/ui.ts";
import { registerPartyView, SR2PartyView } from "./applications/party.ts";
import { registerUndoHooks, registerUndoKeybinding, SR2Undo } from "./applications/undo.ts";
import { SR2NpcGenerator } from "./applications/npcgen.ts";
import { withRichText, postItemToChat } from "./applications/richtext.ts";
import { registerRegionHooks, regionsAt, regionsAtToken, wardsBetween } from "./applications/regions.ts";
import { registerQualityOfLife, playCue, exportTemplatesToCompendium, promptImportTemplates } from "./applications/qol.ts";
import { registerTokenActionHud } from "./applications/tah.ts";
import { registerInlineTests, rollInlineSpec } from "./applications/inline.ts";
import { successTest } from "./rules/index.ts";
import { registerAdvancementHooks, flushAdvancement } from "./applications/advancement.ts";
import { registerApprovalHooks, pendingRequests } from "./applications/approvals.ts";
import { SR2CreationWizard } from "./applications/creation.ts";
import { SR2SpendKarma } from "./applications/spendkarma.ts";
import { registerModuleSupport } from "./applications/modules.ts";
import { kits, giveKit, setUpTokens, tokenOptions } from "./applications/setup.ts";
import { registerHelp, openHelp } from "./applications/help.ts";
import { isLeadGm, isPromptWindow, otherWindows } from "./applications/leader.ts";
import { registerTours, startTour } from "./applications/tours.ts";
import { registerCampaign } from "./applications/campaign.ts";
import { registerWelcome, showWelcome } from "./applications/welcome.ts";
import { registerTools, openTools, runTool } from "./applications/tools.ts";
import { registerTeamKarma, SR2TeamKarma } from './applications/teamkarma.ts';
import { registerSpirits96 } from './applications/spirits96.ts';
import { registerMxOps97 } from './applications/mxops97.ts';
import { registerVsec98 } from './applications/vsec98.ts';
import { registerClinic99 } from './applications/clinic99.ts';
import { registerTrade942, TRADE_API } from './applications/trade942.ts';
import { registerCatalogue942, removeOldCatalogueCopy, openCataloguePack } from './applications/catalogue942.ts';
import { registerRollRequests, openRollRequestDialog, postRollRequest } from './applications/rollrequest.ts';
import { rollAttributeWindow, rollSkillWindow } from './applications/sheets.ts';
import { registerLookSettings, registerLook, applyLook, findAllPortraits, applyPortrait } from "./applications/look.ts";
import { registerDefaultArtSettings, registerDefaultArt, applyDefaultArt, defaultArtForAll, defaultArtOf } from "./applications/tokenart.ts";
import { registerInterfaceSettings, registerInterface } from "./applications/interface.ts";
import { importCharacter, pasteCatalogueRows, sortCatalogueWithNotice } from "./applications/catalogue.ts";
import { registerFixes942 } from "./applications/fixes942.ts";
import { registerMelee95 } from "./applications/melee95.ts";
import { registerSorcery96 } from "./applications/sorcery96.ts";
import { registerWare99 } from "./applications/ware99.ts";

export class SR2System {
  constructor() {
    Hooks.once("init", () => this.onInit());
    // v0.93.1: in a world moved from the old id, this browser's own settings come across too (once every client setting is
    // registered, before ready reads them).
    Hooks.once("setup", () => {
      const keys = [...((game.settings as any).settings?.values?.() ?? [])].filter((s: any) => s?.namespace === SYSTEM.id && s?.scope === "client").map((s: any) => String(s.key));
      const n = moveClientSettings(SYSTEM.id, keys);
      if (n) console.log(`${SYSTEM.LOG.HEAD}Moved ${n} of this browser's settings from the old system id`);
    });
    Hooks.once("ready", () => {
      // 0.99.7 (tours, H1): a new world gets the welcome instead of the updates' report.
      void runMigrations().then((isNew) => { if (isNew) void showWelcome(); }).catch((err) => console.warn('sr2e | migrations', err));
      // Macros and other modules: game.sr2e.useItem(uuid) opens an item's dialog (v0.36.0).
      (game as any).sr2e = {
        useItem, runSheetAction, syncTokenVision, gmPanel: (tab?: string) => SR2GmPanel.open(tab), undo: () => SR2Undo.undoLast(), undoLog: SR2Undo, npcGenerator: (kind?: any) => SR2NpcGenerator.open(kind), postItem: postItemToChat,
        // v0.93.5: the party view (every user; only what they may see), and gmPanel(tab) opens a tab or view by name.
        partyView: () => SR2PartyView.open(),
        // v0.60.0: an API for macros and other modules (see docs/API.md).
        api: {
          version: String((game as any).system?.version ?? ''),
          rules: RULES,
          successTest,
          rollTest: (spec: string, actor: any = null, o: { quick?: boolean; label?: string } = {}) => rollInlineSpec(spec, { actor, quick: o.quick ?? true, label: o.label ?? null }),
          regionsAt, regionsAtToken, wardsBetween,
          playCue,
          // v0.99.4 (live test): with no actor, the one controlled token the user owns, else the user's character.
          defendNewest: (actor?: any) => {
            const ctl: any[] = ((globalThis as any).canvas?.tokens?.controlled ?? []).filter((t: any) => t?.actor?.isOwner);
            const who = actor ?? (ctl.length === 1 ? ctl[0].actor : null) ?? (game as any).user?.character ?? null;
            if (!who?.uuid) { ui.notifications?.warn?.(tx('SR2E.Notify.Api.defendWho')); return false; }
            const a = latestAttackOn(who); if (!a) return false; a.defend(); return true;
          },
          exportTemplates: exportTemplatesToCompendium, importTemplates: promptImportTemplates,
          actorClass: SR2Actor, combatClass: SR2Combat,
          // v0.64.0
          creationWizard: (actor: any) => SR2CreationWizard.open(actor), spendKarma: (actor: any) => SR2SpendKarma.show(actor), pendingRequests, flushAdvancement,
          // v0.66.0
          kits, giveKit: (kitId: string, actors: any[], o: { ready?: boolean } = {}) => { const k = kits().find((x) => x.id === kitId || x.name === kitId); return k ? giveKit(k, actors, { ready: o.ready ?? true }) : Promise.resolve(0); },
          setUpTokens: (actors: any[], o: { placed?: boolean; relink?: boolean } = {}) => setUpTokens(actors, tokenOptions(), { placed: o.placed ?? true, relink: o.relink ?? false }),
          importCharacter, pasteCatalogueRows, openHelp, startTour,
          // v0.67.0
          applyLook, findPortraits: findAllPortraits, applyPortrait,
          // v0.83.0: the default token art.
          defaultArtOf, applyDefaultArt: (actor: any) => applyDefaultArt(actor, 'standin'), defaultArtForAll,
          // v0.85.0: which of this user's windows runs the automation and shows the prompts (applications/leader.ts).
          windowRole: () => ({ lead: isLeadGm(), prompts: isPromptWindow(), otherWindows: otherWindows() }),
          // v0.87.0: print a sheet (dialog), the printable page's HTML, the bug report text and window.
          printActor, printPage, bugReport, openBugReport,
          // v0.88.0: the starter demo (GM).
          createDemo, removeDemo,
          // v0.91.7: the Scene builder ({ sceneId } changes an existing scene), building from a spec, removing a built scene.
          sceneBuilder: (o: { sceneId?: string } = {}) => openSceneBuilder(o), buildScene, applyToScene, removeBuiltScene,
          // v0.92.0: the rules interpretations window (at an entry by id).
          interpretations: (id = '') => SR2Interpretations.open(String(id ?? '')),
          // v0.91.1: the new-entry form ({ kind, actorUuid }).
          newEntry: (o: { kind?: string; actorUuid?: string } = {}) => SR2NewEntry.open(o),
          // v0.91.1: the shop for an actor (else your character, or the GM's selected token).
          openShop: (actor?: any) => openShop(actor),
          // v0.91.3: the Catalogue ({ type, key }: a tab and an entry's page).
          openCatalogue: (o: { type?: string; key?: string } = {}) => SR2Codex.open(o),
          // v0.92.1: the reference pane beside an actor's sheet.
          reference: (actor: any) => openReference(actor),
          // v0.89.8: every tool in one place.
          openTools, runTool,
          // v0.90.2: sort the "Catalogue (SR2e)" actor folder into subfolders (also runs after every catalogue load).
          sortCatalogue: () => sortCatalogueWithNotice(),
          // v0.93.3: the GM's roll request card (the dialog, or post one directly).
          requestRoll: (o: { actors?: any[] } = {}) => openRollRequestDialog(o), postRollRequest,
          // v0.93.3: the shared Team Karma tracker's window.
          teamKarma: () => SR2TeamKarma.open(),
          // v0.94.2: give, stash and loot; the catalogue compendium.
          trade: TRADE_API, catalogueCompendium: openCataloguePack, removeOldCatalogue: removeOldCatalogueCopy,
          // v0.93.5: the party view.
          partyView: () => SR2PartyView.open(),
        },
      };
      Hooks.callAll("sr2e.ready", (game as any).sr2e.api);
    });
  }

  onInit(): void {
    console.log(`${SYSTEM.LOG.HEAD}Initializing Shadowrun 2nd Edition system`);

    // v0.89.0: the sr2eT template helper (templates read their text from lang/en.json).
    registerI18nHelpers();
    registerChatHandlers();
    registerSocket();
    registerItemTypeGuard();
    registerAreaHooks();
    // v0.99.7 (review 2 L4): a character in creation's cash follows the build on every client, wizard open or not.
    SR2CreationWizard.registerCashFollow();
    // v0.94.2 (item 29): Add to combat without tokens; clear my targets at the end of my turn.
    registerFixes942();
    // v0.95.0: melee, actions and pools (the wall status, interception, subduing).
    registerMelee95();
    // v0.96.0: sorcery (the foci limit, a ward's days).
    registerSorcery96();
    // v0.99.0: cyberware and bioware (ware that may not be installed together).
    registerWare99();
    registerFloatingDamage();
    registerHiddenNumbers();
    // v0.94.2: nested items (accessories, programs on decks, containers).
    registerNesting942();
    registerGruntGroups();
    registerQuickRolls();
    registerHotkeys();
    registerAccessibility();
    // v0.93.4: Foundry's tooltips in our windows; listeners follow windows into popped-out browser windows.
    registerFoundryTooltips();
    registerPopOutWatch();
    registerCombatRelay();
    // v0.99.4: the initiative mode (SR2 Combat Phases / SR3 Initiative Passes) in the combat tracker's header.
    registerInitiativeModeTracker();
    registerTokenHooks();
    registerStateStatusHooks();
    registerEssenceHoleHooks();
    registerUiHooks();
    // v0.93.5 (UI-16.2): the party view (its refresh hooks, the Actors sidebar button, Alt+P).
    registerPartyView();
    registerUndoHooks();
    registerUndoKeybinding();
    registerMigrationSetting();
    // v0.92.2: the system's clock (RULES.CLOCK_V922).
    registerClockSetting();
    registerSettings();
    registerBugReport();
    // v0.60.0
    registerRegionHooks();
    registerQualityOfLife();
    registerTokenActionHud();
    registerInlineTests();
    // v0.93.3: the GM's roll request card (report item 6): each player rolls in their own window, a live tally.
    registerRollRequests({ openRollWindow: (actor, ask) => ask.kind === "attribute"
      ? rollAttributeWindow(actor, ask.key as any, { tn: ask.tn, hideTn: ask.hideTn, opts: ask.opts })
      : rollSkillWindow(actor, ask.skill, { tn: ask.tn, hideTn: ask.hideTn, opts: ask.opts }) });
    // v0.64.0
    registerAdvancementHooks();
    registerApprovalHooks();
    // v0.66.0
    registerModuleSupport();
    registerHelp();
    registerTools();
    // v0.93.3: the shared Team Karma tracker (report item 38).
    registerTeamKarma();
    // v0.96.0 (RULES.SPIRITS_V96): an elemental's day of waiting starts when its token is placed.
    registerSpirits96();
    // v0.97.0: the system operations' upkeep (passcodes at an active alert, decoys and located icons on leaving a host).
    registerMxOps97(isLeadGm);
    // v0.98.0 fix S1/S2 (RULES.VSEC_V98): the lead GM pins an access step's first roll and marks rigger combat damage resisted.
    registerVsec98(isLeadGm);
    // v0.99.0 (RULES.CLINIC_V99): the clinics and ware damage records (world settings) and the lead GM's copy of damage levels.
    registerClinic99(isLeadGm);
    // v0.94.2: give, stash and loot (item 28); the GM's catalogue in a world compendium (item 32).
    registerTrade942();
    registerCatalogue942();
    // v0.91.7: the Scene builder (its setting, the Scenes sidebar button and the scene menu).
    registerSceneBuilder();
    // v0.92.0: a † anywhere opens the rules interpretations.
    registerInterpretations();
    // v0.82.0: the Guide button in every SR2e sheet's title bar.
    registerGuideButton();
    // v0.87.0: the Print button on character, NPC and spirit sheets; Report a bug (Configure Settings and the guide).
    registerPrint();
    registerShopButton();
    // v0.92.1: the reference pane's book button on character and NPC sheets.
    registerReference();
    registerTours();
    // 0.99.7 (tours): the "Set up your campaign" journal's buttons (the @SR2Campaign enricher).
    registerCampaign();
    registerWelcome();
    // v0.67.0: the look (themes, presets, fonts, chat cards) and portraits found by name.
    registerLookSettings();
    registerLook();
    // v0.83.0: the default token art (the system's own, AI-drawn pictures).
    registerDefaultArtSettings();
    registerDefaultArt();
    // v0.68.0: layouts, the status strip, roll dialogs, steppers, grouped notifications, window memory, settings sections.
    registerInterfaceSettings();
    registerInterface();
    // v0.92.2: in-Foundry test batches, only when the Quench module is active (src/quench). v0.99.7 (audit): loaded
    // with a dynamic import, so the batches are a chunk of their own and stay out of index.mjs for every other table.
    if (game.modules?.get?.('quench')?.active) {
      void import("../quench/sr2e-quench.ts").then((m) => m.registerQuenchBatches({ SYSTEM, pendingMigrations })).catch((e) => console.error(e));
    }

    CONFIG.Actor.documentClass = SR2Actor;
    CONFIG.Item.documentClass = SR2Item;
    CONFIG.Combat.documentClass = SR2Combat;
    CONFIG.Combatant.documentClass = SR2Combatant;
    // v0.59.0: a Combat Turn moves the world clock by SR2's 3 seconds (RULES.COMBAT_TURN_SECONDS).
    (CONFIG as any).time.roundTime = RULES.COMBAT_TURN_SECONDS;
    configureTokens();
    registerMovementRuler();

    CONFIG.Actor.dataModels = { character: CharacterDataModel, npc: CharacterDataModel, spirit: SpiritDataModel, barrier: BarrierDataModel, host: HostDataModel, ic: IcDataModel, vehicle: VehicleDataModel, site: SiteDataModel, safehouse: SafehouseDataModel };
    CONFIG.Item.dataModels = {
      skill: SkillDataModel, weapon: WeaponDataModel, armor: ArmorDataModel, gear: GearDataModel,
      cyberware: CyberwareDataModel,
      spell: SpellDataModel,
      power: PowerDataModel,
      focus: FocusDataModel,
      adeptpower: AdeptPowerDataModel,
      cyberdeck: CyberdeckDataModel,
      program: ProgramDataModel,
    };

    const { DocumentSheetConfig } = foundry.applications.apps;
    DocumentSheetConfig.unregisterSheet(Actor, "core", foundry.appv1.sheets.ActorSheet);
    DocumentSheetConfig.unregisterSheet(Item, "core", foundry.appv1.sheets.ItemSheet);
    DocumentSheetConfig.registerSheet(Actor, SYSTEM.id, SR2CharacterSheet, {
      types: ["character", "npc"], makeDefault: true, label: "SR2E.Sheet.Character",
    });
    DocumentSheetConfig.registerSheet(Actor, SYSTEM.id, SR2NpcSheet, {
      types: ["npc"], makeDefault: true, label: "SR2E.Sheet.Npc",
    });
    DocumentSheetConfig.registerSheet(Actor, SYSTEM.id, SR2SpiritSheet, {
      types: ["spirit"], makeDefault: true, label: "SR2E.Sheet.Spirit",
    });
    DocumentSheetConfig.registerSheet(Actor, SYSTEM.id, SR2BarrierSheet, {
      types: ["barrier"], makeDefault: true, label: "SR2E.Sheet.Barrier",
    });
    DocumentSheetConfig.registerSheet(Actor, SYSTEM.id, SR2HostSheet, {
      types: ["host"], makeDefault: true, label: "SR2E.Sheet.Host",
    });
    DocumentSheetConfig.registerSheet(Actor, SYSTEM.id, SR2IcSheet, {
      types: ["ic"], makeDefault: true, label: "SR2E.Sheet.Ic",
    });
    DocumentSheetConfig.registerSheet(Actor, SYSTEM.id, SR2VehicleSheet, {
      types: ["vehicle"], makeDefault: true, label: "SR2E.Sheet.Vehicle",
    });
    DocumentSheetConfig.registerSheet(Actor, SYSTEM.id, SR2SiteSheet, {
      types: ["site"], makeDefault: true, label: "SR2E.Sheet.Site",
    });
    DocumentSheetConfig.registerSheet(Actor, SYSTEM.id, SR2SafehouseSheet, {
      types: ["safehouse"], makeDefault: true, label: "SR2E.Sheet.Safehouse",
    });
    DocumentSheetConfig.registerSheet(Item, SYSTEM.id, SR2ItemSheet, {
      makeDefault: true, label: "SR2E.Sheet.Item",
    });

    // v0.59.0: rich text (enriched HTML fields) on every base sheet; NPC and spirit sheets inherit it.
    for (const cls of [SR2CharacterSheet, SR2BarrierSheet, SR2HostSheet, SR2IcSheet, SR2VehicleSheet, SR2SiteSheet, SR2SafehouseSheet, SR2ItemSheet]) withRichText(cls);

    foundry.applications.handlebars.loadTemplates([
      `${SYSTEM.PATH.TEMPLATES}/actor-character-sheet.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/item-sheet.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/actor-npc-sheet.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/actor-spirit-sheet.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/actor-barrier-sheet.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/actor-host-sheet.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/actor-ic-sheet.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/matrix-section.hbs`,
      // v0.67.0: the condition monitor partials.
      `${SYSTEM.PATH.TEMPLATES}/monitor.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/monitor-track.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/monitor-mini.hbs`,
      // v0.68.0: the status strip and the Combat column layout's column.
      `${SYSTEM.PATH.TEMPLATES}/status-strip.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/combat-column.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/occult-section.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/power-effects.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/effects-section.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/sheet-summary.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/actor-vehicle-sheet.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/rigging-section.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/actor-site-sheet.hbs`,
      `${SYSTEM.PATH.TEMPLATES}/actor-safehouse-sheet.hbs`,
    ]);
  }
}
