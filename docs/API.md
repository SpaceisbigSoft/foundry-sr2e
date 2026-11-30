# SR2e system API and hooks (v0.93.2)

For macros and other modules. **v0.93.1:** the system id is `shadowrun2e_unified` (it was `sr2e`): flags, settings, the socket (`system.shadowrun2e_unified`) and file paths follow it, but the names below stay as they were (`game.sr2e`, the `sr2e.*` hooks), so macros keep working. Everything here is available once the world is ready (`Hooks.once('sr2e.ready', api => …)`, or `game.sr2e.api` afterwards). The system is unofficial and ships no rulebook data.

## Stability (v0.93.2)

Everything named on this page is SR2e's **public scripting interface**: the calls on `game.sr2e` and `game.sr2e.api`, the hooks, and the flags documented here. From v0.93.2 it is kept stable like this:

- **A fix release** (the last number, 0.93.1 → 0.93.2) never removes or renames anything here, and never changes what a call takes or returns, except to fix a bug.
- **A feature release** (the middle number, 0.93 → 0.94) may change or remove something only after it has been **deprecated** for at least one feature release: it keeps working, says so once per session in the console (`sr2e | … is deprecated, use …`), and is marked *deprecated* here.
- **Every change** to this page's interface (added, deprecated, changed, removed) is listed under **"API changes"** in that version's `CHANGELOG.md` entry, and in "API changes" at the end of this page.
- **Not covered:** anything not on this page (the classes' other methods, `game.sr2e.api.rules`' inner layout, `CONFIG` entries, CSS classes, templates, the chat cards' HTML and their flags, and the internal hook `shadowrun2e_unified.undoChanged`, which refreshes the GM panel). Those can change in any release. `rules` is safe to read; its keys follow `src/module/rules/config.ts`.
- **After 1.0** the same rules hold with the major number (1.x → 2.0) in place of the middle one.

A test (`src/module/__tests__/v0932.test.ts`) checks that every call the system registers is listed here and every call listed here still exists, so nothing is added or dropped without this page and the changelog saying so.

## `game.sr2e`

| Name | What it does |
|---|---|
| `useItem(uuid)` | Opens an item's dialog on its owner's sheet (attack with a weapon, cast a spell, roll a skill, use a power). |
| `runSheetAction(actor, action, dataset)` | Runs one of an actor sheet's buttons as if clicked (e.g. `quickAttack`, `quickCast`, `perceive`, `rollAttribute` with `{attribute: 'body'}`). |
| `gmPanel(tab?)`, `npcGenerator(kind?)` | Open the GM panel (v0.93.5: optionally at a tab: `'scene'`, `'combat'`, `'party'`, `'npcs'`, `'world'`, `'requests'`, or the views `'log'` and `'setup'`; older names such as `'tools'` still work) or the NPC generator. |
| `partyView()` | v0.93.5: open the party view (also `game.sr2e.partyView()`, Alt+P): a player sees their own characters in full and the others only as far as their permission and the GM's *Players see party members' wounds* setting allow. |
| `undo()`, `undoLog` | Undo the system's newest change (GM); the undo log. |
| `postItem(item)` | Post an item to chat. |
| `syncTokenVision(actor)` | Bring an actor's tokens' senses in line with its eyes. |

## `game.sr2e.api`

| Name | What it does |
|---|---|
| `version` | The system's version. |
| `rules` | The rule values (`RULES`, after house rules). Read only: change them with the House rules settings. |
| `successTest({dice, targetNumber, modifiers, roll})` | The engine's SR2 success test (Rule of Six, Rule of One). |
| `rollTest(spec, actor?, {quick, label})` | Roll a test from an inline-test spec, as `@SR2Test[...]` and `/sr2` do: `body tn 5`, `Firearms tn 4 mod -1 pool 2`, `perception`, `6 tn 5`; add `secret` for a GM-only card (v0.94.1). `quick` (default true) skips the dialog. |
| `defendNewest(actor)` | Click Defend on the newest attack aimed at this actor (false when there is none). |
| `regionsAt(scene, {x, y, elevation})`, `regionsAtToken(token)` | The SR2 environment regions at a point or under a token: `{id, name, env, area}`. |
| `wardsBetween(tokenA, tokenB)` | The ward or barrier actors whose region edge lies between two tokens. |
| `playCue(id)` | Play a sound cue (`turn`, `attacked`, `disaster`, `alarm`) if the player has sound cues on. |
| `exportTemplates()`, `importTemplates()` | GM: item templates to a world compendium, or from one. |
| `partyView()` | v0.93.5: open the party view, as `game.sr2e.partyView()` does. |
| `actorClass`, `combatClass` | `SR2Actor` and `SR2Combat` (static helpers such as `SR2Actor.backgroundCount()`). |

## Hooks

Called with `Hooks.callAll` (listen with `Hooks.on`):

| Hook | Arguments | When |
|---|---|---|
| `sr2e.ready` | `api` | The API is ready. |
| `sr2e.testPosted` | `actor, snapshot, message` | An SR2 test card was posted (on the poster's client). `snapshot.kind` is the kind of test (`attack`, `spell`, `plain`, `soak`…). |
| `sr2e.damageTaken` | `actor, {before, after}` | An actor's Physical or Stun boxes changed (on the client that changed them). |
| `sr2e.newPass` | `combat, pass` | A new initiative pass began (on the client that moved the combat on; 0 is the first). |
| `sr2e.newCombatTurn` | `combat, round` | A new Combat Turn began (on the client that moved the combat on). |
| `sr2e.alert` | `site, {from, to}` | A site's security alert changed (on the client that changed it). |

Called with `Hooks.call` (a listener returning `false` stops it):

| Hook | Arguments | When |
|---|---|---|
| `sr2e.preDamage` | `actor, {before, after}` | An actor's Physical or Stun boxes are about to change. Stopping it leaves the monitor as it was (the card still shows the roll). |

## Region environment flags

A Region's SR2 environment is `flags.shadowrun2e_unified.env` (`flags.sr2e.env` before v0.93.1): `backgroundCount` (0–20), `backgroundAspect` (tags, `toxic` counts as toxic), `backgroundToxic`, `environment` (tags), `weather` (an id from `RULES.HEALTH.weather`, `''` for the scene's), `light` (`normal`, `partial`, `minimal`, `darkness`, or `''`), `smoke` (`smoke`, `thermal` or `''`), `wardUuid` (a barrier actor), `siteUuid` and `deviceId` (a site's camera or sensor).

## Token Action HUD

The system registers itself with Token Action HUD Core 2.x (`tokenActionHudSystemReady`): no separate system module is needed. Token Action HUD Core needs the socketlib module.

## v0.64.0 additions (`game.sr2e.api`)

| Call | What it does |
|---|---|
| `creationWizard(actor)` | Open the creation wizard for a character. |
| `spendKarma(actor)` | Open the Spend Karma window (characters only, for their owner). |
| `pendingRequests()` | The approval requests waiting on the characters this client can see, oldest first: `{actorUuid, actorName, id, text, cost, short, ago, kind, at}`. `text` says who filed it and what will run; `short` is true when the character can't pay now. |
| `flushAdvancement()` | Wait until pending advancement-log lines are written. |

## v0.66.0 additions (`game.sr2e.api`)

| Call | What it does |
|---|---|
| `kits()` | The world's starter kits (`{id, name, notes, lines: [{type, name, system, amount}]}`). |
| `giveKit(kitIdOrName, actors, {ready = true})` | GM only: give a kit to actors (lines an actor can't hold are skipped). Returns how many got something. |
| `setUpTokens(actors, {placed = true, relink = false})` | Set up prototype (and placed) tokens with the saved options of the GM panel's Setup view (*Token setup*). |
| `importCharacter(actor, text)` | Fill a character from a pasted write-up. Players: only an unfinished character, and not past the approval queue. |
| `pasteCatalogueRows(text, defaultType)` | GM: CSV / tab-separated rows (header first) → world item templates. |
| `openHelp(topicId)` | Open the player guide (topic ids are in `rules/guide.ts`). |
| `startTour(id)` | `character-sheet`, `add-window` or `gm-panel`. |
| `applyLook()` | v0.67.0: re-reads this player's look settings (theme, colour preset, opacity, text size, reduced motion) and re-themes the open SR2e windows. |
| `findPortraits()` | v0.67.0, GM: looks up a portrait by name in the world's *Portrait folder* for every actor; returns how many changed. |
| `applyPortrait(actor)` | v0.67.0: the same for one actor (only replaces Foundry's stand-in pictures or a picture it set itself). |
| `defaultArtOf(actor)` | v0.83.0: the path of the system's default token art for this actor (null for a type with none). |
| `applyDefaultArt(actor)` | v0.83.0: gives the actor its default art where its picture or token is Foundry's stand-in or older default art (a picture set by hand is kept); returns true when something changed. |
| `defaultArtForAll()` | v0.83.0, GM: the same for every actor; returns how many changed. |
| `windowRole()` | v0.85.0: `{lead, prompts, otherWindows}` for this window: whether it runs the automation (the active GM's lead window), whether it shows the automatic prompts (the window used most recently), and how many other windows of this user it hears. |

## v0.87.0–v0.92.1 additions (`game.sr2e.api`; listed in v0.93.2)

| Call | What it does |
|---|---|
| `printActor(actor)` | v0.87.0: open the print dialog for an actor's sheet. |
| `printPage(actor, options)` | v0.87.0: the printable page's HTML (a string); `options.secrets` includes the notes' secret sections (the caller decides; no ownership check). |
| `bugReport()`, `openBugReport()` | v0.87.0: the bug report text (versions, modules, settings), or the window that shows it. Nothing is sent anywhere. |
| `createDemo()`, `removeDemo({confirm})` | v0.88.0, GM: make the starter demo (runners, a scene, a journal), or remove it. Both resolve to a short report. |
| `openTools()`, `runTool(id)` | v0.89.8: the SR2e tools window, or run one of its tools by id (false when there is no such tool or you may not use it). |
| `sortCatalogue()` | v0.90.2, GM: sort the "Catalogue (SR2e)" actor folder into subfolders; resolves to how many moved. |
| `requestRoll({ actors? })`, `postRollRequest({ kind, key, tn, hidden?, actors })` | v0.93.3, GM: the roll request dialog (preselecting `actors`), or post a request card directly (`kind` `'skill'` or `'attribute'`, `key` the skill's name or the attribute's key); each player rolls in their own window and the card keeps a live tally. |
| `teamKarma()` | v0.93.3: open the shared Team Karma window (when the GM has turned the tracker on). |
| `openShop(actor?)` | v0.91.1: the shop for an actor (else your character, or the GM's selected token). |
| `newEntry({kind, actorUuid})` | v0.91.1: the new-entry form. |
| `openCatalogue({type, key})` | v0.91.3: the Catalogue window, at a tab and an entry. |
| `sceneBuilder({sceneId})` | v0.91.7, GM: the Scene builder (with `sceneId`, to change a scene it built). |
| `buildScene(spec)`, `applyToScene(sceneId, spec)`, `removeBuiltScene(sceneId, {confirm})` | v0.91.7, GM: build a scene from a spec, change one, or remove one it built. |
| `interpretations(id?)` | v0.92.0: the rules interpretations window, at an entry. |
| `reference(actor)` | v0.92.1: the reference pane beside an actor's sheet. |
| `trade` | v0.94.2: give, stash and loot: `trade.give(item, toUuid?)`, `trade.giveNuyen(actor)`, `trade.requestTransfer({ kind, fromUuid, toUuid, itemId?, qty?, nuyen? })` (made at once, as a GM-apply card or through the GM, as the user may), `trade.setLootable(actor, { on, free? })` (GM), `trade.openLoot()`, and `trade.setNesting({ childrenOf, clearFlags, relink })` (what moves along with an item). |
| `catalogueCompendium()`, `removeOldCatalogue()` | v0.94.2, GM: open the world compendium the GM's catalogue lives in (made when missing), or remove the old world setting's copy of the catalogue after a confirmation (only once every template is in the compendium). |

## v0.94.2 additions (`game.sr2e.api.nesting`)

Nested items (`rules/nesting942.ts`): the link is the item flag `flags.shadowrun2e_unified.nest942 = { parent, kind }` (`kind`: `mounted` or `inside`); a link whose parent isn't on the same actor is ignored.
`listChildren(item, kind?)`, `familyOf(item)`, `parentOf(item)`, `attach(child, parent)`, `detach(item)`, `detachAll(item)`, `detachUpdate(item)` (update entries), `carryChildren(sourceActor, oldParentId, targetActor, newParentId)`, `loadClip(actor, weapon, clip)`, `makeAccessoryItems(weapon)`, `accessoryItemsToFields(weapon)`, `convertAccessories(actors?)` and `revertAccessories(actors?)` (GM; default every world actor), `openConversionTool()`.

## API changes

The interface's history from v0.93.2, newest first. Each version's `CHANGELOG.md` entry repeats its line.

- **v0.99.7:** nothing added to the public API. Internally, `rules/catalogcsv.ts` gains `recordsToTemplates` (the table half of `rowsToTemplates`, with a lenient mode) and `normHeader`; new pure modules `rules/obsidian.ts`, `rules/frontmatter.ts` and `rules/zipread.ts`; for *Import a file…* `rules/importtable.ts`, `rules/importfile.ts` (which reader), `rules/importmap.ts` (the column mapping), `rules/sheetread.ts` (.xlsx and .ods), `rules/mdtable.ts` and `rules/jsonrecords.ts`. The world setting `importMappings` keeps the column choices.
- **v0.99.6:** nothing added or removed.
- **v0.99.5:** nothing added or removed.
- **v0.99.4:** nothing added or removed.
- **v0.99.3:** nothing added or removed.
- **v0.99.2:** nothing added or removed.
- **v0.99.1:** nothing added or removed.
- **v0.99.0:** nothing added or removed (new house-rule switches `RULES.WARE_V99`, `RULES.CLINIC_V99`, `RULES.KIT_V99`, and two GM tools).
- **v0.98.0:** nothing added or removed (new house-rule switches `RULES.VDRIVE_V98`, `RULES.VRIG_V98`, `RULES.VSEC_V98`, and three GM tools).
- **v0.97.1:** nothing added or removed (a new automation setting `autoApplyManeuvers97`).
- **v0.97.0:** nothing added or removed (new house-rule switches `RULES.MXIC_V97`, `RULES.MXOPS_V97`, `RULES.MXLIFE_V97`).
- **v0.96.5:** nothing added or removed.
- **v0.96.4:** nothing added or removed.
- **v0.96.3:** nothing added or removed.
- **v0.96.2:** nothing added or removed.
- **v0.96.1:** nothing added or removed.
- **v0.96.0:** nothing added to or removed from `game.sr2e.api`. New rule groups `RULES.HEALTH_V96`, `RULES.SORCERY_V96` and `RULES.SPIRITS_V96`; new data fields on existing types (addiction entries, barriers, the character's astral pool count); no new document types.
- **v0.95.1:** nothing added or removed.
- **v0.95.0:** nothing added to or removed from `game.sr2e.api`. New rule groups `RULES.CORE_V95`, `RULES.FIRE_V95` and `RULES.MELEE_V95`; the GM relay takes the new ops `melee95` and `core95`, and the `teamKarma` op more requests (internal, not part of the stable interface).
- **v0.94.2:** added `nesting` (accessories, programs on decks, containers), `trade`, `catalogueCompendium()` and `removeOldCatalogue()`; `exportTemplates()` now moves the catalogue into its world compendium and opens it (the compendium is the catalogue's home). Nothing was removed.
- **v0.94.1:** `rollTest(spec)` (and every roll link) takes the word `secret`: the card goes to the GMs only. Nothing was changed or removed.
- **v0.94.0:** `importCharacter(actor, text)` also takes the text of a Nullsheen generator file or a futurekill actor export (it is turned into a write-up first). Nothing was removed.
- **v0.93.5:** added `partyView()`; `gmPanel()` takes an optional tab. Nothing was changed or removed.
- **v0.93.4:** none.
- **v0.93.3:** added `requestRoll({ actors? })`, `postRollRequest({ kind, key, tn, hidden?, actors })` and `teamKarma()`. Nothing was changed or removed.
- **v0.93.2:** the stability rules above. Nothing changed; the calls added in v0.87.0–v0.92.1 are listed here for the first time. Since v0.93.1 (the system id change) the flags and settings live under `shadowrun2e_unified`; the names `game.sr2e` and the `sr2e.*` hooks stayed.
