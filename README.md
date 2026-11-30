# Shadowrun 2nd Edition (Unofficial) for Foundry VTT

![SR2e for Foundry VTT: a runner team (an ork street samurai, an elf mage and a decker) in a rain-wet neon alley](public/media/cover.jpg)

An unofficial game system for **Foundry Virtual Tabletop v14** that plays **Shadowrun, Second Edition**: target-number success tests with the Rule of Six and Rule of One, dice pools, initiative passes, damage staging and the condition monitor, with magic, the Matrix, rigging and building security on top.

**You need your own copy of the Shadowrun Second Edition rulebook.** The system automates the rules; it contains no rulebook text, art or compendia of book content (the only compendium is a set of helper macros; see "Licence and credits").

**Made with AI:** this system was written by an AI (Anthropic's Claude) under human direction. See "Built with AI" below.

## Install

You need **Foundry VTT version 14** (older versions won't load it) and your own copy of the Shadowrun Second Edition rulebook.

1. Start Foundry and, on the setup screen, open the **Game Systems** tab.
2. Click **Install System**. At the bottom of the window, paste this into the **Manifest URL** box and click **Install**:
   ```
   https://github.com/SpaceisbigSoft/foundry-sr2e/releases/latest/download/shadowrun2e_unified.json
   ```
3. Open the **Game Worlds** tab, click **Create World**, and choose **Shadowrun 2nd Edition (Unofficial)** as the game system.
4. Launch the world and log in as the Gamemaster.

**First steps in the world:**
- On a new world, the GM gets a welcome window that starts **Set up your campaign**: a GM-only tour and a GM journal, *SR2e: set up your campaign*, take you through the demo, the rules source, house rules, initiative, the item catalogue, characters, players, tokens, a scene, NPCs and a first combat, one page per step. You can also start it later from the **Set up your campaign** button at the top of the GM panel's **Setup** view, or from the SR2e tools window.
- Press **Alt+T** (or the **SR2e tools** button in the Actors sidebar) to see every tool the system has.
- To try it out before making your own characters, open the **GM panel** (Alt+G), click **Setup** in its top row and click **Create the demo**. It makes four ready-made runners, a scene and a journal, *SR2e demo: try this*, that walks you through a fight, a spell, the Matrix and more. **Remove the demo** takes it all out again.
- Three short tours show the screens: *your character sheet*, *adding things* (the Add window) and, for the GM, *the GM panel*. Start them from the top of the GM panel's **Setup** view, the **Tours** button in the guide window, the SR2e tools window, or Foundry's **Settings → Tour Management**.
- An empty world? The system ships no book data: [docs/BRING-YOUR-OWN-DATA.md](docs/BRING-YOUR-OWN-DATA.md) shows how to fill it from your own spreadsheets, notes or files (GM panel, **Setup**, **Import a file…**).
- Give each player their character in **Setup → Players and characters** (they become its owner). A player who can't see or make their character: see "Permissions and players" in `docs/TROUBLESHOOTING.md`.
- The **Guide** button on every sheet, or **Alt+H**, opens the in-game guide.

**Updating:** when there is a new version, Foundry shows an **Update** button next to the system in the **Game Systems** tab. After updating, fully quit and restart Foundry if something looks missing (some changes are only read when Foundry starts).

**Back up your worlds before updating.** An update can change a world's data when the GM next opens it, and that can't be undone. Make a backup first (Foundry's setup screen: **Worlds**, then **Backups**). SR2e asks the GM before it changes anything, lists what it is about to change, and reports afterwards what ran. It never updates a world made with another Shadowrun 2e system; it says so instead.

**The system id changed in v0.93.1** from `sr2e` to `shadowrun2e_unified`, because another Shadowrun 2e system for Foundry also uses `sr2e`. If you installed SR2e before v0.93.1, install it again from the manifest address above (it goes in beside the old one), then move each world as `docs/MOVING.md` describes: a backup, one line in the world's `world.json`, and SR2e does the rest when the GM opens it.

**Installing by hand instead:** download `shadowrun2e_unified.zip` from the [Releases page](https://github.com/SpaceisbigSoft/foundry-sr2e/releases), make a folder named `shadowrun2e_unified` inside your Foundry `Data/systems` folder, and unzip the file into it, so that `Data/systems/shadowrun2e_unified/system.json` exists. (Foundry's setup screen shows where your Data folder is under **Configuration → User Data Path**.) Then restart Foundry.

**Something not working?** `docs/TROUBLESHOOTING.md` lists the common problems and their fixes (the in-game guide has a short version). **Found a problem?** Please report it on the [issue tracker](https://github.com/SpaceisbigSoft/foundry-sr2e/issues). The **Report a bug** button in the in-game guide collects the details (versions, modules, settings) for you to paste in; nothing is sent automatically.

## Foundry versions

| Foundry | SR2e | What to expect |
|---|---|---|
| **v14** | every release | Supported. Each release is tested live on v14 before it is published. |
| v13 and older | none | Won't load. SR2e is built on v14's interface; use v14. |
| **v15** | not yet | SR2e's `system.json` names **14** as its highest version, so Foundry v15 marks SR2e as not compatible and won't launch its worlds, rather than letting them half-work. When v15's test builds appear, SR2e is checked against them, and a release raises the limit. |

**The promise:** the highest Foundry version is raised only after SR2e has been run on it, and a release that raises the lowest version says so at the top of its changelog entry. **Before you update Foundry itself** to a new major version, check here that SR2e supports it.

**Staying on an older release:** every release stays on the [Releases page](https://github.com/SpaceisbigSoft/foundry-sr2e/releases). To install one, paste that release's own manifest address into **Install System** (`https://github.com/SpaceisbigSoft/foundry-sr2e/releases/download/vX.Y.Z/shadowrun2e_unified.json`, with the version you want), or install it by hand as above. Foundry won't then offer the newer version as an update unless you ask. Going back to an older release after a newer one has updated a world is not supported: restore the world's backup instead.

**Is SR2e's version 1.0?** Not yet. Until 1.0, a new middle number (0.93 → 0.94) can change how things work; the last number (0.93.1 → 0.93.2) is fixes and additions only. `CHANGELOG.md` says which.

## Screenshots

| Playing | Every tool in one place |
|---|---|
| ![A character sheet beside an attack in chat: Defend, then Resist, with the outcome banners](public/media/screenshot-play.png) | ![The SR2e tools window: every tool grouped by what you are doing, with a search and each hotkey](public/media/screenshot-tools.png) |

**Setting up a campaign:** the GM panel's *Getting started* beside the *SR2e: set up your campaign* journal, one page per step with its buttons and *Done* ticks.

![The GM panel's Setup view with Getting started, beside the Set up your campaign journal](public/media/screenshot-setup.png)

The pictures show the starter demo (GM panel, Setup, Create the demo).

## Built with AI

**This system was built with AI.** Its code, tests and documentation, including this README and the in-game guide, were written by Anthropic's Claude, an AI model, working under the direction of the project's human owner, Spaceisbig ([GitHub](https://github.com/SpaceisbigSoft)). Claude wrote the code, ran the automated tests, deployed builds to a test world and played through them in Foundry as a GM and a player. Independent AI reviews checked each version before release. The cover painting was made by the owner with another AI, the open-weight Qwen-Image 2.1 model run on his own PC, from a brief Claude wrote; Claude added the title.

**Who decided what.** The owner chose what to build and in what order, and made these decisions himself:
- the licence (CC BY-SA 4.0), and that no rulebook text, art or book compendia ship;
- that the default rules follow the official SR2 books, with every rules change switchable back as a house rule, and that rules from fan summaries or later editions go only into a separate, GM-chosen ruleset;
- the security model: players are untrusted, and changes to things a player doesn't own wait for a GM's **Apply**;
- the look: one theme per window, SR2e's look on every chat card, the outcome first on every card, right-click to lower a value;
- the system id `shadowrun2e_unified`, the importers to build, and the take-down policy below;
- to disclose the AI's part in full, as here.

Claude made the smaller calls itself (wording, layout details, how a feature is built) and recorded them in the changelog. Claude also proposed most of the features, from its own reviews and from research into what Foundry players and GMs ask for; the owner accepted or rejected each.

That has two consequences you should know about:

- **The rules numbers came from the AI's memory of the books**, not from a human typing them out of a rulebook, so some were wrong. In v0.92.3 the AI checked the default rules against the SR2 books and corrected them; a human has not re-checked that work, so every number is listed with its source in `docs/VERIFY.md` for checking against your book.
- **No human has play-tested it at a table yet.** Expect bugs, and please report them.

## Status: v0.99.7 (pre-release; the First Rules Audit was v0.92.5)

The system is feature-complete for SR2 core play and much of the sourcebook material, and public for testing ahead of a 1.0 release. It is tested by more than 5,600 automated tests (run on every push to GitHub), by in-Foundry test batches (Quench), by live runs in Foundry v14 as a GM and a player, and by an upgrade test from worlds saved with v0.50 and v0.72. Every version gets an independent code and security review before it ships. It has not yet been play-tested at a real table, so expect rough edges. In the *First Rules Audit* (v0.92.3–v0.92.5) every default rule was checked against the SR2 books and made to follow them. Since then, v0.95–v0.99 added about 155 book rules the system didn't have yet, one area per version (core and combat; health, sorcery and spirits; the Matrix; vehicles and security; gear and ware), each checked with a full live test plan in Foundry. `docs/VERIFY.md` lists every rules number with its source (and what is still unchecked, and what was left out), and every rules change since v0.70.0 has a house-rule switch that puts the earlier behaviour back.

What changed in each version: `CHANGELOG.md`.

## What it does

**Area by area, what is automatic and what stays by hand:** `docs/AUTOMATION.md`. **Problems and fixes:** `docs/TROUBLESHOOTING.md`. **Moving a world from the old `sr2e` id:** `docs/MOVING.md`. **Formats for pasting and importing** (catalogue rows, write-ups, stat lines, templates): `docs/DATA-FORMATS.md`. **For macros and modules:** `docs/API.md`.

- **Rules from the books:** the default rules follow the SR2 books (Core Rulebook, Companion, Grimoire, Awakenings, Virtual Realities 2.0 for the Matrix, Rigger 2 for vehicles, Shadowtech, Cybertechnology, Fields of Fire, the Corporate Security Handbook and others), checked rule by rule in the *First Rules Audit*; `docs/VERIFY.md` gives each rule's book and page. Every rule can be played differently through the house rules, and after an update the GM is shown which characters' numbers changed and the house rule that puts the old way back.
- **Rules completeness (v0.95–v0.99):** about 155 more book rules, each with a house-rule switch back: core and combat (too hurt to act, quick draw, surprise, subduing, interception, knockback into walls, pools refilling each action, laser sights in bad air, explosive misfires, shotgun spreads, grenade rebound indoors, the Team Karma Pool by the book, racism, jumping and swimming, missed lifestyle payments, contact fees and meets); health, sorcery and spirits (interrupted rests, doctors' fees, patches and bioware, addiction, DocWagon response, magical defaulting, shaped area spells, foci limits, quickening and masking, idle elementals, astral combat, Confusion and Fear); the Matrix by Virtual Realities 2.0 (suppressing crashed IC, black IC's last shot, every system operation, recovery from psychotropic IC, paydata value, cooking deck parts, otaku); vehicles and security by Rigger 2 and the Corporate Security Handbook (off-road, ramming, walls, Speed and Stress, the Maneuver Score chase, passenger safety, called shots on vehicles, ECM and ED, missiles, network drones, the captain's chair, MIJI, rigger combat, motion sensors, repair and modification prices, a vehicle design calculator); gear and ware (boosted vs wired reflexes, cyberlimbs' own Strength and Quickness, bioware recovery, shadow clinics and surgery with graded fees, the removal test, ware damage and repair, Smartlink II, skillwires and chips, the lined coat, frisks and the chemical sniffer, the police check).
- **Tests and pools:** success tests with automatic target-number modifiers (wounds, light, smoke, range, cover, movement, background count and more, each one switchable in the roll dialog), Combat, Spell, Hacking, Control and Karma Pools, Karma re-rolls and Avoid disaster on roll cards, open, complementary and teamwork tests.
- **Combat:** firing modes, recoil, ranged and melee attacks with Defend and Resist buttons, counterattacks, called shots, full defense, blasts with scatter on the canvas, grenades, demolitions, armor layering, holds, Take Aim, delaying, and an SR2 combat tracker with initiative passes.
- **Health:** physical and stun monitors with overflow, dying and stabilising, healing, toxins, drugs and addiction, disease, fire, falling and the environment, DocWagon contracts.
- **Magic:** spellcasting and drain, conjuring and spirits, the astral plane, initiation and metamagic, foci, adepts, wards, rituals, enchanting, signatures, critters and their powers.
- **Matrix and rigging:** cyberdecks and programs, hosts with security tallies and IC, cybercombat, the grid; vehicles, jumping in, drones, chases, vehicle combat; security sites with devices, alerts and response.
- **Characters:** a step-by-step creation wizard on the SR2 priority table (it advises and never refuses), Karma advancement with an optional GM approval queue, contacts, lifestyle and upkeep, things that take time (training, orders, repairs).
- **The shop:** the Add window is where characters buy things: prices with the Street Index, Availability and legality on every row; out of creation a character finds an item first (the Availability test), then buys or haggles on the card, and it arrives after the time it took. The GM chooses what players see (everything, their own catalogue, or what they mark "in the shop"), and sees the open orders. A **Shop** button (the tools window, the left toolbar, the character sheet's title bar) opens it; **New entry…** adds something the catalogue lacks, typed from your own book (a player's goes to the GM to check). Check boxes sort each tab by category (pistols, SMGs, rifles…).
- **Vehicles and drones in the shop:** found and bought like gear; each arrives as a vehicle of your own, listed on the Rigging tab.
- **The flexible record sheet:** custom tweaks on any item (an attribute, a pool, a skill, damage, armor or a note, for gear the rules don't cover), a **Carried** tick for what a character has on them, weapon accessories read from the item's description, ratings editable after creation (locked while the GM's approval queue is on), Essence and price at a ware's grade, and a reference pane beside the sheet that searches the Catalogue, the guide and the rules interpretations.
- **The clock:** timers (healing, drugs, training, upkeep, orders) follow world time; when a calendar module or the GM jumps the date a week or more, the GM chooses whether it counts as time passed or only changes the date.
- **Rules interpretations (†):** where the rules as written leave something unclear, a small † marks the creator's reading; click it for what is unclear, how it is resolved, the sources and the house rule that changes it (all listed in one window).
- **The layered Magic Pool:** Sorcery's concentration and specialization add Spell Pool dice usable only inside them, and a spell inside them rolls their rating.
- **Spell formulas and teachers:** out of creation a new spell is learned from a formula (found and bought like gear, for one tradition), a teacher who knows it (their Instruction test adds dice to the learning test), the group's grimoire or the magician's own design.
- **The Catalogue:** a book of everything you can get, with a page per entry (price, stats, description), linked from every shop row; players see what their shop shows.
- **Bring your characters in:** a Nullsheen generator file or a character exported from the futurekill SR2 system is read in the character import window, with a preview of every guess and everything skipped; importing the same file again updates the same character. Nothing is uploaded and nothing from either tool ships.
- **Table speed:** the GM's **Roll request** (one card, a Roll button per character, a live tally, hidden or shown); **Roll at once** as your own default (Shift-click for the window); Defend and Resist show the TN and dice before you roll; Karma Pool dice in every roll window; pool dice in their own colours; the book's Skill Web for defaulting; your own skill and attribute lists.
- **Hidden information:** a table default for roll privacy per kind of test (players may only go more private), `secret` roll links, NPC target numbers kept from players, and **I rolled the dice myself** for physical dice (the card says *Typed*; the GM applies it). Re-rolls update the same card, the old dice struck through.
- **Automation in one place:** one Automation window with a **Manual table** switch at the top, and ruleset presets (*Book rules*, *Revamp*, *Light automation*) in the house rules.
- **Gear and crowds:** accessories as items under a weapon; containers (bags, a vehicle's boot, a stash) with weight limits; **Give to…**, **Give nuyen…** and loot without a module (to another player's character through an Apply (GM) card); grunt groups in the combat tracker; crew stations on the vehicle sheet; **Revert** on the advancement log with a refund.
- **Easier to read and use:** a **Follow Foundry** theme (Corp for light, Street for dark), High contrast at 7:1, visible checkboxes, 24 px click targets, a 1024×768 fit, Edit | Play, sort and filter on every list, the next step highlighted on chat cards, actions greyed with a reason, pins by dragging, a vehicle status strip, a party view for players (Alt+P), one roll window at a time.
- **Safe with your worlds:** SR2e asks before it updates a world, lists what will change and reports what ran, and never updates a world made with another Shadowrun 2e system.
- **For the GM:** a GM panel (tabs for the scene, combat, party, NPCs, world and requests, plus **History**, **Setup** and **Tools** in its top row), a **Set up your campaign** walkthrough for a new world, an NPC generator, an undo log for the system's changes, house rules in a searchable window, starter kits and an item catalogue you fill from your own data (**Import a file…** reads spreadsheets, CSV/TSV, web pages, JSON, Markdown notes, zips and catalogue files; or one catalogue file with items, vehicles, NPCs, critters and spirits that also fills in the missing numbers of matching items already in the world).
- **Rules source:** the book rules are the default. The GM can switch the world to the **SR2E Unified Rules Revamp**, an optional set of revamped rules (a community revamp of the SR1–3 rules plus house rules), and back; where the Revamp has no rule of its own, it uses the book rules. The GM's own house rules win over either.
- **At the table:** `@SR2Test[...]` roll links in journals and the `/sr2` chat command, an **SR2e Macros** compendium of ready macros (tests, attacks, spells, defense, initiative, and a few for the GM), and built-in support for Token Action HUD Core, Item Piles and Health Estimate, and Monk's Enhanced Journal in one dark look with Foundry's dark scheme.
- **Scene builder:** a step-by-step window for the GM that builds a whole scene: a map (one of the system's own backdrops with matching walls, doors and lamps, or your own picture), time of day and weather, background count and wards, the player characters and NPCs (your actors or made by the NPC generator) in their start areas, a security site and its Matrix host, a GM journal, music and the combat tracker. It also changes an existing scene, saves set-ups as templates, and removes what it made.
- **Default token art:** the system's own pictures and tokens (AI-drawn vector art): people by metatype and figure with an archetype badge, critters, spirits, vehicles and drones, IC, hosts and more, with a rim coloured by area (the same colours as the sheets, chosen to stay apart with colour blindness), picked by themselves and following the actor's changes until you set a picture of your own.
- **Look and feel:** per-player themes, colour presets and text size, sheet layouts, a status strip, colourblind-safe dice, an in-game guide, with a section for the GM (the **Guide** button in every sheet's title bar, and the **?** beside each heading; also `docs/PLAYER-GUIDE.md`).

## Security

Treat players as untrusted: anyone can change what their own browser sends. The system is built for that.

- **Chat cards are checked.** A card's buttons check who really posted it, and treat its text and data as input to check, not as fact. A routine test that another player's card forces on your character (Defend, Resist) goes ahead; anything costly or lasting asks you first (*A card from another player*); a card that doesn't say which character it comes from does nothing.
- **The GM confirms what players can't change.** A player's test that changes something they don't own posts an **Apply (GM)** card. Its confirm is built from the card's data and names who posted it, so read it before saying yes. Applying such changes by themselves is off by default. With the approval queue on, **Approve** also shows what will really run first.
- **Some limits are table rules a player could skip.** The approval queue and the lock on raising ratings after creation run in the player's browser, so a player who knows how can get past them. The GM panel's Requests tab, the advancement log and the undo log show what was done.
- **Players can see more than the screen shows.** Foundry sends every chat message and every actor to every player's browser, so whispers, blind rolls and hidden NPC sheets are hidden in the interface only.

## Develop

1. `npm install`
2. `npm test` runs the rules-engine and Foundry-glue tests (Node 22+; uses tsx and node:test).
3. `npx tsc --noEmit` type-checks.
4. `npm run build` compiles `src/start.ts` to `public/index.mjs`.
5. To try your build, copy the contents of the `public` folder into `Data/systems/shadowrun2e_unified`.
6. **In-Foundry tests:** with the [Quench](https://github.com/Ethaks/FVTT-Quench) module active, a GM can run the system's test batches from Quench's window (or `quench.runBatches('shadowrun2e_unified.**')` in the console): every document type and sheet, tests and chat cards, combat, the record sheet's tweaks and accessories, the translation and the world's migrations. **SR2e: performance on a busy table** is opt-in: it builds a temporary scene with 50 tokens, a long combat and 300 chat cards and prints timings. Run them in a test world: each batch makes `ZZ Quench …` documents and removes them afterwards. Keep Quench's window open while they run.
7. `npm run tokens` redraws the default token art from `src/art/` into `public/tokens/`, and `npm run backdrops` the scene backdrops into `public/backdrops/` (only needed after changing a drawing; the files are committed).

The rules engine (`src/module/rules`) is pure TypeScript with no Foundry dependency; its numbers live in `src/module/rules/config.ts` and, for the rules audit's switches, `src/module/rules/config923/`, so they are easy to check and to change as house rules (`docs/VERIFY.md` lists each with its source). The Foundry glue is in `src/module/documents`, `models` and `applications`. Module authors: see `docs/API.md` (`game.sr2e.api` and hooks).

## Licence and credits

Licensed under **CC BY-SA 4.0**; see `LICENSE.md` for the full notice. sr2e started from the project setup of [SRA2](https://github.com/VincentVk9373/sra2), the community Shadowrun Anarchy 2 system by the Anarchy development team (Half, Vincent VK, Los Brutos, Cefyl, Dirt, Romano, Carmody, Asimov). Only that setup (the build configuration and folder layout) came from SRA2; all of the game code, sheets, art and text were written for sr2e, and no SRA2 game content is included. The bundled fonts (Chakra Petch, JetBrains Mono, Inter) are under the SIL Open Font License 1.1. The default token art in `tokens/` and the scene backdrops in `backdrops/` are the system's own, drawn by the AI for it, under CC BY-SA 4.0 like the rest, and so is the cover picture (painted with Qwen-Image 2.1 from Claude's brief, title by Claude).

This is an unofficial fan project, not affiliated with or endorsed by The Topps Company, Catalyst Game Labs or Black Book Editions. Shadowrun and Matrix are registered trademarks and/or trademarks of The Topps Company, Inc. in the United States and/or other countries. The system contains no rulebook text or art; the game numbers it needs to run the mechanics (rule constants, starter item templates, a totem modifier table) are listed in `docs/VERIFY.md`.

**If you hold rights in Shadowrun.** This project tries to stay well inside fan use: it ships no rulebook text, art, maps or compendia of book entries (only the game numbers the mechanics need, each with a book and page reference), uses no Shadowrun logo, and says plainly that it is unofficial and needs the rulebook. If The Topps Company, Catalyst Game Labs or another rights holder objects to any part of it, please open an issue or contact the owner through [GitHub](https://github.com/SpaceisbigSoft). The owner will reply within a week, take down the named part (or the whole project, if asked) while it is discussed, and not put it back without the rights holder's agreement. Nothing in this project is meant to replace buying the books.
